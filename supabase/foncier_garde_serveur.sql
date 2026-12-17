-- ═══════════════════════════════════════════════════════════════════════════
-- Foncier — garde SERVEUR (audit L4) : écritures de parcelles + accès par rôle.   NON APPLIQUÉ
--
-- #1  Écritures foncières (acquisition, sortie à la cession, contrepartie en nature) : contrôle serveur,
--     indépendant du client. Complète chk_ecriture / chk_ecriture_lignes (équilibre, exercice clos, pièce visée),
--     sans rien retirer. S'applique seulement aux pièces portant data._auto de l'une des familles ci-dessous.
--       acquisition_parcelle_immobilisation : D 22x ; C 4x/5x
--       acquisition_parcelle_stock          : D 60x et 3x ; C 4x/5x et 603x
--       sortie_parcelle_immobilisation      : D 81x ; C 22x
--       sortie_parcelle_stock               : D 603x ; C 3x
--       contrepartie_nature_viab            : D 4x ; C 70x
--       depreciation_parcelle_immobilisation: D 69x ; C 29x       reprise_depreciation_parcelle_immobilisation: D 29x ; C 79x
--       depreciation_parcelle_stock         : D 69x ; C 39x       reprise_depreciation_parcelle_stock         : D 39x ; C 79x
--       apport_titres                       : D 26x ; C 82x ou 70x   apport_reception_immo : D 22x ; C 101x/105x   apport_reception_stk : D 60x et 3x ; C 101x/105x et 603x
--       transfert_stk_immo : D 22x et 603x ; C 3x et 72x     transfert_immo_stk : D 3x et 81x ; C 22x et 603x   (changement de destination, hors sorties)
--       annul_sortie_parcelle               : contre-passation (classes non contrôlées)
--     Règles communes : parcelle_id existant ; lignes D/C, montants > 0 ; D = C (tolérance < 1 F) ;
--     mode de l'écriture = traitement_compta de la parcelle (acquisition, à la création) ;
--     Σ sorties actives d'une parcelle ≤ coût d'acquisition comptabilisé (tolérance 1 F par pièce).
--     Ne bloque jamais : journaux CLO/AN, suppression, mise à jour qui ne touche ni lignes, ni _auto, ni parcelle, ni montant.
--
-- #2  RLS des tables foncier : la politique « <table>_staff » (tout porteur d'un app_role, tous droits) est
--     remplacée par lecture / écriture / suppression selon foncier_acces_roles.
--       Lecture    : tout rôle staff, sauf lecture = faux dans la table.
--       Écriture   : rôles ecriture = vrai (admin, manager, comptable). Rôle inconnu (personnalisé) : lecture seule.
--       Suppression: rôles suppression = vrai (admin, manager) — le comptable corrige, ne supprime pas.
--     Rôle personnalisé devant écrire :  insert into public.foncier_acces_roles(role, ecriture) values ('mon_role', true);
--     Cloisonnement par division : non traité ici (aucune colonne division homogène sur ces tables).
--
-- PRÉREQUIS : supabase/securite_s11_app_role.sql (app_role()), tables pi_ecritures, pi_parcelles.
-- Idempotent. Aucune donnée modifiée. Erreur : P0001 (écritures), 42501 (RLS).
-- À répéter d'abord sur une branche Supabase. Test : supabase/tests/foncier_garde_serveur_test.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Écritures foncières ─────────────────────────────────────────────────
create or replace function public.chk_ecriture_foncier() returns trigger
language plpgsql set search_path = public as $$
declare
  auto text := coalesce(new.data->>'_auto', ''); fam text; pid text; mode_p text; l jsonb;
  d numeric := 0; c numeric := 0; m numeric; sens text; cpt text;
  acq numeric; deja numeric; nb int;
  ok_d boolean; ok_c boolean;
begin
  if auto !~ '^(transfert_stk_immo|transfert_immo_stk|apport_titres|apport_reception_immo|apport_reception_stk|(reprise_)?depreciation_parcelle_(immobilisation|stock)|acquisition_parcelle_(immobilisation|stock)|sortie_parcelle_(immobilisation|stock)|annul_sortie_parcelle|contrepartie_nature_viab)$' then
    return new;
  end if;
  if coalesce(new.data->>'journal','') in ('CLO','AN') then return new; end if;
  if TG_OP = 'UPDATE'
     and coalesce(old.data->>'_auto','') = auto
     and coalesce(old.data->>'parcelle_id','') = coalesce(new.data->>'parcelle_id','')
     and coalesce(old.data->'lignes','null'::jsonb) = coalesce(new.data->'lignes','null'::jsonb)
     and coalesce(old.data->>'montant','') = coalesce(new.data->>'montant','') then
    return new;   -- mise à jour neutre (visa, notes, rapprochement…)
  end if;

  pid := coalesce(new.data->>'parcelle_id', '');
  select p.data->>'traitement_compta' into mode_p from public.pi_parcelles p where p.id = pid;
  if pid = '' or not found then
    raise exception 'Écriture foncière refusée : parcelle % introuvable', coalesce(nullif(pid,''), '(vide)') using errcode = 'P0001';
  end if;
  if jsonb_typeof(new.data->'lignes') is distinct from 'array' or jsonb_array_length(new.data->'lignes') = 0 then
    raise exception 'Écriture foncière refusée : lignes absentes' using errcode = 'P0001';
  end if;

  fam := regexp_replace(auto, '_(immobilisation|stock)$', '');
  ok_d := true; ok_c := true;
  for l in select * from jsonb_array_elements(new.data->'lignes') loop
    sens := l->>'sens'; cpt := coalesce(l->>'compte', '');
    begin m := (l->>'montant')::numeric; exception when others then m := null; end;
    if sens not in ('D','C') or m is null or m <= 0 or cpt !~ '^[0-9]+$' then
      raise exception 'Écriture foncière refusée : ligne invalide (sens, compte ou montant)' using errcode = 'P0001';
    end if;
    if sens = 'D' then d := d + m; else c := c + m; end if;
    if auto = 'acquisition_parcelle_immobilisation' then
      if sens = 'D' and cpt !~ '^22' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^[45]' then ok_c := false; end if;
    elsif auto = 'acquisition_parcelle_stock' then
      if sens = 'D' and cpt !~ '^(60|3)' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^([45]|603)' then ok_c := false; end if;
    elsif auto = 'sortie_parcelle_immobilisation' then
      if sens = 'D' and cpt !~ '^81' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^22' then ok_c := false; end if;
    elsif auto = 'sortie_parcelle_stock' then
      if sens = 'D' and cpt !~ '^603' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^3' then ok_c := false; end if;
    elsif auto = 'depreciation_parcelle_immobilisation' then
      if sens = 'D' and cpt !~ '^69' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^29' then ok_c := false; end if;
    elsif auto = 'depreciation_parcelle_stock' then
      if sens = 'D' and cpt !~ '^69' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^39' then ok_c := false; end if;
    elsif auto = 'reprise_depreciation_parcelle_immobilisation' then
      if sens = 'D' and cpt !~ '^29' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^79' then ok_c := false; end if;
    elsif auto = 'reprise_depreciation_parcelle_stock' then
      if sens = 'D' and cpt !~ '^39' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^79' then ok_c := false; end if;
    elsif auto = 'apport_titres' then
      if sens = 'D' and cpt !~ '^26' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^(82|70)' then ok_c := false; end if;
    elsif auto = 'transfert_stk_immo' then
      if sens = 'D' and cpt !~ '^(22|603)' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^(3|72)' then ok_c := false; end if;
    elsif auto = 'transfert_immo_stk' then
      if sens = 'D' and cpt !~ '^(3|81)' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^(22|603)' then ok_c := false; end if;
    elsif auto = 'apport_reception_immo' then
      if sens = 'D' and cpt !~ '^22' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^10[15]' then ok_c := false; end if;
    elsif auto = 'apport_reception_stk' then
      if sens = 'D' and cpt !~ '^(60|3)' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^(10[15]|603)' then ok_c := false; end if;
    elsif auto = 'contrepartie_nature_viab' then
      if sens = 'D' and cpt !~ '^4' then ok_d := false; end if;
      if sens = 'C' and cpt !~ '^70' then ok_c := false; end if;
    end if;
  end loop;
  if abs(d - c) >= 1 then
    raise exception 'Écriture foncière déséquilibrée : débit % ≠ crédit %', d, c using errcode = 'P0001';
  end if;
  if not ok_d or not ok_c then
    raise exception 'Écriture foncière refusée : classe de compte non conforme pour « % »', auto using errcode = 'P0001';
  end if;

  -- Mode de l'écriture = traitement comptable de la parcelle (à la création d'une acquisition ou d'une sortie).
  if TG_OP = 'INSERT' and auto ~ '_(immobilisation|stock)$' and coalesce(mode_p, '') <> substring(auto from '(immobilisation|stock)$') then
    raise exception 'Écriture foncière refusée : parcelle en traitement « % », écriture « % »', coalesce(nullif(mode_p,''), 'aucun'), auto using errcode = 'P0001';
  end if;

  -- Sorties : cumul actif ≤ coût d'acquisition comptabilisé.
  if auto ~ '^sortie_parcelle_' then
    select nullif(e.data->>'montant','')::numeric into acq from public.pi_ecritures e where e.id = 'ecr_acq_parcelle_' || pid;
    if acq is not null then
      select coalesce(sum(case when e.data->>'_auto' = 'annul_sortie_parcelle' then -(e.data->>'montant')::numeric
                               else (e.data->>'montant')::numeric end), 0),
             count(*) filter (where e.data->>'_auto' like 'sortie_parcelle_%')
        into deja, nb
        from public.pi_ecritures e
       where e.id <> new.id and e.data->>'parcelle_id' = pid
         and e.data->>'_auto' in ('sortie_parcelle_immobilisation','sortie_parcelle_stock','annul_sortie_parcelle');
      if deja + d > acq + nb + 1 then
        raise exception 'Sortie refusée : cumul des sorties % supérieur au coût d''acquisition % de la parcelle %', deja + d, acq, pid using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists t_chk_ecriture_foncier on public.pi_ecritures;
create trigger t_chk_ecriture_foncier before insert or update on public.pi_ecritures
  for each row execute function public.chk_ecriture_foncier();

-- ── 2. Accès par rôle ──────────────────────────────────────────────────────
create table if not exists public.foncier_acces_roles (
  role        text primary key,
  lecture     boolean not null default true,
  ecriture    boolean not null default false,
  suppression boolean not null default false
);
alter table public.foncier_acces_roles enable row level security;
alter table public.foncier_acces_roles force row level security;
revoke all on table public.foncier_acces_roles from anon, public, authenticated;
grant select on table public.foncier_acces_roles to authenticated;
drop policy if exists foncier_acces_roles_lecture on public.foncier_acces_roles;
create policy foncier_acces_roles_lecture on public.foncier_acces_roles for select to authenticated using ((auth.jwt() ->> 'app_role') is not null);
-- Modification : service_role / SQL Editor seulement (aucune politique d'écriture).

insert into public.foncier_acces_roles(role, lecture, ecriture, suppression) values
  ('admin',      true,  true,  true),
  ('manager',    true,  true,  true),
  ('comptable',  true,  true,  false),
  ('commercial', true,  false, false),
  ('caissiere',  false, false, false),
  ('commissaire',false, false, false)
on conflict (role) do nothing;

create or replace function public.foncier_acces(p_droit text) returns boolean
language sql stable security definer set search_path = public as $$
  with r as (select nullif(auth.jwt() ->> 'app_role', '') as role)
  select case
    when (select role from r) is null then false
    else case p_droit
      when 'lecture'     then coalesce((select a.lecture     from foncier_acces_roles a, r where a.role = r.role), true)
      when 'ecriture'    then coalesce((select a.ecriture    from foncier_acces_roles a, r where a.role = r.role), false)
      when 'suppression' then coalesce((select a.suppression from foncier_acces_roles a, r where a.role = r.role), false)
      else false end
  end;
$$;
revoke all on function public.foncier_acces(text) from public, anon;
grant execute on function public.foncier_acces(text) to authenticated;

do $$
declare t text;
begin
  for t in
    select p.tablename from pg_policies p
     where p.schemaname = 'public' and p.policyname = p.tablename || '_staff'
       and p.tablename <> 'pi_evenements_fonciers'
       and (p.tablename ~ '_(fonciers|foncieres)$'
            or p.tablename in ('pi_couches_territoriales','pi_zones_territoriales','pi_recherches_territoriales',
                               'pi_secteurs_veille','pi_sondages_sols','pi_parcelles_geom'))
  loop
    execute format('drop policy if exists %I on public.%I', t || '_staff', t);
    execute format('drop policy if exists %I on public.%I', t || '_lecture', t);
    execute format('drop policy if exists %I on public.%I', t || '_ecriture', t);
    execute format('drop policy if exists %I on public.%I', t || '_maj', t);
    execute format('drop policy if exists %I on public.%I', t || '_suppr', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.foncier_acces(''lecture''))', t || '_lecture', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.foncier_acces(''ecriture''))', t || '_ecriture', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.foncier_acces(''ecriture'')) with check (public.foncier_acces(''ecriture''))', t || '_maj', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.foncier_acces(''suppression''))', t || '_suppr', t);
  end loop;
end$$;

-- ── 3. Vérification ────────────────────────────────────────────────────────
-- Tables foncier encore sous l'ancienne politique « tout app_role » : 0 ligne attendue (hors pi_evenements_fonciers).
select tablename from pg_policies
 where schemaname = 'public' and policyname = tablename || '_staff'
   and (tablename ~ '_(fonciers|foncieres)$' or tablename in ('pi_couches_territoriales','pi_zones_territoriales','pi_recherches_territoriales','pi_secteurs_veille','pi_sondages_sols','pi_parcelles_geom'))
   and tablename <> 'pi_evenements_fonciers';
-- Contrôle préalable des écritures existantes qui seraient refusées à leur prochaine modification : 0 ligne attendue.
select e.id, e.data->>'_auto' as auto from public.pi_ecritures e
 where e.data->>'_auto' ~ '^(acquisition_parcelle_|sortie_parcelle_|contrepartie_nature_viab)'
   and (e.data->>'parcelle_id' is null or not exists (select 1 from public.pi_parcelles p where p.id = e.data->>'parcelle_id'));

-- ── RETOUR ARRIÈRE ─────────────────────────────────────────────────────────
--  drop trigger if exists t_chk_ecriture_foncier on public.pi_ecritures; drop function public.chk_ecriture_foncier();
--  Par table foncier t : drop policy t_lecture, t_ecriture, t_maj, t_suppr ; puis
--    create policy t_staff on public.t for all to authenticated using ((auth.jwt() ->> 'app_role') is not null) with check ((auth.jwt() ->> 'app_role') is not null);
--  drop function public.foncier_acces(text); drop table public.foncier_acces_roles;
