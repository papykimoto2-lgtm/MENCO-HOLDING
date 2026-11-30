# Manuel de procédures — Pilotage (tableau de bord, validations, bilan de promotion, filière foncière)

**Réf.** PRO-PIL · **Version** 1.0 · **Date** Octobre 2026
**Objet** : fixer comment la Direction lit les indicateurs, traite les décisions en attente, mesure la rentabilité d'un programme et suit la chaîne foncière.
**Principe directeur** : on pilote sur des **chiffres de l'ERP**, jamais sur des tableaux recopiés ; chaque alerte est **traitée** ou **justifiée**.

---

## 1. Rôles

| Rôle | Responsabilités |
|---|---|
| **Direction** | Lit le tableau de bord, décide les validations |
| **Contrôle de gestion** | Prépare bilan de promotion et suivi des écarts |
| **Responsable RH** | Lit le Cockpit RH |
| **Responsable foncier** | Suit la filière foncière |

## 2. Règles d'or

1. Choisir la **période** (mois, trimestre, année, tout) avant de comparer deux chiffres.
2. Les montants d'un tableau de bord dépendent du **périmètre** de l'utilisateur ; deux utilisateurs peuvent voir des totaux différents.
3. Une décision en attente se traite depuis **Validations**, pas par message.
4. Les hypothèses du simulateur sont **enregistrées** par programme.

## 3. Procédures

### PIL-01 — Lire le tableau de bord

**Où** : Tableau de bord.

1. Choisir la période.
2. Parcourir les onglets : Cockpit, Vue générale, Finance, Compta & Trésorerie, Commercial, Travaux, RH, Stock & Achats, Foncier, Juridique, Direction, Alertes.
3. Commencer par le **Cockpit** (briefing et file d'actions), finir par **Alertes**.

### PIL-02 — Cockpit RH

**Où** : Cockpit RH.

1. Choisir la période.
2. Lire effectif, masse salariale, pyramide des âges, tendance de la masse salariale, départements, absentéisme.
3. Traiter les **alertes & actions RH**.

### PIL-03 — Traiter les validations

**Où** : Validations.

1. Parcourir les cinq files : mouvements de caisse, engagements de dépense, transferts budgétaires, budget prévisionnel, réapprovisionnement.
2. Pour chaque ligne, ouvrir, décider (valider ou rejeter avec motif) selon les procédures de PRO-CAI (caisse et réapprovisionnement) et PRO-BUD (budget).
3. Consulter l'historique par file.

### PIL-04 — Bilan de promotion

**Où** : Bilan de Promotion.

1. Choisir le programme.
2. Lire les indicateurs : produits engagés (logements, terrains), coûts, marge actuelle et potentielle, ROI, TRI annualisé, coût par lot, prix de revient au m², cash net.
3. Examiner produits, coûts, compte de résultat, cash-flow, seuil de rentabilité, prévisionnel de trésorerie sur 12 mois, alertes, classement des programmes.
4. **Imprimer** pour le comité.

**Comment le bilan lit les souscripteurs (novembre 2026)**
- **Encaissé** : les versements d'un programme sont retrouvés **par le souscripteur** (lot principal, puis programme du souscripteur, puis lots supplémentaires). Hors frais de souscription et versements annulés. Les versements récents portent aussi `programme_id` et `lot_id`.
- **Produits engagés** : montants des **contrats** des souscripteurs du programme (`montant_total`, souscripteurs actifs) **+** lots vendus ou réservés non couverts par un contrat. Un lot couvert par un contrat n'est pas compté deux fois : son prix de lot est remplacé par le contrat. La ligne « Contrats souscripteurs — écart avec le prix des lots » rend le calcul lisible. Le potentiel ajoute les lots disponibles.
- **Alertes de qualité** : lots vendus ou réservés sans prix ni contrat (leur produit n'est pas compté), souscripteurs sans montant de contrat, lots dont le prix diffère de plus de 1 % du contrat (le contrat est retenu).
- Les **produits réalisés** restent ceux des lots au statut « vendu ».

### PIL-05 — Plan de financement

1. Ajouter une ligne de financement : **montant prévu obligatoire**.
2. Modifier ou supprimer au fil des déblocages.

### PIL-06 — Simulateur de montage (compte à rebours foncier)

1. Sélectionner un programme ; **Pré-remplir du réel**.
2. Ajuster : chiffre d'affaires, surface, coût de construction, honoraires, frais commerciaux, frais financiers, gestion, aléas, marge cible.
3. Lire la **charge foncière admissible** (prix maximum du terrain qui préserve la marge cible) et le comparer au prix demandé.
4. **Enregistrer l'hypothèse**.

### PIL-07 — Filière foncière

**Où** : Filière Foncière.

1. Vue d'ensemble : opérations, superficie maîtrisée, lots créés, vendus et cédés, trésorerie des cessions ; tableau par opération et parcelle avec son **étape**.
2. Choisir une opération pour suivre la chaîne : opération → parcelle / titre → morcellement → lots → cessions.
3. **Actualiser** avant une réunion.

## 4. Traçabilité

Les indicateurs sont calculés à la demande depuis les données ; l'hypothèse du simulateur est enregistrée par programme.

## 5. RACI

| Étape | Direction | Contrôle de gestion | RH | Foncier |
|---|---|---|---|---|
| PIL-01 | R/A | C | I | I |
| PIL-02 | I | I | R/A | I |
| PIL-03 | R/A | C | I | I |
| PIL-04/05/06 | A | R | I | C |
| PIL-07 | I | C | I | R/A |

## 6. Erreurs fréquentes

- Comparer deux périodes différentes.
- Prendre les totaux d'un utilisateur restreint pour le total du groupe.
- Oublier d'enregistrer l'hypothèse du simulateur.
- Laisser des alertes sans réponse.

## 7. Liste de contrôle

- [ ] Alertes du jour traitées
- [ ] Validations en attente vidées
- [ ] Bilan de promotion à jour avant chaque comité

## 8. Révisions

| Version | Date | Objet |
|---|---|---|
| 1.0 | Octobre 2026 | Création |
