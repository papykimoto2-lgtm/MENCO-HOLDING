# Cahier des charges — ONVF, Observatoire de la valeur foncière (Côte d'Ivoire)
Version 2 — corrigée. Projet MENKO Holding, connecté à ImmoSuite. Document de validation : aucune ligne de code avant signature des décisions du §9.

## 1. Objectif
Connaître, comparer, estimer et suivre la valeur foncière en Côte d'Ivoire, avec une méthode publiée, des sources tracées et un niveau de confiance affiché pour chaque chiffre.

**Utilisateurs** : promoteurs, aménageurs, experts, banques, investisseurs, collectivités, administrations.
**Positionnement retenu** : observatoire privé de référence, avec comité technique indépendant. Le label « national » n'est employé qu'après convention signée avec un organisme public compétent. L'ONVF ne remplace aucune prérogative administrative (DGI, urbanisme, cadastre, conservation foncière).

## 2. Glossaire (figé avant tout développement)
| Terme | Définition | Source |
|---|---|---|
| **Valeur administrative** | Barème publié par l'État par zone et par année (fiscalité, domaines). Dans l'ERP : « valeur vénale du barème ». | Acte officiel, référence et date obligatoires |
| **Prix de transaction constaté** | Prix d'une vente réellement conclue. | Acte, notaire, déclaration, collecte vérifiée |
| **Prix d'offre** | Prix demandé (annonce, mandat). Indicatif, jamais assimilé à une valeur vénale. | Annonces, agences |
| **Valeur d'expertise** | Évaluation d'un bien précis, signée par un expert agréé. | Rapport d'expert |
| **Estimation ONVF** | Fourchette calculée par le moteur. **Jamais une expertise certifiée.** | Moteur, version datée |

Règle : ces cinq valeurs ne sont jamais fusionnées dans un même indicateur sans étiquette.

## 3. Architecture fonctionnelle
Socle commun (données géospatiales, API, sécurité, traçabilité) portant sept modules :
Référentiel territorial · Valeurs administratives · Observations de marché · Moteur d'estimation · Cartographie SIG · Expertise et rapports · Analyse territoriale et veille. Un portail professionnel et une API exposent les résultats ; une administration pilote validation, droits et audit.

## 4. Modules
| Module | Fonctionnalités | Exigences clés |
|---|---|---|
| Référentiel territorial | 14 districts, régions, départements, sous-préfectures, communes, villages, quartiers ; parcelle si données disponibles | Codes officiels, historique des découpages |
| Valeurs administratives | Barèmes par zone, année, version | Référence de l'acte, date d'effet, jamais modifiable : nouvelle version seulement |
| Observations de marché | Transactions, offres, expertises versées | Statut de vérification, score de confiance, doublons, anonymisation |
| Moteur d'estimation | Comparables, corrections, fourchette basse / médiane / haute | Nombre minimal de comparables, version du modèle, explication du calcul |
| Cartographie | Couches, limites, orthophotos, zones réglementaires | Base géospatiale (PostGIS), export cartographique |
| Expertise | Dossier, grille de caractéristiques, rapport PDF | Expert agréé signataire, numéro d'agrément, horodatage |
| Veille et prospective | Alertes de zone, indices, tendances, scénarios | Scénarios étiquetés « hypothèses », jamais « prévisions » |
| Administration | Utilisateurs, profils, validation, audit | Double validation avant publication |
| Interopérabilité | API vers ImmoSuite et MENKO | Versionnée, authentifiée, quotas |

## 5. Méthode de valorisation
**Facteurs pris en compte** : localisation et accessibilité ; superficie et configuration ; situation juridique et foncière (titre, ACD, TF, purge des droits) ; affectation et constructibilité ; viabilisation et équipements ; environnement immédiat ; risques et contraintes ; dynamique locale.

**Règles de qualité**
1. Aucune fourchette publiée sous un seuil de comparables (valeur initiale : 5 observations vérifiées dans la zone sur 24 mois ; à valider par le comité).
2. Chaque observation porte un score de confiance (source, vérification, ancienneté, cohérence statistique). Les offres hors norme sont écartées automatiquement et tracées.
3. Chaque estimation affiche : niveau de confiance, nombre et date des observations, version du modèle, mention « estimation indicative, pas une expertise ».
4. Validation du moteur : comparaison avec transactions réelles non utilisées au calcul ; écart médian acceptable à fixer (cible de départ : ±15 %) ; rapport de validation à chaque nouvelle version du modèle.
5. Un terrain n'est jamais réévalué au-dessus de son coût dans les comptes d'un utilisateur : l'ONVF informe, il ne comptabilise rien.

## 6. Données : acquisition et gouvernance
Le projet dépend d'abord des données, puis du logiciel.
- **Plan d'acquisition** par source : conventions (administrations, notaires, géomètres, promoteurs), collecte terrain, annonces, expertises contributives. Chaque source a un propriétaire, une licence, une fréquence de mise à jour et une réserve juridique.
- **Aucun barème n'est chargé sans acte officiel de référence.**
- **Contribution des utilisateurs MENKO / ImmoSuite** : explicite, consentie, anonymisée (zone et date au plus fin, jamais le nom des parties). L'ONVF n'a aucun accès aux données clients de MENKO ou ImmoSuite.
- **Données personnelles** : prix et parties d'une vente sont personnels. Conformité à la loi ivoirienne sur la protection des données (déclaration ARTCI), minimisation, durées de conservation, droit d'accès et de rectification.
- **Historisation** : toute modification crée une version ; rien n'est écrasé.
- **Fraude** : détection des offres gonflées, des doublons, des contributeurs atypiques ; gel d'une source douteuse.

## 7. Exigences techniques
- Base PostgreSQL + PostGIS (hébergement à confirmer : Supabase ou autre, avec sauvegarde et restauration testées).
- RLS par profil, principe du moindre privilège, authentification forte pour valideurs et experts, journal d'audit complet.
- API REST versionnée, clés par client, quotas, journal d'usage ; données agrégées publiques séparées des services payants.
- Exports PDF, Excel, cartographiques ; chaque export porte source, date, version et avertissement.
- Mobile et ordinateur ; objectif de chargement d'une carte < 3 s sur une commune.
- Aucun secret côté client ; en-têtes de sécurité, CSP, protections OWASP.

## 8. Livraisons
Lots de développement, sans délai garanti. Chaque lot se clôt par une recette écrite.

| Lot | Livrable | Condition d'entrée |
|---|---|---|
| L0 | Cadrage : décisions §9, glossaire, plan de données, cadre juridique | Signature |
| L1 | Socle : base, sécurité, audit, versions | L0 |
| L2 | Référentiel territorial et valeurs administratives (barèmes avec acte) | Source officielle disponible |
| L3 | Cartographie de la **zone pilote** | L2 |
| L4 | Observations, scoring, moteur d'estimation de la zone pilote | ≥ 6 mois d'observations vérifiées |
| L5 | Expertise et rapports (experts agréés) | L4 |
| L6 | Veille, indices, prospective | L4 |
| L7 | Portail professionnel, API, facturation | L4 |
| L8 | Sécurité, recette, mise en production, extension à de nouvelles zones | L5 à L7 |

**Zone pilote** : une commune (proposition : Grand-Lahou, puis une commune d'Abidjan). L'extension aux 14 districts suit la disponibilité des données, pas un calendrier.

## 9. Décisions à valider
| # | Décision | Recommandation |
|---|---|---|
| 1 | Positionnement | Observatoire privé de référence ; label national après convention |
| 2 | Accès | Mixte : indices et cartes agrégés publics ; estimations détaillées, comparables, API et rapports payants |
| 3 | Validation | Comité technique indépendant, règle de publication écrite ; validation institutionnelle optionnelle plus tard |
| 4 | Zone pilote | Une commune, avec convention de données |
| 5 | Expertise | Partenariat avec experts agréés ; l'ONVF n'émet pas d'expertise |
| 6 | Seuils de qualité | Comparables minimum et écart acceptable, fixés par le comité |

## 10. Indicateurs de succès (zone pilote)
- Nombre d'observations vérifiées et part des zones couvertes.
- Écart médian estimation / transaction.
- Taux de rejet des observations et des fraudes détectées.
- Utilisateurs actifs, estimations générées, rapports signés.
- Délai de publication d'un nouveau barème officiel.

## 11. Lien avec l'ERP MENKO
La table `valeurs_venales_fonciers` de l'ERP (barème par commune / zone / année) devient le premier consommateur de l'API ONVF : lecture seule, valeur administrative sourcée et datée. L'ERP applique ensuite sa propre règle de dépréciation à la clôture. L'observatoire ne passe aucune écriture comptable.

## 12. Hors périmètre
Expertise certifiée émise par l'ONVF · titres de propriété · cadastre officiel · conseil fiscal ou juridique · garantie de prix ou de rendement.

## 13. Risques
| Risque | Parade |
|---|---|
| Données insuffisantes | Zone pilote, plan d'acquisition, seuil de publication |
| Confusion avec une autorité d'État | Positionnement privé, mentions explicites |
| Contestation d'une estimation | Méthode publiée, version et confiance affichées |
| Fuite de données personnelles | Anonymisation, cloisonnement, audit |
| Manipulation des prix | Scoring, détection, gel de source |
