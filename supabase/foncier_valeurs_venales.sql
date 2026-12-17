-- ═══════════════════════════════════════════════════════════════════════════
-- Foncier — valeurs vénales par zone (barème publié chaque année par l'État).   NON APPLIQUÉ
-- Sert à estimer la valeur de marché d'une parcelle et sa plus-value latente. INFORMATION UNIQUEMENT : aucune écriture comptable
-- (un terrain reste au coût historique au bilan SYSCOHADA ; une baisse de valeur relève d'une dépréciation, à valider avec l'expert-comptable).
-- Format ERP : id / data jsonb / updated_at / scope_id. Aucun accès anon. Idempotent. À exécuter après foncier_connect.sql.
-- data : commune, zone (quartier, secteur ou zone du barème), annee, valeur_m2 (FCFA/m², > 0), source (texte, arrêté…), reference (n° ou lien).
-- VERSIONNEMENT : un barème n'est jamais écrasé ni supprimé. data complète : version (entier ≥ 1, défaut 1), statut (en_vigueur | remplace | annule, défaut en_vigueur),
--   date_effet, motif, remplace_par, remplace_le, annule_le, motif_annulation. Clé unique : commune + zone + année + version ; une seule version « en_vigueur » par commune + zone + année.
--   Après création, seuls statut, remplace_par, remplace_le, annule_le, motif_annulation peuvent changer ; la suppression est interdite (annuler avec motif).
-- ═══════════════════════════════════════════════════════════════════════════
do $$
declare t text := 'pi_valeurs_venales_fonciers';
begin
  execute format($f$create table if not exists public.%I (
    id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now(), scope_id text)$f$, t);
  execute format('alter table public.%I enable row level security', t);
  execute format('alter table public.%I force row level security', t);
  execute format('revoke all on table public.%I from anon', t);
  execute format('revoke all on table public.%I from public', t);
  execute format('drop policy if exists %I on public.%I', t || '_staff', t);
  execute format('create policy %I on public.%I for all to authenticated using ((auth.jwt() ->> ''app_role'') is not null) with check ((auth.jwt() ->> ''app_role'') is not null)', t || '_staff', t);
  execute format('revoke all on table public.%I from authenticated', t);
  execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
  execute format('create trigger %I before update on public.%I for each row execute function public.pi_foncier_touch()', t || '_touch', t);
end$$;

alter table public.pi_valeurs_venales_fonciers drop constraint if exists pi_valeurs_venales_chk;
alter table public.pi_valeurs_venales_fonciers add constraint pi_valeurs_venales_chk check (
  length(trim(coalesce(data ->> 'commune', ''))) > 0
  and length(trim(coalesce(data ->> 'zone', ''))) > 0
  and coalesce(data ->> 'annee', '') ~ '^(19|20)\d{2}$'
  and coalesce(data ->> 'valeur_m2', '') ~ '^\d+(\.\d+)?$' and (data ->> 'valeur_m2')::numeric > 0
  and coalesce(data ->> 'statut', 'en_vigueur') in ('en_vigueur', 'remplace', 'annule')
  and coalesce(data ->> 'version', '1') ~ '^[1-9]\d*$'
  and (data ->> 'date_effet' is null or data ->> 'date_effet' ~ '^\d{4}-\d{2}-\d{2}'));

-- Cohérence côté serveur, quel que soit l'ordre d'arrivée des envois (upserts concurrents, file hors ligne) :
--  • insertion d'une version supérieure « en_vigueur » : les versions inférieures en vigueur de la même clé passent « remplace » ;
--  • annulation d'une version : la version qu'elle avait remplacée est rétablie.
create or replace function public.pi_valeurs_venales_chaine() returns trigger
language plpgsql set search_path = public as $$
begin
  if TG_OP = 'INSERT' then
    if coalesce(new.data ->> 'statut', 'en_vigueur') = 'en_vigueur' then
      update public.pi_valeurs_venales_fonciers o
         set data = o.data || jsonb_build_object('statut', 'remplace', 'remplace_par', new.id, 'remplace_le', to_char(now(), 'YYYY-MM-DD'))
       where o.id <> new.id and coalesce(o.data ->> 'statut', 'en_vigueur') = 'en_vigueur'
         and lower(trim(o.data ->> 'commune')) = lower(trim(new.data ->> 'commune')) and lower(trim(o.data ->> 'zone')) = lower(trim(new.data ->> 'zone'))
         and o.data ->> 'annee' = new.data ->> 'annee'
         and coalesce((o.data ->> 'version')::int, 1) < coalesce((new.data ->> 'version')::int, 1);
    end if;
    return new;
  end if;
  if coalesce(new.data ->> 'statut', 'en_vigueur') = 'annule' and coalesce(old.data ->> 'statut', 'en_vigueur') <> 'annule' then
    update public.pi_valeurs_venales_fonciers o
       set data = (o.data || '{"statut":"en_vigueur"}'::jsonb) - 'remplace_par' - 'remplace_le'
     where o.data ->> 'remplace_par' = new.id and o.data ->> 'statut' = 'remplace';
  end if;
  return null;
end $$;
drop trigger if exists pi_valeurs_venales_chaine_ins on public.pi_valeurs_venales_fonciers;
create trigger pi_valeurs_venales_chaine_ins before insert on public.pi_valeurs_venales_fonciers
  for each row execute function public.pi_valeurs_venales_chaine();
drop trigger if exists pi_valeurs_venales_chaine_upd on public.pi_valeurs_venales_fonciers;
create trigger pi_valeurs_venales_chaine_upd after update on public.pi_valeurs_venales_fonciers
  for each row execute function public.pi_valeurs_venales_chaine();

create or replace function public.pi_valeurs_venales_garde() returns trigger
language plpgsql set search_path = public as $$
declare k text[] := array['statut','remplace_par','remplace_le','annule_le','motif_annulation'];
begin
  if TG_OP = 'DELETE' then
    raise exception 'Barème versionné : suppression interdite, annulez la version avec un motif' using errcode = '23514';
  end if;
  if (new.data - k) is distinct from (old.data - k) then
    raise exception 'Barème versionné : valeur, acte, année et version non modifiables, créez une nouvelle version' using errcode = '23514';
  end if;
  if coalesce(new.data ->> 'statut', 'en_vigueur') = 'annule' and length(trim(coalesce(new.data ->> 'motif_annulation', ''))) = 0 then
    raise exception 'Annulation d''un barème : motif obligatoire' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists pi_valeurs_venales_garde on public.pi_valeurs_venales_fonciers;
create trigger pi_valeurs_venales_garde before update or delete on public.pi_valeurs_venales_fonciers
  for each row execute function public.pi_valeurs_venales_garde();

drop index if exists public.pi_vv_cle_unique;   -- remplacé par les deux index versionnés ci-dessous
create unique index if not exists pi_vv_cle_version on public.pi_valeurs_venales_fonciers
  ((lower(trim(data ->> 'commune'))), (lower(trim(data ->> 'zone'))), (data ->> 'annee'), (coalesce(data ->> 'version', '1')));
create unique index if not exists pi_vv_cle_en_vigueur on public.pi_valeurs_venales_fonciers
  ((lower(trim(data ->> 'commune'))), (lower(trim(data ->> 'zone'))), (data ->> 'annee')) where coalesce(data ->> 'statut', 'en_vigueur') = 'en_vigueur';
create index if not exists pi_vv_commune on public.pi_valeurs_venales_fonciers ((lower(trim(data ->> 'commune'))), (data ->> 'annee'));

do $$ begin
  begin alter publication supabase_realtime add table public.pi_valeurs_venales_fonciers; exception when duplicate_object then null; end;
end$$;

select c.relname, c.relrowsecurity as rls_active,
       (select count(*) from information_schema.role_table_grants g where g.table_name = c.relname and g.grantee = 'anon') as anon_grants
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'pi_valeurs_venales_fonciers';

-- ── RECETTE ────────────────────────────────────────────────────────────────
--  1. valeur_m2 ≤ 0, année hors 1900-2099, commune ou zone vide → refus (23514).
--  2. Deux versions « en_vigueur » pour la même commune + zone + année (casse et espaces ignorés) → refus (23505) ; une autre année ou une version remplacée est acceptée.
--  3. Modifier valeur_m2 / source / version d'une ligne existante, ou la supprimer → refus (23514) ; passer statut à remplace / annule est accepté (annule exige un motif).
-- ── RETOUR ARRIÈRE : drop table public.pi_valeurs_venales_fonciers; drop function public.pi_valeurs_venales_garde(); drop function public.pi_valeurs_venales_chaine();
