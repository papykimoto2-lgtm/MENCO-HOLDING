# Note de décision pour l'expert-comptable — coûts fonciers, purge, titre et redevances

**Destinataire** : expert-comptable de MENCO HOLDING · **Émetteur** : direction · **Objet** : 11 décisions comptables qui bloquent la suite des interconnexions Foncier ↔ Comptabilité ↔ Bilan de promotion.
**Rien n'a été modifié en comptabilité** : l'ERP comptabilise aujourd'hui le seul coût d'acquisition (prix + frais de mutation + frais de bornage + frais notariaux) et les frais du titre **individuel**. Les points ci-dessous sont ceux que le cahier des charges (FUR-502, FUR-508) renvoie à votre arbitrage. Les numéros de comptes cités sont des **hypothèses de travail à confirmer**, pas une position.

## Rappel du fonctionnement actuel

| Élément | Traitement dans l'ERP aujourd'hui |
|---|---|
| Acquisition d'une parcelle | Écriture automatique, une seule, au choix **immobilisation (22x)** ou **stock de terrains (31x/38x)**, frais accessoires incorporés ; contrepartie : un seul compte par défaut |
| Indemnités de purge (compensation aux ayants droit, protocole signé) | **Aucune écriture.** Visibles seulement dans le bilan de promotion, à part, hors marge sauf option |
| Frais du titre individuel (notaire, géomètre, droits d'enregistrement, frais d'actes) | Écriture : charge HT + TVA déductible (4452) / fournisseurs ; règlement : fournisseurs / trésorerie. Frais avancés pour un souscripteur : compte de tiers, refacturés en débours |
| Frais du titre mère (ACD, TF mère) | **Ni saisie ni écriture** (la saisie n'existe que sur un dossier individuel) |
| Redevances des contrats fonciers (bail, concession…) marquées « encaissées » | **Aucune écriture ni mouvement de caisse** |
| Transfert de propriété | **Aucun droit d'enregistrement ni de mutation constaté** |
| Taux fiscaux (enregistrement 4 %, conservation 0,4 %) | Saisis au poste et mémorisés sur le navigateur ; pas de paramétrage partagé par année |

## Les décisions (D1 à D15)

### D1 — Indemnités de purge des droits coutumiers
Compensation financière versée aux ayants droit et à la chefferie (protocole de purge signé, parfois réitéré chez le notaire).
- **Option A** : incorporée au coût d'acquisition du terrain (augmente 22x ou le stock 31x) — la purge est une condition d'obtention de la libre disposition du terrain.
- **Option B** : charge de l'exercice (sous-compte à définir).
- **Questions** : laquelle, et selon quel critère (immobilisation vs stock) ? À quelle date constater la dette : signature du protocole ou paiement ? Compte de contrepartie (tiers, caisse) ?
- **Effet bilan de promotion** : A ou B, le coût apparaît dans la marge de l'opération ; la différence est la date et le compte.

### D2 — Droits d'enregistrement et de conservation foncière à l'acquisition
Cahier des charges : « portés en charges (titre) ; incorporation éventuelle au coût à trancher ». Incorporer au coût du terrain (comme les frais de mutation actuels) ou en charge ?

### D3 — Frais du titre individuel (par lot)
Honoraires notaire et géomètre, droits, frais d'actes à la charge du promoteur.
- Aujourd'hui : **charge**. Pour un **stock de terrains**, faut-il les incorporer au coût de revient du lot (variation de stock) ?
- **Question** : règle selon que le terrain est immobilisation ou stock ?

### D4 — Frais du titre mère (ACD, TF mère)
Aujourd'hui non saisis. Si l'ERP permet de les saisir sur le dossier mère : charge, ou coût du terrain (puis réparti sur les lots) ?

### D5 — Redevances encaissées des contrats fonciers
Baux, concessions, métayages (MENCO bailleur).
- **Comptes de produits** (70x, 706, 75x ?) et **TVA** applicable à ces redevances ?
- **Produits constatés d'avance** pour les redevances annuelles ou périodiques payées d'avance ?
- Encaissement : passer par la caisse de l'ERP (reçu) comme les autres encaissements ?

### D6 — Compte de contrepartie des acquisitions
Aujourd'hui un seul compte par défaut. Distinguer : fournisseur de terrain (401), **dettes sur immobilisations (481)** pour une immobilisation, compte d'attente pour un terrain payé en plusieurs fois ?

### D7 — Droits sur transfert de propriété (chaîne de propriété)
Un transfert enregistré dans l'ERP n'entraîne aucun droit. Qui supporte et comment les constater (droits payés par MENCO acquéreur, ou simple suivi d'actes) ?

### D8 — Taux fiscaux
Valider les taux en vigueur (4 % et 0,4 % saisis) et leur **période de validité** : l'ERP les paramétrerait **par année**, partagés par tous les postes, avec historique.

## Décisions complémentaires — versements, ventes de lots, analytique (constat du 30/11/2026)

### D9 — Versements souscripteurs sans écriture comptable (régularisation)
Rapprochement versements ↔ écritures sur le projet MENCO HOLDING : **123 versements, 340,5 M FCFA, n'ont aucune écriture** (31 en 2021 pour 55,8 M ; 2 en 2022 pour 1 M ; 13 en 2023 pour 33,8 M ; 31 en 2024 pour 32,3 M ; 25 en 2025 pour 39,2 M ; 21 en 2026 pour 178,4 M). 30 autres versements ont une écriture sous un identifiant différent (doublons à traiter) et **163 écritures de versement n'ont plus de versement** (à contre-passer après vérification).
- L'écran **Paiements › Contrôles** génère les écritures manquantes (Débit trésorerie / Crédit client) en brouillard ; il exclut les exercices clos.
- **Question** : régulariser chaque écriture à la **date du versement** (exercices ouverts) ou en **une écriture de régularisation datée de 2026** pour les exercices antérieurs (surtout si clos) ? Contrepartie et compte de trésorerie de chaque mode de paiement à confirmer.

### D10 — Produit des ventes de lots (aucune écriture de vente à ce jour)
Aucune écriture de vente de lot (produit, classe 7) n'existe : le chiffre d'affaires des lots vendus n'est pas constaté en comptabilité, alors que les souscripteurs ont versé plus de 1 Md FCFA. L'ERP sait générer la vente d'un terrain (Débit client / Crédit 702, TVA si viabilisé, déstockage) et d'un logement.
- **Question** : à quel moment constater le produit (réservation, contrat, solde, livraison, remise du titre) ? Quel compte (702 ?) et quel traitement des **encaissements d'avance** (avances reçues sur lots non livrés) ?
- **Effet** : sans cela, le résultat analytique par programme ne montre aucun produit des ventes.

### D11 — Contrôle « charges analytiques d'un programme ↔ bilan de promotion »
Les deux ne mesurent pas la même chose (stock, calendrier, TVA). Souhaitez-vous un rapprochement et selon quelle règle d'écart acceptable ?

### D12 — Encours de construction et plan comptable des stocks (constat du 14/12/2026)
L'ERP constate au 31/12 le stock final des travaux en cours par programme (D 34x / C 734, ou 36x / 736 si le programme est terminé), extourné au 1er janvier. Stock = charges de construction cumulées − coût de construction des lots vendus ; terrain non incorporé (reste en 3111).
- **Questions** : incorporer le terrain à l'encours ? frais financiers (67) incorporés ? quelles charges exclure (64, 65, 69) ? sortie des lots au coût bâti ou au coût de revient complet ?
- **Plan par défaut non conforme** : l'ERP utilise 331 (produits en cours), 341 (produits finis), 361 et 712 (variation), alors que le SYSCOHADA révisé place les produits en cours en 34, les produits finis en 36 et la variation des stocks de biens produits en 73 (71 = subventions). Aligner le plan et les écritures d'entrée de stock des lots fonciers ?

## Décisions complémentaires — valeur vénale, apport, transfert (constat du 17/12/2026)

### D13 — Dépréciation des terrains à la clôture (valeur vénale publiée par l'État)
L'ERP compare, par parcelle et au 31/12, la valeur nette comptable à la valeur vénale du barème (commune / zone / année, saisi par l'utilisateur ; aucun barème préchargé). Un terrain reste à son coût : **jamais de réévaluation au-dessus du coût**. Si valeur vénale < valeur nette : dotation D 6913 / C 2921 (immobilisation) ou C 3911 (stock) ; si elle remonte : reprise D 29x|39x / C 7913, plafonnée aux dotations passées. Écritures en brouillon à viser, proposées à la clôture, jamais automatiques.
- **Questions** : (a) les sous-comptes 2921, 3911, 6913, 7913 conviennent-ils ? (b) seuil de constatation (toute baisse, ou seulement une dépréciation « durable » / supérieure à x %) ? (c) le stock de terrains relève-t-il du 39x ou de 31x/33x/38x selon votre plan ? (d) la valeur vénale d'un barème d'État suffit-elle comme valeur d'inventaire, ou faut-il une expertise ? (e) faut-il reprendre la dépréciation à la date de cession (comme codé : à la sortie du terrain) ?
- **Informations à annexer** : plus-values latentes (valeur vénale > coût) : mention en annexe, non comptabilisée. Souhaitez-vous un état dédié ?

### D14 — Apport d'un terrain au capital d'une société
Apport en nature de la totalité de la surface restante. **Chez l'apporteur** : reprise de dépréciation éventuelle (D 29x|39x / C 79x) ; sortie à la valeur nette (immobilisation : D 81x / C 22x ; stock : D 603x / C 3x) ; titres reçus à la valeur d'apport (D 26x / C 82x pour une immobilisation, C 70x pour un stock) ; plus-value = valeur d'apport − valeur nette. **Chez la société bénéficiaire** (si division du groupe) : D 22x (ou 60x + 3x / C 603x pour un stock) ; C 101x capital nominal ; C 1052 prime d'apport (écart). Rapport du commissaire aux apports obligatoire (référence exigée) ; capital nominal ≤ valeur d'apport.
- **Questions** : (a) comptes 26x (titres), 101x (capital) et 1052 (prime) ; (b) produit de l'apport en 82x/70x ou autre compte de plus-value ; (c) apport d'un terrain en stock chez le bénéficiaire : stock ou immobilisation ? (d) droits d'enregistrement de l'apport et fiscalité de la plus-value (report, exonération éventuelle) : non traités ; (e) élimination des titres / du capital en consolidation : saisie manuelle pour l'instant ; (f) capital souscrit non libéré (109/ 1013) : à gérer ?

### D15 — Transfert d'un terrain entre stock et immobilisation
Changement de destination au **coût d'acquisition**, sans réévaluation ni effet sur le résultat. Stock → immobilisation : D 22x + D 603x / C 3x + C 72x (production immobilisée). Immobilisation → stock : D 3x + D 81x / C 22x + C 603x. Impossible si une cession, une sortie, un apport ou une dépréciation non reprise existe sur la parcelle.
- **Questions** : (a) ce schéma (via 72x et 81x/603x) est-il conforme à votre pratique pour un reclassement interne ? (b) compte 72x à utiliser (721, 722…) ; (c) un terrain déjà partiellement cédé peut-il être reclassé pour le solde (non permis aujourd'hui) ? (d) incidence fiscale du changement de destination (TVA, plus-value latente) ?

## Ce que l'ERP fera selon vos réponses

| Décision | Livraison côté ERP |
|---|---|
| D1, D2, D3, D4 | Règle d'incorporation dans `fonCoutAcquisition` (une seule fonction pour la comptabilité, le bilan et la ventilation par lot), écriture complémentaire idempotente par protocole ou par frais, et **retrait de l'option** « inclure dans la marge » (le coût devient automatiquement dans la marge). Écritures créées **non validées** (brouillard), à valider par la comptabilité |
| D4 | Saisie des frais sur le dossier mère |
| D5 | Écriture d'encaissement des redevances, produits constatés d'avance si retenu, rapprochement avec l'échéancier |
| D6 | Un compte de contrepartie par situation (paramètre « Comptes par défaut ») |
| D7 | Constat éventuel des droits au transfert |
| D8 | Paramétrage fiscal partagé par année, historisé |
| D13 | Seuil et comptes de dépréciation, état des plus-values latentes en annexe |
| D14 | Comptes et traitement du produit d'apport, éventuel module de consolidation des titres |
| D15 | Schéma de reclassement, éventuel transfert partiel |

Aucune écriture n'est passée tant que les comptes ne sont pas paramétrés : l'ERP bloque plutôt que d'imputer « au hasard ».

## Réponses à retourner

| Décision | Réponse (A / B / autre) | Comptes | Date de constatation | Observations |
|---|---|---|---|---|
| D1 Purge | | | | |
| D2 Droits d'acquisition | | | | |
| D3 Titre individuel | | | | |
| D4 Titre mère | | | | |
| D5 Redevances | | | | |
| D6 Contrepartie | | | | |
| D7 Transfert | | | | |
| D8 Taux | | | | |
| D9 Régularisation des versements | | | | |
| D10 Produit des ventes de lots | | | | |
| D11 Contrôle analytique / bilan | | | | |
| D12 Encours et plan des stocks | | | | |
| D13 Dépréciation / valeur vénale | | | | |
| D14 Apport au capital | | | | |
| D15 Transfert stock ↔ immobilisation | | | | |

*Document de travail interne : données stratégiques, ne pas diffuser en dehors de l'expert-comptable.*
