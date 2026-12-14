# Rapport d'incident — Caisse principale (571)

**Date** : 08/12/2026
**Signalé par** : la caissière
**Objet** : difficultés sur la caisse, mouvements du 07/12 au 08/12
**Méthode** : lecture seule des tables `pi_caisse_sessions` et `pi_caisse_mouvements` (projet MENCO HOLDING) et du code de clôture du module Caisse. Aucune donnée modifiée.

---

## 1. Constat

| Élément | Valeur |
|---|---|
| Caisse | Principale (571) |
| Session du 07/12 | Ouverte 07/12 à 10:32, clôturée 08/12 à 09:06 |
| Fond d'ouverture | 238 150 F |
| Solde théorique à la clôture | 223 150 F |
| Comptage réel | 21 150 F |
| **Écart** | **−202 000 F** |
| Session du 08/12 | Ouverte à 09:07, fond 21 150 F (comptage réel) |

## 2. Cause

Le bon **BS-571-20261207-001** est **en attente de validation** (`valide = false`, non rejeté).

| Champ | Valeur |
|---|---|
| Type | Sortie |
| Montant | 202 000 F |
| Motif | Avance sur frais de parution annuaire de la chambre de commerce (dépôt Wave 150 000 + 2 000 de frais, tel que saisi dans le motif) |
| Bénéficiaire | KOUAKOU RICHARD |
| Demandeur | KOUASSI AMENAN TATIANA (caissière) |
| Demandé le | 07/12/2026 à 10:34 |
| Pièce | Aucune (`piece_ref` vide) |
| Statut comptable | À ventiler, sans écriture |

L'argent est sorti du tiroir. Le bon n'est pas validé, donc il n'entre pas dans le solde théorique (règle : seul un mouvement validé compte). La différence apparaît en écart de clôture.

Le comptage de 21 150 F contient déjà la sortie : 238 150 − 5 000 − 10 000 − 202 000 = 21 150.

## 3. Ce qui fonctionne

- Deux bons du 07/12 (5 000 F et 10 000 F) ont été validés le 08/12 à 11:32. La session clôturée a été recalculée automatiquement (théorique 238 150 → 223 150).
- La session du 08/12 repart du bon fond. Son solde actuel est cohérent : 21 150 − 5 000 − 1 000 = **15 150 F**.
- Les bons du 08/12 (BS-571-20261208-001 et -002) sont validés.
- Aucun défaut de code constaté dans le calcul. À la validation du bon de 202 000 F, la fonction `caisseRecalculerSiCloturee` reconnaît que le tiroir compté contenait déjà la sortie et recalcule la session clôturée : écart ramené à 0.

## 4. Points de non-conformité au manuel Caisse

| Point | Règle | Constat |
|---|---|---|
| Pièce manquante | CAI-03 : n° de pièce justificative | Bon de 202 000 F sans pièce |
| Clôture tardive | CAI-08 : clôture sous 24 h | Session du 04/12 clôturée le 07/12 à 10:32 (3 jours) |
| Clôture du 07/12 | CAI-08 | Clôturée le 08/12 à 09:06, soit 22 h 33 après l'ouverture : dans le délai |
| Sortie sans validation préalable | Règle d'or 3 : l'argent compte après validation | 202 000 F décaissés avant validation |

## 5. Actions recommandées

| # | Action | Responsable | Effet |
|---|---|---|---|
| 1 | **Valider ou rejeter BS-571-20261207-001** (onglet Validations) | Validateur autre que la caissière, avec plafond ≥ 202 000 F | Validation : écart du 07/12 ramené à 0. Rejet : écart réel à traiter (action 3) |
| 2 | **Ne pas utiliser « Régulariser » ni « Tout régulariser »** sur cet écart | Comptable | Évite 202 000 F en charge 658 à tort |
| 3 | Si rejet : saisir une régularisation motivée, avec pièce | Responsable de caisse | Écriture d'écart justifiée (CAI-12) |
| 4 | Joindre la pièce du dépôt Wave au bon | Caissière | Conformité CAI-03 |
| 5 | Clôturer chaque jour ; signaler les bons en attente au validateur dès la saisie | Caissière | Évite les écarts d'un jour à l'autre |

## 6. Suivi après validation

1. Rouvrir la session du 07/12 en consultation : `ecart = 0`, `recalcule_motif` renseigné.
2. Vérifier que le solde de la session du 08/12 reste à 15 150 F, aux bons du jour près.
3. Ventiler le bon sur le compte de contrepartie (CAI-07).

## 7. Réserves

- Rapport fondé sur les données lues le 08/12 et sur le code de `menko-immo.html`. Aucun test d'écran réalisé.
- Si la caissière rencontre un blocage précis (ouverture, clôture, message d'erreur), son libellé exact permettra de confirmer qu'il ne s'agit pas d'une autre cause.
