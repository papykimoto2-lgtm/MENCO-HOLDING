-- ═══════════════════════════════════════════════════════════════════════════
-- Comptes de TEST pour la recette de fermeture de pull_incremental (docs/RECETTE_FERMETURE_PULL_INCREMENTAL.md, § 2).
-- À EXÉCUTER UNIQUEMENT SUR LA COPIE (branche Supabase / projet de test). JAMAIS SUR LA PRODUCTION.
--
-- Crée deux comptes, préfixés « recette- » pour être retrouvés et supprimés :
--   · un compte du PERSONNEL (table pi_users, connexion par la fonction staff-login), rôle « commercial » (non administrateur) ;
--   · un compte PORTAIL souscripteur (table pi_clients, connexion par la fonction portal-login, kind = souscripteur).
-- Les secrets ne sont PAS dans ce fichier : renseigner les trois valeurs ci-dessous AVANT d'exécuter, ne jamais les commiter ni les coller
-- dans une conversation. Le script refuse de s'exécuter tant qu'elles ne sont pas renseignées.
--
-- Hachage (même schéma que les fonctions) : sha256(secret || sel) en hexadécimal. staff-login migre le hash en PBKDF2 à la 1re connexion réussie.
-- Retour : supabase/recette_comptes_test_nettoyage.sql.
-- ═══════════════════════════════════════════════════════════════════════════
do $recette$
declare
  v_copie text := 'NON';   -- ← remplacer par 'OUI' : je confirme que ce projet est la COPIE de recette, pas la production
  v_mdp   text := '';      -- ← mot de passe du compte du personnel (12 caractères au moins)
  v_code  text := '';      -- ← code d'accès du compte portail (8 caractères au moins)
  s_user  text := 'recette' || substr(md5(random()::text), 1, 12);
  s_cli   text := 'recette' || substr(md5(random()::text), 1, 12);
begin
  if v_copie <> 'OUI' then
    raise exception 'Refusé : confirmer que ce projet est la COPIE de recette (v_copie = ''OUI''). Ne jamais exécuter ce script sur la production.';
  end if;
  if length(v_mdp) < 12 or length(v_code) < 8 then
    raise exception 'Refusé : renseigner v_mdp (12 caractères au moins) et v_code (8 caractères au moins).';
  end if;
  if exists (select 1 from public.pi_users where id like 'recette-%') or exists (select 1 from public.pi_clients where id like 'recette-%') then
    raise exception 'Comptes de recette déjà présents : exécuter d''abord supabase/recette_comptes_test_nettoyage.sql.';
  end if;

  -- Personnel : staff-login accepte statut « actif » (ou vide) et un hash sha256(mot de passe || sel)
  insert into public.pi_users (id, login, nom, role, salt, password_hash, statut, actif, must_change)
  values ('recette-user-1', 'recette.personnel', 'Compte de test recette (personnel)', 'commercial', s_user,
          encode(sha256(convert_to(v_mdp || s_user, 'UTF8')), 'hex'), 'actif', true, false);

  -- Portail souscripteur : portal-login lit data (dossier / tel / email) et vérifie code_acces_hash = sha256(code || code_acces_salt)
  insert into public.pi_clients (id, dossier, statut, data)
  values ('recette-client-1', 'RECETTE-0001', 'actif',
          jsonb_build_object('id', 'recette-client-1', 'dossier', 'RECETTE-0001', 'nom', 'Compte de test recette (souscripteur)',
                             'email', 'recette.souscripteur@example.invalid', 'statut', 'actif',
                             'code_acces_salt', s_cli, 'code_acces_hash', encode(sha256(convert_to(v_code || s_cli, 'UTF8')), 'hex')));
  raise notice 'Comptes créés. Personnel : login « recette.personnel » (rôle commercial). Portail : kind « souscripteur », identifiant « RECETTE-0001 ».';
end
$recette$;

-- Vérification (sans afficher les secrets)
select 'personnel' compte, id, login ident, role, statut, (password_hash is not null and salt is not null) hash_pose from public.pi_users where id like 'recette-%'
union all
select 'portail', id, dossier, null, statut, (data ? 'code_acces_hash') from public.pi_clients where id like 'recette-%';

-- Utilisation : recette § 2 (staff-login avec login + mot de passe ; portal-login avec kind, ident = RECETTE-0001, code).
-- Les connexions de test s'inscrivent dans pi_logs_connexion de la copie (sans conséquence).
