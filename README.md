# Coffre

Logiciel de bureau libre et gratuit, pour **Windows et Mac**, qui sert de **logiciel de gestion de l'association** (en marque blanche :
il prend le nom, le logo et la couleur de votre association) et garde **sur son ordinateur**, **chiffré**, tout ce qui compte :

- **Outils en ligne liés** (vous choisissez lesquels) : **Cotisations**, **Madrassa**, **Ramadhan**, **Réservations**, **Aïd**.
  Pour chacun : un **tableau de bord** complet consultable **sans Internet** (chiffres, graphiques, grille mensuelle, listes à relancer…),
  **une sauvegarde chiffrée par jour** (30 gardées), un bouton **Sauvegarder maintenant**, l'**export Excel**, et un bouton
  **Ouvrir l'espace admin** qui ouvre le site de l'outil dans une fenêtre du logiciel (connexion gardée sur cet ordinateur).
- **Documents** : statuts, PV, assurances, contrats, factures… rangés par catégorie (01 Gouvernance → 10 Accès restreint),
  **chaque fichier chiffré à part**, avec recherche, dates d'**échéance** et rappels.
- **Pièces du dossier** : la liste des documents à avoir, obligatoires ou conseillés selon votre situation (salariés, accueil du public,
  enfants, reçus fiscaux), avec un voyant vert / orange (à renouveler) / rouge (manquant) et un filtre « obligatoires manquantes ».
  Pour 12 d'entre eux (statuts, liste des dirigeants, registre spécial, règlement intérieur, inventaire des biens, registre du personnel,
  document unique des risques, registre d'accessibilité, fiche d'inscription, mise en sûreté des enfants, registre RGPD, PV d'AG),
  un bouton **Compléter le doc** ouvre une page qui reprend la fiche de l'association, signale les informations manquantes et montre l'aperçu.
- **Signature électronique simple** : chaque signataire signe à l'écran ; le PDF reçoit un certificat (date, heure, empreinte SHA-256 du contenu signé).
  Toute modification après signature retire les signatures.
- **Conformité** : un diagnostic des obligations (loi 1905, loi du 24 août 2021, reçus fiscaux, financements étrangers, ERP, enfants,
  données personnelles, salariés) en rouge / orange / vert, avec l'action à mener.
- **Sécurité ERP** : calcul de l'**effectif** et de la **catégorie** (type V), **registre de sécurité** (contrôles périodiques, prochaines dates),
  **rondes**, registre en PDF.
- **Actes et reçus** : convocation et PV d'AG, comptes rendus, PV de passation, déclaration de manifestation sur la voie publique,
  **reçus fiscaux** numérotés sans trou (refus si contrepartie) et totaux annuels à déclarer. Tout est enregistré en PDF et **rangé automatiquement**.
- **Affichage** : affiches A4 (consignes incendie, sortie de secours, capacité, dons…) aux couleurs de l'association.
- **Archives en clair** lisibles sans le logiciel (profils : complète, préfecture, commission de sécurité, reçus fiscaux, passation),
  avec sommaire et empreinte SHA-256 de chaque fichier.
- **Mises à jour automatiques sans réinstaller** (Windows : téléchargées puis installées à la fermeture ; Mac : le logiciel prévient
  et ouvre la page de téléchargement, car il n'est pas signé). Vos données ne sont jamais touchées par une mise à jour.

Chiffrement : **mot de passe maître** (scrypt + AES-256-GCM). Sans lui, rien n'est lisible.
Le logiciel ne contacte **que** les sites de vos outils et la page des versions sur GitHub (mises à jour, désactivable) :
voir **[docs/CONFIDENTIALITE.md](docs/CONFIDENTIALITE.md)**.

Limites actuelles : un seul poste (pas de synchronisation entre plusieurs ordinateurs) ; les modèles de reçu fiscal et d'actes
sont à faire valider par un juriste avant usage.

## Installer

Téléchargez l'installateur dans **[Releases](../../releases)** (`Coffre-installation-….exe` pour Windows, `Coffre-….dmg` pour Mac)
et suivez **[docs/GUIDE.md](docs/GUIDE.md)**.

## Code signing policy

Signature du programme d'installation Windows (en cours de mise en place) :
Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- Auteurs (committers) et relecteurs : [membres de waqf-dev](https://github.com/waqf-dev) ;
- Approbateurs (chaque version signée est approuvée à la main) : [propriétaire de waqf-dev](https://github.com/waqf-dev) ;
- Chaque installateur est construit automatiquement par GitHub Actions depuis ce dépôt (`.github/workflows/construire.yml`) ;
- Confidentialité : [docs/CONFIDENTIALITE.md](docs/CONFIDENTIALITE.md).

## Développement

- `main.js` : fenêtre et opérations sensibles (fichiers, réseau, chiffrement, PDF, fenêtres admin) ; `preload.js` : les seules fonctions accessibles à l'interface ;
- `coffre/` : chiffrement, connexion Supabase, sauvegardes des outils (`coffre.js`, `outils.js`), données locales et documents (`donnees.js`),
  archive en clair (`archive.js`), mises à jour (`miseajour.js`), export ;
- `ui/` : interface (`app.js` : accueil, outils, archives, réglages ; `modules.js` : documents, conformité, sécurité, actes, affichage),
  règles métier (`regles.js`), tableaux de bord (`tableaux.js`, `cotis.js` = même calcul que l'outil Cotisations) ;
- `npm install && npm test` : tests sans Internet ;
- `npm start` : lancer ; `npm run dist:win` / `dist:mac` : construire. Une étiquette `v*` poussée construit et publie les installateurs
  **et** les fichiers `latest.yml` / `latest-mac.yml` / `.blockmap` utilisés par les mises à jour automatiques.
  Pour publier une mise à jour : changer `version` dans `package.json`, puis `git tag vX.Y.Z && git push --tags`.

## Mis à disposition gratuitement

Si le Coffre vous rend service, vous pouvez, si vous le souhaitez, faire un don : il est versé directement à une mosquée, sans intermédiaire :
https://www.helloasso.com/associations/association-cultuelle-musulmane-vendomoise/formulaires/8
