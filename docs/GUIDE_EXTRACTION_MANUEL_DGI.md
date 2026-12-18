# ONVF — Extraction du manuel DGI des valeurs vénales (2024-2025-2026)

Source officielle : « Valeurs vénales des terrains urbains non bâtis 2024-2025-2026 », DGI, 23 septembre 2024 (fiche publiée sur le site des Douanes ivoiriennes). Le PDF lui-même n'a pas pu être récupéré depuis la session de développement : **à fournir**.

## 1. Procédure
1. Télécharger le PDF officiel. Noter l'URL et la date de téléchargement.
2. `python3 tools/extraire_manuel_dgi.py manuel.pdf candidat.csv rapport.txt`
3. **Calibrer** : lire `rapport.txt`, comparer 2 ou 3 pages du PDF au CSV. Disposition du PDF inconnue à l'écriture de l'outil : ajuster `RE_COMMUNE` / `RE_LIGNE` si nécessaire.
4. Traiter à la main chaque ligne du rapport (plusieurs montants, intitulé absent, code de zone en double).
5. Écran ONVF › Référentiel › Import CSV : aperçu, puis import **en brouillon**.
6. Relecture par le saisisseur contre le PDF, puis « Soumettre à vérification ».
7. Vérification puis publication par des validateurs différents du saisisseur.

## 2. Règles de l'outil
- Une ligne est retenue si elle porte **un seul** montant en fin de ligne, sous un intitulé de commune reconnu.
- Tout le reste va au rapport. Rien n'est deviné ni interpolé.
- Métadonnées posées : nature `urbaine`, unité `m2`, source et code `DGI-VV-2024-2026`, version et date de source `2024-09-23`, validité du 2024-01-01 au 2026-12-31, justificatif = page et ligne du PDF.
- Localité, district, région : vides (à compléter si le PDF les porte).
- Sortie CSV compatible avec `docs/MODELE_IMPORT_REFERENTIEL_ONVF.csv`.

## 3. Limites connues
- Le manuel regroupe des procès-verbaux **par commune** : les tableaux à plusieurs colonnes (par exemple plusieurs tranches ou usages) iront au rapport tant que la disposition n'est pas calibrée.
- Un PDF scanné (image) donne un texte vide : OCR nécessaire avant extraction.
- Seul le barème **urbain non bâti** est couvert. Aucun usage pour les terrains ruraux.

## 4. Contrôle
`tests-foncier/foncier_extraction_dgi.test.js` : fixture fictive, CSV importable tel quel, lignes douteuses au rapport.
