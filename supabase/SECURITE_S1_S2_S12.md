# Sécurité des accès : plan S1, S2, S11, S12

Statut : **préparé, rien appliqué en production** (sauf S4/S6, déjà appliqués). Mesures du 14/12/2026.

## Constats vérifiés

| # | Constat | Mesure |
|---|---|---|
| S1 | 161 tables avec `*_open_rollback` (cmd ALL, anon + authenticated) | Les 161 ont aussi `personnel_tout` (178 au total) : fermer ne prive pas le personnel. |
| S2 | `pi_users` lisible par la clé publique : `password_hash`, `salt` exposés. | Cassable hors ligne. 10 comptes encore en SHA-256+sel simple. |
| S11 | `app_role()` lisait `jwt.role` (= `authenticated`) | `app_is_compta()` faux pour tout le personnel. Seule fonction touchée : `guard_caisse_session` (régularisation d'écart de caisse, refusée à tous). Aucune politique RLS ne l'utilise. |
| S12 | `staff-login` limite déjà à 10 échecs / 15 min par login (compteur serveur `src=srv`) | Le compteur client (5/jour, localStorage) est contournable, mais ne protège plus : le vrai risque est S2 (hash lisibles), pas le débit de tentatives. |

## S11 : prêt
`supabase/securite_s11_app_role.sql`. Testé sur branche (7 jetons) : admin, manager, comptable (claim ou `app_metadata`) → vrai ; commercial, jeton sans claim, anon → faux. Avant correction, admin → faux.

## S1 + S2 : séquence (procédure existante `RLS_RECETTE_FERMETURE.md`, `rls_03_fermeture.sql`)
1. Préalables : sauvegarde, export JSON de l'ERP, état « avant » avec `tools/rls_sonde_anon.js`.
2. Passer `IMMO_SYNC_ANON_FALLBACK` à `false` dans l'ERP, déployer, vérifier le badge de session du personnel.
3. Rejouer sur une branche (vagues A, B, C), puis production : vague A (internes), B (portail), C une table à la fois.
4. Ordre de la vague C : **`pi_users` en premier** (ferme S2 pour la clé publique), puis `pi_params`, `pi_logs_connexion`.
5. Retour arrière : `rls_fermeture.restaurer()`.

Risque : le jeton personnel dure 8 h sans renouvellement ; passé ce délai, les envois sont mis en file locale jusqu'à la reconnexion.

## Reste ouvert après S1
- Un utilisateur connecté (jeton personnel) lit encore les hash de `pi_users`. Les retirer demande de passer la vérification de mot de passe côté serveur uniquement (`staff-login`), puis de lier la session à une valeur non secrète (`pwd_version`). Changement client à part, à tester séparément.
- Migrer les 10 comptes hors PBKDF2 : écran Contrôles sécurité (PR 389), « Forcer le changement ».
- S3 (vues SECURITY DEFINER) : à traiter avec la vague B, les vues portail dépendent de la fermeture des tables de base.
