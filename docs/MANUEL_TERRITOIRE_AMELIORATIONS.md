# Territoire — comment procéder dans le logiciel (nouvelles améliorations)

**Où** : menu **Foncier › onglet Territoire**. Tout ce qui suit est **indicatif** : le module alerte et aide à décider, il n'autorise jamais une opération (ni permis, ni avis de valeur).

## Les sept onglets du module
**📊 Tableau de bord** · **🧭 Préparation** (pastille = critères bloquants) · **💡 Recommandations** (pastille = à décider) · **🔎 Recherche** (parcelles et secteurs ; pastille = recherches à examiner) · **📈 Projections** · **🗺 Carte** · **🌍 Couches**. Changer d'onglet ne recalcule rien. Les boutons de remède mènent d'eux-mêmes au bon onglet.

## 0. Ordre conseillé (une fois, puis régulièrement)
1. Ouvrir l'onglet **🧭 Préparation** : lire le verdict.
2. Corriger les critères « Bloquant » (§1), puis les « Partiel ».
3. Travailler avec les alertes, recommandations et simulations (§2 à §6).
4. Consulter les **📈 Projections** (§6 bis) ; tant que le verdict de préparation est « non recommandée », elles sont calculées mais étiquetées « données insuffisantes ».

## 1. Mettre les données à niveau (onglet 🧭 Préparation)
Chaque critère affiche *Mesure* (ex. 16 / 24), *État* (OK / Partiel / Bloquant), *Pourquoi* et un remède cliquable.

| Manque | Que faire |
|---|---|
| **Couche active / officielle / routes** | Bouton **Ouvrir les couches** : créer la couche (nom, source, date, version, statut), puis **📥 Importer** le fichier. Sans source, date et version, la couche n'est pas utilisée. |
| **Doublons de zones** | Dans la couche concernée : **Vider les zones** (administrateur, motif) puis ré-importer. |
| **Contour manquant** | Cliquer **✏️ réf. parcelle** : la fiche s'ouvre sur l'onglet *Bornage* (saisie des bornes, import CSV, import DXF/DWG du géomètre). |
| **Système géodésique à confirmer** | Fiche, onglet *Identification*, champ « Système géodésique des bornes » : WGS84 ou Abidjan 1987 (voir le relevé du géomètre). Une erreur décale le contour d'environ 470 m. |
| **Superficie** | Fiche, onglet *Identification*. |
| **Coût d'acquisition** | Fiche, onglet *Financier* : prix et frais (mutation, bornage, notaire). L'écriture comptable d'acquisition se génère comme d'habitude si un traitement comptable est choisi. |
| **Plusieurs parcelles concernées** | **▶ Compléter une par une (N)** : chaque enregistrement ouvre la fiche suivante, sur le même onglet. Fermer sans enregistrer laisse la parcelle dans la file. |
| **Lots sans prix** | **💰 Tarifer les lots sans prix** : saisir un **prix au m² par programme** ; l'aperçu donne nombre de lots et total ; **Appliquer** (confirmation). Les lots réservés, vendus ou rattachés à un souscripteur ne sont jamais touchés. |
| **Comparables insuffisants** | Renseigner les prix des lots et enregistrer les cessions réalisées (5 comparables minimum). |

Seuils : 100 % = OK ; 80 % et plus = Partiel ; en dessous = Bloquant (comparables : 40 %).

## 2. Lire une alerte : gravité et certitude
- **Gravité** (critique / majeur / information) : ce que la zone interdit ou conditionne.
- **Certitude** : **Confirmé** (couche officielle), **Probable** (couche indicative), **Signal à vérifier** (projet, hypothèse ou doute sur le calage).
- Un critique « signal » appelle une **vérification auprès de l'autorité**, pas un blocage. Un critique « confirmé » justifie d'agir.
- La certitude baisse d'un cran si : système géodésique à confirmer, couche repositionnée à la main, recouvrement inférieur à 2 %.
- Où la voir : badge de la parcelle (survol), panneau de contrôle, rapport imprimé (colonne *Certitude*), alerte à l'enregistrement, tableau de bord, journal de veille.

## 3. Recommandations (onglet 💡)
Chaque ligne indique la règle, la justification, la source, les hypothèses, la certitude et l'action suggérée.
1. Lire la ligne ; au besoin ouvrir la parcelle ou la recherche concernée.
2. Cliquer **Retenir**, **Écarter** ou **Reporter**, puis saisir le **motif** (obligatoire).
3. La décision est conservée (qui, quand), journalisée et visible par les autres postes. « Reportée » reste à décider.

| Recommandation | Quand |
|---|---|
| Projet à réévaluer | parcelle critique ou majeure avec un dossier foncier ouvert |
| Parcelle à régulariser | contour, superficie ou système géodésique manquant |
| Terrain à expertiser | rural sans audit pré-acquisition |
| Secteur à surveiller | recherche enregistrée dont le résultat a évolué |
| Opportunité à étudier | secteur à potentiel élevé (toujours « signal » : indice non calibré) |

## 4. Rechercher un secteur, l'enregistrer, le simuler, comparer
1. **Onglet 🔎 Recherche, carte « Recherche de secteurs »** : fixer surface, inconstructible toléré, distance, couches ; **Chercher**.
2. **💾 Enregistrer cette recherche** (nom obligatoire) : elle est ré-évaluée après chaque import, activation ou repositionnement de couche ; le résultat « à examiner » est surligné ; **✔ Lu** le remet à jour.
3. Sur un secteur retenu, **Simuler** : choisir la typologie, ajuster ratios, prix et acquisition ; lire le bilan.
4. **+ Mémoriser comme scénario** (4 au plus), changer les hypothèses, mémoriser à nouveau : le tableau compare surface cessible, lots/logements, investissement, recette, marge, écart, marge si prix −10 % et VRD +20 %, rang et fiabilité.
5. Un scénario n'est **jamais « confirmé »** : « probable » seulement si prix et acquisition sont saisis ; sans prix, il n'est pas classé. Les scénarios ne sont pas enregistrés (ils vivent le temps de la fenêtre).

## 4 bis. Densité de population, recherche de parcelles, lotissement
**Saisir la densité** (onglet 🌍 Couches, bloc 👥 Densité de population) : commune, densité en hab/km², **source** et **année** (obligatoires, ex. RGPH 2021), puis Enregistrer. On peut aussi importer une couche de type « Densité de population » dont chaque zone porte une densité (ou population et superficie). Sans l'un ni l'autre, la densité est « inconnue » et ne bloque rien.

**Chercher une parcelle** (onglet 🔎 Recherche, carte « Recherche de parcelles ») :
1. Renseigner les critères utiles (référence ou lieu, commune, régime, statut, surface, exposition tolérée, densité, « libre de tout programme »).
2. **🔎 Chercher des parcelles**. Chaque ligne indique l'exposition et sa certitude, la densité et sa source, et le **lotissement** : *Lotissable* (vert), *À vérifier* (orange) ou *Non lotissable* (gris, avec la raison).
3. **✏️** ouvre la fiche pour compléter ; **🏗 Lotir** ouvre la simulation de lotissement sur cette parcelle.

**Lotir** : choisir la typologie, ajuster prix, acquisition et **personnes par ménage** ; lire la population attendue, la densité du programme et la densité environnante. Mémoriser plusieurs scénarios pour les comparer (la ligne « Habitants attendus » s'ajoute).

**Chercher un secteur selon la densité** : renseigner densité min et/ou max. Un secteur de densité inconnue reste dans les résultats, avec la mention « critère non évalué ».

## 5. Repositionner une couche décalée
Dans la liste des couches, **↔ Repositionner** (administrateur) : décalage, rotation et ancre, avec motif. La couche garde sa trace (« repositionnée à la main ») et ses croisements perdent un cran de certitude.

## 6. Veille et patrimoine
- Après chaque import ou repositionnement, le journal de veille indique les parcelles devenues exposées ou moins exposées, avec leur certitude.
- Onglet **📊 Tableau de bord**, bloc **Patrimoine** : répartition par commune et sous-préfecture, acquisitions par année avec cumul, coût d'acquisition, valeur estimée par comparables et plus-value latente. Les totaux partiels sont signalés ; ce n'est **pas une valeur vénale**.

## 6 bis. Projections à 5, 10 et 20 ans (onglet 📈)
1. Lire le bandeau : verdict et ce qui manque (à compléter dans 🧭 Préparation).
2. Ajuster les **hypothèses** des trois scénarios (prudent, central, favorable) : hausse annuelle des prix, part du stock de lots vendue par an, portage annuel. Le tableau se met à jour en direct ; **Enregistrer les hypothèses** les conserve (journalisé) ; **Valeurs de départ** les rétablit.
3. Lire le tableau par horizon : valeur du foncier détenu, lots vendus / restants, recette cumulée, portage, solde. « Non évaluable » = donnée absente, pas un zéro.
4. Ne pas additionner valeur du foncier et recette des lots : ce sont les mêmes terrains.
5. Les valeurs de départ sont arbitraires : à calibrer avec la direction avant tout usage de décision.

## 7. À retenir
- Aucune recommandation sans couche active ; aucune donnée inventée ; tout total partiel est dit.
- Les décisions, tarifications et repositionnements sont **journalisés**.
- Les droits habituels s'appliquent : droit d'écriture Foncier pour compléter et décider, module Lots pour tarifer.
