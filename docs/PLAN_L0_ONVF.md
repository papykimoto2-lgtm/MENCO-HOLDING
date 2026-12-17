# Plan L0 — Cadrage de l'ONVF
Lot L0 du cahier des charges (`docs/CAHIER_DES_CHARGES_ONVF.md`). Objectif : signer les décisions, sécuriser les sources de données et le cadre juridique **avant tout code**. Sortie : un dossier de cadrage signé qui déclenche (ou non) le lot L1.

Les points juridiques ci-dessous sont des hypothèses de travail : **à confirmer par un juriste ivoirien**. Aucune référence légale n'est citée sans vérification.

## 1. Critères de passage L0 → L1 (« go / no-go »)
| # | Critère | Preuve attendue |
|---|---|---|
| 1 | Six décisions du §9 du cahier signées | Procès-verbal de décision |
| 2 | Au moins **une source de données** confirmée par écrit pour la zone pilote | Convention, lettre d'accord ou contrat |
| 3 | Un **barème officiel** de la zone pilote obtenu avec son acte de référence | Copie de l'acte, date, émetteur |
| 4 | Cadre juridique validé (statut, données personnelles, mentions) | Avis écrit du juriste |
| 5 | Comité technique constitué, règle de publication adoptée | Liste des membres, charte signée |
| 6 | Budget et équipe de L1 à L4 validés | Budget approuvé |

Un seul critère manquant = pas de L1. Les critères 2 et 3 sont éliminatoires : sans données, le moteur ne produit rien.

## 2. Décisions à prendre (propriétaire : direction MENKO Holding)
| # | Décision | Option recommandée | Échéance |
|---|---|---|---|
| D1 | Positionnement | Observatoire privé de référence ; label « national » après convention | Semaine 1 |
| D2 | Accès | Mixte : indices agrégés publics, services détaillés payants | Semaine 1 |
| D3 | Validation | Comité technique indépendant | Semaine 2 |
| D4 | Zone pilote | Grand-Lahou, puis une commune d'Abidjan | Semaine 1 |
| D5 | Expertise | Partenariat avec experts agréés, jamais d'expertise émise par l'ONVF | Semaine 2 |
| D6 | Seuils de qualité | 5 comparables, fenêtre de 24 mois, écart cible ±15 % (valeurs de départ) | Après constitution du comité |

Échéances en semaines relatives au lancement de L0, à titre indicatif.

## 3. Plan d'acquisition des données
Pour chaque source : propriétaire interne, interlocuteur externe, ce qui est demandé, format, fréquence, conditions de licence, statut. Rien n'est supposé disponible.

| Source | Donnée visée | Interlocuteur à identifier | Démarche | Risque |
|---|---|---|---|---|
| Administration fiscale | Barèmes officiels de valeurs par zone | DGI / services des domaines | Demande écrite de la liste des actes en vigueur et de leur publication | Barème non publié ou non numérique |
| Urbanisme et construction | Plans de lotissement, zonages, affectations | Ministère et directions régionales | Convention de partage ou consultation | Données papier, mises à jour irrégulières |
| Conservation foncière / cadastre | Statut juridique, titres, limites | Services de la conservation foncière | Convention | Accès restreint, coût |
| Notaires | Prix de transaction | Chambre ou notaires partenaires | Convention de contribution anonymisée | Réticence, secret professionnel |
| Géomètres-experts | Plans, bornages, superficies | Ordre ou cabinets partenaires | Partenariat | Disparité des formats |
| Promoteurs / ImmoSuite / MENKO | Transactions réelles des utilisateurs | Interne et clients | Contribution **consentie et anonymisée** | Consentement, représentativité |
| Annonces et agences | Prix d'offre | Plateformes, agences | Collecte autorisée uniquement (conditions d'utilisation, licence) | Droit des bases de données, qualité |
| Imagerie et cartes | Fonds cartographiques, orthophotos | Fournisseurs ou sources ouvertes | Vérifier la licence d'usage commercial | Licence incompatible |

**Livrable L0** : tableau renseigné, une ligne par source, avec date de contact, interlocuteur, réponse et statut (à contacter / en discussion / accord écrit / refus). La licence de chaque source est lue avant tout stockage.

## 4. Cadre juridique (liste de vérification pour le juriste)
- [ ] Forme juridique et rattachement de l'ONVF (entité distincte de MENKO Holding ?).
- [ ] Mentions obligatoires : « estimation indicative, pas une expertise », nature privée, absence de lien avec une autorité.
- [ ] Protection des données personnelles : loi ivoirienne applicable, déclaration ou autorisation de l'autorité de protection (ARTCI), base légale du traitement, durées de conservation, droits d'accès et de rectification.
- [ ] Anonymisation : niveau minimal de généralisation (zone et trimestre) pour que les prix ne soient pas rattachables à des personnes.
- [ ] Secret professionnel des notaires et conditions de leur contribution.
- [ ] Droit des bases de données et conditions d'utilisation des annonces.
- [ ] Usage du mot « observatoire » et de tout label « national » : autorisation éventuelle.
- [ ] Responsabilité : clauses de non-garantie, limitation, assurance responsabilité civile.
- [ ] Conditions générales de vente et licence d'utilisation de l'API.
- [ ] Statut des experts partenaires : agrément, signature, responsabilité.
- [ ] Hébergement des données : localisation, contrats avec le fournisseur.

## 5. Gouvernance
**Comité technique indépendant** (5 à 7 membres, à constituer) : un expert foncier agréé, un géomètre, un statisticien ou économiste, un juriste, un représentant des utilisateurs (banque ou promoteur), un représentant MENKO sans voix décisive sur la publication.

**Charte du comité**, à rédiger : mandat, indépendance, conflits d'intérêts, fréquence de réunion, règle de vote, publication des décisions.

**Règle de publication** (proposition) :
1. Aucun indice publié sous le seuil de comparables fixé.
2. Toute publication porte source, date, version du modèle et niveau de confiance.
3. Une correction crée une nouvelle version, jamais un écrasement (même principe que le barème de l'ERP).
4. Les incidents de qualité sont consignés et revus par le comité.

## 6. Équipe, budget, calendrier de L1 à L4
À estimer dans L0, sans chiffrer ici.
- **Rôles** : chef de projet, juriste (externe), data engineer / SIG, développeur, statisticien, partenaire expert foncier, collecteur terrain.
- **Postes de coût** : acquisition de données et licences, hébergement PostGIS, développement, expertise juridique, comité, collecte terrain, sécurité (audit externe), exploitation.
- **Livrable** : budget par lot (L1 à L4) avec hypothèses, et seuil de rentabilité du modèle mixte.

## 7. Calendrier L0 (indicatif, 6 semaines après lancement)
| Semaine | Activités | Sortie |
|---|---|---|
| 1 | Atelier de décision D1, D2, D4 ; lancement des contacts de données | Décisions signées |
| 1–3 | Contacts et rendez-vous avec les sources prioritaires (barème, urbanisme, notaires) | Tableau des sources |
| 2 | Choix et briefing du juriste ; constitution du comité | Lettre de mission, liste du comité |
| 3–4 | Avis juridique ; charte du comité ; décisions D3, D5, D6 | Avis et charte |
| 4–5 | Budget et équipe L1–L4 ; modèle économique | Budget |
| 6 | Revue go / no-go | Dossier de cadrage signé |

Les durées dépendent des réponses externes, qui ne sont pas garanties.

## 8. Risques propres à L0
| Risque | Parade |
|---|---|
| Aucune source ne répond | Étendre à d'autres communes ; collecte terrain ; pas de L1 sans données |
| Avis juridique défavorable au modèle | Adapter le positionnement (retirer le prix de transaction, limiter à l'indice agrégé) |
| Comité non indépendant en pratique | Charte, conflits d'intérêts, publication des décisions |
| Attentes d'un « chiffre officiel » | Mentions, communication claire sur la nature de l'estimation |
| Dérive de périmètre | Zone pilote unique, lots séquencés |

## 9. Ce que MENKO peut faire dès maintenant (sans attendre L0)
- Ajouter les valeurs vénales **sourcées et versionnées** dans l'ERP (fonction livrée) pour chaque barème officiel obtenu.
- Documenter les transactions internes dans un format exportable et anonymisable.
- Préparer le modèle de convention de contribution de données (à faire relire).

## 10. Livrables de L0
1. Procès-verbal des décisions D1 à D6.
2. Tableau d'acquisition des données renseigné.
3. Avis juridique écrit.
4. Charte et composition du comité.
5. Budget et équipe L1–L4.
6. Dossier go / no-go signé.
