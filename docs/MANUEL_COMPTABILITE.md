# Manuel de procédures — Comptabilité

**Objet** : fixer qui fait quoi, dans quel ordre et avec quelles vérifications pour tenir la comptabilité dans l'ERP, de l'écriture au brouillard jusqu'à la clôture de l'exercice et à l'export du FEC.
**Principe directeur** : une pièce n'est définitive qu'une fois **visée**. Une pièce visée ne se modifie ni ne se supprime : elle se **contre-passe**. Chaque exercice se clôture dans l'ordre, une seule fois, et se verrouille.

> Les libellés d'onglets et de boutons sont ceux du module **Comptabilité**. Le plan et les comptes cités sont des paramètres : les numéros réels dépendent de votre plan comptable et des **Comptes par défaut**. Le plan fourni d'origine suit une numérotation de classes 6 et 7 proche du plan comptable français (ex. 64 personnel, 121/129 résultat) ; si vous importez un plan SYSCOHADA révisé, l'ERP le **détecte** (libellés des comptes 66 et 661 = personnel, 64 = impôts et taxes, 67 = frais financiers ; ou paramètre `referentiel_comptable` = `syscohada` / `pcg`) et le compte de résultat bascule sur les rubriques SYSCOHADA révisé : 60 achats, 61 transports, 62-63 services extérieurs, 64 impôts et taxes, 65 autres charges, **66 personnel**, **67 frais financiers**, 68 dotations, 69 dotations financières ; 70 ventes, 71-72 et 74-75 autres produits, 73 variation de stocks, 77 produits financiers, 78-79 reprises ; HAO en **81 à 86 et 88**, participation 87, **impôt sur le résultat 89**. **Les comptes déjà utilisés ne sont jamais renumérotés** (pièces visées, exercices clos et FEC remis restent intacts). Le Bilan ne dépend pas de la numérotation (classement par sens du solde). La **liasse fiscale** est bâtie sur le SYSCOHADA révisé : avec le plan d'origine, l'ERP prévient avant de la générer. Le compte **890** est un compte technique de liaison (à-nouveaux, bilan d'ouverture) : il n'entre jamais dans le résultat, et un solde non nul apparaît au Bilan comme « Écart de reprise à régulariser ».
> **À faire valider par votre expert-comptable** : le traitement de la TVA sur les débours de titre foncier, le choix des comptes par défaut et le calendrier de clôture. Ce manuel décrit le fonctionnement de l'ERP, il ne se substitue pas à un avis comptable ou fiscal.

---

## 1. Rôles et responsabilités

| Rôle | Qui | Responsabilités principales |
|---|---|---|
| **Comptable** | Droit « saisie » du module Comptabilité | Saisit les écritures, ventile la caisse, lettre les tiers, rapproche la banque, immobilise |
| **Responsable comptable / valideur** | Droit « validation » avec plafond suffisant | Vise les écritures, contrôle les anomalies, supervise les états |
| **Administrateur** | admin | Clôture et rouvre l'exercice, lève un visa (dévalidation), paramètre le plan et les comptes par défaut |
| **Gérant (holding)** | Gérant désigné | Vise les pièces de caisse soumises au circuit de visas : sans ce visa, l'écriture reste au brouillard |
| **Direction** | dg, direction | Consulte les états, arbitre les écarts significatifs |

### Matrice RACI

R = réalise, A = approuve, C = consulté, I = informé.

| Procédure | Comptable | Responsable comptable | Administrateur | Direction |
|---|---|---|---|---|
| COM-01 Paramétrage | C | C | A/R | I |
| COM-02 Écritures automatiques | I | C | – | – |
| COM-03 Saisie manuelle | R | A | – | – |
| COM-04 Tiers et lettrage | R | A | – | – |
| COM-05 Rapprochement bancaire | R | A | – | I |
| COM-06 Immobilisations | R | A | – | – |
| COM-07 Contrôles mensuels | R | A | C | I |
| COM-08 Visa | C | A/R | C | – |
| COM-09 Contre-passation | R | A | – | – |
| COM-10 États financiers | R | A | C | I |
| COM-11 Clôture, COM-12 Réouverture | C | C | A/R | I |
| COM-13 Export FEC | R | A | C | – |

---

## 2. Règles d'or

1. **Une écriture est équilibrée** : total débit = total crédit, au moins une ligne au débit et une au crédit, deux lignes minimum.
2. **Seuls les comptes du plan comptable** sont imputables. Un compte de regroupement (parent) ne s'impute pas : imputer un sous-compte.
3. **Une pièce visée est intangible.** Toute correction passe par une contre-passation. Cela vaut aussi pour les écritures automatiques : modifier ou supprimer un versement dont l'écriture est visée (ou dans un exercice clos) est **refusé**, avec le message correspondant.
4. **Un exercice clos est verrouillé** : aucune écriture, modification ni suppression à une date de cet exercice.
5. **On clôture dans l'ordre**, exercice après exercice, pour que les à-nouveaux reprennent tous les soldes.
6. **Jamais de saisie en double** : un versement souscripteur se saisit dans Paiements, un encaissement espèces dans Paiements (le bon d'entrée de caisse est créé automatiquement), pas en comptabilité.
7. **Le FEC n'est valable que pour des pièces visées** : les pièces restées au brouillard sortent sans date de validation.

---

## 3. Calendrier de travail

| Fréquence | Qui | Action | Où |
|---|---|---|---|
| **Chaque jour** | Comptable | Ventiler les mouvements de caisse clôturés | Caisse › Ventilation |
| **Chaque semaine** | Comptable | Rapprocher la banque, lettrer les tiers | Rapprochement, Tiers |
| **Chaque mois** | Comptable puis responsable | Contrôles mensuels (COM-07), puis visa du mois (COM-08) | Balance, Grand livre, Visa |
| **Chaque trimestre** | Responsable | États périodiques, trésorerie, revue des écarts | États, Trésorerie |
| **Chaque année** | Administrateur | Clôture (COM-11), FEC (COM-13), liasse (COM-10) | Clôture et FEC |

---

## 4. Procédures

### COM-01 — Paramétrer la comptabilité

**Qui** : administrateur. **Où** : Paramètres › Plan comptable, Comptes par défaut, Société.

1. **Plan comptable** : vérifier que chaque compte utilisé existe. Créer les comptes manquants avant de les utiliser.
2. **Comptes par défaut** : renseigner, au minimum, les comptes qui alimentent les écritures automatiques.

| Famille | Exemples de paramètres |
|---|---|
| **Trésorerie** | Banque, caisse, Mobile Money, virement interne entre caisses (585) |
| **Clients** | Client lots (acquéreurs), client foncier |
| **Ventes** | Produit de vente des lots, produit des terrains, TVA collectée, produit des frais de souscription |
| **Fournisseurs et TVA** | Fournisseur, TVA déductible |
| **Paie** | Charges de personnel, personnel rémunérations dues, CNPS, ITS, charges patronales |
| **Caisse** | Écarts de caisse (excédent, manquant) |
| **Foncier** | Honoraires notaire, géomètre, droits d'enregistrement, frais d'actes |
| **Résiliation** | Dette de remboursement, produit de résiliation |

3. **Taux de TVA** : 18 % par défaut, modifiable.
4. **Bilan d'ouverture** : à la reprise d'une comptabilité en cours d'année ou au démarrage, saisir les soldes d'ouverture (onglet Bilan d'ouverture, COM-03 bis).

**[bloquant]** Un compte par défaut manquant interdit l'enregistrement de l'opération qui en dépend (versement, vente, résiliation, transfert de caisse). Le message nomme le paramètre à corriger.

### COM-02 — Contrôler les écritures automatiques

L'ERP génère des écritures sans saisie. Le comptable les **contrôle**, il ne les ressaisit pas.

| Opération | Écriture générée (comptes par défaut) | Journal |
|---|---|---|
| **Versement souscripteur** (apport, mensualité, régularisation) | D Trésorerie (banque, caisse souscripteurs ou Mobile Money selon le mode) — C Client lots | Banque, caisse ou Mobile Money |
| **Frais de souscription** | D Trésorerie — C Produit des frais de souscription | idem |
| **Vente d'un logement** (lot passé « vendu ») | D Client lots — C Produit de vente des lots, au prix du lot | Ventes |
| **Vente d'une parcelle** | D Client lots TTC — C Produit terrain HT — C TVA collectée si terrain viabilisé ; déstockage si le coût de revient est saisi | Ventes |
| **Mouvement de caisse** | Écriture au moment de la ventilation (CAI-07 du manuel Caisse) | Caisse |
| **Résiliation** | D Client lots — C Dette de remboursement et/ou Produit de retenue | Opérations diverses |
| **Immobilisation** | D Compte d'immobilisation — C 481 (à crédit) ou 512 (au comptant) | Opérations diverses |
| **Paie** | Une écriture par salarié (mode détail) ou globale : D charges de personnel et charges patronales — C net à payer (compte individuel 421XXX du salarié, avec son tiers), CNPS, ITS, FDFP. Le **règlement** débite ces mêmes comptes individuels (le compte du salarié se solde) | Paie |
| **Dotation aux amortissements** | D 681 — C compte d'amortissement (28x), au 31/12 | Opérations diverses |
| **Cession foncière** | D compte acquéreur (tiers = la cession) — C produit de cession ; sortie de stock ; encaissement initial ; chaque versement ultérieur a son écriture | Ventes, banque, caisse |

**Contrôles**

- Une opération supprimée ou modifiée à la source **régénère** son écriture (même identifiant) — **sauf si l'écriture est visée ou dans un exercice clos** : l'opération est alors refusée avec un message (paie, cession, versement, dotation). On contre-passe l'écriture, puis on ressaisit.
- **Paie** : un mois dont une écriture est visée ne se régénère ni ne se décomptabilise (sinon la paie serait comptée deux fois en changeant de mode).
- **Cession foncière** : modifier le prix, l'encaissement, la date ou les lots met à jour les écritures de la cession ; la supprimer retire **toutes** ses écritures (vente, sortie de stock, encaissement, recouvrements). L'encaissement initial = total encaissé − versements déjà enregistrés. Un versement d'acquéreur sur un exercice clos est refusé.
- **Dotations** : un seul moteur de calcul pour les biens du promoteur et les immobilisations de la société — prorata temporis au mois de mise en service, bien amorti en totalité (la dernière annuité solde le reliquat), dégressif au barème CGI (1,5 / 2 / 2,5) avec bascule au linéaire. Dotation déjà visée et identique : rien n'est refait ; visée et différente : l'ERP la signale (à contre-passer) ; contre-passée : une écriture de **révision** est créée (suffixe `_r2`).
- Une écriture automatique à une date d'**exercice clos** est refusée : corriger la date à la source.
- Les frais de souscription ne réduisent pas le solde dû par le souscripteur : ils sont comptabilisés en produit.

### COM-03 — Saisir une écriture manuelle

**Qui** : comptable (droit de saisie). **Où** : onglet **Journal** › nouvelle écriture.

| Champ | Règle |
|---|---|
| **Date** | Obligatoire, sur un exercice **ouvert** |
| **Libellé** | Obligatoire |
| **Pièce** | Numéro de la pièce justificative |
| **Journal** | Automatique ou choisi : ventes, achats, banque, caisse, Mobile Money, paie, stocks, opérations diverses |
| **Lignes** | Compte du plan, sens (débit ou crédit), montant strictement positif, libellé facultatif. Deux lignes valides minimum |

L'ERP attribue une **référence** : JL-année-numéro de 5 chiffres. L'écriture est créée **au brouillard**.

**[bloquant]**

- Libellé ou date manquants, moins de deux lignes valides.
- Compte **inconnu** du plan : choisir une suggestion de la liste ou créer le compte au préalable.
- Compte de **regroupement** : imputer un sous-compte.
- Ligne débit ou ligne crédit absente.
- **Déséquilibre** supérieur ou égal à 1 FCFA.
- **Exercice clos** à la date saisie.
- Modification d'une pièce **visée**.

**COM-03 bis — Bilan d'ouverture** : saisir la date, la note et les soldes de reprise (comptes du plan). Un bilan déséquilibré demande confirmation : l'écart est porté par le compte de liaison 890. Impossible sur un exercice clos.

### COM-04 — Tiers et lettrage

**Où** : onglet **Tiers** (acquéreurs 4111, clients 411, fournisseurs 401, personnel 422, autres tiers 461).

1. Vérifier que chaque ligne de compte de tiers porte son **tiers auxiliaire**. Les écritures automatiques (versements, ventes, résiliations) le portent d'office ; en saisie manuelle, la colonne **Tiers** apparaît dès qu'un compte client, fournisseur ou personnel est choisi (une confirmation est demandée si elle reste vide). Le lettrage, les postes ouverts, le Bilan et le FEC en ont besoin.
2. Lancer le **lettrage automatique** de l'exercice : il lettre les correspondances **exactes 1 pour 1** entre un débit et un crédit du **même tiers**, et les **reliquats de solde nul** (un tiers globalement soldé reçoit une seule lettre). La lettre est portée par la **ligne**, jamais par l'écriture entière. Une écriture lettrée ne se modifie plus : délettrer d'abord.
3. Consulter les **postes ouverts** (non lettrés) : par tiers, nombre de lignes, dernier mouvement, solde ouvert. Le total des soldes débiteurs est le montant à recouvrer, celui des soldes créditeurs le montant à payer.
4. Le **délettrage** retire toutes les lettres de l'exercice, sans modifier les écritures.

**Contrôle** : les postes ouverts doivent s'expliquer (échéance en cours, litige connu). Un poste ancien sans explication est une anomalie.

### COM-05 — Rapprochement bancaire

**Qui** : comptable. **Où** : onglet **Rapprochement**.

1. Choisir le **compte de banque** et la **période**.
2. Comparer, côte à côte, les **écritures du compte de banque** et les **lignes du relevé**.
3. **Pointer** chaque écriture retrouvée sur le relevé (case à cocher). Les lignes pointées passent en « rapproché ».
4. Expliquer les **écritures non rapprochées** (chèque en circulation, virement non encore passé) et les lignes de relevé sans écriture (frais bancaires, encaissement non saisi).
5. Comparer les totaux débits et crédits des deux côtés.

**Fréquence** : chaque semaine pour les comptes actifs, au minimum chaque mois.

### COM-06 — Immobilisations et amortissements

**Qui** : comptable. **Où** : onglet **Amortissements**.

1. **Enregistrer un bien** : désignation, valeur d'origine, date de début, durée (25 ans par défaut, personnalisable), méthode (linéaire par défaut), valeur résiduelle, division.
2. Choisir le **compte d'immobilisation** et le **compte d'amortissement**.
3. Choisir la **contrepartie** : 481 si le bien est acquis à crédit, 512 s'il est payé comptant. L'ERP génère l'écriture d'acquisition.
4. **Dotations de l'exercice** : consulter l'annuité, l'amortissement cumulé et la valeur nette comptable de chaque bien. L'export CSV fournit le tableau.

**[bloquant]** Date d'acquisition sur un exercice clos : le bien est créé mais l'écriture est refusée ; corriger la date.

### COM-07 — Contrôles mensuels

À faire **avant** le visa du mois.

| Contrôle | Où | Ce qu'on vérifie |
|---|---|---|
| **Balance** | Balance | Équilibre général (total des débits = total des crédits) ; diagnostic des écarts |
| **Grand livre** | Grand livre | Détail des mouvements d'un compte sensible (clients, banque, caisse, TVA) |
| **Brouillards de caisse** | Brouillards | Chaque caisse du mois est clôturée, ventilée, et ses écarts sont expliqués |
| **Trésorerie** | Trésorerie | Soldes banque, caisse, Mobile Money cohérents avec les relevés et les comptages |
| **Tiers** | Tiers | Postes ouverts expliqués |
| **Comptes hors plan** | Balance ou alertes | Aucun compte inconnu du plan |
| **Audit** | Audit IA | Anomalies relevées à examiner (aide à la revue, non décisionnelle) |

#### Contrôles des écritures (bouton 🔎 Contrôles)

**Où** : Comptabilité › Écritures › **🔎 Contrôles**. À lancer avant le visa du mois. Cinq onglets :

| Onglet | Ce qu'il repère | Action |
|---|---|---|
| **Dates** | Date absente, illisible, impossible, année improbable, datée du futur, ou avec une heure | Corriger ou normaliser la date ; les dotations et écritures prévues datées du futur sont signalées à part |
| **Doublons** | Plusieurs écritures de même date, compte, montant et libellé | Annuler le doublon par contre-passation (COM-09) |
| **Extournes de commissions** | Extournes non synchronisées avec le cloud | Régulariser (synchronisation) ; l'extourne n'est pas à recréer |
| **Sans division** | Pièces rattachées à aucune division (entité juridique) : elles sortent des états, de la TVA et de la clôture de chaque division. Classées en : rattachables (division déduite du programme, du client ou du lot), visées, sur exercice clos, à arbitrer | **Rattacher** les pièces déductibles (non visées, exercice ouvert) ; choisir la division à la main pour les autres ; une pièce visée se corrige par contre-passation |
| **Comptes de TVA** | Comptes de TVA par défaut manquants ou ambigus (le plan interne appelle 443 la TVA facturée, 444 la TVA récupérable, 445 la TVA à décaisser) | Choisir le bon compte dans les paramètres : l'ERP ne convertit rien automatiquement |

Une pièce générée par l'application reçoit désormais sa division à l'enregistrement quand elle porte un programme, un client ou un lot. À la saisie manuelle, avec plusieurs divisions, un message prévient si aucune division n'est choisie. Aucune autre correction n'est automatique : chaque ligne se traite après vérification, et une pièce visée se corrige par contre-passation.

### COM-08 — Viser les écritures

**Qui** : valideur (droit de validation du module Comptabilité, plafond couvrant la plus forte pièce du périmètre). **Où** : **Visa des écritures**.

1. Choisir le **périmètre** : année, journal, division.
2. L'ERP contrôle chaque pièce non visée. Une pièce est **bloquante** si :
   - une ligne n'a pas de compte ;
   - un compte est un compte de regroupement ;
   - l'écriture est déséquilibrée ;
   - la pièce vient d'un bon de caisse du circuit de visas et le **visa du Gérant** manque.
3. Corriger les anomalies (onglet **Anomalies**), puis relancer.
4. Confirmer : les pièces visables deviennent **définitives**, avec date et auteur du visa.

**Dévalidation (exceptionnelle)** : réservée à l'administrateur, **motif obligatoire**, tracée dans l'historique de la pièce. Elle remet les pièces du périmètre au brouillard.

### COM-09 — Corriger une pièce visée : la contre-passation

**Qui** : comptable (droit de saisie). **Où** : écriture visée › **Contre-passer**.

1. Saisir la **date** de la contre-passation. Si la date du jour tombe sur un exercice clos, l'ERP propose le 1er janvier de l'exercice suivant.
2. Saisir le **motif**.
3. L'ERP génère l'**écriture inverse** (débits et crédits échangés), numérotée CP-référence, et la relie à la pièce d'origine dans les deux sens.
4. Saisir ensuite la **bonne écriture**.

**[bloquant]** Date sur un exercice clos, pièce déjà contre-passée.

### COM-10 — États financiers et liasse

| État | Contenu |
|---|---|
| **Bilan** | Actif et passif de l'exercice. Chaque compte (par tiers pour les comptes collectifs) est classé à l'actif s'il est débiteur, au passif s'il est créditeur, sans compensation ; amortissements (28-29), trésorerie négative et comptes de classe 8 compris. Actif et passif ne diffèrent que d'un déséquilibre d'écriture (dans ce cas, utiliser « Diagnostiquer l'écart » de la Balance). L'état imprimé reprend le même calcul que l'écran. |
| **Compte de résultat** | Charges et produits, en **soldes nets** (une contre-passation, un avoir ou un rabais réduit la charge ou le produit). Le résultat avant impôt est égal à celui du Bilan ; seul l'impôt sur les sociétés estimé (tant qu'il n'est pas comptabilisé au 693) les distingue. |
| **Trésorerie** | Situation et prévisions |
| **Analytique** | Ventilation par programme et par division |
| **Intragroupe** | Flux inter-divisions et conventions réglementées (dossier du commissaire aux comptes) |
| **États périodiques** | États sur période libre |
| **Liasse fiscale** | Fiche d'identification, bilan, compte de résultat, tableau des flux de trésorerie, notes annexes, états supplémentaires DGI |

**Avant d'éditer les états de fin d'année** : toutes les pièces de l'exercice sont visées, les rapprochements et le lettrage sont faits, les amortissements sont comptabilisés.

### COM-11 — Clôturer l'exercice

**Qui** : administrateur (droit de validation du module). **Où** : **Clôture et FEC**.

**Prérequis**

1. **Toutes les pièces de caisse** de l'exercice ont reçu le visa du Gérant, le cas échéant.
2. L'exercice précédent est **déjà clôturé** (ou couvert par un bilan d'ouverture). Sinon l'ERP avertit : les à-nouveaux ne reprendraient pas les soldes antérieurs.
3. **Toutes les pièces de l'exercice sont visées** et **aucune n'est déséquilibrée** : l'ERP refuse la clôture sinon (une pièce au brouillard sortirait au FEC sans date de validation).
4. Les contrôles mensuels sont terminés.
5. **Aucun bilan d'ouverture n'existe déjà pour l'exercice suivant** (référence `BO-N+1`) : sinon la clôture est refusée, car ses à-nouveaux s'ajouteraient à l'ouverture existante. Supprimer ce bilan d'ouverture si la clôture doit le remplacer. Checklist détaillée année par année : `docs/CHECKLIST_CLOTURE_KONE.md`.

**Déroulement**

1. Choisir l'**année** et, si besoin, la **division** (clôture par entité) ou « toutes divisions » (consolidé).
2. Confirmer **deux fois**.
3. L'ERP :
   - solde chaque compte de gestion (classes 6, 7 **et 8**) mouvementé ;
   - détermine le **résultat** et le porte sur le compte du plan : 131 (bénéfice) / 139 (perte), ou 121 / 129 si c'est la numérotation de votre plan ; à défaut, 131 / 139 sont créés au plan ;
   - génère l'**écriture de clôture** au 31 décembre (journal CLO) ;
   - génère les **à-nouveaux** au 1er janvier suivant (journal AN) : une écriture par compte de bilan, **une ligne par tiers** pour les comptes collectifs (chaque souscripteur retrouve son solde, sans compensation), équilibrée par le compte de liaison 890 ;
   - **vise d'office** les pièces de clôture et d'à-nouveaux ;
   - **verrouille** l'exercice.

À partir de la clôture, le Bilan et la liasse repartent des à-nouveaux : l'historique antérieur n'est plus recompté.

**[bloquant]** Réservé à l'administrateur. Exercice déjà clôturé (pas de seconde clôture). Pièce au brouillard ou déséquilibrée : clôture refusée. Pièces de caisse sans visa du Gérant : clôture refusée.

### COM-12 — Rouvrir un exercice

**Qui** : administrateur. Opération **exceptionnelle**.

0. **Ordre** : on rouvre du plus récent au plus ancien. Si l'exercice suivant est clôturé, la réouverture est **refusée** (ses écritures reposent sur les à-nouveaux).
1. Confirmer. L'ERP **supprime** l'écriture de clôture et les à-nouveaux du périmètre et lève le verrou.
2. Passer les corrections nécessaires.
3. **Clôturer de nouveau** sans attendre, pour reconstituer les à-nouveaux.

À éviter dès que des états ont été remis à un tiers : préférer une contre-passation sur l'exercice ouvert.

### COM-13 — Exporter le FEC

**Où** : **Clôture et FEC** › **Exporter le FEC**.

1. Choisir l'année (et la division).
2. L'ERP produit un fichier texte à séparateur `|` : journal (celui de l'écriture, sinon déduit de ses comptes), numéro d'écriture, date, compte et libellé, **tiers auxiliaire** (code dossier du souscripteur), **pièce justificative saisie**, libellé, débit, crédit, **lettre de la ligne**, **date de validation**, une ligne par ligne comptable. Nom du fichier : identifiant fiscal, FEC, année.
3. **Vérifier** avant remise : toutes les pièces sont visées. Une pièce au brouillard sort **sans date de validation**, ce qui la rend rejetable en contrôle.

---

## 5. Contrôles et blocages

| Contrôle | Effet |
|---|---|
| Écriture déséquilibrée | Enregistrement refusé |
| Compte inconnu du plan | Enregistrement refusé |
| Compte de regroupement | Enregistrement refusé |
| Date sur un exercice clos | Création, modification et suppression refusées |
| Pièce visée | Modification et suppression refusées ; contre-passation seule. Même règle pour les écritures automatiques : un versement dont l'écriture est visée ou dans un exercice clos ne se modifie ni ne se supprime |
| Écriture lettrée | Modification refusée (délettrer d'abord) |
| Ligne de compte de tiers sans tiers auxiliaire (saisie manuelle) | Confirmation demandée |
| Compte par défaut manquant | Opération automatique refusée, paramètre nommé |
| Visa : ligne sans compte, compte parent, déséquilibre, visa du Gérant manquant | Pièce non visable |
| Visa : plafond insuffisant | Visa refusé |
| Dévalidation, clôture, réouverture | Administrateur uniquement |
| Clôture avec pièces de caisse sans visa du Gérant | Clôture refusée |
| Clôture sans exercice précédent clôturé ni bilan d'ouverture | Avertissement, confirmation demandée |
| Clôture avec pièce au brouillard ou déséquilibrée, ou exercice déjà clôturé | Clôture refusée |
| Réouverture alors que l'exercice suivant est clôturé | Réouverture refusée |

---

## 6. Traçabilité

| Événement | Où il est conservé |
|---|---|
| Création et modification d'une écriture | Écriture (référence, dates), journal d'actions |
| Visa | Écriture (date et auteur du visa), journal d'actions |
| Dévalidation | Historique de la pièce (date, auteur, motif, visa levé) |
| Contre-passation | Écriture inverse CP, lien dans les deux sens, journal d'actions |
| Lettrage et délettrage | Lettre sur la ligne d'écriture |
| Clôture et à-nouveaux | Écritures CLO et AN, verrou de l'exercice |
| Export FEC | Fichier remis, avec les dates de validation des pièces |

---

## 7. Erreurs fréquentes

| Symptôme | Cause probable | Action |
|---|---|---|
| « Écriture déséquilibrée » | Montants débit et crédit différents | Corriger les lignes |
| « Compte inconnu du plan » | Faute de frappe ou compte non créé | Choisir une suggestion ou créer le compte |
| « Compte de regroupement non imputable » | Compte parent saisi | Imputer un sous-compte |
| « Exercice clôturé » | Date sur un exercice verrouillé | Choisir une date sur un exercice ouvert, ou rouvrir (exceptionnel) |
| « Écriture validée — modification interdite » | Pièce visée | Contre-passer, puis ressaisir |
| « Versement non modifiable / Suppression impossible » | L'écriture du versement est visée ou dans un exercice clos | Contre-passer l'écriture, puis saisir le versement correct |
| « Clôture impossible : … pièce(s) au brouillard » | Pièces non visées | Comptabilité › Visa des écritures, puis relancer |
| « Réouverture refusée » | L'exercice suivant est clôturé | Rouvrir d'abord l'exercice le plus récent |
| Versement non enregistré, « paramétrage comptable manquant » | Compte par défaut absent | Renseigner le compte nommé |
| Pièce non visable | Compte absent, parent, déséquilibre ou visa du Gérant manquant | Corriger dans l'onglet Anomalies |
| Clôture refusée | Pièces de caisse sans visa du Gérant | Faire viser les pièces |
| À-nouveaux incomplets | Exercice intermédiaire jamais clôturé | Clôturer l'exercice sauté, ou saisir un bilan d'ouverture |
| Balance déséquilibrée | Écriture ancienne ou importée incohérente | Utiliser le diagnostic de la balance, corriger par contre-passation |
| FEC rejeté en contrôle | Pièces au brouillard | Viser les pièces avant l'export |

---

## 8. Liste de contrôle

**Fin de mois**

1. Caisses clôturées et ventilées, écarts expliqués.
2. Banque rapprochée, tiers lettrés, postes ouverts expliqués.
3. Balance équilibrée, aucun compte hors plan.
4. Écritures du mois visées.

**Fin d'exercice**

1. Toutes les pièces de l'exercice visées, y compris le visa du Gérant sur la caisse.
2. Amortissements de l'exercice comptabilisés.
3. Rapprochements bancaires et lettrage terminés.
4. États financiers et liasse vérifiés avec l'expert-comptable.
5. Exercice clôturé, à-nouveaux générés, résultat contrôlé.
6. FEC exporté et conservé.
7. Sauvegarde des données effectuée.

---

## 9. Suivi des révisions

## Comptabilité analytique : rattachement et rattrapage (novembre 2026)

**Constat du 30/11/2026 (projet MENCO HOLDING, exercice courant)** : 1 059 écritures de charges ou produits sur 1 736 n'étaient rattachées à aucun programme, aucune opération foncière et aucune section, soit **93,8 M FCFA sur 161,6 M de charges (58 %)** ; les 848 écritures issues de la ventilation de caisse n'avaient **aucun** rattachement. Elles apparaissaient sous « Général / Siège » (axe programme) ou « Non affecté » (axe section) et faussaient le résultat par programme.

**À la saisie**
- **Bon de caisse** : bloc facultatif « Rattachement analytique » (programme ou opération foncière, dossier foncier, section). Choisir un dossier foncier fixe la parcelle et, à défaut, le programme de cette parcelle. L'écriture de ventilation reprend ces champs (`programme_id`, `operation_id`, `section_analytique`, `dossier_id`, `parcelle_id`) ; modifier le bon régénère l'écriture en les conservant. Rien n'est inventé : champ vide = absent.
- **Frais du titre foncier** : l'écriture porte désormais le dossier, la parcelle et le programme de la parcelle.

**Sur l'existant** (Comptabilité › Analytique) : un bandeau affiche le nombre d'écritures sans axe, les montants et le pourcentage des charges de l'exercice. **📊 Rattacher…** ouvre une liste filtrable (libellé, référence, origine) : on coche, on choisit programme / opération et section, on applique. Les écritures **visées ou d'un exercice clos sont grisées et refusées** (écriture corrective en comptabilité). Pour une ventilation de caisse, le bon est mis à jour avec la même affectation. Journal : `ANALYTIQUE_RATTACHEMENT`.

**Règles de ventilation avec rattachement par défaut** (Caisse › ⚙️ Configurer les règles) : une règle « mot-clé → compte » peut porter un programme ou une opération et une section. À la ventilation (automatique ou manuelle), l'écriture **et le bon** reçoivent ce rattachement, **à trois conditions** : le mouvement est ventilé sur le compte de la règle (un autre compte choisi à la main n'hérite de rien), le bon n'a aucun rattachement saisi, et il n'a pas été rattaché à la main (marqué « manuel » dès qu'on modifie son rattachement). Les règles existantes continuent de fonctionner sans changement. Dans « Rattacher… », **⚡ Appliquer les règles de ventilation** rattache d'un coup les écritures de caisse sans axe correspondant à une règle (hors manuelles et visées).

### TVA par division

Chaque division est une entité juridique (NCC, RCCM propres) : elle déclare, liquide et reporte son crédit de TVA seule.

- **🧾 Déclaration de TVA → Entité déclarante** : choisir la division. Le calcul, le crédit reporté, le rapprochement et l'impression (NCC, RCCM, raison sociale de la division) ne portent que sur ses pièces.
- **Toutes** (≥ 2 divisions) : lecture seule. La liquidation exige une division.
- **Pièces sans division** : calculées à part, à affecter avant de déclarer (Contrôles → Sans division).
- **Liquidation** : une pièce `TVA-AAAAMM-Dn` par division et par mois, rattachée à la division (clôture de l'exercice de la division respectée).
- **Reprise** : les déclarations antérieures (sans division) ne sont pas réparties. Le crédit reporté d'une division démarre à 0 : saisir une régularisation d'ouverture si l'entité avait un crédit, après avis de l'expert-comptable.

### Numérotation par division

Avec ≥ 2 divisions, chaque entité a sa séquence continue : `JL-2026-D1-00001`, `JL-2026-D2-00001`. Le code `Dn` est attribué une fois à la division. Entité unique : format inchangé.

- Appliquée aux écritures manuelles (JL), dès que la division est choisie ou déduite.
- Les pièces automatiques (commissions, encaissements, stock…) gardent la séquence commune : leur division est affectée après coup.
- Les références déjà émises ne changent pas. Une séquence n'est jamais réutilisée, même après suppression.

### Opération intragroupe (assistant)

**Comptabilité → Intragroupe → Registre des flux → ➕ Opération intragroupe.** Une opération entre deux divisions passe d'un seul geste en deux pièces miroir, une par division.

| Nature | Division A (émettrice) | Division B (bénéficiaire) |
|---|---|---|
| Avance ou remboursement de trésorerie | D liaison / C trésorerie | D trésorerie / C liaison |
| Refacturation de charges ou prestation | D liaison TTC / C produit HT / C TVA collectée | D charge HT / D TVA déductible / C liaison TTC |

- **En ligne**, l'assistant appelle la fonction serveur `passer_operation_intragroupe` (`supabase/intragroupe_miroir.sql`) : les deux pièces sont créées ensemble ou pas du tout. Fonction non installée, session sans droit ou hors ligne : repli local, synchronisation habituelle. Réseau coupé pendant l'appel : résultat incertain, contrôler le registre avant de recommencer.
- Mêmes date, montant et libellé ; `intra_id` commun ; numérotation propre à chaque division ; pièces en brouillard, visées par chaque entité.
- Refus si les deux divisions sont identiques, si l'exercice d'une des deux est clos, ou si le montant est nul.
- La TVA déductible de B suit le circuit normal : enregistrer la FNE de A dans « Justif. TVA ».
- Bandeau d'alerte : pièces sur comptes de liaison saisies hors assistant (contrepartie non garantie). La matrice de réciprocité reste le contrôle de fond.
- Le compte **451 Groupe et associés** (seul compte de liaison du plan interne) est surveillé par défaut. Comptes de détail fournis : **4511** (société mère / holding), **4512** (filiales et sociétés apparentées) ; **585** Virements de fonds (transit). Intérêts : **661** (charge), **761** (produit). Un plan comptable déjà figé par import « remplacer » ne reçoit pas ces comptes : les créer au Paramétrage. Comptes à valider avec l'expert-comptable.
- Non traité : élimination des marges internes (stocks, cessions d'immobilisations), à saisir en élimination manuelle.

### Cession interne d'une parcelle en stock (Menko SARL → Menko Building)

Fonction serveur `passer_cession_interne_parcelle` (`supabase/intragroupe_cession_parcelle.sql`, appliquée en production le 14/12/2026 après essai sur branche). Bouton : **Comptabilité → Intragroupe → Registre des flux → ➕ Opération intragroupe**, nature « Cession interne d'une parcelle en stock ». Deux pièces miroir en brouillard, atomiques, même `intra_id` que le registre intragroupe.

| Pièce | Écritures |
|---|---|
| Cédant (Menko SARL) | D liaison TTC / C **7013** produit HT / C TVA collectée ; D **6031** / C stock **3111** (coût de revient sorti) |
| Acquéreur (Menko Building) | D **6013** achat HT / D TVA déductible / C liaison TTC ; D stock **3111** / C **6031** (entrée au prix de cession) |

- Le terrain reste **en stock** chez l'acquéreur (promoteur-constructeur) : jamais en classe 22.
- Prix de marché exigé (parties liées). Prix sous le coût de revient : alerte « justifier le prix ».
- Refus : divisions identiques, coût de revient absent, compte de la mauvaise classe (stock 3x, variation 603x, produit 70x, achat 60x), TVA sans comptes, date future.
- **Marge interne** (prix − coût) tracée sur les deux pièces (`intra_marge`) ; vue `v_intragroupe_marge_stock` : à **éliminer en consolidation** tant que le stock n'est pas vendu hors groupe.
- Contrôle : `v_intragroupe_reciprocite` doit rester vide.
- Non couvert : droits de mutation et frais de conservation foncière (D7 de la note expert-comptable), encours de construction chez Menko Building (34/734).
- Comptes (liaison 451x vs 4112/4012, 7013/6013) : à valider avec l'expert-comptable.

### Encours de construction (34 / 734)

**Comptabilité → Régularisations de fin d'exercice → 🏗️ Encours de construction.** Les charges de construction restent en classe 6, rattachées au programme (`programme_id`). Au 31 décembre, l'assistant constate le **stock final** de chaque programme.

| Élément | Règle |
|---|---|
| Stock final | Charges incorporables cumulées du programme − coût de construction des lots vendus, plancher 0 |
| Coût d'un lot vendu | `lot._coutBati`, à défaut `lot.cout_revient`. Lots « terrain » ignorés (déstockage propre) |
| Constatation (31/12) | D stock **34x** / C variation **734** ; programme « terminé » : D **36x** / C **736** |
| Extourne (1er janvier N+1) | Écriture inverse, passée avec la constatation. Le résultat reçoit charges − variation du stock |
| Charges exclues par défaut | 601 achat de terrain, 603, 64, 65, 67, 69 (`DATA.params.encours_exclus` pour changer) |
| Terrain | Non incorporé : il reste en stock 3111 jusqu'à sa vente |

- Comptes : Paramètres → Comptes par défaut (`encours_stock`, `encours_variation`, `produits_finis_stock`, `produits_finis_variation`). Les classes sont contrôlées : stock en 3x, variation en 73x. Un compte 712 est refusé.
- Écritures en brouillard, idempotentes (relancer met à jour, jamais de doublon). Pièce visée ou exercice clos : jamais modifiée (contre-passer).
- Alerte « lot(s) sans coût » : un lot vendu sans coût de revient ne réduit pas le stock, qui est alors surévalué.
- **Incohérence du plan comptable par défaut** : il utilise 331 (produits en cours), 341 (produits finis), 351, 361 et 712 (variation). Dans le SYSCOHADA révisé, 34 = produits en cours, 36 = produits finis, 73 = variation des stocks de biens produits, 71 = subventions. Ces comptes existants ne sont pas modifiés. Les écritures d'entrée de stock des lots fonciers (`stock_lots_*`) les utilisent encore. À aligner avec l'expert-comptable (décision D12).
- Non traité : charges sans `programme_id` (hors encours), frais financiers incorporés, terrain incorporé à l'encours, produit à l'avancement avec coût à l'avancement.

### Versements, frais de souscription et ventes (règles métier)

| Situation | Écriture |
|---|---|
| Versement avant la vente du lot | D trésorerie / C **419 Clients créditeurs — avances reçues** (acompte) |
| Vente du lot (passage à « vendu ») | Vente D client / C produit, puis **reclassement** D 419 / C client des avances reçues du lot (`RA-<lot>`) |
| Versement après la vente | D trésorerie / C client |
| Frais de souscription (TVA « Oui », défaut) | D trésorerie TTC / C produit HT / C TVA collectée |
| Frais de souscription (TVA « Non ») | D trésorerie / C produit |

- Le compte d'avances se règle par `comptes_defaut.client_acomptes` (défaut **419**) ; la TVA des frais utilise le compte de TVA collectée des terrains et le taux paramétré.
- Réglage : Paramètres → Société → Paramètres comptables → « TVA sur les frais de souscription ». Sans compte de TVA collectée paramétré, les frais sont passés sans TVA et un avertissement s'affiche.
- Le reclassement se recalcule si un versement est modifié après la vente, et disparaît si la vente est annulée.
- Parcelle vendue sans coût de revient ou sans compte de stock : avertissement « marge surévaluée ».
- Les écritures déjà passées ne changent pas : seules les nouvelles suivent ces règles.
- **Non traité** : constatation du produit des logements à l'avancement, TVA des logements (régime à confirmer avec l'expert-comptable).

### Division du foncier

Toute la filière foncière (opérations d'aménagement, parcelles, cessions, acquisitions, stocks fonciers) relève d'une seule entité : **Menko SARL**.

- La division du foncier se règle dans **Contrôles des écritures → Sans division → « Division du foncier »**. À défaut, l'ERP retient la seule division dont le nom contient « menko » et « sarl ».
- Une pièce foncière sans division reçoit cette division, quel que soit son programme.
- Les pièces foncières déjà rattachées à une autre division, non visées et sur exercice ouvert, se réaffectent d'un clic (« Réaffecter »). Les pièces visées et celles des exercices clos ne sont jamais touchées : contre-passation.
- Les ventes de lots et de logements des programmes suivent la division de leur programme, pas celle du foncier.

### Filtre par division

Le sélecteur **🏢 Toutes divisions** en tête de la comptabilité s'applique à tous les états : journal, balance, grand livre (et son intervalle), compte de résultat, bilan, trésorerie, état périodique, état du journal, tiers 461/462 et totaux de personnel.

- **Une division** : seules ses pièces comptent. Le sélecteur s'affiche en gras et cerclé quand un filtre est actif.
- **⚠️ Pièces sans division** : les pièces sans division (ou rattachées à une division supprimée), à rattacher via Contrôles → Sans division.
- Un utilisateur limité à sa division ne peut pas changer de filtre.
- L'export FEC et la clôture ont leur propre choix de division.

**Non fait** : contrôle « charges analytiques d'un programme ↔ bilan de promotion » (les deux ne mesurent pas la même chose : stock, calendrier, TVA ; à cadrer avec l'expert-comptable).

| Version | Date | Auteur | Objet |
|---|---|---|---|
| 1.0 | Octobre 2026 | | Création |
| 1.1 | Octobre 2026 | | Contrôles des écritures (dates, doublons, extournes de commissions, comptes de TVA par défaut) |
| 1.2 | Décembre 2026 | | Onglet « Sans division » des contrôles, division déduite à l'enregistrement |
| 1.3 | Décembre 2026 | | TVA déclarée, liquidée et reportée par division |
| 1.4 | Décembre 2026 | | Numérotation des écritures par division |
| 1.5 | Décembre 2026 | | Assistant d'opération intragroupe, compte 451 surveillé par défaut |
| 1.6 | Décembre 2026 | | FEC : numérotation des écritures déterministe (date, création, référence, id) |
| 1.7 | Décembre 2026 | | Avances reçues (419) et reclassement à la vente, TVA sur frais de souscription, alerte coût de revient |
| 1.8 | Décembre 2026 | | Division du foncier (Menko SARL) : rattachement automatique et réaffectation |
| 1.9 | Décembre 2026 | | Filtre par division étendu à tous les états, option « Pièces sans division » |

### Changement d'année ou de division
Le choix de l'année ou de la division, en haut de la page, recalcule l'onglet ouvert (Comptes tiers avec son sous-onglet, Relations intragroupe, Rapprochement, Versements, Brouillards, Clôture, Bilan d'ouverture, Amortissements). La déclaration de TVA s'ouvre sur la division choisie.

### Bilan d'ouverture par division
- Un bilan d'ouverture se saisit entité par entité : sélecteur « Entité concernée » en haut de l'onglet (relié au sélecteur de la page).
- « Toutes divisions » : saisie refusée. « Sans division » : pièces hors groupe.
- Chaque division s'équilibre séparément (compte de liaison 890).
- Exercice clôturé pour la division : enregistrement et suppression refusés.
- L'alerte « à-nouveaux automatiques déjà générés » ne concerne que la division choisie.

### TVA non récupérable : incorporation au coût
À la liquidation, la TVA non déductible (quote-part du prorata, pièces sans FNE en politique stricte) s'ajoute au coût de l'élément acheté : débit du compte de charge, de stock ou d'immobilisation de la pièce d'origine, au prorata de son montant. Exemple : prorata 80 %, achat 605 (TVA 180) et immobilisation 241 (TVA 900) → 36 en 605, 180 en 241.
- Case « Incorporer la TVA non récupérable au coût » dans la déclaration de TVA (cochée par défaut). Décochée : tout va au compte technique unique (6461 par défaut, paramétrable).
- Pièce sans compte de classe 2, 3 ou 6 débité : part reprise au compte technique.
- Aucune autre écriture n'est modifiée : le détail par compte de TVA déductible reste soldé en totalité.

### Division et année : couverture par onglet
| Onglet | Division | Année |
|---|---|---|
| Journal, Balance, Grand livre, Bilan, Résultat, Trésorerie, État périodique, Clôture & FEC, Bilan d'ouverture, TVA | oui | oui |
| Comptes tiers 411, 4111, 422, 401, 44x, 461, Échéances, indicateurs | oui (client = division de son programme ; cession = division du foncier ; employé = sa fiche) | soldes cumulés à ce jour |
| Versements | oui | exercice choisi (sauf période saisie) |
| Amortissements | oui | exercice choisi |
| Rapprochement bancaire (côté comptabilité) | oui | exercice choisi si aucun mois |
| Analytique | oui | oui |
| Régularisations | chaque régularisation porte sa division ; saisie refusée sur « Toutes divisions » | oui |
| Relations intragroupe | sans objet (flux entre divisions) | oui |
| Factures à ventiler, Brouillards caisse | sans division à ce stade / sélecteur propre | — |
Les régularisations saisies avant cette version n'ont pas de division : elles apparaissent sous « Toutes » et « Sans division ».

### TVA sur la vente d'un logement
- Fiche du lot (logement) : case « Vente soumise à TVA » et choix du prix saisi en TTC ou HT. Case décochée (défaut) : vente exonérée ou hors champ, comportement inchangé.
- Case cochée : débit client TTC, crédit produit HT, crédit TVA collectée. Le taux est celui des Paramètres (taux TVA des terrains, sinon taux par défaut) ; le compte est `logement_tva_collectee` s'il est paramétré, sinon le compte de TVA collectée des terrains.
- La TVA collectée alimente la déclaration de TVA du mois et la division du programme.
- Reste à traiter : constatation du produit à l'avancement des travaux et sortie de coût des logements (pas de compte de stock logement paramétré à ce jour).

### Numéros de pièce uniques
- Deux postes peuvent attribuer la même référence (le numéro est calculé sur la copie locale). Si la base refuse une référence déjà prise, la pièce reçoit automatiquement le numéro libre suivant et repart ; l'ancienne référence est conservée dans la pièce (`ref_precedente`) et un message l'indique.
- L'index unique côté base est préparé, non appliqué : `supabase/compta_ref_unique.sql` (ordre : publier l'application, vérifier qu'il n'y a aucun doublon, créer l'index). Il ne couvre que les références numérotées ; les références répétées par nature (BO-2026, AN-2026) sont exclues.

### Produit des ventes de logements à l'avancement des travaux
- Paramètres › « Constatation du produit des ventes de logements » : **À la vente** (défaut, comportement historique : 100 % du prix en produit) ou **À l'avancement**.
- À l'avancement, une nouvelle vente débite le client du prix TTC, crédite le produit de la part acquise (prix HT × avancement du programme), le solde en **produits constatés d'avance (477)** et la TVA collectée. Exemple : prix 11 800 TTC, avancement 40 % → 702 : 4 000, 477 : 6 000, TVA : 1 800.
- Fin de période : Comptabilité › Régularisations › **Produit à l'avancement**. Pour chaque programme : avancement calculé (dernière situation de chaque marché, pondérée par le montant) modifiable, date, « Constater ». L'écriture OD (477 / produit) ne passe que l'écart ; un avancement revu à la baisse passe l'écriture inverse. Rejouer à la même date remplace l'écriture.
- Supprimer la vente supprime aussi ses écritures d'avancement. Les ventes déjà comptabilisées à la vente ne changent pas.
- Hors périmètre : sortie du coût de revient des logements (pas de compte de stock logement) ; à arbitrer avec le cabinet pour la méthode retenue.

## Parcelle acquise par convention : contrepartie en nature

Les propriétaires cèdent des lots au promoteur (l'opérateur reçoit des lots et n'en remet pas) en échange de la viabilisation de leur part. C'est un échange : le promoteur n'acquiert pas à prix zéro.

**Coût d'acquisition des lots reçus** = valeur de la contrepartie (viabilisation due) + prix en numéraire + frais directs (mutation, bornage, notaire).

| Saisie (Foncier › Parcelle › Financier) | Valeur |
|---|---|
| Viabilisation due aux propriétaires | Coût estimé des travaux promis ; à défaut, juste valeur des lots reçus |
| Justificatif | Obligatoire : convention, expertise ou prix de marché |

**Écriture d'acquisition** (stock ou immobilisation) : débit stock / achat (ou 22) pour le coût total ; crédit contrepartie acquisition pour la part en numéraire ; crédit **contrepartie en nature** (Paramètres › Comptes par défaut, compte 4xx : dette envers les propriétaires) pour la part en nature. Sans compte dédié : repli sur la contrepartie acquisition.

**Exécution** (fiche parcelle › Financier › « ➕ Constater l'exécution ») : viabilisation réalisée = D 4xx contrepartie en nature / C 706 (compte « Produit de la viabilisation », Paramètres). Brouillons ; montant ≤ reste dû ; exercice clos ou pièce visée refusés ; annulation (✕) supprime le règlement et son écriture. TVA sur l'échange (livraison à soi-même) : à valider avec l'expert-comptable.

**Surface reçue par l'opérateur** (fiche parcelle › Identification) : pour une parcelle de convention, part cédée par les propriétaires (≤ superficie totale). Vide : surface totale. Elle sert de base au prorata du coût de revient (cession à un tiers, cession interne à une division) et à la surface disponible à la cession.

## Cession interne de plusieurs biens en une opération

Comptabilité › Intragroupe › ➕ Opération intragroupe › « Cession interne d'une parcelle en stock ». La division émettrice fixe la liste : parcelles non morcelées en stock (filière foncière) et lots / îlots non vendus de ses programmes. Recherche, cases à cocher, « Tout cocher (affichés) » (150 biens maximum affichés).

- Lot : cédé en entier. Parcelle : surface cédée modifiable (coût au prorata de la surface détenue par l'opérateur). Coût de revient modifiable par bien (obligatoire).
- Totaux (surface, coût) calculés ; le prix de cession HT est global. Une seule paire de pièces miroir (cédant / acquéreur) ; les biens (identifiant, surface, coût) sont tracés sur les deux pièces.
- Chaque bien est marqué cédé (`cession_interne`) ; la surface restante d'une parcelle reste proposée.
- Le morcellement d'une parcelle non morcelée cédée est réalisé par l'entité acquéreuse.
- Serveur : fonction v2 `passer_cession_interne_parcelle(…, p_biens)` (supabase/intragroupe_cession_parcelle.sql), **non appliquée** tant que la migration n'est pas passée ; en attendant, l'opération à plusieurs biens est enregistrée localement.

## Disponibilité des biens : cession tiers, souscription, cession interne

Un bien cédé en interne, cédé à un tiers, en litige ou déjà souscrit n'est plus proposé ni accepté ailleurs.

- **Cession à un tiers** : sources = parcelles, lots, îlots (tous les lots disponibles de l'îlot). Surface, nombre de lots calculés pour lots/îlots. Refus si prix ≤ 0, encaissé > prix, date invalide, surface > disponible (cessions tiers et cessions intragroupe déduites).
- **Marquage** : lots cédés à un tiers portent `cession_tiers`. Libérés à la résiliation ou suppression. `superficie_cedee` recalculée depuis les cessions actives.
- **Souscription** : lot cédé (interne ou tiers) ou en litige refusé ; absent de la liste des lots.
- **Cession interne** : parcelles déjà cédées à un tiers et lots cédés/souscrits exclus.
- N° de dossier : plus grand numéro existant + 1.

## Cession à un partenaire financier

Foncier › Cessions › Nouvelle cession › « Partenaire financier » : choisir la fiche (module Financiers partenaires). Identité (physique ou morale), contact et représentant pré-remplis ; lien `financier_id` conservé sur la cession. Rappel affiché : engagement, versé, cessions déjà conclues.

## Souscripteur : libération d'un lot, suppression, contrôles

- **Retrait d'un lot ou suppression d'un souscripteur** : la vente comptabilisée (produit, reclassement des acomptes, avancement) est supprimée, le lot repasse « disponible » (client, date de vente et de réservation effacés, historique conservé).
- **Garde de période** : refus si la vente ou un versement est dans une pièce visée ou un exercice clos. Contre-passer d'abord (Comptabilité › Journal), ou résilier pour garder l'historique.
- **Lot « vendu »** : ne repasse pas « réservé » si sa vente est visée ou en exercice clos.
- **Contrôles à l'enregistrement** : apport ≤ montant total, durée 1–600 mois, date de souscription non future ; disponibilité des lots (cédé, litige) et date de souscription manquante signalées.
- **Tiers de la vente** : pour une souscription multi-lots, chaque lot est rattaché à son souscripteur.

## Vente d'un lot : montant du contrat, réparti par lot

La vente (D 4111 / C produit, + TVA le cas échéant) est constatée au **montant du contrat** du souscripteur (`montant_total`), et non plus au prix catalogue du lot.

- **Plusieurs lots** : le contrat est réparti au prorata des prix catalogue ; le dernier lot reçoit le reste (la somme égale exactement le contrat).
- **Sans montant de contrat** : prix catalogue.
- **TVA** : même convention TTC / HT que le prix catalogue du lot (cases « prix TTC » du lot) ; la base est le montant du contrat.
- **Traçabilité** : la pièce porte `prix_source` (contrat / catalogue) et `prix_catalogue`.
- **Contrat modifié** : la vente se met à jour tant qu'elle n'est pas visée. Pièce visée ou exercice clos : elle n'est pas réécrite, l'écart est signalé (contre-passer pour corriger).
- À valider par l'expert-comptable : traitement des remises et des modifications facturées dans `montant_total`.

## Versements : contrôles de saisie et imputation par lot

- Montant strictement positif ; date non future ; trop-perçu (au-delà du reste dû au contrat) soumis à confirmation. Frais de souscription exclus du calcul.
- Souscripteur à plusieurs lots : champ « Lot concerné ». Sans choix, le versement est ventilé entre les lots au prorata des prix (dernier lot = reste). L'écriture porte une ligne client par lot et `repartition`. Le reclassement 419 → 4111 se fait lot par lot sur sa part.
- Modification d'un versement : changement de client ou de lot → rattachement (programme, lot) et écriture suivent le nouveau souscripteur. L'ancien souscripteur voit son statut de lot (seuil) et son reclassement d'avances recalculés.

## Commissions et apporteurs : contrôles

- Droit « Paiements » (modification) exigé pour régler ou annuler une commission.
- Règlement en espèces : choix de la caisse, session du jour ouverte, solde suffisant, bon de sortie ventilé lié à l'écriture de règlement (aucune seconde écriture). Plafond espèces contrôlé (par commission, ou sur le total d'un bordereau).
- Exercice du versement clôturé : la charge est constatée à la date du jour (exercice ouvert) et la pièce l'indique ; si le jour est lui aussi clos, la commission reste non comptabilisée. Règlement et extourne refusés si l'exercice en cours est clos.
- Écritures de commission (charge, règlement, extourne) : lignes avec tiers (apporteur ou commercial) sur le compte 467/468 → grand livre auxiliaire et lettrage. Les écritures antérieures restent sans tiers.
- Fiche apporteur : taux de 0 % conservé, champ vide = taux global, hors 0–100 % refusé.
- Portail apporteur : totaux calculés sur `montant_comm` (annulées exclues), commissions payées = versées, tous les lots du dossier affichés.

## Caisse : contrôles complémentaires

- Un bon de sortie créé par le paiement d'une commission « payée » n'est ni modifiable ni supprimable depuis la caisse : annuler le paiement depuis Commissions.
- Clôture avec solde théorique négatif : explication obligatoire, session marquée `solde_negatif_cloture`, trace dans l'historique.
- Serveur (`supabase/caisse_integrite.sql`) : mouvement avec montant > 0, type entrée/sortie, caisse renseignée ; session clôturée non rouvrable, comptage et auteur de clôture figés.

## Utilisateurs : contrôles

- Mots de passe toujours posés en PBKDF2 (création, changement, réinitialisation) ; plus de retour au SHA-256.
- Identifiant unique sans tenir compte de la casse ; compte désactivé refusé quelle que soit la casse saisie.
- Dernier administrateur actif : ni supprimé, ni désactivé, ni rétrogradé (application et serveur).
- `derniere_connexion` renseignée à chaque connexion.
- Serveur (`supabase/users_integrite.sql`) : un non-administrateur ne peut ni créer, ni supprimer, ni modifier rôle/statut/identifiant ; mot de passe et PIN modifiables par leur seul titulaire. Limite : tant que la politique `pi_users_open_rollback` existe, la clé publique reste exposée en lecture.

## Souscripteurs : contrôles

- Codes d'accès portail : jamais stockés en clair. Seul `genererCodeAcces` en crée un (haché). Les codes en clair restés à côté d'un hash sont purgés au démarrage.
- Suppression d'un souscripteur refusée s'il a des versements ou une commission payée : supprimer d'abord chaque versement (Paiements) ou résilier.
- Création : numéro de pièce d'identité obligatoire (KYC) ; une même pièce ne peut figurer sur deux fiches.
- Serveur (`supabase/clients_integrite.sql`) : nom obligatoire, montant total et apport ≥ 0, apport ≤ montant total.
