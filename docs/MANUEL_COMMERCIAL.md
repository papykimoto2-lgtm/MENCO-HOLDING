
## Lot visé et prochaine action (v14.219)
Fiche prospect : deux champs ajoutés.
- **Lot / parcelle visé** : liste des lots disponibles du programme choisi (division respectée). Le lot déjà lié reste affiché même s'il n'est plus disponible.
- **Prochaine action** : appeler, visite, offre, négocier, réserver, documents, encaisser. Affichée dans Ma journée avec la date de relance.

Ma journée : nouvelle liste « Lot visé plus disponible » — lead ouvert dont le lot est réservé ou vendu à un autre client. Proposer une alternative.

## Deux kanbans : Foncier et Immobilier (v14.220)
Pipeline Leads : deux onglets.
- **Vente de terrains** (ex « Commercial Foncier ») : ventes de parcelles.
- **Vente de logements** (ex « Commercial Immobilier »).

Filière d'un lead : champ « Filière commerciale » de la fiche. Si vide (Auto) : type souhaité « Terrain nu » → Foncier, sinon Immobilier. Un nouveau prospect créé depuis un onglet prend la filière de cet onglet.

Mêmes six stades, libellés adaptés (visites de site côté foncier, souscripteurs côté immobilier). Tunnel de conversion, compteurs et glisser-déposer propres à chaque onglet.

## Journal daté et conversion automatique (v14.221)
- **Journal automatique** (fiche prospect) : création, changement d'étape, relance planifiée ou reportée, contact enregistré, lot visé. Date, heure et utilisateur. Non modifiable. 200 événements conservés.
- **Conversion automatique** : quand un lot est réservé ou vendu à un souscripteur, le prospect de même téléphone (8 derniers chiffres) passe en « Convertis » (statut converti, date, lien vers le souscripteur, lot). Trace dans le journal. Les prospects perdus ou déjà convertis ne changent pas.
- Si deux prospects partagent le même numéro, les deux sont convertis : vérifier les doublons.

## Ma journée : nouvelle présentation (v14.222)
- **En-tête** : salutation, date, nombre d'actions urgentes, choix du commercial.
- **Trois indicateurs** en anneaux : CA vendu, ventes, nouveaux leads, face aux objectifs.
- **Cinq onglets** pour éviter le défilement : Relances · Nouveaux · Sans action · Réservations (expirées, bientôt, lot visé pris) · Paiements. L'onglet urgent s'ouvre en premier ; pastille rouge quand il y a un retard.
- **Cartes** : avatar, étape, retard de relance (rouge), action prévue, lot, budget ; boutons appel, WhatsApp, contacté, report 1/3/7 j, fiche.
- Liste par pages de 12 (« Voir plus »).

## Pipeline Leads : nouveau design (v14.223)
- **Trois indicateurs** de la filière affichée : valeur du pipeline (budgets des prospects actifs), taux de conversion, relances à faire.
- **Onglets** Foncier / Immobilier avec compteurs ; l'ancien bandeau « tunnel » est remplacé par les indicateurs et le pourcentage de passage affiché dans chaque colonne.
- **Cartes** : avatar coloré, étape, action prévue, relance due ; boutons appel, WhatsApp, modifier, étape suivante (→). Glisser-déposer inchangé.

## Onglet Direction (v14.224)
Ma journée › **Direction** (direction, admin, responsables : visible quand la vue « Toute l'équipe » est permise). Bascule **Ce mois / Cette année**.

| Indicateur | Définition |
|---|---|
| Vendu | Prix des lots au statut « vendu » dont la date de vente est dans la période |
| Facturé | TTC des factures clients non en erreur, avoirs déduits, datées dans la période |
| Encaissé | Versements sur prix de la période (frais de souscription exclus), hors annulés |
| Reste à encaisser | Montant total des souscripteurs moins versements sur prix (cumul, tous dossiers) |
| En retard | Total dû des souscripteurs hors échéancier |
| Réservations en cours | Prix des lots réservés non vendus |

Le panneau « De la vente à l'encaissement » compare vendu, facturé, encaissé. Le classement range les commerciaux par CA vendu sur la période (commercial du souscripteur).

Limites : « vendu » suit le seuil d'immobilisation (paramètre) ; l'encaissé de la période peut porter sur des ventes antérieures ; les factures FNE n'ont pas de division (restent globales pour un rôle de division).

## Vue Parcelles (v14.225)
Pipeline Leads › bascule **Prospects / Parcelles**. Suit l'onglet Foncier (terrains) ou Immobilier (autres lots), filtre par programme, périmètre de rôle respecté.

| Colonne | Règle |
|---|---|
| Disponibles | Lot disponible, sans prospect en négociation |
| En négociation | Lot disponible visé par un prospect à l'étape « Négociation » |
| Réservation temporaire | Lot réservé, souscripteur sans versement sur prix |
| Réservation confirmée | Lot réservé, au moins un versement sur prix |
| Vendus | Statut vendu (seuil d'immobilisation) |
| Litigieux | Lot déclaré litigieux |

- Statut **commercial dérivé** : le statut comptable du lot (disponible/réservé/vendu) n'est pas modifié, la comptabilité est inchangée.
- **⚖ Litige** : motif obligatoire, tracé dans l'historique du lot ; **Lever** pour rétablir. Un lot litigieux n'est plus proposé dans la fiche prospect et déclenche l'alerte « lot visé plus disponible » dans Ma journée.
- Cartes : prix, surface, prospects intéressés (cliquables), souscripteur, date de réservation (rouge si délai dépassé).
- 25 cartes par colonne ; la liste complète reste dans Lots & Réservations.
- Pas de carte : les lots n'ont pas de géométrie propre, la vue carte passerait par la Cartographie & SIG.

## Agenda et date de visite (v14.226)
- **Fiche prospect** : champ « Date de visite » (tracé dans le journal).
- **Ma journée › Agenda** : sept jours glissants, navigation précédent / aujourd'hui / suivant, colonne « En retard » sur la semaine courante. Trois types d'événement :
  - 📞 relance (date de relance du prospect) ;
  - 📍 visite (date de visite) ;
  - ⏳ fin de réservation (date de réservation + délai de validité des Paramètres).
- Clic sur un événement : ouvre la fiche prospect ou le dossier souscripteur.
- Périmètre : le commercial choisi (ou toute l'équipe), la division de l'utilisateur est respectée. Prospects perdus ou convertis exclus.
- **Exporter .ics** : événements des 90 prochains jours, importables dans Google Agenda, Outlook ou le calendrier du téléphone (événements « journée entière », pas d'heure).
- Pas de notification automatique hors application : l'export .ics permet les rappels du calendrier personnel.

## Lien acquisition → vente (v14.227)
Deux pipelines distincts, reliés par les lots :
- **Acquisition & Aménagement Foncier** (amont) : achat et aménagement des sites auprès des propriétaires.
- **Pipeline Leads** (aval) : vente des parcelles et logements aux acquéreurs. Onglets renommés **Vente de terrains** et **Vente de logements**.

Le lien est le champ « Opération » du lot (fiche lot).
- **Pipeline d'acquisition** : chaque site affiche le nombre de lots, vendus, réservés, en litige, et un lien **Voir les parcelles →** qui ouvre la vue Parcelles filtrée sur ce site.
- **Vue Parcelles** : nouveau filtre « opération d'acquisition » et pastille 🌍 du site d'origine sur chaque lot.
- Les lots sans opération renseignée restent visibles ; le lien n'existe que pour ceux qui portent l'opération.

## Simulateur de vente (v14.228)
Accès : bouton **🧮 Simulateur** (Ma journée), **🧮** sur chaque carte de prospect (Ma journée) ou **🧮 Simuler** dans la fiche prospect.

- Choix d'un lot disponible (prix repris, durée du projet proposée si le programme a une date de livraison) ou **prix libre**.
- **Apport** en FCFA ou en % du prix (les deux champs se calculent l'un l'autre, 30 % par défaut).
- **Mensualité** = (prix − apport) ÷ durée, arrondie à l'entier supérieur ; la dernière échéance absorbe l'écart d'arrondi : la somme des échéances plus l'apport égale exactement le prix.
- **Scénarios de durée** (12 à 120 mois) en un clic ; échéancier complet, premier paiement le mois suivant.
- Rappel des frais de souscription (Paramètres), non remboursables et hors prix.
- **💬 WhatsApp** : message prêt à envoyer au numéro du prospect. **🖨 Imprimer** : feuille indicative sans valeur contractuelle.
- **Enregistrer sur le prospect** : prix, apport, durée, mensualité, tracés dans le journal.
- **Conversion en souscripteur** : prix, apport et durée de la simulation pré-remplissent la fiche souscripteur.
- Sans intérêt ni frais de crédit : la simulation reproduit le calcul de la fiche souscripteur.

## État périodique des versements (PDF)

Page **Paiements & Échéanciers → 🖨️ État des versements (PDF)**.

- **Période** : du / au, ou raccourcis (ce mois, mois précédent, trimestre, année, tout).
- **Souscripteur** : tous, ou un seul (liste limitée à votre périmètre/division).
- **Frais de souscription** : case à cocher. Listés, totalisés à part (n'imputent pas le prix).
- **Aperçu** en direct : nombre de versements, souscripteurs, total.
- **PDF A4 paysage** : en-tête société, période, tri par souscripteur puis date, sous-totaux par souscripteur, total général, pagination.
- **Un seul souscripteur** : ajoute prix total, total versé à ce jour, reste à payer.
- Versements annulés exclus. Nécessite une connexion au 1er usage (librairie PDF).

## Objectifs par commercial

- **Où** : Ma journée → onglet **Direction** → panneau « 🎯 Objectifs mensuels par commercial ».
- **Saisie** : CA vendu, nombre de ventes, nombre de leads (par mois). Champ vide = objectif global des Paramètres.
- **Ma journée** : les anneaux (CA, ventes, leads) utilisent l'objectif du commercial choisi ; « Toute l'équipe » garde l'objectif global.
- **Classement Direction** : affiche ventes réalisées/objectif et % de l'objectif de CA (vert ≥100 %, orange ≥60 %, rouge sinon). Vue « Cette année » = objectif × 12.
- **Stockage** : sur la fiche employé (`obj_ca`, `obj_ventes`, `obj_leads`), synchronisée avec `pi_employes`. Aucune migration SQL.

## Commissions dans Ma journée

Quatrième carte : **Commissions du mois** du commercial sélectionné (toute l'équipe si aucun). Détail : total à payer, total déjà payé. Source : commissions de type « commercial », annulées exclues. Mois = date du versement générateur.

## Comparateur de parcelles

Pipeline → vue Parcelles : bouton **⚖ Comparer** sur 2 à 3 lots, puis **Comparer (n)**. Tableau côte à côte : programme, site d'origine, statut, surface, prix, prix/m², apport, mensualité, prospects intéressés. Apport (%) et durée (mois) modifiables. Meilleure valeur de chaque ligne en vert. Simulation indicative.

## Lien compte utilisateur → commercial

Ma journée → Direction → tableau des objectifs : colonne **Compte utilisateur**. Lie un compte à un commercial (un compte = un commercial ; doublon refusé). Priorité : lien explicite, puis e-mail, puis nom. Stocké sur la fiche employé (`compte_id`). Aucun SQL.

## État des versements : tableau, tri, impression

Paiements → 🖨️ État des versements. Le tableau s'affiche dans la fenêtre dès le choix de la période / du souscripteur. **Tri** : date décroissante (défaut), date croissante, ou souscripteur A→Z puis date. Boutons : **🖨️ Imprimer** (impression directe) et **📄 Télécharger le PDF**. Le PDF suit le tri choisi ; sous-totaux par souscripteur uniquement avec le tri « Souscripteur ».
