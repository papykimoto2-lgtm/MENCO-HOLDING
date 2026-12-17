-- ═══════════════════════════════════════════════════════════════════════════
-- Migration foncier — fichier unique (PR #402) : contreparties, valeurs vénales, apports au capital, garde serveur + RLS par rôle.
-- Généré par concaténation de : foncier_contreparties.sql, foncier_valeurs_venales.sql, foncier_apports_capital.sql, foncier_garde_serveur.sql.
-- Prérequis : foncier_connect.sql (+ complément) déjà appliqué (pi_foncier_touch, pi_parcelles, pi_ecritures). Sauvegarde Supabase avant exécution.
-- Transaction unique : en cas d'erreur, rien n'est appliqué. Idempotent : peut être rejoué.
-- Exécution : SQL Editor Supabase (rôle postgres) ou  psql -v ON_ERROR_STOP=1 -f supabase/migration_foncier_pr402.sql
-- Retour arrière : blocs « RETOUR ARRIÈRE » conservés en fin de chaque section.
-- ═══════════════════════════════════════════════════════════════════════════
begin;


-- ╔═══ SECTION 1/4 — foncier_contreparties.sql ═══╗
-- ═══════════════════════════════════════════════════════════════════════════
-- Foncier — règlements de la contrepartie en nature : table dédiée (audit L4 #9).   NON APPLIQUÉ
-- Avant : tableau data.contrep_reglements DANS la parcelle → deux postes qui enregistrent chacun un règlement
-- s'écrasent mutuellement (dernier écrit gagne). Après : une ligne par règlement, id unique, jamais écrasée.
-- Format ERP : id / data jsonb / updated_at / scope_id. Aucun accès anon. Idempotent. À exécuter après foncier_connect.sql.
-- data : parcelle_id, date, type ('viab'), montant > 0, piece (référence unique par parcelle), ecriture_id.
-- Garde serveur : Σ règlements d'une parcelle ≤ contrepartie due (data.contrep_viab de la parcelle).
-- Rattrapage : les règlements déjà stockés dans pi_parcelles.data.contrep_reglements sont copiés (le tableau d'origine est conservé).
-- ═══════════════════════════════════════════════════════════════════════════
do $$
declare t text := 'pi_contreparties_fonciers';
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

alter table public.pi_contreparties_fonciers drop constraint if exists pi_contreparties_chk;
alter table public.pi_contreparties_fonciers add constraint pi_contreparties_chk check (
  coalesce(data ->> 'parcelle_id', '') <> ''
  and data ->> 'type' = 'viab'
  and coalesce(data ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}'
  and coalesce(data ->> 'montant', '') ~ '^\d+(\.\d+)?$' and (data ->> 'montant')::numeric > 0);

create index if not exists pi_ctp_parcelle on public.pi_contreparties_fonciers ((data ->> 'parcelle_id'));
create unique index if not exists pi_ctp_piece_unique on public.pi_contreparties_fonciers ((data ->> 'parcelle_id'), (lower(trim(data ->> 'piece'))))
  where coalesce(trim(data ->> 'piece'), '') <> '';

create or replace function public.pi_contreparties_garde() returns trigger
language plpgsql set search_path = public as $$
declare du numeric; deja numeric;
begin
  select coalesce(nullif(p.data ->> 'contrep_viab', '')::numeric, 0) into du from public.pi_parcelles p where p.id = new.data ->> 'parcelle_id';
  if not found then
    raise exception 'Contrepartie refusée : parcelle % introuvable', new.data ->> 'parcelle_id' using errcode = '23514';
  end if;
  select coalesce(sum((c.data ->> 'montant')::numeric), 0) into deja from public.pi_contreparties_fonciers c
   where c.data ->> 'parcelle_id' = new.data ->> 'parcelle_id' and c.id <> new.id;
  if deja + (new.data ->> 'montant')::numeric > du + 0.5 then
    raise exception 'Contrepartie refusée : règlements % supérieurs à la contrepartie due %', deja + (new.data ->> 'montant')::numeric, du using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists pi_contreparties_garde on public.pi_contreparties_fonciers;
create trigger pi_contreparties_garde before insert or update on public.pi_contreparties_fonciers
  for each row execute function public.pi_contreparties_garde();

-- Rattrapage depuis les parcelles (idempotent ; un règlement non conforme est ignoré, pas bloquant).
insert into public.pi_contreparties_fonciers (id, data)
select r ->> 'id',
       jsonb_build_object('parcelle_id', p.id, 'date', r ->> 'date', 'type', 'viab', 'montant', (r ->> 'montant')::numeric,
                          'piece', r ->> 'piece', 'ecriture_id', 'ecr_contrep_' || (r ->> 'id'), 'source', 'migration_l4')
  from public.pi_parcelles p, jsonb_array_elements(case when jsonb_typeof(p.data -> 'contrep_reglements') = 'array' then p.data -> 'contrep_reglements' else '[]'::jsonb end) r
 where coalesce(r ->> 'id', '') <> '' and coalesce(r ->> 'montant', '') ~ '^\d+(\.\d+)?$' and coalesce(r ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}'
on conflict do nothing;

do $$ begin
  begin alter publication supabase_realtime add table public.pi_contreparties_fonciers; exception when duplicate_object then null; end;
end$$;

-- Vérification : rls_active = true, anon_grants = 0 ; puis règlements non migrés : 0 attendu.
select c.relname, c.relrowsecurity as rls_active,
       (select count(*) from information_schema.role_table_grants g where g.table_name = c.relname and g.grantee = 'anon') as anon_grants
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'pi_contreparties_fonciers';
select p.id as parcelle, r ->> 'id' as reglement from public.pi_parcelles p,
  jsonb_array_elements(case when jsonb_typeof(p.data -> 'contrep_reglements') = 'array' then p.data -> 'contrep_reglements' else '[]'::jsonb end) r
 where not exists (select 1 from public.pi_contreparties_fonciers c where c.id = r ->> 'id');

-- ── RECETTE ────────────────────────────────────────────────────────────────
--  1. Règlement montant ≤ 0 ou date invalide → refus (23514). Parcelle inconnue → refus.
--  2. Σ règlements > contrepartie due de la parcelle → refus (23514).
--  3. Deux règlements de même pièce sur la même parcelle → refus (23505).
-- ── RETOUR ARRIÈRE : drop table public.pi_contreparties_fonciers; drop function public.pi_contreparties_garde();
--  (le tableau data.contrep_reglements des parcelles n'est pas modifié)

-- ╔═══ SECTION 2/4 — foncier_valeurs_venales.sql ═══╗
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

-- ╔═══ SECTION 3/4 — foncier_apports_capital.sql ═══╗
-- ═══════════════════════════════════════════════════════════════════════════
-- Foncier — apports de terrains au capital d'une société.   NON APPLIQUÉ
-- Une ligne par apport : parcelle, date, bénéficiaire (division du groupe ou société tierce), valeur d'apport, capital nominal (prime = écart),
-- référence du rapport du commissaire aux apports (obligatoire), écritures liées. Les écritures sont contrôlées par chk_ecriture_foncier (foncier_garde_serveur.sql).
-- Format ERP : id / data jsonb / updated_at / scope_id. Aucun accès anon. Idempotent. À exécuter après foncier_connect.sql.
-- Règles : valeur_apport > 0 ; 0 < capital_nominal ≤ valeur_apport ; rapport_ref non vide ; un seul apport actif (statut ≠ annule) par parcelle ; parcelle existante.
-- ═══════════════════════════════════════════════════════════════════════════
do $$
declare t text := 'pi_apports_capital_fonciers';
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

alter table public.pi_apports_capital_fonciers drop constraint if exists pi_apports_capital_chk;
alter table public.pi_apports_capital_fonciers add constraint pi_apports_capital_chk check (
  coalesce(data ->> 'parcelle_id', '') <> ''
  and coalesce(data ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}'
  and data ->> 'statut' in ('comptabilise', 'annule')
  and coalesce(data ->> 'valeur_apport', '') ~ '^\d+(\.\d+)?$' and (data ->> 'valeur_apport')::numeric > 0
  and coalesce(data ->> 'capital_nominal', '') ~ '^\d+(\.\d+)?$' and (data ->> 'capital_nominal')::numeric > 0
  and (data ->> 'capital_nominal')::numeric <= (data ->> 'valeur_apport')::numeric
  and length(trim(coalesce(data ->> 'rapport_ref', ''))) > 0
  and (coalesce(data ->> 'beneficiaire_division', '') <> '' or length(trim(coalesce(data ->> 'beneficiaire_nom', ''))) > 0));

create unique index if not exists pi_apport_parcelle_actif on public.pi_apports_capital_fonciers ((data ->> 'parcelle_id')) where data ->> 'statut' <> 'annule';

create or replace function public.pi_apports_capital_garde() returns trigger
language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.pi_parcelles p where p.id = new.data ->> 'parcelle_id') then
    raise exception 'Apport refusé : parcelle % introuvable', new.data ->> 'parcelle_id' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists pi_apports_capital_garde on public.pi_apports_capital_fonciers;
create trigger pi_apports_capital_garde before insert or update on public.pi_apports_capital_fonciers
  for each row execute function public.pi_apports_capital_garde();

do $$ begin
  begin alter publication supabase_realtime add table public.pi_apports_capital_fonciers; exception when duplicate_object then null; end;
end$$;

select c.relname, c.relrowsecurity as rls_active,
       (select count(*) from information_schema.role_table_grants g where g.table_name = c.relname and g.grantee = 'anon') as anon_grants
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'pi_apports_capital_fonciers';

-- ── RECETTE ────────────────────────────────────────────────────────────────
--  1. capital > valeur d'apport, valeur ≤ 0, rapport vide, bénéficiaire absent, statut inconnu, parcelle inconnue → refus (23514).
--  2. Deuxième apport actif sur la même parcelle → refus (23505) ; après annulation du premier, un nouvel apport est accepté.
-- ── RETOUR ARRIÈRE : drop table public.pi_apports_capital_fonciers; drop function public.pi_apports_capital_garde();

-- ╔═══ SECTION 4/4 — foncier_garde_serveur.sql ═══╗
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

-- Contrôle final
select relname, relrowsecurity as rls_active from pg_class where relnamespace = 'public'::regnamespace and relname in ('pi_contreparties_fonciers','pi_valeurs_venales_fonciers','pi_apports_capital_fonciers') order by 1;
commit;
