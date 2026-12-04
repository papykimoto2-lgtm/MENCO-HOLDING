-- ═════════════════════════════════════════════════════════════════
-- RECETTE DU CLOISONNEMENT PAR DIVISION — pi_ecritures (script PRÉPARÉ, À JOUER SUR UNE COPIE)
--
-- ⛔ Jamais sur la production. Jouer sur une BRANCHE Supabase (ou une copie restaurée) de LA base testée,
--    une base à la fois (MENCO HOLDING, puis Zahara Multi service). Ne jamais mélanger les deux.
-- Prérequis sur la copie : supabase/rls_05_division.sql déjà exécuté (il ne fait que créer les fonctions ; l'activation y est commentée).
--
-- Fonctionnement : un seul bloc ; il applique le cloisonnement dans sa propre transaction, exécute les contrôles sous les rôles
-- authenticated / anon avec des jetons simulés, puis lève TOUJOURS une exception finale « RECETTE_CLOISONNEMENT » qui ANNULE tout
-- (politiques, pièces de test). Le résultat se lit dans le message d'erreur : une ligne par contrôle, OK ou KO.
-- Les deux divisions testées sont choisies automatiquement : les deux qui portent le plus de pièces.
-- ═════════════════════════════════════════════════════════════════
do $recette$
declare
  res text := ''; da text; db text; n_tot int; n_da int; n_db int; n_sans int; n int; p record; ko int := 0;
  nom_da text; nom_db text; id_db_piece text; id_da_piece text;
  iso text := to_char((now() at time zone 'utc'), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  jt_central text := '{"app_role":"comptable"}';
  jt_da text; jt_db text;
  ligne text;
begin
  if to_regnamespace('rls_division') is null then raise exception 'Exécuter d''abord supabase/rls_05_division.sql sur cette copie'; end if;

  -- Divisions testées : les deux plus fournies en pièces
  select d.id, d.data->>'nom' into da, nom_da from public.pi_divisions d order by (select count(*) from public.pi_ecritures e where e.data->>'division' = d.id) desc, d.id limit 1;
  select d.id, d.data->>'nom' into db, nom_db from public.pi_divisions d where d.id <> da order by (select count(*) from public.pi_ecritures e where e.data->>'division' = d.id) desc, d.id limit 1;
  if da is null or db is null then raise exception 'Recette impossible : il faut au moins 2 divisions'; end if;
  select count(*) into n_tot from public.pi_ecritures;
  select count(*) into n_da from public.pi_ecritures where data->>'division' = da;
  select count(*) into n_db from public.pi_ecritures where data->>'division' = db;
  select count(*) into n_sans from public.pi_ecritures where coalesce(data->>'division','') = '';
  if n_da = 0 or n_db = 0 then raise exception 'Recette impossible : une des deux divisions n''a aucune pièce'; end if;
  jt_da := jsonb_build_object('app_role','vendeur','division',da)::text;
  jt_db := jsonb_build_object('app_role','vendeur','division',db)::text;
  select data->>'id' into id_db_piece from public.pi_ecritures where data->>'division' = db and data->>'valide_le' is null order by id limit 1;
  select data->>'id' into id_da_piece from public.pi_ecritures where data->>'division' = da and data->>'valide_le' is null order by id limit 1;

  res := res || format('INFO  divisions testées : A=%s (%s pièces) · B=%s (%s pièces) · total=%s · sans division=%s', nom_da, n_da, nom_db, n_db, n_tot, n_sans) || E'\n';
  res := res || 'INFO  politiques AVANT : ' || (select coalesce(string_agg(policyname || '[' || cmd || ',' || array_to_string(roles, '/') || ',' || coalesce(left(qual,25),'-') || ']', ' ; ' order by policyname), '(aucune)') from pg_policies where schemaname='public' and tablename='pi_ecritures') || E'\n';

  -- Aides (disparaissent avec la transaction)
  create or replace function pg_temp.compter(p_claims text, p_role text, p_where text default 'true') returns int language plpgsql as $f$
  declare n int;
  begin
    perform set_config('request.jwt.claims', p_claims, true);
    execute format('set local role %I', p_role);
    execute 'select count(*) from public.pi_ecritures where ' || p_where into n;
    reset role; return n;
  exception when others then reset role; raise;
  end $f$;
  create or replace function pg_temp.ecrire(p_claims text, p_role text, p_sql text) returns text language plpgsql as $f$
  declare n int;
  begin
    perform set_config('request.jwt.claims', p_claims, true);
    execute format('set local role %I', p_role);
    execute p_sql; get diagnostics n = row_count;
    reset role; return 'ok:' || n;
  exception when others then reset role; return 'refus:' || sqlstate;
  end $f$;

  -- 1. Retrait des politiques ouvertes (ce que fera la fermeture rls_03) puis activation du cloisonnement
  for p in select policyname from pg_policies where schemaname='public' and tablename='pi_ecritures'
            and policyname <> 'personnel_tout' and coalesce(qual,'true') = 'true' and (roles && array['anon','authenticated']::name[]) loop
    execute format('drop policy %I on public.pi_ecritures', p.policyname);
    res := res || 'INFO  politique ouverte retirée pour la recette : ' || p.policyname || E'\n';
  end loop;
  res := res || 'INFO  ' || rls_division.activer('pi_ecritures') || E'\n';

  -- 2. Lectures
  n := pg_temp.compter(jt_central, 'authenticated');                      res := res || format('%s  central (comptable) voit tout : attendu %s, obtenu %s', case when n = n_tot then 'OK  ' else 'KO  ' end, n_tot, n) || E'\n'; if n <> n_tot then ko := ko + 1; end if;
  n := pg_temp.compter(jt_da, 'authenticated');                           res := res || format('%s  division A voit les siennes : attendu %s, obtenu %s', case when n = n_da then 'OK  ' else 'KO  ' end, n_da, n) || E'\n'; if n <> n_da then ko := ko + 1; end if;
  n := pg_temp.compter(jt_da, 'authenticated', format('data->>''division'' = %L', db)); res := res || format('%s  division A ne voit AUCUNE pièce de B : attendu 0, obtenu %s', case when n = 0 then 'OK  ' else 'KO  ' end, n) || E'\n'; if n <> 0 then ko := ko + 1; end if;
  n := pg_temp.compter(jt_db, 'authenticated');                           res := res || format('%s  division B voit les siennes : attendu %s, obtenu %s', case when n = n_db then 'OK  ' else 'KO  ' end, n_db, n) || E'\n'; if n <> n_db then ko := ko + 1; end if;
  n := pg_temp.compter(jt_db, 'authenticated', format('data->>''division'' = %L', da)); res := res || format('%s  division B ne voit AUCUNE pièce de A : attendu 0, obtenu %s', case when n = 0 then 'OK  ' else 'KO  ' end, n) || E'\n'; if n <> 0 then ko := ko + 1; end if;
  n := pg_temp.compter('{"app_role":"vendeur"}', 'authenticated');       res := res || format('%s  utilisateur sans division : attendu 0, obtenu %s', case when n = 0 then 'OK  ' else 'KO  ' end, n) || E'\n'; if n <> 0 then ko := ko + 1; end if;
  n := pg_temp.compter('{"app_role":"vendeur","division":""}', 'authenticated'); res := res || format('%s  utilisateur division vide : attendu 0, obtenu %s', case when n = 0 then 'OK  ' else 'KO  ' end, n) || E'\n'; if n <> 0 then ko := ko + 1; end if;
  n := pg_temp.compter('{"kind":"client"}', 'authenticated');            res := res || format('%s  jeton portail (sans app_role) : attendu 0, obtenu %s', case when n = 0 then 'OK  ' else 'KO  ' end, n) || E'\n'; if n <> 0 then ko := ko + 1; end if;
  n := pg_temp.compter('{}', 'anon');                                    res := res || format('%s  clé anonyme : attendu 0, obtenu %s', case when n = 0 then 'OK  ' else 'KO  ' end, n) || E'\n'; if n <> 0 then ko := ko + 1; end if;

  -- 3. Écritures (la mise à jour porte un _modifie récent : seul le RLS peut la refuser, pas le garde trg_lww)
  ligne := pg_temp.ecrire(jt_da, 'authenticated', format($q$insert into public.pi_ecritures(id,data) values ('__recette_b', jsonb_build_object('id','__recette_b','date',current_date,'division',%L,'lignes',jsonb_build_array(jsonb_build_object('compte','601','sens','D','montant',10),jsonb_build_object('compte','521','sens','C','montant',10))))$q$, db));
  res := res || format('%s  A ne peut PAS créer une pièce de B : %s', case when ligne like 'refus:%' then 'OK  ' else 'KO  ' end, ligne) || E'\n'; if ligne not like 'refus:%' then ko := ko + 1; end if;
  ligne := pg_temp.ecrire(jt_da, 'authenticated', $q$insert into public.pi_ecritures(id,data) values ('__recette_sd', jsonb_build_object('id','__recette_sd','date',current_date,'lignes',jsonb_build_array(jsonb_build_object('compte','601','sens','D','montant',10),jsonb_build_object('compte','521','sens','C','montant',10))))$q$);
  res := res || format('%s  A peut créer une pièce sans division (arbitrée ensuite) : %s', case when ligne = 'ok:1' then 'OK  ' else 'KO  ' end, ligne) || E'\n'; if ligne <> 'ok:1' then ko := ko + 1; end if;
  ligne := pg_temp.ecrire(jt_da, 'authenticated', format($q$update public.pi_ecritures set data = data || jsonb_build_object('_modifie',%L,'libelle','RECETTE') where data->>'id' = %L$q$, iso, id_db_piece));
  res := res || format('%s  A ne peut PAS modifier une pièce de B : %s', case when ligne in ('ok:0') or ligne like 'refus:%' then 'OK  ' else 'KO  ' end, ligne) || E'\n'; if not (ligne in ('ok:0') or ligne like 'refus:%') then ko := ko + 1; end if;
  ligne := pg_temp.ecrire(jt_da, 'authenticated', format($q$delete from public.pi_ecritures where data->>'id' = %L$q$, id_db_piece));
  res := res || format('%s  A ne peut PAS supprimer une pièce de B : %s', case when ligne in ('ok:0') or ligne like 'refus:%' then 'OK  ' else 'KO  ' end, ligne) || E'\n'; if not (ligne in ('ok:0') or ligne like 'refus:%') then ko := ko + 1; end if;
  ligne := pg_temp.ecrire(jt_da, 'authenticated', format($q$update public.pi_ecritures set data = data || jsonb_build_object('_modifie',%L,'division',%L) where data->>'id' = %L$q$, iso, db, id_da_piece));
  res := res || format('%s  A ne peut PAS transférer sa pièce vers B : %s', case when ligne like 'refus:%' or ligne = 'ok:0' then 'OK  ' else 'KO  ' end, ligne) || E'\n'; if not (ligne like 'refus:%' or ligne = 'ok:0') then ko := ko + 1; end if;
  ligne := pg_temp.ecrire(jt_da, 'authenticated', format($q$update public.pi_ecritures set data = data || jsonb_build_object('_modifie',%L,'libelle','RECETTE') where data->>'id' = %L$q$, iso, id_da_piece));
  res := res || format('%s  A peut modifier sa propre pièce : %s', case when ligne = 'ok:1' then 'OK  ' else 'KO  ' end, ligne) || E'\n'; if ligne <> 'ok:1' then ko := ko + 1; end if;
  ligne := pg_temp.ecrire(jt_central, 'authenticated', format($q$insert into public.pi_ecritures(id,data) values ('__recette_c', jsonb_build_object('id','__recette_c','date',current_date,'division',%L,'lignes',jsonb_build_array(jsonb_build_object('compte','601','sens','D','montant',10),jsonb_build_object('compte','521','sens','C','montant',10))))$q$, db));
  res := res || format('%s  central peut créer dans n''importe quelle division : %s', case when ligne = 'ok:1' then 'OK  ' else 'KO  ' end, ligne) || E'\n'; if ligne <> 'ok:1' then ko := ko + 1; end if;
  ligne := pg_temp.ecrire('{}', 'anon', $q$insert into public.pi_ecritures(id,data) values ('__recette_anon', '{"date":"2026-01-01"}')$q$);
  res := res || format('%s  clé anonyme ne peut PAS écrire : %s', case when ligne like 'refus:%' then 'OK  ' else 'KO  ' end, ligne) || E'\n'; if ligne not like 'refus:%' then ko := ko + 1; end if;

  -- 4. Politiques restantes : seule personnel_division doit exister, aucune condition « vraie »
  select count(*) into n from pg_policies where schemaname='public' and tablename='pi_ecritures' and (policyname <> 'personnel_division' or coalesce(qual,'true') = 'true');
  res := res || format('%s  politiques résiduelles sur pi_ecritures (hors personnel_division ou à condition vraie) : attendu 0, obtenu %s', case when n = 0 then 'OK  ' else 'KO  ' end, n) || E'\n'; if n <> 0 then ko := ko + 1; end if;

  raise exception E'RECETTE_CLOISONNEMENT — % contrôle(s) en échec — TOUT EST ANNULÉ (aucune modification conservée)\n%', ko, res;
end
$recette$;
