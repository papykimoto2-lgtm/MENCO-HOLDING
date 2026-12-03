# Manuel de formation — Commerciaux

**Entreprise** : {{entreprise}} · **Logiciel** : ImmoSuite ERP · **Public** : commerciaux, responsables commerciaux, agents d'accueil · **Version** 1.1
**Objet** : apprendre à utiliser l'ERP pour tout le cycle de vente : prospect, visite, réservation, souscription, suivi des paiements, relance, accès portail.
**Principe directeur** : *tout ce que vous faites avec un client est saisi dans l'ERP, le jour même*. Ce qui n'est pas dans l'ERP n'existe pas pour la comptabilité, ni pour votre commission.

> Ce manuel s'adapte à votre entreprise. Dans l'ERP (Paramètres › Manuels & flux), les valeurs marquées ⚙ (seuil, délai, entreprise, mode de commission) sont lues dans **vos paramètres**. Dans le PDF, ce sont les valeurs par défaut du logiciel.

---

## 1. Fiche de formation

| Élément | Contenu |
|---|---|
| **Public** | Commerciaux, responsables commerciaux, agents d'accueil des programmes |
| **Durée conseillée** | 2 jours, soit 4 demi-journées de 3 h 30 |
| **Prérequis** | Un identifiant et un mot de passe personnels ; un ordinateur ou un téléphone connecté |
| **Matériel** | Un poste par stagiaire ; un programme de **démonstration** avec 6 lots fictifs ; des clients fictifs |
| **Méthode** | 30 % explication, 70 % manipulation sur le programme de démonstration |
| **Validation** | Cas pratiques (section 12), quiz (section 13), grille de compétences (section 15) |

### Objectifs

À la fin de la formation, le commercial sait :

1. se connecter, s'orienter et savoir si ses données sont synchronisées ;
2. saisir et faire avancer ses prospects dans le pipeline ;
3. planifier ses visites et rédiger un compte rendu géolocalisé ;
4. consulter les lots disponibles et comprendre leur statut ;
5. enregistrer une souscription complète, sans erreur bloquante ;
6. suivre les paiements de ses clients et relancer les retards ;
7. remettre l'accès au portail à son client ;
8. comprendre sa commission et vérifier qu'elle est générée.

### Planning conseillé

| Demi-journée | Modules | Durée |
|---|---|---|
| **1** | Connexion et orientation (2) · Votre périmètre (3) · Prospects et pipeline (4) | 3 h 30 |
| **2** | Terrain : carte, tournées, ordres de mission (5) · Programmes et lots (6) | 3 h 30 |
| **3** | Souscription complète (7) · Versements et reçus (8) · Cas pratiques 1 à 3 | 3 h 30 |
| **4** | Suivi et relances (9) · Accès portail (10) · Commissions (11) · Cas pratiques 4 à 6 · Quiz et validation | 3 h 30 |

---

## 2. Se connecter et s'orienter

### 2.1 Première connexion

1. Ouvrir l'adresse de l'ERP de {{entreprise}} (fournie par l'administrateur).
2. Saisir son **identifiant** et son **mot de passe**, puis **Connexion**.
3. Changer le mot de passe fourni si l'ERP le demande.

**Règles de sécurité**

- Le mot de passe est **personnel** : jamais partagé, jamais écrit sur un papier visible.
- **Ne jamais envoyer de capture d'écran** montrant un identifiant et un mot de passe saisis.
- Se **déconnecter** en quittant un poste partagé.
- Un compte se bloque après plusieurs tentatives erronées : contacter l'administrateur.

### 2.2 Installer l'application

L'ERP s'installe comme une application sur ordinateur et téléphone (bouton **Installer l'application** proposé par le navigateur). L'application s'ouvre plus vite et reste utilisable avec un réseau faible.

### 2.3 Les indicateurs à surveiller

| Indicateur | Sens | Que faire |
|---|---|---|
| **En ligne** | Connexion au cloud active | Rien |
| **Hors ligne** | Pas de réseau | Continuer à saisir ; les données restent sur le poste et partent au retour du réseau |
| **Sync rétablie** | Les données en attente sont reparties | Rien |
| **« File de synchro saturée »** | Beaucoup de données en attente sur le poste | **Ne rien supprimer.** Rester connecté quelques minutes ; si le message persiste, prévenir l'administrateur |

**Règle** : avant de quitter le bureau ou un chantier, vérifier que le poste est **En ligne** et que la synchro est rétablie.

### 2.4 Navigation

- Le **menu de gauche** regroupe les modules par thème. Seuls les modules de votre rôle apparaissent.
- Le **Tableau de bord** résume votre activité.
- La **recherche** et les **filtres** de chaque liste retrouvent un client, un lot, un dossier.
- La **Messagerie** sert aux échanges internes (équipe, comptabilité).

---

## 3. Votre périmètre : ce que le rôle « Commercial » permet

### 3.1 Modules accessibles

| Module | Usage |
|---|---|
| **Tableau de bord**, **Accueil** | Vue d'ensemble, accueil des visiteurs |
| **Pipeline Leads** | Vos prospects |
| **Plan Action Commercial** | Campagnes et actions marketing |
| **Carte & Geoloc**, **Itineraires Terrain** | Carte commerciale, tournées et comptes rendus de visite |
| **Ordres de Mission** | Missions terrain |
| **Programmes**, **Commercialisation**, **Lots & Reservations** | Programmes, grille des lots, statuts |
| **Souscripteurs** | Fiches de vos clients et souscriptions |
| **Relances** | Retards de paiement de vos clients |
| **Rapports Commerciaux** | Performance, objectifs, commissions |
| **Messagerie** | Échanges internes |

### 3.2 Ce que vous ne faites pas

| Action | Qui la fait | Pourquoi |
|---|---|---|
| Enregistrer un **versement** | Comptabilité ou caisse (module Paiements) | Séparation des tâches : celui qui vend n'encaisse pas |
| **Payer** une commission | Comptabilité, validation direction | Contrôle des sorties de fonds |
| **Supprimer** un client, un prospect, un lot | Administrateur, manager | Le commercial **corrige ou annule**, ne supprime pas |
| **Valider** une attestation ou un bordereau | DG, gérant | Circuit de validation |
| **Résilier** un souscripteur | Direction (droit de validation) | Décision engageante |

> Si un bouton est absent ou grisé, ce n'est pas une panne : votre rôle ne porte pas ce droit. Demander à votre responsable.

---

## 4. Prospects et pipeline

### 4.1 Règles d'or

1. **Nom** et **téléphone** sont obligatoires pour tout prospect.
2. Chaque prospect a un **stade**, un **commercial** (vous) et une **date de relance**.
3. Mettre à jour la **date de relance** à **chaque** contact.
4. Un prospect qui avance sans note ni date est un prospect perdu.

### 4.2 Créer un prospect (CRM-01)

**Où** : Pipeline Leads › **+ Nouveau prospect**.

| Champ | Règle |
|---|---|
| **Nom, téléphone** | Obligatoires. Téléphone : 10 chiffres pour un numéro ivoirien (07 12 34 56 78), ou + et l'indicatif pour l'étranger |
| E-mail, profession, commune | Recommandés |
| Programme, type de logement, budget | Qualifier le besoin |
| **Source** | Bouche-à-oreille, réseaux sociaux, site web, salon, affichage, agent commercial, partenaire |
| **Stade** | « Prospects » par défaut |
| **Commercial** | Vous |
| Dates de contact et de relance, notes | Suivi |
| Position GPS | Bouton de capture, pour placer le prospect sur la carte |

### 4.3 Faire avancer le pipeline (CRM-02)

| # | Stade | Sens |
|---|---|---|
| 1 | Prospects | Contact à qualifier |
| 2 | Contacts | Premier échange fait |
| 3 | Visites planifiées | Rendez-vous fixé |
| 4 | Visites effectuées | Visite réalisée |
| 5 | Négociation | Offre en discussion |
| 6 | Convertis | Réservation, souscription |

1. Ouvrir le prospect, **Avancer** d'un stade.
2. Noter ce qui a été dit et fixer la prochaine relance.
3. Au stade « Convertis », **créer le souscripteur** (section 7).

### 4.4 Lire son tunnel de conversion

Le tunnel montre combien de prospects passent d'un stade au suivant. Un grand nombre de « Contacts » et peu de « Visites planifiées » signale un problème de rendez-vous, pas de prospection.

---

## 5. Terrain : carte, tournées et missions

### 5.1 La carte commerciale (CRC-01)

**Où** : Carte & Geoloc.

1. Cocher les couches : prospects, souscripteurs, commerciaux, programmes, parcelles.
2. Filtrer par commercial ou rechercher par nom, téléphone, commune.
3. **Ma position** localise l'utilisateur. Le navigateur demande l'accord avant la géolocalisation : accepter.
4. **+ Prospect** crée un prospect directement depuis la carte.

### 5.2 Planifier une tournée (CRC-03, CRC-04)

**Où** : Itineraires Terrain › **+ Planifier une tournée**.

1. Saisir **commercial** et **date** (obligatoires), objectif, zone.
2. Ajouter des **étapes** : heure prévue, type de visite (prospect froid, visite de site, relance souscripteur, signature de contrat, collecte de versement, suivi client), client ou adresse.

### 5.3 Rédiger le compte rendu (CRC-05)

**Règle** : une visite réalisée **sans compte rendu** n'existe pas pour le suivi.

1. Choisir le **résultat** : contact établi, RDV pris, visite de site confirmée, négociation, souscription signée, versement encaissé, pas intéressé, absent, à reporter.
2. Choisir le **statut** : réalisé, partiel, annulé.
3. Renseigner la date du prochain RDV, la durée et un compte rendu clair. La position GPS est capturée si le navigateur l'autorise.

> Un « versement encaissé » en visite n'est **pas** enregistré par vous : vous remettez les fonds à la caisse ou à la comptabilité, qui saisit le versement (section 8).

### 5.4 Ordres de mission (CRM-04)

**Où** : Ordres de Mission › **+ Nouvel ordre de mission**.

Exigés : **chef de mission**, **équipe** (au moins un agent), **division**, **objet**, **destination**, **période** (la fin ne précède pas le début). Imprimer l'ordre pour l'équipe, puis saisir le **compte rendu** et passer à « terminée ».

---

## 6. Programmes, lots et statuts

### 6.1 Consulter l'offre

**Où** : Commercialisation, Lots & Reservations, Programmes.

| Vue | Usage |
|---|---|
| **Tableau de bord** | Lots disponibles, réservés, vendus |
| **Grille des lots** | Liste filtrable (programme, statut, nature) |
| **Carte commercialisation** | Vue cartographique des lots |
| **Terrains** | Lots de nature terrain |

### 6.2 Les statuts d'un lot

| Statut | Sens | Qui le fait changer |
|---|---|---|
| **Disponible** | Peut être proposé | – |
| **Réservé** | Rattaché à un souscripteur, seuil non atteint | **L'enregistrement de la souscription** |
| **Vendu** | Seuil d'immobilisation atteint | **Les versements** (automatique) |

- **Seuil d'immobilisation** ⚙ : **{{seuil}} % du montant total** chez {{entreprise}}.
- Une **réservation** ⚙ est valable **{{delai_resa}} jours** chez {{entreprise}}. Sans versement dans ce délai, le lot peut être libéré par un manager.
- Un lot rattaché à un souscripteur ne peut **jamais** être attribué à un autre.

### 6.3 Nature du bien

| Nature | Règle |
|---|---|
| **Terrain nu** | Plusieurs lots possibles dans une même souscription |
| **Logement** | **Un seul lot** par souscription ; un second logement = une nouvelle souscription |

---

## 7. Enregistrer une souscription

**Où** : Souscripteurs › bouton de création. **Qui** : commercial.

### 7.1 Avant de commencer (prérequis)

| Prérequis | Pourquoi |
|---|---|
| Programme et lots créés, lot **disponible** | Le prix, la surface, l'îlot et la nature sont repris du lot |
| Vous êtes identifié comme **commercial** ou **apporteur** du dossier | L'un des deux est obligatoire |
| Pièce d'identité et téléphone du client | Identification et contact |
| Si premier versement en espèces : une **caisse ouverte** | Le bon d'entrée est créé automatiquement |

### 7.2 Pas à pas

| Étape | Action | Contrôles |
|---|---|---|
| **1. Bien** | Choisir le **programme**, puis le **lot** | Le montant total, la surface, l'îlot et le titre foncier se remplissent seuls |
| **2. Nature** | Vérifier le badge « terrain » ou « logement » | En cas d'erreur, forcer le champ **Nature du bien** |
| **3. Identité** | Nom, prénoms, naissance, nationalité, profession, adresse, pièce d'identité | **Nom et téléphone obligatoires** |
| **4. Téléphones** | Téléphone 1 (10 chiffres) ; téléphone 2 facultatif et **différent** | Format ancien à 8 chiffres refusé |
| **5. Cas particuliers** | Famille ou groupe : ajouter les co-souscripteurs avec leur **part** (total ≤ 100 %). Mineur : date de naissance, lien, justificatif du représentant légal | Parts incohérentes ou mineur sans justificatif : refusé |
| **6. Conditions financières** | Montant total, **apport**, **durée** (60 mois proposés par défaut, modifiables), date de début, date de souscription | L'ERP calcule la mensualité et l'échéancier |
| **7. Rattachement** | Vous-même comme **commercial**, ou l'**apporteur** | Aucun des deux : refusé |
| **8. Consentement** | Informer le client sur ses données, cocher la case | Date et auteur conservés |
| **9. Enregistrer** | **Enregistrer** (un seul clic) | Code dossier **SS001, SS002…** attribué, lot passé à « réservé » |
| **10. Documents** | Imprimer la **fiche de souscription** et l'**engagement ferme et irrévocable d'acquisition** | À faire signer, puis classer |

### 7.3 Avertissements à la création

Avant d'enregistrer un **nouveau** souscripteur, l'ERP signale sans bloquer :

- un **téléphone déjà utilisé** par une autre fiche ;
- un **souscripteur de même nom** ;
- l'absence de lot, un lot sans prix, un montant total nul.

Lire la liste. Un téléphone partagé peut être légitime (famille). Un **nom identique** est normal quand le même client prend plusieurs logements (une souscription par logement). Sinon, vérifier qu'il ne s'agit pas d'un **doublon**.

### 7.4 Messages de refus fréquents

| Message | Cause | Action |
|---|---|---|
| « Assignez un commercial OU un apporteur » | Aucun des deux choisi | Choisir l'un des deux |
| « Lot déjà rattaché à… » | Lot pris par un autre client | Choisir un autre lot |
| Impossible d'ajouter un second lot | Souscription de logement | Créer une autre souscription |
| Téléphone refusé | 8 chiffres, caractères parasites, numéros identiques | 10 chiffres, ou + et l'indicatif |
| Message de **conflit** | Fiche modifiée sur un autre poste | Recharger la fiche, refaire la modification |

### 7.5 Modifier un dossier

1. Ouvrir la fiche, modifier, enregistrer. Le **code dossier ne change jamais**.
2. **Retirer un lot** de la liste le libère.
3. **Changer de commercial** : l'ERP propose de réaffecter les commissions **non payées** au nouveau bénéficiaire. Choisir **OK** si le nouveau commercial a réellement apporté la vente.
4. Chaque modification est **journalisée** (avant et après).

---

## 8. Versements, reçus et échéancier

### 8.1 Qui encaisse

Vous **n'enregistrez pas** le versement. La **comptabilité ou la caisse** le saisit (module Paiements). Votre rôle est de :

1. **informer** le client des modes de paiement acceptés : espèces, virement, chèque, Mobile Money ;
2. lui indiquer de payer **avec le code dossier** (SS…) en référence ;
3. **transmettre** la preuve (reçu, capture de transfert) à la comptabilité le jour même ;
4. vérifier que le **reçu** a été remis au client.

### 8.2 Comprendre ce que voit le client

| Type de versement | Effet |
|---|---|
| **Frais de souscription** | **Non imputés** sur le prix du bien, non remboursables, comptabilisés en produit. Ils ne réduisent **pas** le solde |
| **Apport, mensualité, régularisation** | S'imputent sur le prix |

Le **reçu** mentionne le programme, l'îlot et le ou les lots.

### 8.3 Lire l'échéancier

L'ERP calcule : **attendu** = apport + mois écoulés × mensualité (plafonné au montant total). **Dû** = attendu − versé (hors frais de souscription).

### 8.4 Pourquoi le lot reste « réservé » alors que le client a payé

Le statut passe à « vendu » seulement quand le total versé sur le prix atteint le **seuil** ({{seuil}} % chez {{entreprise}}). Les **frais de souscription** ne comptent pas. Vérifier le seuil et le cumul avant de s'inquiéter.

---

## 9. Suivre ses souscripteurs et relancer

### 9.1 Suivi des souscripteurs (CRM-03)

**Où** : Suivi souscripteurs.

L'ERP classe chaque client et propose l'action adaptée :

| Statut | Action proposée |
|---|---|
| **Nouveau** (30 jours) | Appel de bienvenue |
| **À jour** | Point de relation |
| **En retard** | Relance amiable |
| **Retard grave** (3 mois et plus) | Relance ferme |
| **Financement bancaire** | Suivi du financement |
| **Bientôt soldé** (80 % et plus) | Préparation du solde |
| **Soldé** | Remise de l'attestation |

Utiliser le **message prêt** (WhatsApp ou e-mail) et **consigner l'action** dans le journal de la fiche.

### 9.2 Les niveaux de relance (module Relances)

Le niveau **suit le retard** ; il ne se choisit pas.

| Retard | Niveau | Action |
|---|---|---|
| Moins de 2 mois | 💬 Rappel simple | SMS ou appel |
| 2 mois | 📧 Lettre de relance | Lettre |
| 3 mois | ⚖️ Mise en demeure | Lettre + dossier juridique ouvert automatiquement |
| 6 mois et plus | 🚫 Résiliation | **Décision de la direction** |

### 9.3 Relancer (REL-01, REL-02)

1. **Vérifier d'abord** que le dernier versement est bien enregistré : **ne jamais relancer un client à jour**.
2. Dans **Relances Clients**, **Actualiser la liste**, retrouver le client.
3. Lire le **retard**, le **montant dû**, la **dernière relance** (éviter le double contact) et le **taux de cotisation**.
4. **📨 Relancer** : lire le message préparé, l'adapter, l'envoyer par **SMS** ou **WhatsApp**, puis **Envoyer** pour l'enregistrer.
5. Pour une lettre : **📄 Lettre PDF**, signature de la direction, remise contre accusé de réception.

**À savoir** : les clients **soldés** et en **financement bancaire** n'apparaissent jamais en retard.

### 9.5 Bonnes pratiques de recouvrement

- Appeler avant d'écrire : un appel respectueux résout souvent la situation.
- Proposer une solution (échéancier à valider par la direction), pas seulement une menace.
- **Consigner** toute promesse de paiement, avec sa date.
- Ne jamais promettre une remise, un délai ou une résiliation : c'est une décision de la direction.

---

## 10. Remettre l'accès au portail souscripteur

**Qui** : administrateur, gérant ou **commercial**. **Où** : Suivi souscripteurs › onglet **Accès portail**.

1. Vérifier que le client a un **téléphone ou un e-mail**.
2. Lancer l'envoi : l'ERP crée un **code personnel à 6 chiffres**, conservé chiffré, et prépare un message avec le lien, l'**identifiant** (le code dossier) et le **code d'accès**.
3. Envoyer le message par **WhatsApp ou e-mail**. **Le code n'est affiché qu'une seule fois.**
4. Le client ouvre le lien, choisit **Espace souscripteur** et saisit son identifiant et son code.

Le client y suit ses **paiements, documents et échéances**.

| Problème | Action |
|---|---|
| Le client ne peut pas se connecter | Code non remis ou mal saisi : **régénérer** l'accès |
| Code perdu | Régénérer ; ne jamais le redonner par téléphone en clair à un tiers |

---

## 11. Comprendre sa commission

### 11.1 Principe

Les commissions sont **calculées par l'ERP à partir des versements**. **Jamais saisies à la main.**

| Règle | Détail |
|---|---|
| **Déclenchement** | À chaque versement, une commission est générée pour le **commercial** et pour l'**apporteur** du dossier, une seule fois par bénéficiaire |
| **Taux** | Taux de la fiche apporteur s'il est renseigné, sinon taux général défini dans les Paramètres. Mode de calcul ⚙ : **{{commission_mode}}** |
| **Frais de souscription** | Ne génèrent **pas** de commission, sauf option activée |
| **Statut** | « À payer », puis payée par la comptabilité après validation de la direction |
| **Annulation d'un versement** | Retire les commissions non payées |

### 11.2 Vérifier ses commissions

1. Ouvrir **Rapports Commerciaux**, section commissions.
2. Comparer avec ses ventes.
3. Si une commission manque : vérifier que la **fiche du souscripteur** porte bien votre nom comme commercial, et que le versement n'est pas un frais de souscription. Sinon, signaler à votre responsable.

### 11.3 Ce qui peut fausser une commission

| Symptôme | Cause | Action |
|---|---|---|
| Pas de commission sur un versement | Fiche sans commercial ni apporteur, ou frais de souscription | Corriger la fiche, vérifier le paramètre |
| Mauvais taux | Taux de la fiche apporteur | Faire corriger la fiche |
| Commission au nom de quelqu'un d'autre | Changement de commercial non réaffecté | Demander la réaffectation à la comptabilité |

---

## 12. Cas pratiques

Utiliser le **programme de démonstration**. Toutes les données sont fictives. Les corrigés sont dans l'encadré.

### Cas 1 — Prospect

*Mme **KOUADIO Aya** (07 11 22 33 44), rencontrée sur un salon, cherche un terrain à budget de 6 000 000 F. Elle veut une visite samedi.*

Tâches : créer le prospect, choisir la source, le programme, fixer le stade et la date de relance.

> **Corrigé** : nom et téléphone obligatoires ; source = salon ; stade « Visites planifiées » ; date de relance = veille de la visite ; position GPS capturée si possible.

### Cas 2 — Tournée et compte rendu

*Samedi, la visite a lieu. Mme KOUADIO est convaincue mais veut en parler à son mari.*

Tâches : planifier l'étape, saisir le compte rendu.

> **Corrigé** : résultat « Négociation » ou « RDV pris » ; statut « réalisé » ; prochain RDV renseigné ; prospect avancé à « Négociation ».

### Cas 3 — Souscription terrain

*Mme KOUADIO souscrit le lot A-12 (400 m²). Apport de 1 000 000 F, durée 48 mois. Elle est mariée.*

Tâches : créer la souscription, vérifier la mensualité, imprimer les documents.

> **Corrigé** : lot A-12 ; nature « terrain » ; conjoint renseigné ; apport et durée 48 mois ; vous = commercial ; consentement coché ; statut du lot « réservé » ; fiche de souscription et engagement imprimés.

### Cas 4 — Erreurs de saisie

*On vous présente quatre situations. Que se passe-t-il, et que faire ?*

1. Téléphone saisi avec 8 chiffres.
2. Lot déjà pris par un autre client.
3. Souscription sans commercial ni apporteur.
4. Le même nom et le même téléphone apparaissent déjà.

> **Corrigé** : 1) refusé, saisir 10 chiffres ; 2) refusé, choisir un autre lot ou faire libérer le lot ; 3) refusé, vous choisir comme commercial ; 4) avertissement non bloquant : vérifier s'il s'agit d'un doublon ou d'un client à plusieurs logements.

### Cas 5 — Paiement et statut du lot

*Le client a versé 500 000 F de frais de souscription et 1 000 000 F d'apport sur un contrat de 6 000 000 F. Le lot est toujours « réservé ».*

Tâches : expliquer pourquoi, dire qui enregistre le versement.

> **Corrigé** : les frais ne s'imputent pas sur le prix ; 1 000 000 F = 16,7 %, inférieur au seuil de {{seuil}} % ; le lot reste donc réservé. Le versement est saisi par la comptabilité ou la caisse, pas par le commercial.

### Cas 6 — Relance

*Un client doit 3 mois de mensualités. Vous le relancez.*

Tâches : choisir le niveau, procéder, consigner.

> **Corrigé** : vérifier d'abord le dernier versement ; niveau « Mise en demeure » ; appeler avant d'écrire ; relance enregistrée ; un dossier juridique est ouvert automatiquement ; la **direction** décide de la suite.

---

## 13. Quiz

Cochez la bonne réponse. Seuil de réussite : **12 sur 15**.

1. Quels champs sont obligatoires pour créer un prospect ? *(nom et téléphone)*
2. Que doit-on mettre à jour à chaque contact ? *(la date de relance)*
3. Qui enregistre un versement ? *(la comptabilité ou la caisse)*
4. Un commercial peut-il supprimer un souscripteur ? *(non : il corrige ou annule)*
5. Combien de lots peut-on rattacher à une souscription de **logement** ? *(un seul)*
6. Et à une souscription de **terrain** ? *(plusieurs)*
7. Que se passe-t-il si aucun commercial ni apporteur n'est renseigné ? *(l'enregistrement est refusé)*
8. Les frais de souscription réduisent-ils le solde dû ? *(non)*
9. Quel est le seuil du passage à « vendu » dans votre entreprise ? *({{seuil}} % du montant total)*
10. Quelle est la durée d'une réservation sans versement dans votre entreprise ? *({{delai_resa}} jours)*
11. À partir de quel retard une mise en demeure est-elle déclenchée ? *(3 mois)*
12. Qui décide d'une résiliation ? *(la direction)*
13. Combien de fois le code d'accès portail s'affiche-t-il ? *(une seule fois)*
14. À quoi sert la date de relance ? *(ne jamais laisser un prospect sans suite)*
15. Que faire si le message « File de synchro saturée » apparaît ? *(ne rien supprimer, rester connecté, prévenir l'administrateur si le message persiste)*

---

## 14. Fiche réflexe

### Les 10 règles d'or

1. Tout est saisi dans l'ERP, **le jour même**.
2. **Nom et téléphone** : toujours.
3. Chaque contact = **une note + une date de relance**.
4. Un lot, **un seul** souscripteur.
5. Logement : **un lot**. Terrain : plusieurs.
6. **Commercial ou apporteur** : obligatoire.
7. Vous **n'encaissez pas** dans l'ERP : vous orientez vers la caisse ou la comptabilité.
8. **Jamais** de promesse de remise, de délai ou de résiliation.
9. **Mot de passe personnel**, jamais partagé ni photographié.
10. Avant de partir : poste **En ligne**, synchro rétablie.

### Check-list hebdomadaire

1. ☐ Prospects relancés, dates de relance à jour
2. ☐ Visites planifiées confirmées, comptes rendus saisis
3. ☐ Nouvelles souscriptions complètes (documents signés, consentement, pièce d'identité)
4. ☐ Preuves de paiement transmises à la comptabilité
5. ☐ Clients en retard relancés, relances consignées
6. ☐ Accès portail remis aux nouveaux souscripteurs
7. ☐ Commissions vérifiées dans Rapports Commerciaux

### Contacts utiles

| Besoin | Interlocuteur |
|---|---|
| Droit manquant, mot de passe, blocage | L'administrateur de {{entreprise}} |
| Versement, reçu, paiement | La comptabilité ou la caisse |
| Prix, réservation, remise | Votre responsable commercial |
| Décision de mise en demeure ou résiliation | La direction |

---|---|
| Droit manquant, mot de passe, blocage | Administrateur : **[nom, téléphone]** |
| Versement, reçu, paiement | Comptabilité : **[nom, téléphone]** |
| Prix, réservation, remise | Responsable commercial : **[nom, téléphone]** |
| Décision de mise en demeure ou résiliation | Direction : **[nom]** |

---

## 15. Grille de validation des compétences

À remplir par le formateur. **Acquis (A)**, **En cours (EC)**, **Non acquis (NA)**.

| # | Compétence | A | EC | NA |
|---|---|---|---|---|
| 1 | Se connecter et lire les indicateurs de synchro | ☐ | ☐ | ☐ |
| 2 | Créer un prospect complet | ☐ | ☐ | ☐ |
| 3 | Faire avancer le pipeline et fixer la relance | ☐ | ☐ | ☐ |
| 4 | Planifier une tournée et rédiger un compte rendu | ☐ | ☐ | ☐ |
| 5 | Lire la grille des lots et les statuts | ☐ | ☐ | ☐ |
| 6 | Enregistrer une souscription sans erreur bloquante | ☐ | ☐ | ☐ |
| 7 | Traiter correctement les avertissements de création | ☐ | ☐ | ☐ |
| 8 | Expliquer le rôle de chacun dans l'encaissement | ☐ | ☐ | ☐ |
| 9 | Relancer un retard selon le bon niveau | ☐ | ☐ | ☐ |
| 10 | Remettre l'accès portail | ☐ | ☐ | ☐ |
| 11 | Vérifier ses commissions | ☐ | ☐ | ☐ |
| 12 | Quiz ≥ 12/15 | ☐ | ☐ | ☐ |

**Stagiaire** : ________________ **Date** : __________ **Formateur** : ________________

### Feuille d'émargement

| Nom | Fonction | Jour 1 matin | Jour 1 après-midi | Jour 2 matin | Jour 2 après-midi |
|---|---|---|---|---|---|
|  |  |  |  |  |  |
|  |  |  |  |  |  |
|  |  |  |  |  |  |
|  |  |  |  |  |  |

---

## 16. Pour aller plus loin

Les manuels de procédures détaillés sont dans **Paramètres › Manuels & flux** :

| Sujet | Manuel |
|---|---|
| Prospects, commissions, missions | **PRO-CRM** |
| Enregistrement d'un souscripteur | **PRO-SOU** |
| Programmes, lots, commercialisation | **PRO-PRG** |
| Retards et relances | **PRO-REL** |
| Carte commerciale et tournées | **PRO-CRC** |
| Paiements | **PRO-PAI** |
| Attestation de solde | **PRO-ATT** |

La **SANIX IA** de l'ERP peut aussi répondre à vos questions de procédure, à partir de ces manuels.

---

## 17. Suivi des révisions

| Version | Objet |
|---|---|
| 1.1 | Version générique, valeurs lues dans les paramètres de l'entreprise |
| 1.0 | Création, à partir des manuels PRO-CRM, PRO-SOU, PRO-PRG, PRO-REL, PRO-CRC et des droits du rôle commercial |

### Avant la session (formateur)

- Vérifier les paramètres : seuil, délai de réservation, taux de commission (Paramètres).
- Préparer un programme de démonstration avec 6 lots fictifs et des clients fictifs.
- Renseigner les contacts de l'entreprise sur la feuille de la section 14.
