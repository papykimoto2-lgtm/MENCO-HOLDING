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
