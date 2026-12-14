-- Sécurité : S4 (audit_ecriture non exécutable par anon/authenticated) et S6 (search_path figé).
-- S3 (vues SECURITY DEFINER) est volontairement exclu : à traiter avec la fermeture RLS (S1),
-- car le portail anon lit ces vues alors que les tables de base seront fermées.
-- Idempotent. Aucune donnée modifiée.

-- S4 : fonction de trigger, jamais appelée en RPC.
revoke execute on function public.audit_ecriture() from public, anon, authenticated;

-- S6 : fige le search_path des fonctions des schémas applicatifs (hors extensions).
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig, n.nspname as sch
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where p.prokind = 'f'
       and (n.nspname in ('rls_fermeture','portail_rls','attestation_garde')
            or (n.nspname = 'public' and p.proname = '_client_lots'))
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = %I, public, pg_temp', r.sig, r.sch);
  end loop;
end $$;
