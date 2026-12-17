-- ═══════════════════════════════════════════════════════════════════════════
-- ONVF — correctifs de la revue de la PR #403 (1 à 3).   NON APPLIQUÉ
-- Ordre : foncier_connect.sql → foncier_garde_serveur.sql (rôles, foncier_acces) → observatoire_valeurs_foncieres.sql → CE FICHIER.
-- Additif et rejouable. Ne modifie pas les données existantes.
--
-- #1 IMMUTABILITÉ : un barème vérifié / publié / expiré ne change plus (nouvelle version) ; suppression seulement d'un brouillon ; expiration motivée.
-- #2 DROITS ET SÉPARATION : lecture / écriture par rôle (foncier_acces) ; la saisie crée toujours « à vérifier » ; vérification et publication
--    réservées aux rôles validateurs (colonne validation de foncier_acces_roles : admin, manager) et à une personne DIFFÉRENTE du saisisseur.
--    Identités (saisi_par, verifie_par, publie_par, auteur) posées par le serveur à partir du jeton (sub ou email), jamais par le client.
-- #3 COHÉRENCE : observation = prix/m² cohérent avec total ÷ surface (0,5 %), date ≤ aujourd'hui, bornes plausibles, aucune donnée personnelle,
--    justificatif et source obligatoires pour être vérifiée, figée ensuite (contestation = passage à « rejeté » motivé) ;
--    évaluation = parcelle, méthode, version du moteur, surface, date, résultat, comparables (si méthode comparables), auteur serveur.
-- ═══════════════════════════════════════════════════════════════════════════
begin;

-- ── Rôles validateurs ─────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'foncier_acces_roles' and column_name = 'validation') then
    alter table public.foncier_acces_roles add column validation boolean not null default false;
    update public.foncier_acces_roles set validation = true where role in ('admin', 'manager');
  end if;
end$$;

create or replace function public.observatoire_identite() returns text
language sql stable set search_path = '' as $$
  select coalesce(nullif(auth.jwt() ->> 'sub', ''), nullif(auth.jwt() ->> 'email', ''))
$$;
create or replace function public.observatoire_valideur() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select a.validation from public.foncier_acces_roles a where a.role = nullif(auth.jwt() ->> 'app_role', '')), false)
$$;
revoke all on function public.observatoire_identite() from public, anon;
revoke all on function public.observatoire_valideur() from public, anon;
grant execute on function public.observatoire_identite() to authenticated;
grant execute on function public.observatoire_valideur() to authenticated;

-- ── #1 / #2 : référentiel ─────────────────────────────────────────────────
create or replace function public.pi_rvf_garde() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  me text := public.observatoire_identite();
  o text; n text; k text;
  serveur text[] := array['saisi_par','verifie_par','verifie_le','publie_par','publie_le','expire_par','expire_le'];
  libres text[] := array['statut','verifie_par','verifie_le','publie_par','publie_le','expire_par','expire_le','motif_expiration','date_fin'];
  d jsonb;
begin
  if TG_OP = 'DELETE' then
    if coalesce(old.data ->> 'statut', '') <> 'brouillon' then
      raise exception 'Barème versionné : suppression interdite, expirer la version avec un motif' using errcode = '23514';
    end if;
    return old;
  end if;
  n := coalesce(new.data ->> 'statut', '');
  if TG_OP = 'INSERT' then
    if me is null then raise exception 'Identité du jeton requise (sub ou email)' using errcode = '42501'; end if;
    if n not in ('brouillon', 'a_verifier') then
      raise exception 'Un barème se saisit en brouillon ou « à vérifier » : sa vérification et sa publication passent par un validateur' using errcode = '23514';
    end if;
    new.data := (new.data - serveur) || jsonb_build_object('saisi_par', me, 'saisi_le', to_char(now(), 'YYYY-MM-DD'));
    return new;
  end if;
  -- UPDATE : les marques serveur ne viennent jamais du client.
  o := coalesce(old.data ->> 'statut', '');
  d := new.data;
  foreach k in array serveur loop
    if old.data ? k then d := d || jsonb_build_object(k, old.data -> k); else d := d - k; end if;
  end loop;
  new.data := d;
  if o in ('verifie', 'publie', 'expire') and (new.data - libres) is distinct from (old.data - libres) then
    raise exception 'Version % figée : valeurs, source et période non modifiables, créer une nouvelle version', o using errcode = '23514';
  end if;
  if not ((o, n) in (('brouillon','brouillon'),('brouillon','a_verifier'),('a_verifier','a_verifier'),('a_verifier','brouillon'),
                     ('a_verifier','verifie'),('verifie','publie'),('verifie','expire'),('publie','expire'))) then
    raise exception 'Changement de statut interdit : % → %', o, n using errcode = '23514';
  end if;
  if o = n and o in ('verifie', 'publie', 'expire') and new.data is distinct from old.data then
    raise exception 'Version % figée', o using errcode = '23514';
  end if;
  if n = 'verifie' and o <> 'verifie' then
    if not public.observatoire_valideur() then raise exception 'Vérification réservée aux rôles validateurs' using errcode = '42501'; end if;
    if me is null or me = old.data ->> 'saisi_par' then raise exception 'Le validateur doit être différent du saisisseur' using errcode = '42501'; end if;
    new.data := new.data || jsonb_build_object('verifie_par', me, 'verifie_le', to_char(now(), 'YYYY-MM-DD'));
  elsif n = 'publie' then
    if not public.observatoire_valideur() then raise exception 'Publication réservée aux rôles validateurs' using errcode = '42501'; end if;
    if me is null or me = old.data ->> 'saisi_par' then raise exception 'Le publicateur doit être différent du saisisseur' using errcode = '42501'; end if;
    if length(trim(coalesce(new.data ->> 'source', ''))) = 0 or length(trim(coalesce(new.data ->> 'source_code', ''))) = 0
       or length(trim(coalesce(new.data ->> 'version_source', ''))) = 0 or length(trim(coalesce(new.data ->> 'date_source', ''))) = 0
       or length(trim(coalesce(new.data ->> 'justificatif', ''))) = 0 then
      raise exception 'Publication refusée : source, code, version, date de la source et justificatif obligatoires' using errcode = '23514';
    end if;
    if coalesce(new.data ->> 'valeur_dgi_m2', '') = '' and coalesce(new.data ->> 'valeur_marche_mediane_m2', '') = '' then
      raise exception 'Publication refusée : aucune valeur renseignée' using errcode = '23514';
    end if;
    new.data := new.data || jsonb_build_object('publie_par', me, 'publie_le', to_char(now(), 'YYYY-MM-DD'));
  elsif n = 'expire' then
    if not public.observatoire_valideur() then raise exception 'Expiration réservée aux rôles validateurs' using errcode = '42501'; end if;
    if length(trim(coalesce(new.data ->> 'motif_expiration', ''))) = 0 then raise exception 'Motif d''expiration obligatoire' using errcode = '23514'; end if;
    new.data := new.data || jsonb_build_object('expire_par', me, 'expire_le', to_char(now(), 'YYYY-MM-DD'))
                         || case when coalesce(new.data ->> 'date_fin', '') = '' then jsonb_build_object('date_fin', to_char(now(), 'YYYY-MM-DD')) else '{}'::jsonb end;
  end if;
  return new;
end $$;
drop trigger if exists pi_rvf_garde on public.pi_referentiel_valeurs_foncieres;
create trigger pi_rvf_garde before insert or update or delete on public.pi_referentiel_valeurs_foncieres
  for each row execute function public.pi_rvf_garde();

-- ── #2 / #3 : observations de marché ──────────────────────────────────────
create or replace function public.pi_omf_valider(d jsonb) returns void
language plpgsql immutable set search_path = public, pg_temp as $$
declare surf numeric := (d ->> 'surface_m2')::numeric; tot numeric := (d ->> 'prix_total_fcfa')::numeric; pm numeric := (d ->> 'prix_m2_fcfa')::numeric; dt date;
begin
  if d ?| array['vendeur','acheteur','nom_vendeur','nom_acheteur','nom','prenom','telephone','email','cni','adresse','adresse_precise','contact'] then
    raise exception 'Observation : donnée personnelle interdite (nom, contact, adresse précise)' using errcode = '23514';
  end if;
  if surf < 1 or surf > 1000000000 or pm < 1 or pm > 100000000 then
    raise exception 'Observation : surface ou prix hors bornes plausibles' using errcode = '23514';
  end if;
  if abs(pm * surf - tot) > greatest(1, 0.005 * tot) then
    raise exception 'Observation : prix au m² incohérent avec prix total ÷ surface (tolérance 0,5 %%)' using errcode = '23514';
  end if;
  dt := (d ->> 'date_observation')::date;
  if dt > current_date or dt < date '1990-01-01' then
    raise exception 'Observation : date dans le futur ou antérieure à 1990' using errcode = '23514';
  end if;
end $$;

create or replace function public.pi_omf_garde() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  me text := public.observatoire_identite();
  o text; n text; k text; d jsonb;
  serveur text[] := array['saisi_par','saisi_le','verifie_par','verifie_le','rejete_par','rejete_le'];
  libres text[] := array['statut_verification','verifie_par','verifie_le','motif_rejet','rejete_par','rejete_le'];
begin
  if TG_OP = 'DELETE' then
    if coalesce(old.data ->> 'statut_verification', '') <> 'a_verifier' then
      raise exception 'Observation vérifiée ou rejetée : suppression interdite' using errcode = '23514';
    end if;
    return old;
  end if;
  n := coalesce(new.data ->> 'statut_verification', '');
  if TG_OP = 'INSERT' then
    if me is null then raise exception 'Identité du jeton requise (sub ou email)' using errcode = '42501'; end if;
    if n <> 'a_verifier' then
      raise exception 'Une observation se saisit « à vérifier » : seul un validateur différent du saisisseur la vérifie' using errcode = '23514';
    end if;
    perform public.pi_omf_valider(new.data);
    new.data := (new.data - serveur - 'motif_rejet') || jsonb_build_object('saisi_par', me, 'saisi_le', to_char(now(), 'YYYY-MM-DD'));
    return new;
  end if;
  o := coalesce(old.data ->> 'statut_verification', '');
  d := new.data;
  foreach k in array serveur loop
    if old.data ? k then d := d || jsonb_build_object(k, old.data -> k); else d := d - k; end if;
  end loop;
  new.data := d;
  if o in ('verifie', 'rejete') then
    if o = 'rejete' or n <> 'rejete' then
      if new.data is distinct from old.data then raise exception 'Observation % figée : aucune modification', o using errcode = '23514'; end if;
      return new;
    end if;
    -- contestation d'une observation vérifiée : passage à « rejeté » motivé, valeurs inchangées
    if not public.observatoire_valideur() then raise exception 'Rejet réservé aux rôles validateurs' using errcode = '42501'; end if;
    if length(trim(coalesce(new.data ->> 'motif_rejet', ''))) = 0 then raise exception 'Motif de rejet obligatoire' using errcode = '23514'; end if;
    if (new.data - libres) is distinct from (old.data - libres) then raise exception 'Observation figée : seul le statut change' using errcode = '23514'; end if;
    new.data := new.data || jsonb_build_object('rejete_par', me, 'rejete_le', to_char(now(), 'YYYY-MM-DD'));
    return new;
  end if;
  -- ancienne valeur : « à vérifier »
  perform public.pi_omf_valider(new.data);
  if n = 'a_verifier' then return new; end if;
  if not public.observatoire_valideur() then raise exception 'Vérification et rejet réservés aux rôles validateurs' using errcode = '42501'; end if;
  if (new.data - libres) is distinct from (old.data - libres) then raise exception 'Le validateur ne modifie pas les valeurs : il vérifie ou rejette' using errcode = '23514'; end if;
  if n = 'verifie' then
    if me is null or me = old.data ->> 'saisi_par' then raise exception 'Le validateur doit être différent du saisisseur' using errcode = '42501'; end if;
    if length(trim(coalesce(new.data ->> 'justificatif', ''))) = 0 or length(trim(coalesce(new.data ->> 'source', ''))) = 0 then
      raise exception 'Vérification refusée : justificatif et source obligatoires' using errcode = '23514';
    end if;
    new.data := new.data || jsonb_build_object('verifie_par', me, 'verifie_le', to_char(now(), 'YYYY-MM-DD'));
  elsif n = 'rejete' then
    if length(trim(coalesce(new.data ->> 'motif_rejet', ''))) = 0 then raise exception 'Motif de rejet obligatoire' using errcode = '23514'; end if;
    new.data := new.data || jsonb_build_object('rejete_par', coalesce(me, ''), 'rejete_le', to_char(now(), 'YYYY-MM-DD'));
  else
    raise exception 'Statut de vérification invalide : %', n using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists pi_omf_garde on public.pi_observations_marche_foncier;
create trigger pi_omf_garde before insert or update or delete on public.pi_observations_marche_foncier
  for each row execute function public.pi_omf_garde();

-- ── #3 : évaluations (instantanés complets, auteur posé par le serveur) ───
create or replace function public.pi_ef_garde() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare me text := public.observatoire_identite(); d jsonb := new.data; m text := coalesce(d ->> 'methode', '');
begin
  if me is null then raise exception 'Identité du jeton requise (sub ou email)' using errcode = '42501'; end if;
  if length(trim(coalesce(d ->> 'parcelle_id', ''))) = 0 or length(trim(coalesce(d ->> 'version_moteur', ''))) = 0 then
    raise exception 'Évaluation : parcelle et version du moteur obligatoires' using errcode = '23514';
  end if;
  if m not in ('comparables_transactions_verifiees', 'reference_administrative', 'expertise_externe', 'donnees_insuffisantes') then
    raise exception 'Évaluation : méthode inconnue' using errcode = '23514';
  end if;
  if coalesce(d ->> 'surface_m2', '') = '' or (d ->> 'surface_m2')::numeric <= 0 then
    raise exception 'Évaluation : surface positive obligatoire' using errcode = '23514';
  end if;
  if coalesce(d ->> 'date_evaluation', '') !~ '^\d{4}-\d{2}-\d{2}$' or (d ->> 'date_evaluation')::date > current_date then
    raise exception 'Évaluation : date invalide ou dans le futur' using errcode = '23514';
  end if;
  if jsonb_typeof(d -> 'resultat') is distinct from 'object' then
    raise exception 'Évaluation : résultat (objet) obligatoire' using errcode = '23514';
  end if;
  if m = 'comparables_transactions_verifiees' and (jsonb_typeof(d -> 'comparables') is distinct from 'array' or jsonb_array_length(d -> 'comparables') < 1) then
    raise exception 'Évaluation par comparables : liste des observations utilisées obligatoire' using errcode = '23514';
  end if;
  if m = 'reference_administrative' and length(trim(coalesce(d ->> 'reference_id', ''))) = 0 then
    raise exception 'Évaluation par référence administrative : identifiant du barème obligatoire' using errcode = '23514';
  end if;
  new.data := (d - 'auteur') || jsonb_build_object('auteur', me);
  return new;
end $$;
drop trigger if exists pi_ef_garde on public.pi_evaluations_foncieres;
create trigger pi_ef_garde before insert on public.pi_evaluations_foncieres
  for each row execute function public.pi_ef_garde();

-- ── #2 : droits par rôle (remplace « tout porteur d'un app_role ») ────────
do $$
declare t text;
begin
  foreach t in array array['pi_referentiel_valeurs_foncieres', 'pi_observations_marche_foncier'] loop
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
  -- Les anciennes politiques nommées autrement
  drop policy if exists pi_rvf_staff on public.pi_referentiel_valeurs_foncieres;
  drop policy if exists pi_omf_staff on public.pi_observations_marche_foncier;
  drop policy if exists pi_ef_staff_select on public.pi_evaluations_foncieres;
  drop policy if exists pi_ef_staff_insert on public.pi_evaluations_foncieres;
  drop policy if exists pi_evaluations_foncieres_lecture on public.pi_evaluations_foncieres;
  drop policy if exists pi_evaluations_foncieres_ecriture on public.pi_evaluations_foncieres;
  create policy pi_evaluations_foncieres_lecture on public.pi_evaluations_foncieres for select to authenticated using (public.foncier_acces('lecture'));
  create policy pi_evaluations_foncieres_ecriture on public.pi_evaluations_foncieres for insert to authenticated with check (public.foncier_acces('ecriture'));
end$$;

commit;

-- Contrôle : 0 ligne attendue (anciennes politiques « tout app_role » encore présentes sur les 3 tables ONVF).
select tablename, policyname from pg_policies
 where schemaname = 'public' and tablename in ('pi_referentiel_valeurs_foncieres', 'pi_observations_marche_foncier', 'pi_evaluations_foncieres')
   and policyname in ('pi_rvf_staff', 'pi_omf_staff', 'pi_ef_staff_select', 'pi_ef_staff_insert');

-- ── RETOUR ARRIÈRE ─────────────────────────────────────────────────────────
--  drop trigger pi_rvf_garde on public.pi_referentiel_valeurs_foncieres; drop trigger pi_omf_garde on public.pi_observations_marche_foncier; drop trigger pi_ef_garde on public.pi_evaluations_foncieres;
--  drop function public.pi_rvf_garde(), public.pi_omf_garde(), public.pi_omf_valider(jsonb), public.pi_ef_garde(), public.observatoire_valideur(), public.observatoire_identite();
--  alter table public.foncier_acces_roles drop column validation;
--  Par table : retirer les politiques *_lecture / _ecriture / _maj / _suppr puis recréer pi_rvf_staff, pi_omf_staff, pi_ef_staff_select / insert (voir observatoire_valeurs_foncieres.sql).
