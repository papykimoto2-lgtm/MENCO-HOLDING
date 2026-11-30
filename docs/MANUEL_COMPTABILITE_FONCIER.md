# Manuel de procédures — Comptabilité foncière

**Objet** : fixer qui fait quoi, dans quel ordre et avec quelles vérifications pour comptabiliser le foncier dans l'ERP, de l'acquisition d'une parcelle à la cession, en passant par les frais du titre, les encaissements des souscripteurs, la caisse, la comptabilité analytique et le bilan de promotion.
**Public** : comptabilité, service Foncier, caisse, contrôle de gestion, direction.
**Principe directeur** : *un même coût ou un même encaissement n'est saisi qu'une fois et se retrouve partout.* L'ERP produit les écritures à partir des fiches (parcelle, dossier, cession, versement, bon de caisse) ; la comptabilité contrôle, vise et corrige par contre-passation, jamais par suppression.

> **À faire valider par l'expert-comptable** : les comptes par défaut, le choix immobilisation ou stock, l'incorporation (ou non) des indemnités de purge et des droits au coût du terrain, le moment où le produit d'une vente de lot est constaté. Ce manuel décrit **ce que fait l'ERP aujourd'hui** ; les décisions en attente sont rassemblées dans `NOTE_EXPERT_COMPTABLE_FONCIER` (11 points) et résumées au §7.
> Les libellés d'onglets et de boutons sont ceux de l'ERP. Les numéros de comptes sont des **paramètres** (Paramètres › Comptes par défaut) ; ceux cités ici sont indicatifs.
> Manuels liés : `MANUEL_COMPTABILITE` (écritures, visa, clôture, FEC), `MANUEL_PORTEFEUILLE_FONCIER` (parcelles, mutations, cessions, recouvrement), `MANUEL_FONCIER` (dossiers de titre, frais et refacturation), `MANUEL_CAISSE`, `MANUEL_FLUX_CAISSE_SOUSCRIPTEURS`, `MANUEL_PILOTAGE` (bilan de promotion).

---

## 1. Rôles et responsabilités

| Rôle | Responsabilités sur le foncier |
|---|---|
| **Service Foncier** | Crée et tient les parcelles (prix, frais, traitement comptable), les dossiers de titre, les protocoles de purge ; saisit les frais du titre avec leur pièce |
| **Comptable** | Comptabilise les frais, les acquisitions et les cessions ; ventile la caisse ; rattache les écritures aux programmes ; exécute les contrôles mensuels |
| **Responsable comptable** | Vise les écritures (elles sont créées « au brouillard »), arbitre les écarts, valide les régularisations |
| **Caissier / caissière** | Saisit les bons d'entrée et de sortie, encaisse les versements en espèces |
| **Contrôle de gestion** | Lit le bilan de promotion, signale les lots sans prix ni contrat |
| **Administrateur** | Paramètre les comptes par défaut, clôture et rouvre l'exercice |
| **Direction** | Arbitre les décisions comptables avec l'expert-comptable ; lit les états |

| Procédure | Foncier | Comptable | Resp. comptable | Caisse | Direction |
|---|---|---|---|---|---|
| CF-01 Comptes par défaut | – | C | A | – | I |
| CF-02 Traitement comptable de la parcelle | R | C | A | – | I |
| CF-03 Acquisition d'une parcelle | C | R | A | – | – |
| CF-04 Purge des droits coutumiers | R | C | A | – | I |
| CF-05 Frais du titre et débours | R | R | A | – | – |
| CF-06 Versement d'un souscripteur | – | R | A | R | – |
| CF-07 Caisse : bons, ventilation | – | R | A | R | – |
| CF-08 Cession foncière et recouvrement | R | R | A | – | I |
| CF-09 Vente d'un lot | R | C | A | – | I |
| CF-10 Comptabilité analytique | – | R | A | – | I |
| CF-11 Bilan de promotion | C | C | C | – | A/R |
| CF-12 Contrôles mensuels | – | R | A | C | I |
| CF-13 Clôture de l'exercice | C | R | A | – | I |

R = réalise, A = approuve, C = consulté, I = informé.

---

## 2. Le circuit en bref

```
Parcelle (prix, frais, traitement comptable) ──► écriture d'acquisition (22x immobilisation ou 3x stock)
Protocole de purge (indemnités) ─────────────► hors comptabilité aujourd'hui · visible au bilan de promotion
Dossier de titre ► frais du titre ───────────► écritures de charge / avances souscripteur (brouillard)
                                              └► note de débours ► encaissement ► écriture
Souscripteur ► versement ─────────────────────► Débit trésorerie / Crédit client (+ programme, lot)
   └ espèces ► bon d'entrée de caisse lié ───► déjà ventilé : aucune seconde écriture
Caisse (bons E/S) ► validation ► ventilation ► écriture (+ rattachement analytique)
Cession foncière ► produit + sortie de la parcelle + encaissement ► recouvrement
Écritures ► comptabilité analytique (programme / opération foncière / section)
Contrats + versements + coûts ► bilan de promotion  ·  rapprochement versements ↔ écritures
```

---

## 3. Procédures

### CF-01 — Paramétrer les comptes par défaut du foncier

**Où** : Paramètres › Comptes par défaut. **Qui** : administrateur, sur avis de l'expert-comptable.

1. Renseigner, pour le foncier : `parcelle_immo` (classe 22), `terrain_stock` (classe 3), `terrain_achat` (classe 60), `terrain_variation` (603), `terrain_contrepartie`, `cession_vnc` (81), `cession_produit_immo` (82), `cession_produit_stock` (70), `cession_produit`, `client_foncier`, `client_lots`, `titre_*` (honoraires notaire, honoraires géomètre, droits d'enregistrement, frais d'actes, fournisseurs, avances souscripteur), `tva_deductible`, `compte_frais_souscription`, `treso_caisse`, `treso_banque`, `treso_mobile`.
2. L'ERP **contrôle la classe** de plusieurs comptes (terrain immobilisé = 22…, stock = 3…, produit de cession d'immobilisation = 82…). Un compte de la mauvaise classe **bloque l'écriture** avec un message : corriger le paramètre, puis recommencer.
3. Un compte manquant **bloque** l'écriture (jamais d'imputation « au hasard ») : le message indique la clé à renseigner.

**Contrôle** : l'audit d'intégrité des comptes par défaut ne doit signaler aucune clé vide.

### CF-02 — Choisir le traitement comptable d'une parcelle

**Où** : Foncier › Parcelles › fiche › « Traitement comptable ». **Qui** : Foncier, avec la comptabilité.

| Choix | Quand | Effet |
|---|---|---|
| **Immobilisation** (classe 22) | Terrain conservé par l'entreprise | Le coût est porté à l'actif ; à la cession : sortie à la valeur comptable (VNC) |
| **Stock** (classe 3) | Terrain destiné à être vendu ou loti | Le coût entre en stock ; à la cession : sortie de stock |
| *Vide* | Parcelle sans enjeu comptable | **Aucune écriture** |

Le choix se fait **avant** la première écriture : changer ensuite le traitement ne réécrit pas l'existant (contre-passer puis refaire).

### CF-03 — Comptabiliser l'acquisition d'une parcelle

**Où** : écriture automatique à l'enregistrement de la parcelle ; rattrapage par le bouton **🧾 Compta acquisitions** (Foncier). **Qui** : comptable.

**Coût d'acquisition** = prix d'acquisition + frais de mutation + frais de bornage + frais notariaux (frais accessoires incorporés). C'est **la seule règle** : la comptabilité, le bilan de promotion et la ventilation du coût par lot utilisent la même fonction.

| Traitement | Écriture (id `ecr_acq_parcelle_<id>`, une seule par parcelle) |
|---|---|
| Immobilisation | Débit **22x** (une ligne par composante) / Crédit **contrepartie acquisition** |
| Stock | Débit achat (60) / Crédit contrepartie ; Débit stock (3) / Crédit variation de stocks (603) |

1. Vérifier que le prix et les frais sont saisis **avant** de comptabiliser.
2. Si le coût change après l'écriture, l'écriture n'est **pas** réécrite automatiquement : le bilan de promotion affiche l'écart (« écriture X ≠ bilan Y ») ; passer une **écriture corrective**.
3. Écriture déjà **visée** ou exercice **clos** : l'ERP la laisse intacte et le signale.

### CF-04 — Indemnités de purge des droits coutumiers

**Où** : Foncier › Protocoles de purge. **Qui** : Foncier (saisie), comptabilité (arbitrage).

- Le protocole porte une « compensation financière forfaitaire ». Une fois **signé** ou **réitéré**, il est figé.
- **Aujourd'hui, aucune écriture n'est générée** pour ces indemnités. Elles figurent au **bilan de promotion** (ligne « Indemnités de purge », hors marge par défaut). Les payer par la caisse avec un **rattachement au dossier foncier** (CF-07) permet de les retrouver.
- Le traitement comptable (incorporées au coût du terrain ou charge) est une **décision en attente** (note expert-comptable, D1).

### CF-05 — Frais du titre foncier et débours

**Où** : dossier foncier **individuel** › Frais du titre. **Qui** : Foncier (saisie), comptabilité (comptabilisation, règlement).

| Étape | Qui | Écriture (en brouillard, à viser) |
|---|---|---|
| 1. **Saisir** le frais : nature (honoraires notaire, honoraires géomètre, droits d'enregistrement, frais d'actes), montant HT, TVA, date, **pièce justificative obligatoire**, charge (promoteur ou souscripteur) | Foncier | – |
| 2. **Comptabiliser** (constat) — charge promoteur | Comptable | Débit charge HT + Débit TVA déductible (4452) / Crédit fournisseurs |
| 2'. **Comptabiliser** — frais **avancé pour le souscripteur** | Comptable | Débit frais avancés pour souscripteur / Crédit fournisseurs |
| 3. **Régler** | Comptable | Débit fournisseurs / Crédit trésorerie (mode de règlement) |
| 4. **Émettre une note de débours** pour les frais avancés, la publier au portail | Foncier | – |
| 5. **Encaisser** la note | Comptable | Débit trésorerie / Crédit frais avancés pour souscripteur |

Règles : les droits d'enregistrement ne portent pas de TVA ; un frais comptabilisé **ne s'annule plus** dans le dossier (contre-passation en comptabilité) ; les débours ne sont **jamais** un produit. L'écriture porte le **dossier, la parcelle et le programme** (comptabilité analytique). Les frais du **titre mère** ne peuvent pas être saisis aujourd'hui (décision en attente, D4).

### CF-06 — Encaisser un versement de souscripteur

**Où** : Paiements (ou fiche du souscripteur, Mobile Money, paiement en ligne). **Qui** : comptable ou caissier.

1. Choisir le souscripteur, le type (apport, mensualité, régularisation, frais de souscription), le montant, la date, le **mode** (espèces, mobile money, virement, chèque).
2. L'ERP crée le versement **et son écriture** : Débit trésorerie du mode (espèces → compte de la **caisse centrale des souscripteurs**) / Crédit compte client (souscripteurs). Les **frais de souscription** sont un produit : Crédit compte produit des frais, sans tiers.
3. Le versement et l'écriture portent le **programme** et le **lot** du souscripteur (retrouvés par son lot principal, puis son programme).
4. **En espèces** : choisir la caisse ; l'ERP crée un **bon d'entrée de caisse lié** au versement (effectif tout de suite, déjà ventilé sur l'écriture du versement, **aucune seconde écriture**). Il se modifie ou se supprime avec le versement, jamais séparément.
5. **Doublons** : l'ERP avertit si un versement de même montant existe pour le client à ±2 jours, ou si un bon de caisse équivalent existe déjà ; confirmer seulement s'il s'agit d'un encaissement différent.

### CF-07 — Caisse : bons d'entrée et de sortie, validation, ventilation

**Où** : Caisse. **Qui** : caissier (saisie), valideur (plafond), comptable (ventilation).

1. **Saisir le bon** : date, montant, **pièce justificative**, motif, bénéficiaire ou déposant. **Rattachement analytique (facultatif mais recommandé)** : programme ou opération foncière, **dossier foncier**, section. Choisir un dossier fixe la parcelle et, à défaut, le programme.
2. **Validation** : tout bon est « en attente » jusqu'à approbation par un valideur dont le plafond couvre le montant ; avant cela, pas de ventilation, pas d'effet sur le solde.
3. **Ventiler** (Caisse › Ventilation comptable) : choisir le compte de contrepartie ; l'écriture `ecr_cse_<bon>` est créée (type charge, produit ou trésorerie selon la classe du compte) et reprend le rattachement du bon.
4. **Règles de ventilation automatique** (⚙️ Configurer les règles) : mot-clé → compte, avec en option un **rattachement par défaut** (programme ou opération, section). Il s'applique si le bon est ventilé sur le compte de la règle, n'a aucun rattachement saisi et n'a pas été rattaché à la main.
5. Modifier un bon déjà ventilé **régénère** l'écriture avec les nouvelles valeurs (refusé si exercice clos ou pièce visée).

### CF-08 — Cession foncière et recouvrement

**Où** : Foncier › Cessions, Foncier › Recouvrement. **Qui** : Foncier puis comptabilité.

| Écriture générée à l'enregistrement de la cession | Débit / Crédit |
|---|---|
| Produit de la cession | Client acquéreur (foncier) / Produit : 82 (immobilisation), 70 (stock) ou compte de cession |
| **Sortie de la parcelle**, au prorata de la superficie cédée | Immobilisation : VNC (81) / 22x · Stock : variation (603) / stock (3x) |
| Sortie de stock à la production (part entreprise, opération à coût de revient unitaire) | Variation de stock / Stock |
| Encaissement initial | Trésorerie / Client acquéreur |

Les versements ultérieurs sont des **encaissements de recouvrement** avec leurs propres écritures. Une cession **résiliée** contre-passe la sortie de la parcelle (écriture d'annulation, l'originale est conservée). Le produit de cession apparaît au **bilan de promotion** du programme lié à la parcelle.

### CF-09 — Vente d'un lot

**Où** : lot passé « vendu » ; Comptabilité › Versements. **Qui** : Foncier, comptabilité.

- L'ERP sait générer la **vente d'un terrain** (Débit client / Crédit produit 702, TVA collectée si terrain viabilisé, déstockage si le coût de revient est connu) et la **vente d'un logement** (Débit client / Crédit produit).
- **Constat du 30/11/2026** : aucune écriture de vente de lot n'existe encore en base ; le chiffre d'affaires des lots vendus n'est donc **pas constaté en comptabilité**, alors que les versements le sont. Le moment et le compte du produit (réservation, contrat, solde, livraison, remise du titre), ainsi que le traitement des **avances reçues**, sont une **décision en attente** (note expert-comptable, D10).
- En attendant, le chiffre d'affaires se lit au **bilan de promotion** (contrats des souscripteurs).

### CF-10 — Comptabilité analytique

**Où** : Comptabilité › Analytique. **Qui** : comptable.

- **Axe 1** : programme immobilier ou **opération foncière** ; **axe 2** : section (Chantier, Commercial, Administratif, Location… paramétrable). Seules les classes **6 (charges)** et **7 (produits)** sont analysées ; aucune écriture de classe 9 n'est générée.
- **À la saisie** : rattacher les bons de caisse (CF-07) ; les frais du titre portent le programme (CF-05) ; les versements portent programme et lot (CF-06).
- **Couverture** : un bandeau indique le nombre d'écritures **sans aucun rattachement**, leurs montants et la part des charges de l'exercice. Ces écritures apparaissent sous « Général / Siège » ou « Non affecté » et **faussent** le résultat par programme.
- **Rattrapage** : **📊 Rattacher…** ouvre la liste filtrable (libellé, référence, origine) ; cocher, choisir programme ou opération et section, **Appliquer**. **⚡ Appliquer les règles de ventilation** rattache d'un coup les écritures de caisse correspondant à une règle avec rattachement. Les écritures **visées ou d'un exercice clos sont refusées** (écriture corrective). Chaque rattrapage est journalisé.

### CF-11 — Bilan de promotion

**Où** : Bilan de Promotion. **Qui** : contrôle de gestion, direction. Détail dans `MANUEL_PILOTAGE`, PIL-04.

| Rubrique | Règle |
|---|---|
| **Encaissé** | Versements du programme **par le souscripteur** (hors frais de souscription et annulés) + cessions encaissées |
| **Produits engagés** | **Contrats des souscripteurs actifs** (montant total) + lots vendus ou réservés non couverts par un contrat ; un lot couvert par un contrat n'est **pas compté deux fois** |
| **Produits réalisés** | Lots au statut « vendu » + cessions |
| **Coût foncier** | Coût d'acquisition de la parcelle (CF-03) |
| **Coûts fonciers hors acquisition** | Indemnités de purge et frais du titre à la charge du promoteur, **affichés à part**, inclus dans la marge **seulement** si on coche « Inclure ces coûts dans la marge » ; la marge « si inclus » est affichée |
| **Réconciliation comptable** | Acquisition du bilan comparée à l'écriture d'acquisition : identique, écart (écriture corrective), non comptabilisée, traitement comptable non choisi |
| **Alertes de qualité** | Lots vendus sans prix ni contrat ; souscripteurs sans montant de contrat ; prix de lot différant de plus de 1 % du contrat (le contrat est retenu) |

### CF-12 — Contrôles mensuels

| # | Contrôle | Où | Attendu |
|---|---|---|---|
| 1 | **Versements sans écriture**, écritures sans versement, écarts de montant ou de date | Paiements › Contrôles | Aucune anomalie ; générer les écritures manquantes (brouillard) ; contre-passer les orphelines **après vérification** |
| 2 | **Acquisitions non comptabilisées** | Foncier › 🧾 Compta acquisitions | Aucune parcelle avec traitement comptable sans écriture |
| 3 | **Couverture analytique** | Comptabilité › Analytique (bandeau) | Écritures sans rattachement en baisse ; rattraper |
| 4 | **Bons de caisse à ventiler** et en attente de validation | Caisse › Ventilation, Validations | Aucun bon validé non ventilé en fin de mois |
| 5 | **Bilan de promotion** : alertes de qualité, réconciliation de l'acquisition | Bilan de Promotion | Aucun lot vendu sans prix ni contrat ; aucun écart d'acquisition |
| 6 | **Frais du titre** saisis mais non comptabilisés ; notes de débours émises non encaissées | Dossiers fonciers › Frais du titre | Aucun frais en attente depuis plus de 30 jours |
| 7 | **Rapprochement** caisse centrale souscripteurs ↔ espèces réellement remises | Caisse › flux souscripteurs | Écart justifié |

Les versements d'un exercice **clos** ne se régularisent pas par l'écran de contrôle : écriture de régularisation en comptabilité (décision D9).

### CF-13 — Clôture de l'exercice (volet foncier)

Avant la clôture (procédure `MANUEL_COMPTABILITE`, COM-11) :

1. Tous les contrôles CF-12 sont à zéro anomalie non justifiée.
2. Les acquisitions et les cessions de l'exercice sont comptabilisées ; les écritures corrigées par contre-passation.
3. Le **stock de terrains** (classe 3) est rapproché de l'inventaire des parcelles en traitement « stock » ; les **immobilisations** (22) de celles en traitement « immobilisation ».
4. Les frais du titre de l'exercice sont comptabilisés et réglés ; les **débours** non encaissés figurent en créances.
5. Les écritures de régularisation éventuelles (versements de périodes antérieures, avances sur lots) sont validées par le responsable comptable **et l'expert-comptable**.
6. Après clôture, toute écriture de l'exercice est **verrouillée** (serveur et ERP).

---

## 4. Écritures types

| Événement | Débit | Crédit | Id d'écriture |
|---|---|---|---|
| Acquisition — immobilisation | 22x (par composante) | Contrepartie acquisition | `ecr_acq_parcelle_<parcelle>` |
| Acquisition — stock | Achat (60) · Stock (3x) | Contrepartie · Variation (603) | idem |
| Frais du titre — promoteur | Charge HT · TVA déductible | Fournisseurs | `ecr_titre_<frais>_cst` |
| Frais du titre — avancé souscripteur | Frais avancés pour souscripteur | Fournisseurs | idem |
| Règlement d'un frais | Fournisseurs | Trésorerie | `ecr_titre_<frais>_reg` |
| Encaissement d'une note de débours | Trésorerie | Frais avancés pour souscripteur | `ecr_titre_enc_<note>` |
| Versement de souscripteur | Trésorerie du mode | Client (souscripteurs) | `ecr_vrs_<versement>` |
| Frais de souscription | Trésorerie | Produit des frais | idem |
| Bon de caisse ventilé | Selon le sens du bon | Contrepartie choisie | `ecr_cse_<bon>` |
| Cession — produit | Client acquéreur | Produit 82 ou 70 | `ecr_ces_vente_<cession>` |
| Cession — sortie de la parcelle | VNC (81) ou variation (603) | 22x ou stock (3x) | `ecr_ces_sortie_parc_<cession>` |
| Cession — encaissement initial | Trésorerie | Client acquéreur | `ecr_ces_enc_<cession>` |
| Vente d'un terrain (lot) | Client | Produit 702 (+ TVA collectée) | `ecr_vente_terrain_<lot>` |

Toutes les écritures automatiques portent leur origine : on retrouve le document source depuis la pièce, et la pièce depuis le document.

---

## 5. Erreurs fréquentes

| Symptôme | Cause | Remède |
|---|---|---|
| « Compte non conforme pour… » | Compte par défaut de la mauvaise classe | CF-01 |
| Parcelle sans écriture d'acquisition | Traitement comptable vide, ou coût nul | CF-02, puis 🧾 Compta acquisitions |
| Bilan : « écriture X ≠ bilan Y » | Coût modifié après l'écriture | Écriture corrective (CF-03) |
| Bilan : encaissé ou produit nul pour un programme | Souscripteurs sans programme, lot sans prix, contrat sans montant | Renseigner programme, prix du lot ou montant du contrat ; lire les alertes de qualité |
| Écritures sous « Général / Siège » | Pas de rattachement analytique | CF-10 |
| Versement en espèces sans bon de caisse | Versement antérieur à la mise en service du module caisse, ou caisse non choisie | Lier ou régulariser ; le contrôle CF-12 le signale |
| Écriture refusée « exercice clos » | Date dans un exercice verrouillé | Réouvrir (administrateur) ou écriture dans l'exercice ouvert avec l'accord de l'expert-comptable |
| Frais du titre impossible à saisir | Dossier **global** (mère) | Saisie uniquement sur un dossier individuel (D4) |

---

## 6. Check-lists

**Chaque jour** : bons de caisse validés ventilés ; nouveaux versements sans anomalie de doublon.
**Chaque semaine** : frais du titre saisis → comptabilisés ; notes de débours à encaisser ; couverture analytique.
**Chaque mois** : CF-12 en entier ; bilan de promotion des programmes actifs relu ; décisions en attente relancées.
**Chaque exercice** : CF-13 ; note à l'expert-comptable mise à jour.

---

## 7. Points ouverts (état au 30/11/2026)

Ces points sont détaillés dans `NOTE_EXPERT_COMPTABLE_FONCIER`. **Ne pas les contourner par des écritures manuelles** avant décision.

| # | Point | Effet aujourd'hui |
|---|---|---|
| D1 | Indemnités de purge : incorporées au coût du terrain ou charge | Aucune écriture ; visibles au bilan de promotion |
| D2–D4 | Droits d'acquisition, frais du titre individuel et mère | Frais individuels en charge ; titre mère non saisissable |
| D5 | Redevances des contrats fonciers encaissées | Marquées « encaissées » sans écriture ni caisse |
| D6 | Compte de contrepartie des acquisitions | Un seul compte par défaut |
| D7 | Droits sur transfert de propriété | Non constatés |
| D8 | Taux fiscaux (enregistrement, conservation) | Saisis au poste, non partagés par année |
| D9 | Versements sans écriture : **123 versements, 340,5 M FCFA** (2021-2026) ; 163 écritures de versement sans versement | Écran Paiements › Contrôles ; exercices clos : régularisation à décider |
| D10 | Produit des ventes de lots | Aucune écriture de vente ; avances à qualifier |
| D11 | Contrôle charges analytiques ↔ bilan de promotion | Non fait (les deux ne mesurent pas la même chose) |

---

## 8. Révisions

| Version | Date | Objet |
|---|---|---|
| 1.0 | Novembre 2026 | Création : acquisition, frais du titre, versements, caisse, cession, analytique, bilan de promotion, contrôles, clôture ; points ouverts D1 à D11 |
