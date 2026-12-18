# ONVF — Extraction du manuel DGI des valeurs vénales (2024-2025-2026)

Source officielle : « Valeurs vénales des terrains urbains non bâtis 2024-2025-2026 », DGI, 23 septembre 2024 (fiche publiée sur le site des Douanes ivoiriennes). Le PDF lui-même n'a pas pu être récupéré depuis la session de développement : **à fournir**.

## 1. Procédure
1. Télécharger le PDF officiel. Noter l'URL et la date de téléchargement.
2. **Calibrer** (voir §2) : l'outil classe les lignes des 2-3 premières pages sans rien écrire.
3. Extraire : `python3 tools/extraire_manuel_dgi.py manuel.pdf candidat.csv rapport.txt --config calibrage.json`
4. Traiter à la main chaque ligne du rapport (plusieurs montants, intitulé absent, code de zone en double).
5. Écran ONVF › Référentiel › Import CSV : aperçu, puis import **en brouillon**.
6. Relecture par le saisisseur contre le PDF, puis « Soumettre à vérification ».
7. Vérification puis publication par des validateurs différents du saisisseur.

## 2. Calibrage (sans modifier le code)
`python3 tools/extraire_manuel_dgi.py manuel.pdf --calibrer diagnostic.txt --pages 1-3`

Le diagnostic donne : communes détectées, lignes retenues et rejetées avec la raison, titres possibles, exemples. Il signale aussi un PDF scanné (texte vide : OCR nécessaire).

| Constat du diagnostic | Réglage dans `calibrage.json` |
|---|---|
| « Aucun intitulé de commune reconnu » ; le titre réel figure dans « Titres possibles » | `commune_regex` : expression avec un groupe nommé `n` pour le nom de la commune |
| Beaucoup de « plusieurs montants » (tableau à colonnes) | `montants_attendus` (nombre de colonnes chiffrées) et `montant_index` (0 première, -1 dernière) |
| Intitulés ou montants mal découpés | `ligne_regex` : groupes nommés `zone` et `val` |
| Source, version, dates différentes de celles de la fiche officielle | `source`, `version_source`, `date_source`, `date_debut`, `date_fin`, `nature_zone` |

Exemple : `tests-foncier/fixtures/calibrage_colonnes.json`. Répéter le diagnostic jusqu'à zéro rejet injustifié sur les pages d'essai, puis extraire tout le manuel. `--pages N-M` limite l'extraction (numéros de page réels conservés dans le justificatif).

Un tableau à plusieurs colonnes (par exemple non bâti / bâti) n'est exploitable que si le comité fixe laquelle des valeurs fait barème : une extraction par colonne, un fichier par colonne, chacun avec sa propre référence de source.

## 3. Règles de l'outil
- Une ligne est retenue si elle porte **un seul** montant en fin de ligne, sous un intitulé de commune reconnu.
- Tout le reste va au rapport. Rien n'est deviné ni interpolé.
- Métadonnées posées : nature `urbaine`, unité `m2`, source et code `DGI-VV-2024-2026`, version et date de source `2024-09-23`, validité du 2024-01-01 au 2026-12-31, justificatif = page et ligne du PDF.
- Localité, district, région : vides (à compléter si le PDF les porte).
- Sortie CSV compatible avec `docs/MODELE_IMPORT_REFERENTIEL_ONVF.csv`.

## 4. Limites connues
- Le manuel regroupe des procès-verbaux **par commune** : les tableaux à plusieurs colonnes (par exemple plusieurs tranches ou usages) iront au rapport tant que la disposition n'est pas calibrée.
- Un PDF scanné (image) donne un texte vide : OCR nécessaire avant extraction.
- Seul le barème **urbain non bâti** est couvert. Aucun usage pour les terrains ruraux.

## 5. Contrôle
`tests-foncier/foncier_extraction_dgi.test.js` : fixtures fictives (texte, tableau à colonnes, PDF), CSV importable tel quel, lignes douteuses au rapport, diagnostic de calibrage, configuration JSON.
