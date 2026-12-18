# Liste de déploiement — foncier (PR #402)

Ordre strict : **SQL, puis code, puis paramétrage**. Sauvegarde Supabase (PITR ou dump) avant l'étape 2.

## 0. Prérequis
- [ ] `foncier_connect.sql` et `foncier_connect_complement.sql` déjà appliqués (fonction `pi_foncier_touch`, tables `pi_parcelles`, `pi_ecritures`).
- [ ] CI verte sur le dernier commit de la branche.
- [ ] Aucun exercice en cours de clôture (les gardes refusent les écritures incohérentes : repérer les anomalies avant).

## 1. Base Supabase
**Option rapide : un seul fichier** `supabase/migration_foncier_pr402.sql` (les 4 scripts ci-dessous dans l'ordre, une transaction, rejouable). Les contrôles ci-dessous s'appliquent dans les deux cas.

### Détail, fichier par fichier (SQL Editor, dans cet ordre)
| # | Fichier | Rôle | Retour arrière |
|---|---|---|---|
| 1 | `supabase/foncier_contreparties.sql` | table `pi_contreparties_fonciers` + migration de `contrep_reglements` | en fin de fichier |
| 2 | `supabase/foncier_valeurs_venales.sql` | table `pi_valeurs_venales_fonciers` (barème) | en fin de fichier |
| 3 | `supabase/foncier_apports_capital.sql` | table `pi_apports_capital_fonciers` | en fin de fichier |
| 4 | `supabase/foncier_garde_serveur.sql` | garde `chk_ecriture_foncier` + RLS par rôle | en fin de fichier |

- [ ] Le fichier 4 passe **en dernier** : il remplace les politiques `*_staff` de toutes les tables `*_fonciers` (dont les 3 nouvelles) par lecture / écriture / suppression selon le rôle.
- [ ] Contrôle : `select * from foncier_acces_roles;` (admin, manager, comptable en écriture ; commercial en lecture ; caissière et commissaire sans accès). Ajouter les rôles personnalisés devant écrire : `insert into foncier_acces_roles(role, ecriture) values ('mon_role', true);`
- [ ] Contrôle : `select tgname from pg_trigger where tgrelid = 'public.pi_ecritures'::regclass and tgname = 't_chk_ecriture_foncier';`
- [ ] Contrôle : aucun droit `anon` sur les 3 nouvelles tables (les scripts affichent le résultat en fin d'exécution).
- [ ] Barème versionné : jamais écrasé ni supprimé (corriger = nouvelle version avec motif ; annuler = motif obligatoire). Test : `psql -f supabase/tests/foncier_valeurs_venales_test.sql`.
- [ ] Test (base de test, jamais en production) : `psql -f supabase/tests/foncier_garde_serveur_test.sql` et `foncier_apports_capital_test.sql` ; tout doit afficher « ok ».

## 2. Code (un seul déploiement Vercel, fichiers livrés ensemble)
- [ ] `menko-immo.html` (store v183, boutons, paramètres de comptes)
- [ ] `foncier-compta.js`, `foncier-valeurs-venales.js`, `foncier-depreciation.js`, `foncier-apport.js`, `foncier-transfert.js`, `foncier-onvf-pont.js` (ordre de chargement géré par le HTML)
- [ ] Pont ONVF : exécuter `supabase/observatoire_pont_erp.sql` après `observatoire_correctifs.sql` (lecture seule, aucune écriture serveur dans le barème ERP)
- [ ] Seuil de comparables versionné : exécuter `supabase/observatoire_parametres.sql` après le pont. Version 1 provisoire (3 transactions, 24 mois, sans filtre) ; le comité publie la version 2 (cible du cahier : 5 / 24 mois / ±15 %) avec référence de décision.
- [ ] Repli hiérarchique de zone : exécuter `supabase/observatoire_repli_zone.sql` après le seuil. Inactif par défaut (`repli_max_niveau` = 0) ; le comité l'active (1 localité, 2 commune, 3 district) en publiant une nouvelle version du paramètre avec référence de décision.
- [ ] Seuil v2 : dossier de décision `docs/ONVF_SEUIL_V2_DOSSIER_COMITE.md` ; publication par un validateur dans l'écran ONVF, avec référence du procès-verbal. Rien à exécuter en SQL.
- [x] Rapprochement flou des noms de zone (pont ONVF → ERP) : suggestion seulement, rattachement explicite par le personnel, aucun SQL à exécuter.
- [ ] Saisie du référentiel : `docs/GUIDE_SAISIE_REFERENTIEL_ONVF.md` ; import CSV en brouillon depuis l'écran ONVF (modèle : `docs/MODELE_IMPORT_REFERENTIEL_ONVF.csv`). Valeurs DGI réelles et source vérifiée à fournir. Aucun SQL à exécuter.
- [ ] Extraction du manuel DGI : `tools/extraire_manuel_dgi.py` + `docs/GUIDE_EXTRACTION_MANUEL_DGI.md`. PDF officiel à fournir ; calibrage sur 2-3 pages avant import massif. Aucun SQL.
- [ ] Tableau de bord de l'observatoire : exécuter `supabase/observatoire_tableau_bord.sql` (après le repli de zone), puis écran ONVF › 📊 Tableau de bord. Lecture seule, rejouable ; retour arrière : `drop function public.onvf_tableau_de_bord();`.
- [ ] Écran ONVF : `foncier-onvf-ecran.js` (bouton « 🌍 Observatoire (ONVF) » dans Foncier). Appels directs au serveur (hors synchro locale) : exige les SQL ONVF exécutés et une session du personnel ; les droits (rôle, validateur ≠ saisisseur) sont ceux du serveur.
- [ ] CSP inchangée (`script-src 'self'`) : aucun réglage Vercel.
- [ ] Service worker : `menko-immo.html` n'est pas en cache ; recharger les postes (Ctrl+F5). IndexedDB passe en version 183 automatiquement.
- [ ] Ne jamais livrer le HTML seul : les fonctions `fon*` sont dans les `.js`.

## 3. Paramétrage (Paramètres › Comptes par défaut) — avant toute écriture
Sans compte paramétré, l'ERP bloque plutôt que d'imputer au hasard.
- [ ] Dépréciation : `deprec_terrain_immo` (29x), `deprec_terrain_stock` (39x), `deprec_dotation` (69x), `deprec_reprise` (79x)
- [ ] Apport : `apport_titres` (26x), `apport_capital` (101x), `apport_prime` (1052)
- [ ] Transfert : `transfert_production_immo` (72x)
- [ ] Déjà requis : terrain immobilisé (22x), terrain stock (3x), variation (603x), VNC cessions (81x), produits de cession (82x / 70x)
- [ ] Les comptes proposés sont indicatifs : à confirmer avec l'expert-comptable (`docs/NOTE_EXPERT_COMPTABLE_FONCIER.md`, D13 à D15).

## 4. Données
- [ ] Barème des valeurs vénales : saisir ou importer (📈 Valeurs vénales), **avec l'acte officiel obligatoire** sur chaque ligne ; import : commune ; zone ; année ; valeur ; acte ; date d'effet (facultative). **Aucun barème d'État n'est préchargé** : source officielle à fournir.
- [ ] Renseigner `zone_venale` sur chaque parcelle concernée.
- [ ] Parcelles sans écriture d'acquisition : repérées par le badge « ⚠ compta » ; relancer la comptabilisation.
- [ ] Migration contreparties : vérifier `select count(*) from pi_contreparties_fonciers;` égal au nombre de règlements existants.

## 5. Recette (production, après déploiement)
- [ ] Parcelle d'essai en stock : transfert → immobilisation, puis annulation (🔁 Stock ↔ immo).
- [ ] Dépréciation : barème bas puis « 📉 Dépréciation » en aperçu, sans comptabiliser.
- [ ] Apport : formulaire ouvert, aperçu plus-value / prime cohérent (🏛 Apport en capital), sans comptabiliser.
- [ ] Rôle commercial : lecture seule ; rôle caissière : pas d'accès aux tables foncières.
- [ ] Console navigateur : aucune erreur `fon* is not defined`.
- [ ] Écriture refusée par la base : message clair affiché ; l'écriture locale est retirée.

## 6. Retour arrière
1. Code : redéployer le déploiement Vercel précédent (les stores IndexedDB ajoutés restent inertes).
2. Garde : bloc « RETOUR ARRIÈRE » de `foncier_garde_serveur.sql`.
3. Tables : `drop table` indiqué en fin de chaque fichier SQL (perte des apports, barèmes et règlements saisis depuis).
Écritures déjà passées : ne pas supprimer, passer des contre-passations.

## 7. Points ouverts avant usage en production comptable
- Validation de l'expert-comptable : D13 (dépréciation), D14 (apport), D15 (transfert).
- Fiscalité de l'apport, consolidation des titres : traitées hors ERP.
- Tests PGlite (19) non exécutés : dépendance absente en CI.
