-- Suppression des comptes de TEST créés par supabase/recette_comptes_test.sql (copie de recette uniquement).
-- Ne touche que les identifiants préfixés « recette- ». Les traces de connexion (pi_logs_connexion) restent : sans conséquence sur une copie.
delete from public.pi_users   where id like 'recette-%' and login = 'recette.personnel';
delete from public.pi_clients where id like 'recette-%' and dossier = 'RECETTE-0001';
select (select count(*) from public.pi_users where id like 'recette-%') personnel_restants, (select count(*) from public.pi_clients where id like 'recette-%') portail_restants;
