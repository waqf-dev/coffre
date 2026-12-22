# Coffre : guide d'installation et d'utilisation (version 2)

> **Mis à disposition gratuitement et sans contrepartie.** Si le Coffre vous rend service, vous pouvez, si vous le souhaitez,
> faire un don : il est versé directement à une mosquée, sans intermédiaire : https://www.helloasso.com/associations/association-cultuelle-musulmane-vendomoise/formulaires/8

Le Coffre est le **logiciel de gestion de votre association**, installé sur **un ordinateur de l'association**. Il garde, **chiffrés** :
vos documents, votre registre de sécurité, vos reçus fiscaux, et une copie quotidienne de vos outils en ligne (Cotisations, Madrassa,
Ramadhan, Réservations, Aïd) avec leurs tableaux de bord, **même sans Internet**. Mise en route : **20 minutes**.

## En bref

1. **Installer** le Coffre (Windows ou Mac).
2. **Créer le Coffre** avec un **mot de passe maître**, et **le noter sur papier**.
3. **Remplir la fiche de l'association** (Réglages) : nom, régime, adresse, RNA, bureau, logo, couleur.
4. **Lier vos applications** (Réglages → Applications liées) : seulement celles que vous utilisez.
5. **Ranger vos documents**, faire le **diagnostic de conformité**, remplir le **registre de sécurité**.
6. **Copier** de temps en temps le dossier du Coffre sur une clé USB rangée ailleurs.

## 1. Installer

Page **Releases** du dépôt :

- **Windows** : `Coffre-installation-2.x.x.exe`. Le logiciel n'est pas signé : Windows affiche « Windows a protégé votre ordinateur ».
  Cliquez **Informations complémentaires**, puis **Exécuter quand même**.
- **Mac** : `Coffre-2.x.x-arm64.dmg` (Mac M1, M2, M3…) ou `Coffre-2.x.x-x64.dmg` (Mac Intel). Glissez **Coffre** dans **Applications**.
  Au premier lancement : **Réglages Système → Confidentialité et sécurité** → **Ouvrir quand même**.

**Vous aviez la version 1 ?** Installez la version 2 par-dessus : vos sauvegardes et vos outils sont repris tels quels.

## 2. Mises à jour (sans réinstaller)

Le Coffre vérifie les nouvelles versions à l'ouverture puis toutes les 6 heures (**Réglages → Mises à jour** pour vérifier tout de suite).

- **Windows** : la nouvelle version se télécharge seule et s'installe **à la fermeture** du logiciel (ou bouton **Redémarrer et installer**).
- **Mac** : le logiciel n'étant pas signé, il ne peut pas se remplacer lui-même : il vous prévient et ouvre la page de téléchargement ;
  installez le nouveau `.dmg` par-dessus.

Une mise à jour ne touche **jamais** à vos données (elles sont dans le dossier du Coffre, pas dans le logiciel).

## 3. Créer le Coffre

- **Emplacement** : par défaut `Documents/Coffre`.
- **Mot de passe maître** : au moins 10 caractères ; une phrase est idéale. **Notez-le sur papier**, rangez-le avec les documents importants
  et donnez-le à une deuxième personne de confiance. **Sans lui, tout est illisible** : personne ne peut le retrouver.

Le bouton **Verrouiller** (en bas du menu) referme le Coffre sans quitter.

## 4. Fiche de l'association (marque blanche)

**Réglages → Votre association** : nom, sigle, **régime** (association cultuelle 1905, loi 1901, ou les deux), RNA, SIRET, adresse,
président, trésorier, secrétaire, signataire des reçus, **logo** et **couleur**. Le logiciel prend votre nom, votre logo et votre couleur ;
ces informations remplissent aussi les actes, les reçus, les affiches et les archives.

## 5. Applications liées

**Réglages → Applications liées** : cliquez **Lier** sur chaque outil que vous utilisez.

1. Un nom (ex. « Cotisations ») et l'**adresse du site** de l'outil (ex. `https://cotisations-mastructure.pages.dev`).
   Si l'adresse n'est pas reconnue : ouvrez **Indiquer le projet Supabase** et collez l'adresse du projet et la **clé publiable** (jamais la clé secrète).
2. **Connexion** avec le compte **administrateur** de l'outil (numéro de portable et mot de passe ; pour Madrassa, identifiant, mot de passe
   puis code à 6 chiffres). Le mot de passe **n'est pas gardé** : seulement une autorisation de lecture, chiffrée.
3. La première sauvegarde se fait aussitôt. Ensuite : **une par jour** tant que le Coffre est ouvert.

Chaque outil lié apparaît dans le menu, avec :

- son **tableau de bord** (choix de la sauvegarde et de la période / campagne / saison / année) : chiffres clés, graphiques, listes ;
  pour **Cotisations** : adhérents à jour, à relancer, encaissé par mois, par mode et par personne, **grille mensuelle**, liste à relancer ;
- **Ouvrir l'espace admin** : le site de l'outil s'ouvre dans une fenêtre du logiciel. Connectez-vous une fois (mot de passe de l'outil) :
  la connexion est gardée sur cet ordinateur. Bouton **…** → **Oublier la connexion de l'espace admin** pour la retirer ;
- **Sauvegarder maintenant** et **Exporter (Excel)** ;
- bouton **…** : modifier l'adresse du site, reconnecter, renommer, retirer.

## 6. Documents

**Documents** → **Ajouter des documents**, ou **glissez des fichiers** dans la zone prévue. Choisissez la **catégorie** et le **sous-dossier**,
une **date** et, si le document expire (assurance, bail, contrat, qualité cultuelle…), une **échéance** : elle apparaît dans l'accueil
30 jours avant. Les fichiers sont **chiffrés** dans le Coffre ; vos originaux ne sont pas modifiés (vous pouvez les supprimer ensuite).
**Ouvrir** crée une copie lisible temporaire, effacée à la fermeture du logiciel. **Accès restreint** : pièces d'identité, signatures… exclues des archives sauf demande.

**Pièces du dossier** : sous chaque pièce, le logiciel indique ce que représente la **date** (ex. date d'adoption en AG pour les statuts)
et l'**échéance** : calculée automatiquement (ex. 5 ans pour la déclaration de qualité cultuelle, 12 mois pour l'assurance) ou
**illimitée** quand la pièce n'expire pas (statuts, récépissé…). Rien à saisir : laissez la date vide, le logiciel la cherche dans le document.
**Modifier** corrige la date ou l'échéance sans rajouter le fichier.

**Vérifier** (et automatiquement à chaque ajout) : le logiciel lit le texte du document (PDF ou Word ; un scan sans texte ne peut pas être lu)
et cherche les mentions attendues. Pour les statuts d'une association cultuelle : loi de 1905, objet exclusivement cultuel, circonscription
religieuse, au moins 7 membres majeurs, rôle de l'assemblée (adhésions, modification des statuts, cession des immeubles, ministre du culte),
approbation annuelle des comptes, ressources… Chaque point est marqué « Trouvé » ou « Non trouvé », avec l'explication.
C'est une aide : elle repère la présence des mentions, pas leur rédaction. Les règles sont datées (date affichée) et le résultat reste
**sous réserve de validation par un professionnel** (juriste, avocat, expert-comptable).

La vérification ouvre le **document à l'écran** : chaque mention trouvée y est **surlignée**, d'une couleur par point (bouton **Voir**
pour s'y rendre). Pour corriger, **sélectionnez un passage à la souris** : une fenêtre propose de l'associer à **un ou plusieurs points**
(cochez-les), puis **Enregistrer**. C'est enregistré aussitôt, et pour chaque point le logiciel indique si le passage contient bien ce qui
est attendu (« confirmé »), s'il est formulé autrement (« à confirmer ») ou non (« non confirmé », avec l'explication). Un point
« Trouvé » à tort : **Pas dans le document**. Bonne mention mais mauvais endroit : **Corriger l'emplacement**, puis sélectionnez le bon
passage. **Annuler ma correction** revient au résultat automatique pour ce point. **Revérifier** garde vos corrections ;
**Réinitialiser mes corrections** (deux clics) les efface toutes.
Pour un scan, **Valider quand même** marque un point vérifié à l'œil ; ces points restent signalés « à confirmer par un professionnel ».

### Bibliothèque

**Bibliothèque** (menu Gestion) garde tout le reste : archives de travail, affiches, présentations, comptes rendus. Les documents y sont
classés par catégorie puis par dossier, avec une recherche. Ils ne comptent pas dans les pièces du dossier. Pour déplacer un document,
**Modifier** puis cocher ou décocher « Ranger dans la Bibliothèque ».

## 7. Conformité

Répondez aux questions (oui / non / je ne sais pas, dates), puis **Enregistrer le diagnostic**. Chaque domaine passe en vert, orange ou rouge
avec l'action à mener. Le diagnostic aide à ne rien oublier : il **ne remplace pas** l'avis d'un juriste. Refaites-le chaque année.

## 8. Sécurité ERP

- **Effectif** : une ligne par salle (places assises, mètres de bancs, surface sans sièges). Le logiciel calcule l'effectif et la **catégorie**.
- **Vérifications périodiques** : date du dernier contrôle, périodicité, prestataire, résultat. Le prochain contrôle est calculé ;
  rouge en retard, orange dans les 45 jours. Décochez ce qui ne vous concerne pas.
- **Rondes** : à faire avant les grands rassemblements.
- **Registre de sécurité (PDF)** : pour la commission de sécurité ; il est aussi rangé dans Documents.

## 9. Actes et reçus

- **Actes** : convocation à l'AG (avec pouvoir), PV d'AG, compte rendu de réunion, PV de passation, déclaration de manifestation sur la voie publique.
  Remplissez, **Créer le PDF** : il est enregistré et rangé dans Documents.
- **Reçus fiscaux** : le logiciel demande d'abord si le donateur a reçu quelque chose en échange (si oui : **pas de reçu fiscal**).
  Numérotation continue par année (`2026-0001`…) ; un reçu annulé garde son numéro. Les totaux par année (nombre et montant) sont ceux à déclarer.
  Le modèle reprend les mentions du formulaire Cerfa n° 11580 : **faites-le valider** avant usage.

## 10. Affichage

Affiches A4 à imprimer, aux couleurs de l'association : consignes incendie, sortie de secours, interdiction de fumer, capacité de la salle,
effets personnels, dons et reçus, permanence du bureau, mariage civil.
La page montre chaque affiche telle qu'elle sortira à l'impression. Un logo blanc est détecté et posé sur un fond de couleur.

## 11. Sauvegardes et archives

- **Copie de secours** : copiez le dossier du Coffre (bouton **Ouvrir le dossier du Coffre**) sur une clé USB ou un disque externe rangé ailleurs.
  Il reste illisible sans le mot de passe maître. Pour le relire ailleurs : installez le Coffre, **Choisir un autre emplacement**, désignez la copie.
- **Archive en clair** : un dossier lisible **sans le logiciel**, rangé par catégorie, avec les registres en CSV, un sommaire (`00_SOMMAIRE.html`)
  et l'empreinte de chaque fichier. Profils : complète, contrôle préfectoral, commission de sécurité, contrôle des reçus fiscaux, passation de bureau.
  ⚠️ En clair = données personnelles lisibles : gardez-la en lieu sûr.
- **Sauvegardes des outils** : les 30 dernières de chaque outil, à consulter ou exporter (Excel, JSON, `restauration.sql`).

## 12. Restaurer un outil perdu

1. Réinstallez l'outil sur un nouveau projet Supabase (guide de l'outil), jusqu'à la première mise à jour automatique.
2. Dans le Coffre, **exportez** la dernière bonne sauvegarde de l'outil.
3. Supabase → **SQL Editor** → collez `restauration.sql` → **Run**.
4. Recréez les comptes dans l'outil (les mots de passe ne sont jamais sauvegardés).
5. Dans le Coffre : retirez l'ancien outil et liez le nouveau.

## 13. Mot de passe maître et sécurité

- **Changer le mot de passe maître** (Réglages) : tout est rechiffré. Les copies déjà faites (clé USB) gardent l'ancien.
- **Mot de passe perdu** : les données sont définitivement illisibles.
- Le Coffre ne fait que **lire** les outils en ligne. Il ne contacte que leurs sites et la page des versions (mises à jour). Aucune donnée n'est envoyée aux auteurs.
- Un seul ordinateur à la fois : pas de synchronisation entre postes dans cette version.
- Verrouillez le Coffre quand vous quittez l'ordinateur ; utilisez une session Windows/Mac protégée par mot de passe.
