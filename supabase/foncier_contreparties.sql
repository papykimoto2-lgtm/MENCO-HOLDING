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
