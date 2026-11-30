# Foncier — Territoire : couches officielles et contrôle territorial (lot L18)

Briques 1 et 2 de « MENKO Territorial Intelligence ». Écran : Foncier › **Territoire**. Tables cloud : `pi_couches_territoriales`, `pi_zones_territoriales` (`supabase/foncier_territoire_l18.sql`).

## 1. Principe

> Une donnée officielle reste identifiable comme telle : **source, date, version, statut juridique**.
> Le contrôle **alerte**, il n'autorise jamais. Une analyse n'est pas une autorisation administrative.

## 2. Brique 1 — référentiel territorial

| Élément | Détail |
|---|---|
| Couche | nom, type (SDUGA, PUd, ZAD, zone protégée / forêt classée / domaine public, utilité publique, hydrologie, infrastructure, autre), **source**, **date de la source**, **version**, **statut** (officiel, indicatif, en projet, obsolète), périmètre couvert |
| Zone | appartient à une couche ; nom, catégorie (inconstructible, sous condition, à surveiller, information), contours WGS84 |
| Catégorie par défaut | protégée et utilité publique → inconstructible ; ZAD et hydrologie → sous condition ; infrastructure → à surveiller ; SDUGA, PUd, autre → information. Surchargeable par la propriété `categorie` du fichier |
| Import | **GeoJSON**, **KML** ou **KMZ** (Polygon, MultiPolygon, Placemark, MultiGeometry). Anneau extérieur seulement ; points et lignes ignorés et comptés ; contours simplifiés à 800 points maximum ; **1 500 zones maximum** par couche. Voir §2 bis |
| Ré-import | remplace les zones de la couche, après confirmation |
| Provenance | **source, date et version obligatoires avant tout import** ; une couche sans provenance n'est jamais contrôlée |
| Activation | une couche s'active à l'import (si non obsolète) ; **Désactiver / Activer** la retire ou la remet au contrôle |
| Suppression | une couche ne se supprime que vide ; vider les zones : administrateur, motif de 10 caractères |

Les couches **obsolètes** ou désactivées ne sont jamais contrôlées.

## 2 bis. Guide d'import des couches

**Couches types** : le bouton « Couches types » crée dix couches **inactives** à compléter : 4 couches SDUGA 2040, PUd, ZAD, utilité publique, zones protégées, zones humides et inondables, infrastructures.

| Couche SDUGA 2040 | Catégorie par défaut |
|---|---|
| Pôles urbains (Bingerville, Anyama…) | à surveiller |
| Transports et mobilité | à surveiller |
| Protection environnementale (zones humides, forêts, eau) | inconstructible |
| Maîtrise foncière (ZAD et encadrement) | sous condition |

La catégorie par défaut s'applique à l'import ; la propriété `categorie` d'une zone du fichier la remplace. Aucun contour n'est fourni : chaque couche reste vide et inactive tant que le fichier officiel n'est pas importé. Elles ne servent au contrôle qu'une fois la provenance renseignée et un fichier importé.

**Formats acceptés** : `.geojson` / `.json`, `.kml`, `.kmz`.

| Vous avez | Faire |
|---|---|
| GeoJSON en WGS84 | importer tel quel |
| KML ou KMZ (Google Earth, QGIS) | importer tel quel |
| GeoJSON en coordonnées projetées (UTM) | importer : l'ERP demande la **zone UTM nord** (30 pour Abidjan et le centre, 29 pour l'ouest) et convertit |
| Shapefile (.shp) | ouvrir dans QGIS › Exporter › GeoJSON, SCR **EPSG:4326** |
| DWG / DXF | ouvrir dans QGIS (ou convertir en DXF), définir le SCR d'origine, exporter en GeoJSON EPSG:4326 |
| Carte en PDF ou image | **inutilisable en l'état** : à géoréférencer par un géomètre ou un SIG avant import |

**Contrôles avant import** (affichés à la confirmation) : nombre de zones et de points, zones ignorées, **zones situées hors de la Côte d'Ivoire** (signe d'un mauvais système de coordonnées ou de latitude et longitude inversées), conversion UTM appliquée, zones actuelles qui seront remplacées.

**Datum** : la conversion UTM suppose le datum **WGS84**. Une source établie dans un autre système (par exemple Abidjan 87) peut décaler les contours de plusieurs centaines de mètres (environ 470 m à Abidjan) : à **confirmer auprès de la source**, et à vérifier sur une parcelle connue avant tout usage.

**Fiche de qualification d'une couche** (à remplir avant « officiel »)

| Question | Réponse attendue |
|---|---|
| Qui l'a émise ? | organisme, service |
| Sur quel texte repose-t-elle ? | décret, arrêté, numéro, date de publication |
| Quelle date et quelle version ? | date de la source, numéro de version |
| Quelle emprise couvre-t-elle ? | communes, secteurs |
| Quelle précision ? | échelle, qualité du géoréférencement |
| Quel statut juridique ? | officiel opposable, indicatif, en projet |
| Qui l'a validée chez MENKO ? | nom du juriste, date |

Tant que la réponse n'est pas claire, la couche reste « indicative » ou « en projet ».

## 2 ter. Versions d'une couche et audits touchés

À chaque import d'une couche, l'ERP garde dans la couche un **historique des versions** (20 au plus) : date, auteur, version avant et après, zones **ajoutées**, **retirées**, **modifiées** (même nom, contour différent), nombre d'inchangées.

Il recalcule aussi le croisement avec **cette couche** de chaque audit qui a un contrôle territorial, et signale les audits dont le résultat change : nouveau croisement, croisement levé, niveau modifié. Un avertissement s'affiche à l'import (« n audit(s) touché(s) »), le détail est dans **Historique des versions** (clic sur la couche).

- Les audits **décidés restent figés** : ils sont signalés, jamais modifiés. Les réexaminer avec le géomètre et la direction.
- La comparaison suppose que la **version de la fiche est mise à jour avant le réimport** ; la version précédente est celle du dernier import.
- Appariement des zones par nom normalisé et par emprise : deux zones renommées apparaissent comme une retirée et une ajoutée.
- L'historique n'est pas rétroactif : il commence au premier import fait après cette fonction.

## 2 quater. Veille de secteurs

Écran : Foncier › Territoire › **🔭 Secteurs surveillés** (au-dessus des couches). Table cloud : `pi_secteurs_veille` (`supabase/foncier_secteurs_veille.sql`).

Un **secteur** est un polygone que MENKO surveille (Ahoué, Brofodoumé, Aghien-Télégraphe, Bingerville–Adjin…).

| Élément | Détail |
|---|---|
| Création | **✏ Dessiner un secteur** (clic sur les sommets, 3 au moins, **✔ Terminer**, nom de 3 caractères au moins, Échap pour annuler) ou **📥 Importer** un GeoJSON, KML ou KMZ (un secteur par polygone, 50 au plus, refus hors de la Côte d'Ivoire) |
| Analyse | surface ; **zones des couches actives** qui recouvrent le secteur (part du secteur, catégorie) ; **cumul** inconstructible / sous condition (plafonné à 100 % : des zones de couches différentes peuvent se superposer) ; **parcelles** dont le centre est dans le secteur, dont celles en alerte |
| Veille | à **chaque import** et à **chaque activation ou désactivation** d'une couche, les secteurs actifs sont ré-analysés et comparés à l'analyse précédente |
| Alerte | zones **nouvelles**, **disparues**, **modifiées** (écart d'au moins 5 points), **version de couche** changée ou couche ajoutée/retirée du contrôle, variation des **parcelles en alerte**. Le secteur passe « ⚠ à examiner », avec le motif et la date ; **Marquer comme examiné** |
| Carte | secteurs en pointillé violet (rouge si à examiner) ; clic = résumé et détail ; bouton **🔭 Secteurs** pour les masquer |
| Suspension | ▶ / ⏸ : un secteur suspendu n'est plus analysé |
| Suppression | administrateur, motif de 10 caractères |
| Rapport | la section « Secteurs surveillés » figure dans **📄 Rapport** |

**Limites** : l'analyse porte sur les couches **chargées et actives** (sans couche, elle est vide et ne vaut pas conformité). La part des zones est estimée par échantillonnage. Aucune notification hors de l'écran : le badge « à examiner » et la ligne en rouge. Le suivi démarre à la création du secteur (état de départ) : il ne remonte pas dans le passé.

## 3. Brique 2 — contrôle territorial de l'audit pré-acquisition

Dans l'audit : bouton **Lancer le contrôle territorial**. La parcelle liée à l'audit est croisée avec toutes les couches actives.

- Résultat : zone, couche (version, statut), catégorie, **part de la parcelle concernée**, point d'audit concerné.
- Niveaux : **critique** (zone inconstructible ≥ 1 % de la parcelle), **majeur** (inconstructible < 1 %, sous condition, à surveiller ≥ 5 %), **information**.
- Points d'audit liés : zone protégée et utilité publique → `AUD-JUR-03` ; SDUGA, PUd, ZAD → `AUD-TECH-03` ; hydrologie → `AUD-TECH-04` ; infrastructure → `AUD-TECH-05`.
- **Consigner** : écrit le constat dans l'observation du point, **sans jamais changer son statut**. Seul l'auditeur valide un point.
- Le contrôle est enregistré sur l'audit (date, auteur, couches et versions utilisées) et figé quand l'audit est décidé.
- **GO** : si des couches sont actives et qu'aucun contrôle n'a été lancé, confirmation demandée. Si un croisement **critique** existe, le GO exige **un administrateur et un motif** (dérogation consignée sur l'audit).
- **Absence de croisement ≠ conformité** : seules les couches chargées sont contrôlées. L'écran le rappelle.

## 3 bis. Rapport territorial imprimable (PDF)

- **Dans l'audit** : l'impression de l'audit contient maintenant la section « Contrôle territorial » (couches et versions, croisements, point d'audit, dérogation éventuelle, mentions). Un audit sans contrôle l'indique : « non lancé, ne vaut pas conformité ».
- **Pour la direction** : bouton **📄 Rapport** de l'onglet Territoire. Il utilise l'analyse en cours (la lance si besoin) et produit : couches contrôlées avec source, date, version ; synthèse par niveau ; parcelles en alerte avec le détail des croisements (critiques d'abord) ; parcelles sans croisement et **sans contour** ; suites à donner ; cadre « établi par / validé par ». L'action est journalisée (`FONCIER_TERRITOIRE_RAPPORT`). Rien n'est enregistré dans les audits.
- Le PDF s'obtient par l'impression du navigateur (« Enregistrer au format PDF »). Document interne : données stratégiques.

## 3 ter. Alerte précoce sur les parcelles

- **Colonne 🌍 Territoire** dans Foncier › Portefeuille Foncier (tableau et grille) : ⛔ Critique, 🔶 Majeur, ℹ️ Information, ○ Aucun croisement, ? Contour à saisir (moins de 3 bornes), · Pas de couche (aucune couche active). Même contrôle que l'audit.
- Le badge se calcule **par petits lots** après l'affichage (témoin « … » d'abord) et reste en **cache** tant que le contour et les couches ne changent pas ; il se recalcule après un import, une activation ou une désactivation de couche. Au clic, la carte s'ouvre sur la parcelle.
- **À l'enregistrement d'une parcelle** avec contour : si le croisement est **critique ou majeur**, un avertissement indique la zone, la couche et la part de la parcelle, et l'action est journalisée (`FONCIER_ALERTE_TERRITORIALE`). L'enregistrement n'est **jamais bloqué**.
- Toujours indicatif : « Aucun croisement » ne vaut pas conformité ; la décision passe par l'audit pré-acquisition.
- Correctif au passage : le tableau des parcelles échappe désormais la référence, la localisation, la commune, le n° de titre, le type de titre, le programme et le statut (ils venaient aussi d'imports Excel).

## 3 quater. Risque territorial dans le rapport à la direction

Le **rapport stratégique du portefeuille foncier** (Foncier › Portefeuille Foncier › « 🗺️ Rapport », aussi envoyé à la direction par la messagerie) contient maintenant :
- une section **▸ RISQUE TERRITORIAL (indicatif)** : couches contrôlées, parcelles analysées, répartition critique / majeur / information / aucun croisement, parcelles sans contour, secteurs surveillés dont ceux à examiner ;
- des **actions proposées**, classées avec les autres par priorité : **Lever les croisements territoriaux critiques** (96, avant les titres manquants), **Examiner les secteurs surveillés où une couche a changé** (82), **Examiner les croisements territoriaux majeurs** (75), **Charger les couches territoriales** (50, seulement s'il existe des parcelles à contour et aucune couche active).

Même contrôle que l'audit et le badge 🌍 (cache partagé). Indicatif : il alerte, il n'autorise rien ; l'absence de croisement ne vaut pas conformité.

## 3 quinquies. Calcul exact côté serveur (PostGIS)

Le contrôle de l'ERP **estime** la surface commune par échantillonnage (marge de quelques pour cent). Le bouton **🎯 Calcul exact (serveur)** la **confirme** par l'intersection géométrique réelle (PostGIS, aire géodésique).

| Où | Comportement |
|---|---|
| Audit › Contrôle territorial | compare, zone par zone, **estimé** et **exact** (écart en points, niveau estimé et niveau exact, « le niveau change »). Sur un audit **en cours**, le résultat est **enregistré** (`controle_territorial.exact`, historique de l'audit) et repris à l'impression ; sur un audit **décidé** (contrôle figé) ou sans droit d'écriture, il est **affiché sans être enregistré** |
| Carte › Contrôle de la parcelle | même tableau dans le panneau |

- Fonction `fc_territoire_croisement(contour)` (`supabase/foncier_territoire_exact.sql`) : jeton du personnel obligatoire, SECURITY INVOKER (la RLS s'applique), aucun accès anonyme ni portail, **n'enregistre rien**.
- Mêmes règles que l'ERP : couches actives, non obsolètes, à provenance complète ; seuil max(5 m², 0,1 % de la parcelle) ; niveaux critique (inconstructible ≥ 1 %), majeur, information.
- **Différence assumée** : pas de bande de tolérance de 0,5 m le long des bords (intersection brute) ; deux zones adjacentes peuvent donc se distinguer légèrement de l'estimation.
- Messages clairs : fonction absente (exécuter le SQL), session du personnel requise, contour invalide, serveur injoignable, délai de 25 s.
- Il confirme, il n'autorise rien : le géomètre fait foi.

## 4. Limites connues

- La surface commune est estimée par échantillonnage du contour : marge de quelques pour cent. À confirmer par le calcul exact (§ 3 quinquies) puis par le géomètre avant toute décision.
- Anneaux intérieurs (trous) non pris en compte.
- Parcelle sans contour (moins de 3 bornes) : aucun contrôle possible, signalé.
- Carte : pas de bâtiments ni de relief hors ligne ; pas d'étiquettes de texte sur la carte (noms au clic).

## 4 bis. Carte 3D

Foncier › Territoire : carte sombre en 3D (MapLibre GL 4.7.1), inclinable, avec panneau de couches à droite et barre d'outils en bas.

| Élément | Détail |
|---|---|
| Couches | zones de chaque couche, colorées par catégorie ; cases à cocher par couche ; une couche inactive est dessinée en pointillé et signalée « non contrôlée » |
| Parcelles | contours des parcelles de l'ERP ; clic = bouton « Contrôler cette parcelle » |
| Contrôle | résultat dans le panneau (zone, couche, version, part de la parcelle) ; mêmes niveaux et mêmes mises en garde que dans l'audit |
| Analyser les parcelles | contrôle de toutes les parcelles à contour : parcelles colorées par niveau (critique, majeur, information, aucun croisement, non contrôlable) et liste des parcelles en alerte. **Rien n'est enregistré** |
| Barre d'outils | vue d'ensemble, 3D / 2D, relief, bâtiments, volumes, parcelles, fond (sombre, plan, satellite), choix d'une parcelle |
| Depuis l'audit | bouton « 🗺 Voir sur la carte » : ouvre la carte centrée sur la parcelle de l'audit |

**Courbes de niveau** (bouton « 〰 Courbes ») : tracées dans le navigateur, dans un web worker, à partir des tuiles de relief AWS, par la bibliothèque `maplibre-contour` 0.1.0 (chargée depuis jsDelivr **à la première activation seulement**). Équidistance selon le zoom [courante, maîtresse] : zoom 11 : 100 / 500 m ; 12 : 50 / 200 ; 13 : 20 / 100 ; 14 : 10 / 50 ; 15 : 5 / 25 ; 16 : 2 / 10 ; 17 : 1 / 5. Couleur selon le fond (doré sur Sombre, brun sur Plan, jaune clair sur Satellite) ; courbes maîtresses plus épaisses. Les cotes (altitude des courbes maîtresses) s'affichent dès le zoom 13. **Altitudes issues d'un modèle mondial, précision de l'ordre de la dizaine de mètres : indicatives, pas un levé de géomètre.** Pour une parcelle, seul un levé topographique fait foi.

**Plein écran** : « ⛶ Plein écran » (plein écran du navigateur ; cadre fixe sur iPhone et iPad). Échap pour quitter. « ☰ Panneau » masque ou affiche le panneau des couches pour agrandir la carte.

**Performance**
- Contours des zones renvoyés à la carte **seulement s'ils changent** (import, activation, suppression) ; la carte n'est plus recalculée à chaque rafraîchissement de l'écran.
- Calcul des zones actives fait une fois (au lieu d'une fois par zone) : 1 500 zones de 400 points construites en moins de 0,4 s.
- Relief, bâtiments et courbes ne sont **demandés au réseau que s'ils sont activés** ; bâtiments à partir du zoom 14.
- **Appareil modeste** (4 cœurs ou moins, ou 4 Go ou moins) : relief et bâtiments désactivés au départ, sans anticrénelage, sans fondu, bâtiments sans transparence (passe de rendu en moins). Bouton « ⚡ Léger » : coupe relief, bâtiments, volumes, courbes, remet la carte à plat et ramène la résolution à 1 (connexion lente ou batterie).
- Redimensionnement automatique de la carte (plein écran, panneau, rotation d'écran).

**Outils de carte**
- **📏 Mesurer** : clic sur les points de la carte. **📏 Distance** : longueur cumulée (géodésique, en m ou km). **📐 Surface** : surface (en m², ha, km²) et périmètre, 3 points au moins. Résultat dans un cadre sur la carte, **↩ Point** pour retirer le dernier point, **✖ Fin** ou Échap pour terminer. Pendant la mesure, les clics n'ouvrent aucune fenêtre de zone ou de parcelle. Mesures **indicatives** : un levé de géomètre fait foi.
- **Échelle** métrique en haut à droite de la carte.
- **📸 Exporter** : image PNG avec cartouche (titre, date, auteur, fond, centre, zoom), **échelle**, **légende** des catégories, **couches contrôlées avec source, date et version**, mentions (indicatif, hauteurs symboliques) et **sources des fonds de carte**. Fichier `carte-territoire-AAAA-MM-JJ.png`. Action journalisée (`FONCIER_TERRITOIRE_EXPORT_CARTE`). Document interne : données stratégiques.
- Mesure et dessin de secteur sont exclusifs : démarrer l'un termine l'autre.

**Volumes** : les hauteurs des zones et des parcelles sont **symboliques** (lecture de la catégorie ou du niveau d'alerte). Ce ne sont pas des hauteurs réelles.

**Bâtiments et relief** : bâtiments d'OpenStreetMap (service OpenFreeMap) et relief AWS Terrain Tiles, tels qu'ils existent. Ils montrent le terrain actuel, **pas un plan directeur ni des constructions futures**.

**Confidentialité** : les couches et les parcelles se dessinent dans le navigateur, elles ne quittent pas l'ERP. En revanche, le fond de carte, le relief et les bâtiments sont demandés à des serveurs publics (Esri / OpenStreetMap, AWS, OpenFreeMap) : **ces serveurs voient la zone affichée** (adresse IP et dalles demandées). Pour un secteur sensible, utiliser le fond « Sombre » à un zoom large (Esri Dark Gray, sans clé ; zoom natif jusqu'à 16, au-delà l'image est agrandie), ou un serveur de tuiles interne.

**Test du rendu** : `npm i --no-save maplibre-gl@4.7.1 maplibre-contour@0.1.0` puis `node tests-caisse/foncier-territoire-carte.test.js` (rendu WebGL réel hors ligne ; ignoré si le paquet est absent). Capture : variable `CARTE_CAPTURE=chemin.png`.

**Prérequis** : navigateur avec WebGL. Sinon, la carte affiche un message et les couches restent consultables dans la liste. Hors ligne : même comportement.

## 5. Sécurité et confidentialité

- Données **stratégiques** (secteurs cibles, périmètres, réserves) : une fuite fait monter les prix. Table en RLS forcé, aucun accès anonyme.
- **Jamais** dans le portail souscripteur ni dans le dépôt GitHub (public) : les fichiers GeoJSON se chargent depuis l'ERP, pas depuis le dépôt.
- Accès par le module Foncier ; réserver Foncier › Territoire à la direction et au service foncier par les rôles.
- Retour arrière : `drop table public.pi_zones_territoriales, public.pi_couches_territoriales;`

## 6. Mise en service

1. Exécuter `supabase/foncier_territoire_l18.sql` sur le projet.
2. Obtenir les couches officielles (urbanisme, BNETD, décrets) ; **faire valider** juridiquement chaque couche avant de la passer en « officiel ».
3. Créer la couche (source, date, version, statut), importer le GeoJSON.
4. Tester sur une parcelle connue avant de s'en servir pour une décision.

## 6 bis. Suites prévues (briques 3 à 5)

Carte d'alertes et suivi de secteurs (Ahoué, Brofodoumé, Aghien-Télégraphe, Bingerville–Adjin) ; scénarios d'aménagement et rentabilité ; rapport pour la direction générale.

## 3 sexies. Terrain : « Où suis-je ? » (hors ligne)

Écran **Foncier › Terrain** : bouton **🧭 Où suis-je ? (zones)**. Le GPS du téléphone est croisé avec les couches **actives** déjà chargées dans l'appareil : aucun appel réseau.
- Affiche les zones qui contiennent la position, et celles à moins de 500 m (avec la distance).
- Affiche aussi le badge territorial de la parcelle choisie.
- **Alerte indicative** : n'autorise rien ; absence de croisement ≠ conformité. Sans couche active : « contrôle impossible ».
- La précision GPS est rappelée ; au-delà, sortir à découvert avant de conclure.

## 3 septies. Fond de carte hébergé

Carte Territoire › bouton **⚙** (administrateur) : saisir l'URL des tuiles raster de l'entreprise, ex. `https://tuiles.exemple.ci/abidjan/{z}/{x}/{y}.png`.
- Règles : **https** obligatoire, `{z}` `{x}` `{y}` requis, pas d'identifiants dans l'URL ; sinon refus.
- Le fond « Hébergé (entreprise) » apparaît dans le sélecteur. Vide = retiré, retour au fond sombre.
- Réglage **propre à l'appareil** (stocké dans le navigateur) ; l'action est journalisée (`FONCIER_FOND_HEBERGE`).
- Le serveur de tuiles doit autoriser le site en CORS (`Access-Control-Allow-Origin`).

## 3 octies. Barre d'outils de la carte sur mobile

Écran ≤ 760 px : la barre tient sur **une seule ligne défilable**, en **icônes seules** (le nom reste en info-bulle). Le bouton **⌄** la réduit à un bouton « 🛠 Outils » pour voir toute la carte ; un second appui la rouvre. Sur grand écran, rien ne change.

## 3 nonies. Carte des sols (structure des sols et sondages)

Dans la carte du Territoire, bouton **🪨 Sols**. Deux sources, indicatives :

| Source | Contenu |
|---|---|
| **Couche « Sols (pédologie, structure géotechnique) »** | Nouveau type de couche. Importez un GeoJSON, KML ou KMZ comme pour les autres couches (source, date, version, statut obligatoires). La **nature du sol** de chaque zone est lue dans les propriétés (`nature`, `sol`, `classe`, `type`, `lithologie`, `formation`, `unite`, `nom`) : argile, argile molle/vase, limon, sable (lâche, dense), graveleux, latérite/cuirasse, remblai, marne/roche. Les zones sont colorées **par nature**. Une nature **non portante** (argile molle, sable lâche, remblai) passe la zone en « Constructible sous condition » : elle entre dans le contrôle des parcelles (niveau majeur). |
| **Sondages géolocalisés** | Table `pi_sondages_sols` (`supabase/foncier_sondages_sols.sql`). Fiche : nom (SC1, SP2…), parcelle, latitude/longitude WGS84, nature dominante, profondeur, contrainte admissible (MPa), nappe, essai (pressiomètre, pénétromètre, SPT), date, bureau d'études. Points colorés par nature, contour **rouge** si non portant ; clic = détail. |

- **Créer un sondage** : bouton **+ Sondage** du panneau de la carte (position à saisir), ou **Foncier › Terrain › 🪨 Sondage ici** (position GPS et parcelle choisie préremplies). Position hors Côte d'Ivoire refusée ; latitude/longitude inversées signalées.
- **Où suis-je ?** (Terrain) affiche aussi les sondages à moins de **300 m**.
- **Indicatif** : une carte de sols ou un sondage ponctuel **ne remplace pas l'étude géotechnique** du terrain. Le module alerte, il n'autorise rien ; absence de sondage ou de zone ≠ sol sans risque.
- Mise en service : exécuter `supabase/foncier_sondages_sols.sql` (idempotent) sur le projet Supabase. Tant que la table est absente, les sondages restent sur l'appareil.

### 3 nonies bis. Import de sondages (tableau du bureau d'études)

Panneau de la carte › **🪨 Sols › 📥 Importer** (CSV, TXT ou Excel `.xlsx`, première feuille) ; **⬇** = modèle CSV. Un aperçu (nombre à importer, lignes refusées, avertissements) demande confirmation **avant** toute écriture.

| Colonne | Rôle |
|---|---|
| sondage (obligatoire) | nom : SC1, SP2… |
| lat, lng **ou** x, y (+ zone 29/30) | position WGS84 ou UTM |
| nature (obligatoire) | argile, argile molle, vase, limon, sable lâche, sable (dense), graveleux, latérite, remblai, marne… |
| profondeur, contrainte (MPa), nappe | facultatifs, ≥ 0 |
| essai, date (AAAA-MM-JJ), bureau, parcelle, observations | facultatifs ; parcelle liée par sa référence |

Lignes **refusées** : nom vide, position illisible, hors Côte d'Ivoire (lat/lng inversées signalées), nature non reconnue, valeur négative. **Ignorés** avec avertissement : doublon (même nom et même position qu'un sondage existant), essai ou date non reconnus, parcelle introuvable (sondage importé sans parcelle). 500 lignes au plus. Journal `FONCIER_SONDAGES_IMPORT`.

## 3 decies. Import DXF, DWG et PDF

| Format | Couches du Territoire | Plans rattachés (🗂 Plans) |
|---|---|---|
| **DXF** (ASCII) | **Oui** : polygones fermés → zones | **Oui** : polygones et lignes en fond de lecture |
| **DWG** | Non lisible (binaire propriétaire) | Non : message demandant l'export en **DXF** (AutoCAD, BricsCAD, QGIS, DraftSight : Enregistrer sous → DXF 2010/2013 ASCII) |
| **PDF** | Non (un PDF n'est pas une couche) | **Oui, en fond calé** : la page choisie est rendue en image (pdf.js, chargé à la demande) puis calée sur la carte |
| PNG, JPEG, WebP | Non | **Oui, en fond calé** |

**DXF.** Lus : polylignes fermées (LWPOLYLINE, POLYLINE), polylignes ouvertes dont les extrémités se rejoignent, segments LINE refermés en contours (extrémités à 1 cm). **Ignorés et comptés** : blocs (INSERT), arcs, cercles, hachures, textes → exploser les blocs et convertir les arcs avant export. Unité lue dans `$INSUNITS` (mm, cm, m, pouce, pied, km). Coordonnées UTM (zone 29 ou 30 demandée, datum supposé WGS84 : écart possible de plusieurs centaines de mètres (environ 470 m à Abidjan) si le plan est en Abidjan 87) ou degrés WGS84. Calques à choisir (vide = tous). 25 Mo et 60 000 points au plus ; tracés hors de la Côte d'Ivoire ignorés.

**Calage d'un PDF ou d'une image.** Foncier › Territoire › carte › panneau **🗂 Plans › 📎 Importer un plan**. Cliquer sur le plan à un point dont on connaît les coordonnées, saisir `lat ; lng` (degrés) ou `E ; N` (UTM, mètres). **2 points au moins**, éloignés ; 3 ou 4 pour contrôler. Calage par similitude (échelle, rotation, translation, sans déformation). L'**écart moyen** est affiché et enregistré ; au-delà de 15 m, confirmation demandée. Échelle improbable, points confondus ou plan hors pays : refusés ou confirmés. Image réduite à 2 400 px (JPEG) ; PDF multipage : page à choisir.

**Rattachement et usage.** Le plan peut être lié à une parcelle et à un programme. Il s'affiche sous les zones (opacité réglable), se masque (bouton 🗂 Plans de la barre, ⏸ par plan), se cadre (Voir) et se supprime (administrateur, motif de 10 caractères). Journal : `FONCIER_PLAN_IMPORT`, `FONCIER_PLAN_SUPPRESSION`.

**Limites.** Un plan est un **fond de lecture** : il n'entre dans aucun contrôle territorial et ne vaut pas plan approuvé. La **vectorisation d'un PDF** (lecture de ses tracés) n'est pas faite : le PDF sert de fond calé. Table cloud : `supabase/foncier_plans_fonciers.sql` (à exécuter pour partager les plans entre appareils).

## 3 undecies. Parcelles morcelées sur la carte

Une parcelle **découpée** par le SIG (ligne de coupe) n'est plus active : seules ses pièces le sont. La carte du Territoire les rend lisibles :
- **✂ Morcelées** (barre d'outils) : le **contour d'origine** de la parcelle découpée s'affiche en **pointillé ambre** ; ses **pièces** ont un contour **ambre**. Clic sur le contour d'origine : nombre de pièces, références, surfaces. Clic sur une pièce : « Issue du morcellement de … ».
- Panneau **✂ Parcelles morcelées (n)** : parcelle d'origine, nombre de pièces, **écart de surface** entre la somme des pièces et l'origine, pièces introuvables signalées, bouton **Voir**.
- Le contrôle territorial, le badge 🌍 et les alertes s'appliquent à chaque **pièce** (parcelle active), pas au parent.
- **Parcelles fusionnées** : leur contour d'origine s'affiche en **pointillé violet** (bouton ✂ Morcelées) ; clic = « fusionnée dans … » ; panneau **⛙ Parcelles fusionnées (n)** avec la parcelle résultante et **Voir**. Une parcelle sans contour n'est pas dessinée.

## 3 duodecies. Lots et îlots sur la carte

Bouton **🏘 Lots** de la carte du Territoire : les **lots géoréférencés** des programmes (ceux qui ont un polygone, `geo_polygon`) s'affichent, colorés par **statut** : disponible (vert), réservé (ambre), vendu (rouge), autre (gris). Le numéro de lot apparaît dès le zoom 17.
- **Îlots** : lots regroupés par **programme + numéro d'îlot**, tracés en pointillé blanc avec le nom de l'îlot (zoom 15). Le tracé est l'**enveloppe convexe** des lots : approximation, un îlot en L ou en U est englobé (le plan de lotissement fait foi).
- Clic sur un lot : numéro, îlot, programme, statut. Panneau **🏘 Lots et îlots** : nombre de lots par statut, nombre d'îlots, **filtre par programme** et bouton **Voir**.
- Lots sans polygone ou sans îlot : les premiers ne sont pas affichés, les seconds le sont mais n'entrent dans aucun îlot.
- Lecture seule ; les polygones de lots viennent du SIG (plan de masse, simulateur d'aménagement, import).

## 3 terdecies. SDUGA 2014 inclus dans l'application

Bouton **📚 SDUGA 2014** (Foncier › Territoire › en-tête des couches). Il charge le **Plan Cadre de l'Occupation des Sols du Grand Abidjan 2030 (SDUGA 2014)** inclus dans l'application (`donnees/sduga-2014.json`, extrait du DWG d'origine) : **6 couches, 794 zones, 2 plans vectoriels**. Les écritures sont celles d'un import manuel (droits du module, historique des versions, journal `FONCIER_SDUGA_CHARGEMENT`). Relancer le bouton est sans effet sur ce qui est déjà chargé (reconnu par `origine_donnees`) : il ne charge que ce qui manque.

| Couche | Type | Catégorie | Zones |
|---|---|---|---|
| SDUGA 2014 — zonage (densités, usage mixte, industriel) | SDUGA | Information | 344 |
| SDUGA 2014 — zones d'aménagement différé (ZAD) | ZAD | Constructible sous condition | 31 |
| SDUGA 2014 — aires protégées | Zone protégée | Inconstructible / réservé | 125 |
| SDUGA 2014 — plans d'eau | Hydrologie | Constructible sous condition | 32 |
| SDUGA 2014 — équipements et espaces verts | SDUGA | Information | 254 |
| SDUGA 2014 — port et infrastructures | Infrastructure | À surveiller | 8 |

**Dédoublonnage des aires protégées.** 3 zones du calque `AIRES PROTEGEES` (n° 54, 86, 87) sont retirées du fichier : elles doublent `aires_protegees 1` et `23`, de catégorie égale ou plus stricte. Les petites zones contenues dans les grandes hachures régionales (`AIRES PROTEGEES 10` et `12`) sont conservées : ces hachures ont un sens juridique non confirmé (catégorie abaissée à « à surveiller » en base le 30/11/2026), ce sont les petites zones qui portent la protection réelle. Ne pas les supprimer comme doublons.

**Contrôle d'envoi.** « Enregistré » ne veut pas dire « en base » : l'écriture locale réussit même si Supabase ne reçoit rien. Après le chargement, l'ERP tente l'envoi puis affiche le résultat (et le journalise : `FONCIER_SDUGA_ENVOI`). Causes signalées : base non configurée, poste hors ligne, aucune session du personnel, enregistrements refusés par la base (quarantaine), ou en attente (une erreur 404 / « relation does not exist » indique que `foncier_territoire_l18.sql` ou `foncier_plans_fonciers.sql` n'a pas été exécuté sur le projet).

**Plans** (🗂 Plans, fonds de lecture sans contrôle) : « voirie, réseaux et limites » (172 tracés) et « plan de masse : lots, îlots, traits de construction » (961 tracés).

**À valider avant de s'y fier**
- **Catégories** : proposées, à valider par la direction (modifiables par réimport après vidage de la couche).
- **Statut « indicatif »** : un plan cadre n'est pas un zonage opposable.
- **Date de source** : date d'enregistrement du fichier DWG ; la date officielle du SDUGA est à renseigner sur chaque fiche de couche.
- **Datum** : le DWG déclare WGS 1984 UTM 30N (dictionnaire ESRI_PRJ), mais deux mesures sur fond OpenStreetMap (30/11/2026 : 459,8 m et 532,2 m entre la rive de la lagune et le contour « plans d'eau » du SDUGA, au sud) correspondent au décalage attendu (≈ 468 m) d'un dessin établi en **Abidjan 1987 / UTM 30N** (EPSG:2041). Le fichier `donnees/sduga-2014.json` a donc été **recalé** (transformation « Abidjan 1987 to WGS 84 (1) », précision ≈ 2 m ; décalage appliqué : 468 m vers le nord, 46 m vers l'est ; voir `meta.reprojection`). À confirmer par un point GPS sur l'une des bornes B1 à B7 du DWG. Les parcelles saisies par bornes UTM sont converties avec l'hypothèse WGS84 : vérifier le système des relevés de géomètre.
- **Aires protégées** : le calque `aires_protegees` et les hachures `AIRES PROTEGEES` (fusionnées) se recouvrent : une parcelle peut remonter deux croisements identiques.
- **Non repris dans l'application** : textes et noms de lieux, grille de carroyage, symboles (points, cercles), cotes. Ils figurent dans les livrables d'extraction (DXF intégral et GeoJSON complet).
- Le fichier est servi en clair par le site (donnée publique de planification, pas de donnée client).

## 3 quaterdecies. Système géodésique des bornes (WGS84 ou Abidjan 1987)

Un relevé de géomètre en Côte d'Ivoire est souvent établi en **Abidjan 1987 / UTM 30N** (Clarke 1880). Lu comme du WGS84, il est décalé d'environ **468 m** (vers le sud) : le contrôle territorial peut alors croiser la mauvaise zone (constaté sur le SDUGA, voir plus haut, et sur le site d'Oguedoume dont 19 bornes sur 44 tombaient dans la lagune).

- **Réglage par parcelle** : champ **« Système géodésique des bornes »** de la fiche (À confirmer / WGS 84 / Abidjan 1987). Sans valeur, WGS84 est supposé (comportement historique) et le contrôle l'indique.
- **Conversion** : `fonUtmVersLatLng` et `fonLatLngVersUtm` (translation géocentrique −124,76 ; 53 ; 466,79 m, transformation EPSG « Abidjan 1987 to WGS 84 (1) », ≈ 2 m ; écart avec pyproj < 1 cm, testé). Elles servent à la carte, au contrôle territorial, au chevauchement, et à la **borne relevée au GPS** (convertie dans le système de la parcelle).
- **Import de relevé** : colonne facultative **système** (« Abidjan 1987 », « Abidjan-Clarke1880 », « WGS84 »…) ou choix à l'écran ; à défaut, le système déjà réglé sur la parcelle, sinon WGS84 supposé avec avertissement. Le système est enregistré sur la parcelle quand il est précisé. Import Excel des bornes : la colonne « Système géodésique » est reconnue.
- **Contrôle territorial et rapport** : les parcelles dont les bornes n'ont pas de système confirmé sont signalées (« Système géodésique à confirmer »). Une parcelle dessinée sur la carte (contour sans bornes) n'est pas concernée.
- **Serveur** : `supabase/foncier_datum_parcelles.sql` (non exécuté) fait lire le même système au contrôle de chevauchement PostGIS (EPSG 2041 / 2043). À exécuter en même temps que le déploiement de l'ERP.
- **À faire par l'utilisateur** : relever, sur chaque plan de bornage, le système indiqué, et le régler sur les parcelles existantes. Un GPS posé sur une borne confirme le choix.
- **Enregistrement de la fiche** : les champs hors formulaire (contour tracé `geo_polygon`, historique des bornes, système géodésique, fusion / découpage, dérogations, journal) sont désormais **conservés** (ils étaient perdus à chaque enregistrement : une parcelle fusionnée redevenait active, un contour tracé disparaissait). Si les bornes, la zone UTM ou le système changent et qu'il reste 3 bornes, le contour est recalculé depuis les bornes ; une parcelle sans bornes garde son contour tracé.

## 3 quindecies. Schéma directeur de Yamoussoukro / Attiégouakro (2023) inclus dans l'application

Bouton **📚 Schéma directeur Yamoussoukro** (Foncier › Territoire, à côté de « 📚 SDUGA 2014 »). Il charge, par le même circuit que le SDUGA (droits du module, historique, journal `FONCIER_SDY_CHARGEMENT`, contrôle d'envoi `FONCIER_SDY_ENVOI`), le fichier `donnees/schema-directeur-yamoussoukro-2023.json` extrait du DWG « SCHEMA DIRECTEUR YAKRO-ATTIEGOUAKRO SANS EDL DU 08 2023 » : **7 couches, 2410 zones, 2 plans vectoriels** de lecture. Sans effet si déjà chargé. Statut **indicatif** : une pièce du schéma directeur ne vaut pas zonage opposable.

| Couche | Type | Catégorie proposée | Zones |
|---|---|---|---|
| zones d'habitat (extension) | Schéma directeur | Information | 695 |
| habitat existant et noyaux villageois | Schéma directeur | Information | 1112 |
| réserves foncières pour équipements | Schéma directeur | À surveiller | 80 |
| équipements existants | Schéma directeur | Information | 177 |
| équipements prévus | Schéma directeur | À surveiller | 169 |
| espaces verts, forêt urbaine et parcs | Schéma directeur | Constructible sous condition | 91 |
| bas-fonds et lacs | Hydrologie | Constructible sous condition | 86 |

Plans de lecture : **voirie, lignes électriques et talus** (3 819 tracés) et **lotissement existant d'Attiégouakro, lots et îlots** (5 007 tracés).

Choix à valider par la direction :
- **Catégories** : celles du tableau sont des propositions. Les **réserves foncières pour équipements** et les **équipements prévus** sont « à surveiller » (usage réservé, sans interdire a priori) ; les bas-fonds, lacs et espaces verts sont « sous condition ». Aucune zone n'est proposée « inconstructible ».
- **Datum** : le DWG ne déclare **aucun système de coordonnées**. Hypothèse retenue : **Abidjan 1987 / UTM 30N** (comme le SDUGA, même autorité : cartouche de la Direction de la topographie et de la cartographie), soit ≈ 470 m d'écart avec une lecture WGS84. **À confirmer par un point GPS** (bornes du calque `BORNE`, lotissement d'Attiégouakro) ; si l'hypothèse est fausse, rejouer l'extraction avec `DATUM_EPSG = 32630` ou recaler en place comme pour le SDUGA.
- **Date de source** : lue dans le nom du fichier (août 2023) ; le cartouche porte « ABIDJAN, LE 26-07-2023 » et l'approbation « par arrêté » n'est pas complétée.

Règles d'extraction (outil `tools/extraire_schema_directeur_yamoussoukro.py`, LibreDWG + ezdxf + shapely + pyproj) : seule la **carte principale** est retenue (X de 215 000 à 285 000 m : légendes et carte de synthèse exclues) ; hachures et contours qui se recouvrent sont **fusionnés** ; les **trous** sont ignorés (l'ERP additionne les anneaux d'une zone) ; simplification ≈ 1 m ; au plus 1 500 zones par couche et 800 points par contour (limites de l'ERP). Des 8 836 entités du calque `0` et des couches d'annotation, rien n'est repris.

## 3 sexdecies. Tableau de bord territorial

En tête de l'onglet **Territoire**, un tableau de bord lit le **portefeuille de parcelles à travers les couches actives** et répond en quelques secondes à :

| Question | Où la lire |
|---|---|
| Combien d'hectares ? | tuile « Portefeuille » (superficie déclarée de la parcelle, à défaut l'aire de son contour ; parcelles fusionnées ou découpées exclues) |
| Quelle part est exposée à une contrainte ? | tuile « Exposées » (critique + majeur) et barre de répartition par niveau |
| Quelle surface est touchée par un inconstructible, par du « sous condition » ? | deux tuiles dédiées (somme des croisements par catégorie, plafonnée à la surface de la parcelle : deux couches peuvent se recouvrir) |
| Quels actifs sont mal documentés ? | liste : sans contour (moins de 3 bornes), sans superficie, système géodésique à confirmer, rural sans audit pré-acquisition |
| Quels dossiers suspendre ou approfondir ? | tableau trié par gravité puis % de la parcelle touché, avec le nombre de dossiers fonciers ouverts et le bouton « Voir » vers la carte |

Principes : **indicatif** (il alerte, n'autorise rien ; l'absence de croisement ne vaut pas conformité, seules les couches chargées sont contrôlées) ; sans couche active, le tableau le dit au lieu d'afficher « tout va bien » ; le calcul se fait par tranches de 30 ms pour ne pas figer l'écran et réutilise le cache des badges de parcelle. Code : `fonTerritoireTableauLigne` (une parcelle), `fonTerritoireTableauAgreger` (totaux), `fonTerritoireTableauHtml`, `fonTerritoireTableauMaj`. Tests : `tests-caisse/foncier-territoire-tableau.test.js`.



## 3 septdecies. Recherche de secteurs

Sous le tableau de bord, la carte **Recherche de secteurs** trouve, dans les zones des couches actives, celles qui répondent à un cahier des charges. Chaque secteur est **retenu ou écarté avec sa raison**.

- **Candidats** : zones des couches cochées (par défaut les couches SDUGA et PUd actives) de catégorie « information » ou « sous condition », dont la surface est dans la fourchette demandée (défaut 5–20 ha). Les autres ne sont pas examinées.
- **Écarté** si l'inconstructible (toute autre couche active) recouvre le secteur au-delà du seuil (défaut 5 %), ou si l'infrastructure la plus proche est au-delà de la distance maximale demandée.
- **Retenu** : le secteur indique ses contraintes (zone, couche, catégorie, % touché), la distance à l'infrastructure la plus proche, les parcelles MENCO dont le centre est dans le secteur, et un bouton 🗺 qui centre la carte. Tri : moins d'inconstructible, puis infrastructure la plus proche, puis plus de parcelles MENCO.
- **Honnêteté des données** : sans couche d'infrastructure active, la distance est « non évaluable » et le critère n'est **pas appliqué** (jamais « 0 km » ni « conforme »). Les voiries du schéma directeur de Yamoussoukro sont des plans de lecture, pas des zones : elles ne servent pas à ce calcul. La distance est mesurée du centre du secteur au bord de l'infrastructure.
- **Limites** : indicatif, ni autorisation d'urbanisme ni avis de valeur ; l'absence de contrainte ne vaut pas conformité, seules les couches chargées sont croisées. Calcul par tranches de 30 ms. Code : `fonTerritoireRechercher`, `fonTerritoireRechercheZone`, `fonTerritoireRechercheHtml`. Tests : `tests-caisse/foncier-territoire-recherche.test.js`.

## 3 octodecies. Repositionnement manuel d'une couche

Quand une couche est mal calée (décalage de datum, fichier mal géoréférencé), un **administrateur** peut la repositionner **sans toucher aux contours importés**. Bouton **↔ Repositionner** sur la ligne de la couche (onglet Territoire).

- **Décalage** : Est (m), Nord (m) et rotation (°) autour d'un point d'ancrage (centre de la couche), stockés sur la couche (`decalage`) ; les contours d'origine restent intacts.
- **Trois façons de régler** : saisie des valeurs, flèches (pas de 1, 10, 50 ou 100 m), ou **« Caler sur 2 clics »** (1 : cliquer un repère de la couche tel qu'affiché ; 2 : cliquer sa vraie position, la différence est ajoutée). **Aperçu en direct** sur la carte ; « Annuler » rétablit.
- **Garde-fous** : réservé aux administrateurs ; **motif obligatoire** ; avertissement au-delà de 2 km ; journal `FONCIER_COUCHE_REPOSITIONNEE` et historique des 30 derniers réglages sur la couche ; veille des secteurs relancée après application.
- **Partout où les zones sont lues** : carte, contrôle des parcelles, audit, secteurs surveillés, tableau de bord, recherche de secteurs, rapports (qui mentionnent « couche repositionnée à la main » avec le décalage et le motif) et liste des couches.
- **Calcul exact du serveur (PostGIS)** : il ne connaît que les contours importés ; il est **refusé tant qu'une couche active est repositionnée** (message explicite) au lieu de donner un résultat contradictoire.
- **Nouvel import** dans la couche : le décalage est **annulé** (contours neufs), avec avertissement et trace dans l'historique.
- **À savoir** : le décalage est calculé sur un repère local autour de l'ancre (précision métrique sur quelques dizaines de km) ; ce n'est pas une transformation géodésique. Pour un décalage de datum connu (Abidjan 1987 / WGS84), préférer la reprojection du fichier. Tests : `tests-caisse/foncier-territoire-repositionner.test.js`.

## 3 novodecies. Indice de potentiel territorial

Chaque **secteur retenu** par la recherche reçoit un **indice de potentiel de 0 à 100**, explicable critère par critère (bouton « détail » dans le tableau).

| Critère | Poids de départ | Calcul (0 à 100) | Donnée requise |
|---|---|---|---|
| Accessibilité routière | 20 | 100 à ≤ 500 m, 0 à ≥ 10 km de l'infrastructure la plus proche | couche d'infrastructure active |
| Compatibilité urbanistique | 25 | 100 − % inconstructible − ½ % sous condition − ¼ % à surveiller | toujours (couches actives) |
| Disponibilité foncière | 20 | part du secteur couverte par des parcelles MENCO (centre dans le secteur) | parcelles du portefeuille |
| Proximité des équipements | 15 | 100 à ≤ 1 km, 0 à ≥ 8 km d'un équipement existant | couche d'équipements active (« équipements » SDUGA, « équipements existants » schéma directeur) |
| Risques environnementaux | 10 | 100 − 1,5 × % du secteur en zone d'eau ou inondable | couche d'hydrologie active |
| Potentiel économique | 10 | — | **aucune donnée chargée : toujours non évaluable aujourd'hui** |

**Règles** : pondérations de départ **à calibrer avec la direction** (modifiables dans « Pondérations », poids relatifs) ; les **contraintes éliminatoires restent hors du score** (un secteur trop recouvert d'inconstructible est écarté, jamais « mal noté ») ; un critère sans donnée est **non évaluable**, sort du calcul (poids renormalisés) et la **couverture** est affichée ; sous 60 % de couverture le secteur est « non évaluable faute de données » ; un secteur dont le risque d'eau dépasse 60 % (score risque < 40) est classé « à risque ». **Classes** : élevé (≥ 70), intermédiaire (45–69), faible (< 45), à risque, non évaluable. Les secteurs retenus sont triés par classe puis par score.

Indicatif : ni avis de valeur ni autorisation d'urbanisme. Code : `fonTerritoirePotentiel` (pure, testable), `FON_TER_POT_CRITERES`. Tests : `tests-caisse/foncier-territoire-potentiel.test.js`.

## 3 vicies. Simulateur de programme sur un secteur

Chaque secteur **retenu** de la recherche a un bouton **🏗 Simuler**. Un panneau calcule un **bilan surfacique et financier** pour cinq typologies : lotissement résidentiel, programme résidentiel collectif, zone commerciale, zone industrielle, équipements collectifs.

**Cascade de surfaces** : secteur − inconstructible − part non constructible des zones « sous condition » (hypothèse : 50 % constructible, modifiable) = **surface aménageable** ; − voirie − espaces verts − équipements (ratios de la typologie, modifiables) = **surface cessible**. Puis : lots (surface cessible ÷ taille de lot) ou, pour le collectif, surface de plancher (cessible × COS) et logements ; coût des VRD, coût d'acquisition, investissement, recette, marge.

**Honnêteté des hypothèses**
- Les ratios et tailles sont des **hypothèses modifiables**, affichées sous le bilan.
- Prix de vente et coût des VRD par défaut = ceux du simulateur SIG existant (15 000 et 6 000 FCFA/m²), **à remplacer par vos chiffres**. Le prix d'un programme collectif est **laissé vide** : recette et marge « non calculées » plutôt qu'inventées.
- Coût d'acquisition : prérempli depuis les parcelles MENCO du secteur quand il est connu ; à 0, la simulation avertit que la marge est optimiste.
- Alertes : part « à surveiller » non retirée, ratios à 100 %, équipements sans recette.
- **Simulation technique : elle ne vaut ni permis de lotir, ni arrêté de lotissement, ni certificat d'urbanisme, ni avis de valeur.** Le dessin des lots reste dans le simulateur SIG (parcelle à contour).

Code : `fonTerritoireSimuler` (pure), `fonTerritoireSimuHtml`, `fonTerritoireSimuOuvrir`, `FON_TER_SIMU_TYPES`. Tests : `tests-caisse/foncier-territoire-simulation.test.js`.

## 3 unvicies. Veille élargie : impact sur le portefeuille, justifié par la source

À chaque **import** (premier ou nouvelle version), **activation ou désactivation** de couche et **repositionnement manuel**, l'ERP compare, **avant et après**, le niveau de contrainte de chaque parcelle à contour, et journalise le résultat sur la couche (`journal_veille`, 30 dernières entrées). Visible dans l'onglet Territoire, couche sélectionnée (👁 Voir) : **« Évolutions et impact sur le portefeuille »**.

Chaque entrée porte : la **cause**, la **version**, la **source** et la **date de la source** ; une **lecture** du changement selon le type de couche (nouvelles infrastructures, infrastructures retirées, périmètres protégés ou d'utilité publique modifiés, zones d'eau modifiées, changements de zonage, avec les noms) ; et les parcelles MENCO **nouvellement exposées** (« aucun → critique » avec la zone, la couche et le % touché) ou **allégées**. Un message d'alerte et une ligne de journal `FONCIER_TERRITOIRE_IMPACT` signalent les parcelles plus exposées.

Limites assumées : une parcelle **sans contour** n'est pas comparée (jamais comptée « sans changement ») ; le niveau « sans couche active » est non contrôlable, donc **activer la toute première couche active ne produit aucune comparaison** ; indicatif, il alerte et n'autorise rien. Les secteurs surveillés gardent leur propre veille (analyse et alertes de secteur, inchangée). Code : `fonTerritoireInstantane`, `fonTerritoireImpact`, `fonTerritoireLectureChangements`, `fonTerritoireVeillePortefeuille`, `fonTerritoireJournalHtml`. Tests : `tests-caisse/foncier-territoire-veille-impact.test.js`.

## 3 duovicies. Recherches enregistrées et alerte « secteur devenu plus intéressant »

Après une recherche de secteurs, **💾 Enregistrer cette recherche** (nom obligatoire) mémorise le cahier des charges (surfaces, inconstructible toléré, distance, couches, pondérations) et la **dernière évaluation**. Elle est ensuite **ré-évaluée en arrière-plan après chaque import, activation ou repositionnement de couche**, et comparée à l'évaluation précédente :

| Évolution | Définition |
|---|---|
| 🆕 Nouveau | secteur retenu qui ne l'était pas |
| ⬆ Plus intéressant | classe supérieure, ou indice +10 points ou plus |
| ⬇ Dégradé | classe inférieure, ou indice −10 points ou plus |
| ✖ Perdu | secteur qui n'est plus retenu |

Un secteur est identifié par sa **couche, son nom et sa position (≈ 1 km)** : les zones changent d'identifiant à chaque import. La recherche passe « à examiner » (liste surlignée, alerte dans le message d'import, ligne de journal `FONCIER_RECHERCHE_VEILLE`) ; **✔ Lu** la remet à jour. On peut **relancer** (affiche le résultat), **suspendre / reprendre**, **supprimer** (administrateur, motif).

Limites : la toute première évaluation est l'état de départ (aucune alerte) ; un changement d'indice peut venir d'une pondération ou d'une donnée nouvelle, ce n'est pas un avis de valeur ; indicatif, il alerte et n'autorise rien. **Table cloud** : `supabase/foncier_recherches_territoriales.sql` (**préparé, non exécuté** : à exécuter sur chaque projet avant de s'en servir en ligne ; sans lui, la recherche enregistrée reste dans l'ERP du poste). Magasin local `recherches_territoriales` (base v180). Code : `fonTerritoireRechercheEnregistrer`, `fonTerritoireRecherchesVeille`, `fonTerritoireRechercheDiff`. Tests : `tests-caisse/foncier-territoire-recherches-enregistrees.test.js`.

## 3 tervicies. Trois niveaux de certitude des alertes

**Principe** : la *gravité* d'une alerte (critique / majeur / info) dit ce qui est en jeu ; la *certitude* dit à quel point on peut s'y fier. Les deux ne se mélangent pas : une emprise de route à l'état de projet peut être « critique » sans être « confirmée ».

| Certitude | Sens | Point de départ (statut de la couche) |
|---|---|---|
| **Confirmé** | donnée officielle opposable | `officiel` |
| **Probable** | donnée indicative ou cadrage à valider | `indicatif` |
| **Signal à vérifier** | projet, hypothèse ou donnée fragile | `projet`, autre |

**Dégradations** (un cran chacune, plancher « signal ») : système géodésique de la parcelle à confirmer (écart ≈ 470 m Abidjan 1987 / WGS84) ; couche repositionnée manuellement ; recouvrement marginal (< 2 %).

**Où la voir** : badge de la parcelle (info-bulle), panneau de contrôle, rapport imprimé (colonne « Certitude »), alerte à l'enregistrement, tableau de bord (parcelles exposées ventilées confirmées / probables / signaux), journal de veille. La synthèse d'une parcelle prend la meilleure certitude parmi ses alertes de gravité maximale : un seul critique confirmé suffit à agir ; un critique issu d'un simple projet reste « à vérifier ».

Tests : `tests-caisse/foncier-territoire-certitude.test.js`.

## 3 quatervicies. Moteur de recommandations

Sous le tableau de bord, le module liste des **recommandations issues de règles explicites et versionnées** (jamais une boîte noire). Chacune indique la règle et sa version, l'objet, la **justification** (faits relevés), la **source**, les **hypothèses**, la **certitude** (voir §3 tervicies) et l'**action suggérée**. Le moteur ne décide rien.

| Règle | Déclencheur | Certitude |
|---|---|---|
| Projet à réévaluer | parcelle critique/majeure avec dossier foncier ouvert | celle de la couche (un « signal » appelle une vérification, pas un blocage) |
| Parcelle à régulariser | contour, superficie ou système géodésique manquant | confirmé (fait de nos données) |
| Terrain à expertiser | rural sans audit pré-acquisition | confirmé |
| Secteur à surveiller | recherche enregistrée dont le résultat a évolué (non lu) | probable |
| Opportunité à étudier | secteur à potentiel élevé d'une recherche enregistrée | **signal** (pondérations de l'indice non calibrées ; aucun avis de valeur) |

**Garde-fous** : aucune recommandation sans couche territoriale active ; les plus graves d'abord.

**Décision de la direction** : *Retenir*, *Écarter* ou *Reporter*, **motif obligatoire**, conservé (qui, quand, version de règle), journalisé (`FONCIER_RECOMMANDATION`) et partagé entre postes (`params.territoire_reco_decisions`). « Reportée » reste à décider ; si la règle change de version, la décision est à reconsidérer.

Tests : `tests-caisse/foncier-territoire-recommandations.test.js`.

## 3 quinquevicies. Comparaison de scénarios d'aménagement

Dans la fenêtre de simulation d'un secteur retenu, **+ Mémoriser comme scénario** fige une typologie et ses hypothèses (jusqu'à **4**). Le tableau comparatif met les scénarios côte à côte : surface cessible, lots ou logements, investissement, recette, **marge**, écart de marge par rapport au premier, **sensibilité** (marge si prix −10 %, marge si VRD +20 %), rang et fiabilité. Les hypothèses de chaque scénario restent affichées sous le tableau.

**Garde-fous** : chaque scénario est exactement le résultat du simulateur (aucun autre calcul) ; un scénario n'est **jamais « confirmé »** : « probable » seulement si le prix et l'acquisition sont saisis (et le prix différent du défaut du simulateur SIG), sinon « signal à vérifier » ; un scénario sans prix n'est pas classé ; les équipements collectifs (sans recette) ne se comparent pas sur la marge ; **aucune projection dans le temps**. Le classement aide à discuter, il ne désigne pas « le bon » programme et ne vaut ni autorisation d'urbanisme ni avis de valeur. Les scénarios vivent le temps de la fenêtre (non enregistrés).

Tests : `tests-caisse/foncier-territoire-scenarios.test.js`.

## 3 sexvicies. Indicateurs de patrimoine : répartition, évolution, valeur

Sous le tableau de bord territorial, un bloc **Patrimoine** porte sur les parcelles **détenues** (acquises, aménagées, disponibles, en litige) ; prospections et parcelles vendues sont comptées à part.

- **Répartition** par commune et par sous-préfecture : parcelles, surface, part de la surface, coût d'acquisition. Une parcelle sans l'information est regroupée sous « Non renseignée » (jamais écartée en silence).
- **Évolution** : acquisitions par année avec cumul de parcelles et de surface. Date d'acquisition, à défaut date du titre, à défaut date de création : les dates de repli et les parcelles sans date sont signalées.
- **Valeur** : (1) **coût d'acquisition**, règle unique `fonCoutAcquisition` ; (2) **valeur estimée** par comparables (cessions et lots du portefeuille : médiane et fourchette p25–p75) ; (3) **plus-value latente** indicative, calculée **uniquement** sur les parcelles ayant à la fois un coût et une estimation.

**Garde-fous** : la valeur estimée n'est jamais « confirmée » ; « probable » seulement si **toutes** les parcelles sont estimées avec au moins 5 comparables, sinon « signal à vérifier » ; sans comparable, « non évaluable ». Les parcelles sans coût ou sans estimation sont dénombrées : aucun total n'est présenté comme complet. Ce n'est **ni une valeur vénale ni une expertise**.

Tests : `tests-caisse/foncier-territoire-patrimoine.test.js`.

## 3 septvicies. État de préparation des données avant toute projection

Les projections à 5, 10 ou 20 ans **ne sont pas produites** : un simulateur bâti sur des données territoriales insuffisantes donne une fausse précision. À la place, le bloc **🧭 Préparation des données** mesure, sous le tableau de bord, ce qui manque, avec le *pourquoi* et le *que faire* de chaque critère.

| Critère | Seuil |
|---|---|
| Couche active avec provenance complète ; couche officielle ; couche routes | présent / absent (absent = bloquant) |
| Zones sans doublon (même couche, nom, position) | doublon = partiel |
| Parcelles avec contour ; système géodésique confirmé ; superficie ; coût d'acquisition ; lots avec prix | 100 % ok ; ≥ 80 % partiel ; sinon bloquant |
| Comparables de marché (5 minimum) | ≥ 40 % partiel ; sinon bloquant |

**Verdict** : *projection non recommandée* (au moins un critère bloquant), *possible avec réserves* (que du partiel), *données suffisantes* (tout ok : la projection restera indicative et devra afficher ses hypothèses). Les pondérations de l'indice de potentiel restent à calibrer avec la direction avant toute projection.

Tests : `tests-caisse/foncier-territoire-preparation.test.js`.

**Compléter depuis l'interface (§3 septvicies, suite).** Le bloc de préparation n'est pas qu'un constat : chaque critère non satisfait propose son remède dans l'écran même. Les parcelles concernées s'affichent en boutons (✏️ référence, 8 au plus) qui ouvrent **la fiche parcelle sur le bon onglet** (contour : *Bornage* ; système géodésique et superficie : *Identification* ; coût d'acquisition : *Financier*). Les couches manquantes mènent à **l'écran des couches**, les prix de lots à **l'écran des lots**. La saisie passe par la fiche habituelle : ses contrôles, son droit d'écriture et ses écritures comptables d'acquisition restent en vigueur (aucune saisie parallèle qui les contournerait).

**Tarifer les lots sans prix (§3 septvicies, suite).** Sur le critère « Lots avec prix de vente » du bloc de préparation, **💰 Tarifer les lots sans prix** ouvre une fenêtre : par programme, le nombre de lots sans prix et leur surface, et **une seule saisie, le prix au m²**. L'aperçu (nombre de lots, total) se met à jour en direct ; **Appliquer** (avec confirmation) donne à chaque lot surface × prix au m² (`prix_mode` « m2 », autres champs conservés) et journalise `LOTS_TARIFICATION_GROUPEE`.

**Garde-fous** : aucun prix n'est inventé (un programme sans prix saisi n'est pas touché) ; seuls les lots **disponibles, sans prix, avec surface** sont tarifés ; les lots **réservés, vendus ou rattachés à un souscripteur ne sont jamais modifiés** (leur prix relève de la négociation ou du contrat) ; un lot déjà tarifé n'est pas modifié ; droit d'accès au module Lots requis.

Tests : `tests-caisse/foncier-territoire-tarif-lots.test.js`.

**Compléter une par une (§3 septvicies, suite).** Quand plusieurs parcelles manquent d'une même donnée (coût d'acquisition, contour, système géodésique, superficie), **▶ Compléter une par une (N)** ouvre la première fiche sur le bon onglet ; **chaque enregistrement ouvre la suivante** (message « Fiche suivante : n restante(s) »), puis le tableau de bord se recalcule à la fin. C'est l'enregistrement habituel de la fiche : ses contrôles et les écritures comptables d'acquisition restent en vigueur, ce qui évite tout import en masse qui les contournerait. Fermer une fiche sans l'enregistrer la laisse dans la file. Pour le contour, l'onglet *Bornage* offre déjà la saisie, l'import CSV et l'import DXF/DWG du géomètre.

## 3 octovicies. Territoire en onglets

Le module Territoire n'est plus une longue page : il s'organise en **six onglets**, une tâche par onglet. Un septième, **📈 Projections**, s'y ajoute (voir §3 novovicies).

| Onglet | Contenu |
|---|---|
| 📊 Tableau de bord | portefeuille lu à travers les couches, patrimoine (répartition, évolution, valeur) |
| 🧭 Préparation | état des données avant toute projection, remèdes cliquables ; pastille rouge (bloquants) ou orange (partiels) |
| 💡 Recommandations | règles auditables, décisions de la direction ; pastille = nombre à décider |
| 🔎 Secteurs | recherche, recherches enregistrées, simulation, scénarios ; pastille = recherches à examiner |
| 🗺 Carte | carte des couches et des parcelles |
| 🌍 Couches | couches, import, repositionnement, zones |

Les onglets ne font que **montrer ou cacher** des zones déjà calculées : changer d'onglet ne recalcule ni ne reconstruit rien, et la carte est redimensionnée à l'affichage de son onglet. Les raccourcis suivent : « Ouvrir les couches » (préparation) mène à l'onglet *Couches*, « Voir sur la carte » et l'audit d'une parcelle mènent à l'onglet *Carte*.

Tests : `tests-caisse/foncier-territoire-tableau.test.js` (onglets). Au passage : correction de l'ordre des lignes de `saveParcelle` (l'alerte territoriale suit directement le toast ; la file de saisie vient après), exigé par `foncier-alerte-parcelle.test.js`.

## 3 novovicies. Projections à 5, 10 et 20 ans

Nouvel onglet **📈 Projections** (septième onglet). Il **calcule dès maintenant**, avec ses limites affichées : une projection « non recommandée » est calculée **et étiquetée comme telle**, avec la liste de ce qui manque dans l'onglet 🧭 Préparation.

**Trois scénarios** (prudent, central, favorable), chacun défini par trois **hypothèses modifiables et enregistrées** (partagées entre postes, journalisées `FONCIER_PROJECTION_HYPOTHESES`) : hausse annuelle des prix (%), part du stock de lots disponibles vendue chaque année (%), coût de portage annuel (% du coût d'acquisition). Les valeurs de départ (2/8/1, 5/15/1, 8/25/1) sont **arbitraires** : elles ne viennent d'aucune étude de marché et sont à calibrer avec la direction.

**Résultats par horizon (5, 10, 20 ans)** : valeur du foncier détenu (valeur estimée × (1 + hausse)^n), lots vendus et restants (absorption décroissante : chaque année, la part indiquée du stock restant), recette cumulée des lots (prix moyen des lots tarifés, indexé), portage cumulé, solde lots − portage. La valeur du foncier et la recette des lots décrivent **les mêmes terrains : elles ne s'additionnent pas**.

**Garde-fous** : jamais « confirmée » ; « probable » seulement si la préparation des données est « possible », sinon « signal à vérifier » ; donnée absente = « non évaluable » (jamais un zéro inventé) ; hypothèses invalides refusées à l'enregistrement et corrompues ignorées ; l'aperçu pendant la saisie n'enregistre rien ; seuls les lots disponibles non rattachés à un souscripteur entrent dans le stock. Indicatif : ni avis de valeur ni engagement.

Tests : `tests-caisse/foncier-territoire-projection.test.js` (calculs vérifiés à la main sur des jeux de test, indépendants des données réelles).

## 3 tricies. Densité de population, recherche de parcelles et lotissement

**Densité de population** (nouveau type de couche « Densité de population (hab/km²) » et table par commune). Deux sources, toutes deux **avec provenance** (source et année) :
1. une **couche** importée comme les autres : chaque zone porte une densité (propriétés `densite`, `density`, `hab_km2`…) ou une population et une superficie (la densité est alors calculée : population ÷ superficie ; à défaut de superficie en km², la surface du contour) ;
2. une **table par commune** saisie dans l'onglet 🌍 Couches, bloc **👥 Densité de population** (commune, densité, source obligatoire, année) ; enregistrée, journalisée (`FONCIER_DENSITE_COMMUNE`), partagée entre postes.

Ordre de lecture d'un lieu : zone de couche contenant le point (la plus petite l'emporte), sinon commune, sinon **« densité inconnue »** (jamais une valeur par défaut). Classes de lecture : < 200 rural, < 1 000 périurbain, < 5 000 urbain, au-delà très dense. Une couche de densité **informe** : elle ne contrôle ni n'alerte et n'est pas comptée comme couche de contrainte.

**Recherche de secteurs** : deux critères optionnels, densité min et max. Un secteur de densité inconnue n'est **jamais écarté** par ce critère (raison : « critère non évalué ») ; la densité s'affiche sous la surface.

**Recherche de parcelles** (onglet 🔎 Recherche, au-dessus de la recherche de secteurs) : texte (référence, lieu, titre), commune, régime, statut (détenues, prospection, toutes), surface min/max, exposition territoriale tolérée, densité min/max, libre de programme et de lots. Chaque parcelle est qualifiée :
- **Lotissable** : acquise ou disponible, au moins 2 000 m², libre de programme et de lots, sans contrainte critique opposable ;
- **À vérifier** : contrainte critique en simple signal, contrainte majeure, contrôle impossible (sans contour ou sans couche) ou système géodésique à confirmer ;
- **Non lotissable**, avec la raison (statut, surface, déjà rattachée, contrainte critique confirmée ou probable).

**Lotissement** : **🏗 Lotir** ouvre la simulation sur la parcelle (surface, part inconstructible et sous condition, déjà lues). La simulation ajoute le **nombre d'habitants attendus** (lots ou logements × personnes par ménage, 5 par défaut, modifiable), la **densité du programme** (habitants ÷ surface aménageable) et la **densité environnante** ; une alerte signale un programme plus de trois fois plus dense que son environnement. Le tableau de comparaison des scénarios affiche aussi les habitants attendus.

**Préparation des données** : nouveau critère **« Densité de population renseignée »**, *partiel* (jamais bloquant) tant qu'aucune couche de densité ni aucune densité par commune n'est saisie.

Tests : `tests-caisse/foncier-territoire-densite-parcelles.test.js`.
