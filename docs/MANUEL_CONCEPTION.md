# Manuel de procédures — Conception, plans et permis de construire

**Réf.** PRO-CON · **Version** 1.0 · **Date** Octobre 2026
**Objet** : fixer qui fait quoi pour conduire la conception d'un programme (études, plans) et obtenir ses autorisations de construire.
**Principe directeur** : une fiche de conception par type de logement et par programme ; un permis suivi de son dépôt à son obtention ; les plans alimentent le chiffrage.

> Les noms de boutons sont ceux du module **Conception & Plans Architecturaux** (Projets de conception, Permis de construire, Bibliothèque de plans, Éditeur de plans).

---

## 1. Rôles

| Rôle | Responsabilités |
|---|---|
| **Architecte** | Produit les études et plans |
| **Responsable technique** | Crée les fiches, suit les phases, dépose les permis |
| **Direction** | Valide les projets de conception |

## 2. Règles d'or

1. Une fiche de conception exige **référence et type(s) de logement**.
2. Un permis exige **un numéro**.
3. Les types de logement déclarés en conception servent de base au chiffrage (PRO-DQE) et au pilotage du programme (PRO-PRG).

## 3. Procédures

### CON-01 — Fiche de conception

**Où** : **+ Nouveau projet**.

| Champ | Contenu |
|---|---|
| **Référence, type de logements** | Obligatoires |
| Nature | Villa par défaut |
| Programme, architecte | Rattachement |
| Surface, nombre d'unités, coût estimé | Dimensionnement |
| **Phase** | Esquisse, APD (avant-projet détaillé), plans d'exécution, DCE (dossier de consultation), plans de récolement |
| **Statut** | En cours, validé, suspendu |
| Dates, description | Planning |

1. Enregistrer ; la fiche apparaît dans la grille avec son avancement.
2. Faire progresser la **phase** à chaque livrable ; passer à **validé** à l'accord de la direction.

### CON-02 — Bibliothèque et éditeur de plans

1. **Bibliothèque de plans** : classer les plans par projet.
2. **Éditeur de plans** : tracer ou reprendre un plan ; les quantités alimentent la nomenclature du DQE.

### CON-02 bis — Échange avec SketchUp

**Où** : Conception › Éditeur › **🧊 SketchUp**.

| Sens | Action | Résultat |
|---|---|---|
| **ERP → SketchUp** | **DXF 3D (calques)** | Un calque par type d'élément (bâtiments, voirie, lots, murs, VRD…). SketchUp Pro : Fichier › Importer › AutoCAD, unité **mètres** |
| **ERP → SketchUp** | **STL** | Maillage unique. SketchUp Pro ou Web : Fichier › Importer › STL, unité **mètres** |
| **SketchUp → ERP (3D)** | Fichier **.obj** ou **.stl** | Le modèle est posé dans la vue 3D, déplaçable (X, Y, Z, rotation, échelle) et enregistré avec le plan |
| **SketchUp → ERP (2D)** | DXF/DWG exporté de SketchUp ou LayOut | Passer par **📥 Importer** (fond de plan calibré, conversion des calques) |

**Règles**

1. L'export reprend exactement ce que montre la vue 3D. Un plan vide n'exporte rien.
2. Import 3D limité à **20 000 triangles** par plan. Au-delà, simplifier dans SketchUp puis réexporter.
3. Dans SketchUp, exporter l'OBJ en choisissant l'unité du modèle. Contrôler l'emprise affichée par l'ERP ; corriger l'unité ou l'axe vertical si elle est incohérente.
4. Le modèle importé est un habillage visuel : il n'alimente ni les surfaces ni le DQE.
5. Format **glTF/GLB**, **SKP** et **DAE** non lus pour l'instant.

### CON-03 — Permis de construire

**Où** : **+ Nouveau permis**.

| Champ | Contenu |
|---|---|
| **N° de permis** | Obligatoire |
| Programme, type de logement, architecte | Rattachement |
| Mairie, date de dépôt, date d'obtention, validité | Suivi administratif |
| Taxes, surface, niveaux | Dimensionnement |
| **Statut** | En attente, déposé, obtenu, refusé, expiré, en renouvellement |

1. Enregistrer au dépôt ; mettre à jour le statut à chaque décision.
2. Surveiller la **validité** : engager le renouvellement avant l'expiration.
3. Joindre les pièces au dossier juridique si besoin (PRO-JUR).

## 4. Contrôles

| Contrôle | Effet |
|---|---|
| Référence ou type absent | Fiche refusée |
| N° de permis absent | Permis refusé |

## 5. RACI

| Procédure | Architecte | Resp. technique | Direction |
|---|---|---|---|
| CON-01 Fiche | R | C | A |
| CON-02 Plans | R | C | I |
| CON-03 Permis | C | R | I |

## 6. Erreurs fréquentes

| Symptôme | Cause | Action |
|---|---|---|
| Étape « concevoir » non faite au pilotage | Aucune fiche rattachée au programme | Créer la fiche |
| Permis expiré | Validité dépassée | Déposer un renouvellement |

## 7. Liste de contrôle

1. ☐ Fiche rattachée au bon programme
2. ☐ Phase à jour
3. ☐ Permis déposé, suivi et valide

## 8. Révisions

| Version | Date | Objet |
|---|---|---|
| 1.0 | Octobre 2026 | Création |
| 1.1 | Décembre 2026 | CON-02 bis : échange SketchUp (export DXF 3D / STL, import OBJ / STL) |
