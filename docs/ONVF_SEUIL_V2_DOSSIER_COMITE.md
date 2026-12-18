# ONVF — Seuil de comparables v2 : dossier de décision du comité

Statut : **PROJET** à soumettre. Aucune valeur n'est publiée tant que le comité n'a pas décidé.

## 1. Proposition

| Paramètre | v1 (en vigueur, provisoire) | v2 proposée (cahier des charges) |
|---|---|---|
| Observations minimales | 3 | **5** |
| Ancienneté maximale | 24 mois | **24 mois** |
| Écart à la médiane brute | aucun filtre | **±15 %** |
| Repli de zone (`repli_max_niveau`) | 0 (aucun) | **0** au départ (voir §3) |

## 2. Effets attendus

- Moins d'estimations publiées, mais plus solides : 5 transactions vérifiées au lieu de 3.
- Les prix aberrants (> ±15 % de la médiane) sont écartés, le nombre écarté est tracé (`ecartes`).
- Zone sous le seuil : retour à la référence DGI si publiée, sinon « données insuffisantes ». Jamais de valeur extrapolée.
- Version 1 non rétroactive : les évaluations passées gardent leurs paramètres (instantané figé).

## 3. Décisions à prendre

1. Seuil : 5 observations, ou valeur différente (plage admise 3 à 50).
2. Période : 24 mois, ou autre (6 à 60).
3. Filtre d'écart : ±15 %, ou autre (5 à 100 %), ou aucun.
4. Repli de zone : activer à quel niveau (0 aucun, 1 localité, 2 commune, 3 district) ? Recommandation : **0 tant que le référentiel compte moins de 50 transactions vérifiées**, puis niveau 1.
5. Date d'effet (aujourd'hui ou ultérieure ; jamais passée).
6. Référence du procès-verbal (obligatoire, ex. numéro et date de séance).

## 4. Garde-fous serveur (déjà en production)

- Publication réservée aux rôles validateurs : `admin`, `manager`.
- Référence de décision obligatoire. Motif obligatoire.
- Date d'effet ≥ aujourd'hui et ≥ date de la version précédente.
- Numéro de version posé par le serveur. Auteur posé par le serveur.
- Aucune modification, aucune suppression : correction = nouvelle version.

## 5. Procédure de publication (après décision)

Par l'ERP : Foncier › 🌍 Observatoire (ONVF) › onglet « Seuil de comparables » › nouvelle version.
Renseigner les valeurs décidées, le motif, la date d'effet, la référence du procès-verbal.

Contrôle après publication : l'onglet « Estimer une zone » renvoie `parametres.version = 2`.

## 6. Retour arrière

Pas de suppression. Publier une version 3 reprenant les valeurs de la v1, avec motif et référence de décision.

## 7. Procès-verbal type (à compléter en séance)

> Séance du ____ . Le comité technique de l'ONVF décide : seuil de ___ transactions vérifiées, période de ___ mois, écart maximal de ___ %, repli de zone niveau ___, effet au ____ .
> Référence : PV-____ . Signataires : ____ .
