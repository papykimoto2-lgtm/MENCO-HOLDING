-- Foncier — plans rattachés aux parcelles et programmes (DXF vectoriel, PDF et images calés sur la carte du Territoire).
-- À exécuter sur CHAQUE projet Supabase utilisant le module Territoire (après foncier_territoire_l18.sql). Idempotent.
-- Format ERP : id / data jsonb / updated_at / scope_id. Aucun accès anon : plans internes, jamais publiés.
-- Plan : nom, type (dxf | pdf | image), parcelle, programme, image réduite (JPEG data URL) et coins calés, ou tracés GeoJSON WGS84.
do $$
declare t text := 'pi_plans_fonciers';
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



alter table public.pi_plans_fonciers drop constraint if exists pi_plans_fonciers_nom_chk;
alter table public.pi_plans_fonciers add constraint pi_plans_fonciers_nom_chk check (length(trim(coalesce(data ->> 'nom', ''))) > 0);
alter table public.pi_plans_fonciers drop constraint if exists pi_plans_fonciers_type_chk;
alter table public.pi_plans_fonciers add constraint pi_plans_fonciers_type_chk check (coalesce(data ->> 'type', '') in ('dxf', 'pdf', 'image'));
-- Une image n'est acceptée que raster (jamais SVG ni HTML).
alter table public.pi_plans_fonciers drop constraint if exists pi_plans_fonciers_image_chk;
alter table public.pi_plans_fonciers add constraint pi_plans_fonciers_image_chk check (coalesce(data ->> 'image', 'data:image/jpeg;base64,') ~ '^data:image/(jpeg|png|webp);base64,');
create index if not exists pi_plans_fonciers_parcelle on public.pi_plans_fonciers ((data ->> 'parcelle_id'));

-- Vérification : 1 ligne, rls_active = true, anon_grants = 0
select c.relname, c.relrowsecurity as rls_active, c.relforcerowsecurity as rls_forcee,
       (select count(*) from information_schema.role_table_grants g where g.table_name = c.relname and g.grantee = 'anon') as anon_grants
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname = 'pi_plans_fonciers';
-- RETOUR ARRIÈRE : drop table public.pi_plans_fonciers;
