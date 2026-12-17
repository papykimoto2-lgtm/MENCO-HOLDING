# Sources de données prioritaires — ONVF (zone pilote)
Complète `docs/PLAN_L0_ONVF.md` §3. But : savoir **quoi demander, à qui, dans quel ordre** pour la zone pilote (Grand-Lahou, puis une commune d'Abidjan). Les notes (1 à 5) sont **mon jugement initial**, à réviser avec le comité. Aucun interlocuteur nominatif ni existence d'un jeu de données n'est supposé : tout est « à confirmer ».

## 1. Grille de priorité
Chaque source est notée de 1 (faible) à 5 (fort) sur cinq critères. Score = valeur ×2 + accès + légalité + fraîcheur (valeur compte double ; coût et délai servent à départager).

| Critère | Question |
|---|---|
| Valeur | La donnée fait-elle avancer le moteur (comparables, barème, statut juridique) ? |
| Accès | Probabilité d'obtenir la donnée en moins de 3 mois |
| Légalité | Risque juridique faible (licence, secret, données personnelles) |
| Fraîcheur | Mise à jour régulière, historique disponible |
| Coût / délai | Départage à score égal |

## 2. Classement proposé
| Rang | Source | Donnée | Valeur | Accès | Légalité | Fraîcheur | Score | Priorité |
|---|---|---|---|---|---|---|---|---|
| 1 | **Barèmes officiels de valeurs** (administration fiscale et domaines) | Valeur administrative par zone, avec acte | 5 | 3 | 5 | 3 | 24 | **P1** |
| 2 | **Utilisateurs MENKO / ImmoSuite** (consentement) | Transactions et prix réels, anonymisés | 4 | 5 | 4 | 4 | 21 | **P1** |
| 3 | **Plans de lotissement et zonages** (urbanisme, collectivités) | Zones, affectation, constructibilité | 4 | 3 | 4 | 3 | 18 | **P1** |
| 4 | **Notaires partenaires** | Prix de transaction constatés | 5 | 2 | 3 | 4 | 19 | **P2** |
| 5 | **Géomètres-experts** | Superficies, bornages, plans | 3 | 3 | 4 | 3 | 16 | **P2** |
| 6 | **Conservation foncière / cadastre** | Statut juridique, titres, limites | 5 | 1 | 2 | 3 | 16 | **P2** |
| 7 | **Annonces et agences** | Prix d'offre (indicatif) | 3 | 4 | 2 | 5 | 17 | **P2** |
| 8 | **Fonds cartographiques et imagerie** | Limites administratives, fonds de carte | 2 | 4 | 3 | 3 | 14 | **P3** |
| 9 | **Collecte terrain** (enquêteurs) | Observations vérifiées sur zone pilote | 4 | 4 | 4 | 5 | 21 | **P1** |

P1 = lancer dès L0 ; P2 = discuter pendant L0, accord avant L4 ; P3 = au besoin.
Les rangs 2 et 9 se mettent en place **sans dépendre d'une administration** : ce sont les seules sources que MENKO contrôle seul.

## 3. Fiches par source
### S1 — Barèmes officiels de valeurs
- **Demande** : liste des actes en vigueur fixant les valeurs ou prix minima des terrains par zone, avec date, émetteur et version.
- **Piste trouvée** : une circulaire de 1994 fixant des prix minima de vente de terrains domaniaux est référencée en ligne ; elle date et peut être **remplacée ou abrogée**. À vérifier auprès de l'administration avant tout usage.
- **Format souhaité** : acte (PDF), puis tableau commune / zone / valeur au m².
- **Risque** : barème ancien ou non appliqué ; un acte ne donne pas la valeur de marché.
- **Dans l'ERP** : saisie dans 📈 Valeurs vénales, avec acte et date d'effet (déjà livré, versionné).
- **Statut** : à contacter.

### S2 — Utilisateurs MENKO / ImmoSuite
- **Demande** : case de consentement dans l'application ; versement anonymisé (commune, quartier, mois, superficie, prix, nature).
- **Conditions** : aucun nom ni adresse précise ; retrait possible ; aucune lecture de données clients par l'Observatoire en dehors de ce versement (cf. modèle de convention, annexe 4).
- **Risque** : consentement faible, échantillon biaisé (promoteurs seulement).
- **Statut** : à concevoir (hors périmètre ERP actuel).

### S3 — Plans de lotissement et zonages
- **Demande** : plans approuvés, affectation (habitation, commerce, agricole), coefficients, zones inondables.
- **Interlocuteurs** : services d'urbanisme, collectivités de la zone pilote. À identifier.
- **Risque** : documents papier, scans non géoréférencés.
- **Statut** : à contacter.

### S4 — Notaires partenaires
- **Demande** : prix de transaction **anonymisés**, par trimestre et par zone.
- **Condition forte** : respect du secret professionnel ; avis juridique avant tout versement.
- **Risque** : peu de volontaires au départ ; commencer par un ou deux cabinets.
- **Statut** : à contacter après l'avis juridique.

### S5 — Géomètres-experts
- **Demande** : superficies, plans de bornage anonymisés, formats SIG.
- **Risque** : droits des clients, disparité des formats.
- **Statut** : à contacter.

### S6 — Conservation foncière / cadastre
- **Demande** : état des titres par zone (ACD, TF), limites parcellaires si disponibles.
- **Risque** : accès restreint, coût, données personnelles. Priorité réelle faible tant qu'aucune convention n'existe.
- **Statut** : à explorer, sans engagement.

### S7 — Annonces et agences
- **Demande** : prix d'offre de la zone, collectés **uniquement** si les conditions d'utilisation et la licence l'autorisent, ou via partenariat avec des agences.
- **Risque** : extraction massive interdite, prix gonflés, annonces périmées. Jamais présentés comme valeur vénale.
- **Statut** : à contacter ; ne pas aspirer de site sans accord.

### S8 — Fonds cartographiques et imagerie
- **Demande** : limites administratives, fonds de carte, orthophotos.
- **Condition** : licence d'usage commercial et d'affichage public à lire avant stockage.
- **Statut** : à étudier au lot L3.

### S9 — Collecte terrain
- **Demande** : enquêteurs recueillant prix pratiqués et état des lieux sur quelques quartiers, avec fiche standard, photo et géolocalisation.
- **Condition** : consentement de l'interlocuteur, aucune donnée personnelle conservée.
- **Atout** : amorce le moteur avant les conventions.
- **Statut** : à budgéter.

## 4. Tableau de suivi (à tenir à jour dans L0)
| Source | Interlocuteur | Premier contact | Réponse | Document reçu | Licence lue | Statut |
|---|---|---|---|---|---|---|
| S1 Barèmes | | | | | | À contacter |
| S2 Utilisateurs | (interne) | | | | | À concevoir |
| S3 Urbanisme | | | | | | À contacter |
| S4 Notaires | | | | | | À contacter |
| S5 Géomètres | | | | | | À contacter |
| S6 Conservation foncière | | | | | | À explorer |
| S7 Annonces / agences | | | | | | À contacter |
| S8 Cartographie | | | | | | À étudier |
| S9 Terrain | | | | | | À budgéter |

Statuts : à contacter · en discussion · accord écrit · données reçues · refus.

## 5. Séquence conseillée
1. **Semaine 1** : lancer S1 (demande écrite des actes), S3, et ouvrir la collecte terrain S9 sur un quartier.
2. **Semaines 2 à 3** : concevoir le consentement S2 ; choisir les cabinets pour S4 ; avis juridique.
3. **Semaines 4 à 6** : premiers versements S2 / S9 ; accord S4 ; décision go / no-go.
4. **Avant L4** : au moins S1, S2, S9 actives ; ≥ 6 mois d'observations vérifiées.

## 6. Seuil de décision
Sans S1 **et** au moins une source d'observations (S2, S4 ou S9), pas de L1. Sans observations, le moteur ne publie rien (seuil de comparables du cahier).

## 7. Points ouverts
- Quelles administrations détiennent aujourd'hui des barèmes à jour (et à quelle fréquence) ?
- Un notaire ou son ordre accepterait-il un versement anonymisé, et sous quelle forme ?
- Budget de la collecte terrain (nombre d'enquêteurs, durée).
- Politique de licence pour les annonces : partenariat plutôt qu'extraction.
