-- ═══════════════════════════════════════════════════════════════════════════
-- Foncier — valeurs vénales par zone (barème publié chaque année par l'État).   NON APPLIQUÉ
-- Sert à estimer la valeur de marché d'une parcelle et sa plus-value latente. INFORMATION UNIQUEMENT : aucune écriture comptable
-- (un terrain reste au coût historique au bilan SYSCOHADA ; une baisse de valeur relève d'une dépréciation, à valider avec l'expert-comptable).
-- Format ERP : id / data jsonb / updated_at / scope_id. Aucun accès anon. Idempotent. À exécuter après foncier_connect.sql.
-- data : commune, zone (quartier, secteur ou zone du barème), annee, valeur_m2 (FCFA/m², > 0), source (texte, arrêté…), reference (n° ou lien).
-- Clé unique : commune + zone + année (une valeur par zone et par an).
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
  and coalesce(data ->> 'valeur_m2', '') ~ '^\d+(\.\d+)?$' and (data ->> 'valeur_m2')::numeric > 0);

create unique index if not exists pi_vv_cle_unique on public.pi_valeurs_venales_fonciers
  ((lower(trim(data ->> 'commune'))), (lower(trim(data ->> 'zone'))), (data ->> 'annee'));
create index if not exists pi_vv_commune on public.pi_valeurs_venales_fonciers ((lower(trim(data ->> 'commune'))), (data ->> 'annee'));

do $$ begin
  begin alter publication supabase_realtime add table public.pi_valeurs_venales_fonciers; exception when duplicate_object then null; end;
end$$;

select c.relname, c.relrowsecurity as rls_active,
       (select count(*) from information_schema.role_table_grants g where g.table_name = c.relname and g.grantee = 'anon') as anon_grants
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'pi_valeurs_venales_fonciers';

-- ── RECETTE ────────────────────────────────────────────────────────────────
--  1. valeur_m2 ≤ 0, année hors 1900-2099, commune ou zone vide → refus (23514).
--  2. Même commune + zone + année (casse et espaces ignorés) → refus (23505) ; une autre année est acceptée.
-- ── RETOUR ARRIÈRE : drop table public.pi_valeurs_venales_fonciers;
