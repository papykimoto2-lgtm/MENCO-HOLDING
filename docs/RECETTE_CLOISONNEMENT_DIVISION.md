# Recette du cloisonnement par division — `pi_ecritures`

Statut : **préparée, NON appliquée.** Fichiers : `supabase/rls_05_division.sql` (fonctions + activation),
`supabase/recette_cloisonnement_division.sql` (recette automatisée, annulée d'office).
Script de recette rejoué sur PostgreSQL 16 de test : 18 contrôles OK (profil MENCO : politiques ouvertes + `personnel_tout` + triggers `chk_ecriture` et `trg_lww`).

**Règle absolue : une base à la fois. MENCO HOLDING et Zahara Multi service ne se mélangent jamais** (projets Supabase distincts, aucune requête de l'un vers l'autre).

## 1. État mesuré le 04/12/2026

| | MENCO HOLDING | Zahara Multi service |
|---|---|---|
| Écritures / sans division | 3 780 / **0** | 2 026 / **0** |
| Divisions | MENKO SARL (3 218), BUILDING (283), TESTIMONI TESTIN (127), AGRO (117), DIGITECH (35) | ZAHARA MULTI-SERVICES SARL (2 026), TRAVEL AGENCYS (0) |
| Politiques sur `pi_ecritures` | `personnel_tout` + `pi_ecritures_open_rollback` (ALL, anon+authenticated, `true`) | `personnel_tout` + `anon_all` + `auth_all` (`true`) |
| Triggers | intégrité + audit + `trg_lww` + tombstone | intégrité + audit |
| Schéma `rls_fermeture` | présent | présent |
| Schéma `rls_division` | **absent** | **absent** |

## 2. Bloquant n° 1 : les politiques ouvertes

Les politiques RLS sont **permissives et s'additionnent**. `rls_division.activer()` ne retire que `personnel_tout`.
Tant que `*_open_rollback` (MENCO) ou `anon_all` / `auth_all` (Zahara) existent, **le cloisonnement est sans effet** :
tout utilisateur, et la clé anonyme, voient toutes les divisions. La fermeture (`supabase/rls_03_fermeture.sql`, vagues A/B/C,
procédure dans `supabase/RLS_RECETTE_FERMETURE.md`) doit donc précéder l'activation, sur la même base.

## 3. Préalables (à cocher, par base)

1. ☐ Sauvegarde fraîche (Supabase › Database › Backups) + export JSON de l'ERP.
2. ☐ Confirmer l'organisation `immosuite` **et** le nom du projet (MENCO HOLDING ≠ Zahara).
3. ☐ Créer une **branche** Supabase de cette seule base.
4. ☐ `staff-login` déployé avec le claim `division` (`supabase/functions/staff-login/CONTRAT.md`, § Division).
5. ☐ Chaque utilisateur non central rattaché à sa division (`pi_users.division_id`) : sans division, il ne voit aucune pièce.
6. ☐ Rôles centraux validés : `rls_division.roles_centraux` (défaut : `admin`, `comptable`).
7. ☐ `IMMO_SYNC_ANON_FALLBACK = false` dans l'ERP (sinon des envois partent en anon et sont refusés).
8. ☐ Pièces sans division = 0 (vérifié le 04/12 sur les deux bases). Une pièce sans division reste visible du seul rôle central.
9. ☐ Poste par poste : resynchronisation complète (vider le cache local) avant la recette.

## 4. Recette automatisée (sur la branche)

1. Exécuter `supabase/rls_05_division.sql` (crée `rls_division`, **n'active rien**).
2. Exécuter `supabase/recette_cloisonnement_division.sql`.
3. Lire l'erreur `RECETTE_CLOISONNEMENT` : une ligne par contrôle, `OK` ou `KO`. **Tout est annulé d'office.**

Le script prend les deux divisions les plus fournies, retire (dans sa transaction) les politiques ouvertes, active le cloisonnement, puis vérifie :

| Contrôle | Attendu |
|---|---|
| Rôle central | voit toutes les pièces |
| Division A / B | voit seulement les siennes, aucune de l'autre |
| Utilisateur sans division, division vide | 0 pièce |
| Jeton portail (sans `app_role`), clé anonyme | 0 pièce |
| A crée une pièce de B | refusé |
| A crée une pièce sans division | accepté |
| A modifie / supprime une pièce de B | 0 ligne |
| A transfère sa pièce vers B | refusé |
| A modifie sa propre pièce | accepté |
| Central crée dans n'importe quelle division | accepté |
| Clé anonyme écrit | refusé |
| Politiques résiduelles | seule `personnel_division` |

Critère de passage : **0 `KO`**. La liste « politique ouverte retirée » est exactement ce que la fermeture doit supprimer en production.

## 5. Recette manuelle dans l'ERP (branche ou poste de test)

☐ Utilisateur division A : ne voit que ses écritures, balance, grand livre, journaux ; création et visa OK.
☐ Utilisateur division B : idem, sans aucune donnée de A.
☐ Comptable / admin : voit tout, filtre par division.
☐ Utilisateur sans division : message clair, aucune donnée.
☐ Synchronisation : aucun envoi refusé dans la file locale, Realtime actif sous le jeton du personnel.
☐ Clôture d'exercice par division, export FEC, états de consolidation (rôle central).
☐ **Opération intragroupe : réservée au rôle central.** `passer_operation_intragroupe` est en `security invoker` : un utilisateur limité à A ne peut pas créer la pièce miroir de B (refusé par le RLS). C'est voulu, un flux inter-divisions engage deux entités.

## 6. Critères d'arrêt (retour immédiat)

- Un seul `KO` à la recette automatisée.
- Un utilisateur voit une pièce d'une autre division.
- Envois refusés persistants dans la file de synchronisation.
- Retour arrière : `select rls_division.desactiver('pi_ecritures');` (restaure `personnel_tout`) puis `select rls_fermeture.restaurer('X');` pour la fermeture.

## 7. Mise en production (après recette verte)

Ordre, **base par base, après validation écrite** : fermeture (vagues) → `select rls_division.activer('pi_ecritures');` →
recette manuelle § 5 sur la production avec 1 utilisateur par division → surveillance 24 h.
Les autres tables portant une division (`pi_programmes`, `pi_caisses`… champ `division_id`) viennent ensuite, une à une.
