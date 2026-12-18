# ONVF — Guide de saisie du référentiel (barème DGI)

Principe : **aucune valeur n'est inventée**. Chaque ligne vient d'un acte officiel cité (source, version, date, justificatif).

## 1. Où
ERP › Foncier › 🌍 Observatoire (ONVF) › onglet **Référentiel**.

## 2. Deux modes
| Mode | Usage |
|---|---|
| Fiche | Quelques zones, correction ponctuelle. |
| **Import CSV** | Barème complet (jusqu'à 500 lignes par fichier). Bouton « Modèle » pour le fichier vide. |

L'import entre **toujours en brouillon**. Il ne vérifie ni ne publie rien.

## 3. Colonnes du CSV
Obligatoires : `code_zone`, `nom_zone`, `nature_zone`, `commune`, `valeur_dgi_m2`.
Requises pour soumettre à vérification : `source`, `version_source`, `date_source`, `date_debut`.
Facultatives : `localite`, `district`, `region`, `unite` (`m2` par défaut), `source_code`, `date_fin`, `justificatif`.

- Séparateur `;`, `,` ou tabulation. Montants : `25000` ou `25 000`.
- Dates : `AAAA-MM-JJ`.
- Natures : `urbaine`, `periurbaine`, `rurale`, `agricole`, `industrielle`, `autre`.
- Alias acceptés dans l'en-tête : `zone`, `code`, `nature`, `valeur`, `version`, `acte`, `debut`, `fin`.

## 4. Contrôles à l'import
Aperçu sans écriture : valides / invalides (motif par ligne) / doublons.
Doublon = même `code_zone` + `date_debut` + `version_source`, dans le fichier ou déjà au référentiel : ignoré.

## 5. Parcours après import
1. Brouillon → relire, compléter source et justificatif → **Soumettre à vérification** (saisisseur).
2. **Vérifier** (validateur ≠ saisisseur : `admin` ou `manager`).
3. **Publier** (validateur ≠ saisisseur). Source, version, date et justificatif obligatoires.
4. Versions publiées figées : correction = nouvelle version.

## 6. Effet dans l'ERP
Seules les lignes **publiées**, en m², alimentent « 🌍 Comparer au référentiel national » (Valeurs vénales). Le personnel décide ligne par ligne.

## 7. Bonnes pratiques
- Un fichier par acte et par version de source.
- Code de zone stable : il relie observations de marché et estimations.
- Zone rurale : unité et nature exactes ; aucun barème urbain étendu au rural.
- Tout écart ou doute : laisser en brouillon et le noter dans `justificatif`.
