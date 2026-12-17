# Observatoire national des valeurs foncières — MENKO / ImmoSuite

## Objectif
Constituer un référentiel national traçable des valeurs foncières, raccordé au portefeuille foncier existant. Couverture cible : urbain, périurbain, rural, agricole, industriel et autres domaines. Les sources et méthodes restent distinctes.

## Sources et statut des données
- **DGI, manuel 2024–2026** : valeurs des terrains urbains non bâtis, consolidées à partir des procès-verbaux des commissions communales. Source de référence administrative, non assimilable au prix de vente. Publication DGI du 23 septembre 2024.
- **SIGFU** : contrôle des lotissements et parcelles approuvés ; ne constitue pas une source de prix.
- **IDUFCI** : identifiant unique de parcelle, à rattacher lorsqu'il est disponible et accessible pour l'acteur.
- **SIGADT** : contexte territorial (équipements, infrastructures, démographie, agriculture, environnement), à utiliser comme variables explicatives et non comme preuve de prix.
- **Transactions actées** : comparables de marché, à vérifier sur pièces et à anonymiser.
- **Offres annoncées** : indicateurs de prix demandés, jamais mélangés aux transactions conclues.
- **Expertises** : observations professionnelles distinctes, avec auteur, date, méthode et pièce justificative.

## Hiérarchie géographique
District → région → département → commune/sous-préfecture → localité/village → quartier/secteur → lotissement/section cadastrale → parcelle. Conserver les libellés source et un code normalisé sans écraser les désignations historiques.

## Modèle de données
Migration : `supabase/observatoire_valeurs_foncieres.sql`.

### `pi_referentiel_valeurs_foncieres`
Une ligne par zone, nature, source et version. Champs JSONB attendus :
- `code_zone`, `nom_zone`, `nature_zone` (`urbaine`, `periurbaine`, `rurale`, `agricole`, `industrielle`, `autre`)
- `district`, `region`, `departement`, `commune`, `sous_prefecture`, `localite`, `village`, `quartier`, `lotissement`, `section_cadastrale`
- `valeur_dgi_m2`, `valeur_marche_basse_m2`, `valeur_marche_mediane_m2`, `valeur_marche_haute_m2`
- `source`, `source_code`, `date_source`, `version_source`, `date_debut`, `date_fin`, `statut`, `justificatif`, `niveau_fiabilite`.

### `pi_observations_marche_foncier`
Une observation par vente, offre, expertise ou adjudication. Enregistrer `nature_observation`, `statut_verification`, `code_zone`, `surface_m2`, `prix_total_fcfa`, `prix_m2_fcfa`, `date_observation`, `source`, `justificatif`, caractéristiques et localisation. Les données nominatives des vendeurs/acquéreurs ne sont pas nécessaires au moteur de valorisation.

### `pi_evaluations_foncieres`
Instantané daté et append-only : parcelle, surface, code de zone, référence utilisée, comparables, calcul, fourchette, auteur et avertissements. Une correction crée une nouvelle évaluation.

## Règles métier impératives
1. Ne jamais fusionner valeur administrative DGI, prix d'offre, transaction actée et expertise.
2. Le moteur ne calcule une estimation de marché que sur au moins **3 transactions actées, vérifiées et récentes (24 mois)** dans la même zone.
3. Avec moins de 3 comparables, le DGI peut être affiché comme référence administrative urbaine/périurbaine uniquement ; aucun prix de marché n'est déduit.
4. Aucun barème urbain n'est extrapolé aux terres rurales/agricoles.
5. Les facteurs propres à la parcelle (titre, lotissement approuvé, accès, viabilisation, risques, servitudes, forme, pente, inondabilité, occupation, disponibilité) sont affichés et instruits séparément. Pas de coefficient automatique non validé.
6. Toute donnée publiée conserve source, date, version, périmètre, auteur de validation et preuve.
7. Une donnée expirée ou contestée n'entre pas dans le calcul courant.
8. Une valeur est toujours présentée en FCFA/m² et en FCFA pour la surface considérée, avec méthode et niveau de confiance.

## Plan d'intégration
- Lot 1 — socle de données et sécurité (migration SQL).
- Lot 2 — extraction contrôlée du manuel DGI 2024–2026 et import avec rapport de contrôle (commune/quartier/section, valeurs, doublons, anomalies).
- Lot 3 — interface Territoire : recherche par localité, filtre par nature et source, carte, fiche de zone, historique des versions.
- Lot 4 — saisie des comparables et pièces justificatives, validation à deux niveaux.
- Lot 5 — fiche d'évaluation liée à une parcelle ImmoSuite, export PDF signé et journal d'audit.
- Lot 6 — enrichissement rural par enquêtes, expertises et transactions vérifiées.

## Références publiques
- DGI — manuel 2024–2026 : https://www.douanes.ci/agent/valeurs-venales-des-terrains-urbains-non-batis-2024-2025-2026
- SIGFU : https://sigfu.gouv.ci/parcelles
- IDUFCI : https://idufci.construction.gouv.ci/
- SIGADT : https://sigadt.ci/
- CCESP — référentiel DGI 2023 et cadre de fixation : https://ccesp.ci/publications/newsletter/referentiel-des-valeurs-marchandes-des-terrains-urbains
