# Coffre : guide d'installation et d'utilisation

> **Mis à disposition gratuitement et sans contrepartie.** Si le Coffre vous rend service, vous pouvez, si vous le souhaitez,
> faire un don : il est versé directement à une mosquée, sans intermédiaire : https://www.helloasso.com/associations/association-cultuelle-musulmane-vendomoise/formulaires/8

Le Coffre garde, **sur un ordinateur de votre association**, une copie **chiffrée** des données de vos outils libres
(Madrassa, Ramadhan, Réservations, Aïd). Si un site tombe en panne, si le projet Supabase est perdu ou suspendu, ou simplement
sans Internet, vous retrouvez vos données et vos tableaux de bord. Durée : **15 minutes**.

## En bref : ce que vous allez faire

1. **Installer** le Coffre sur l'ordinateur qui reste à l'association (Windows ou Mac).
2. **Créer le Coffre** avec un **mot de passe maître**, et **le noter sur papier** (à ranger en lieu sûr).
3. **Ajouter chaque outil** : l'adresse de son site, puis la connexion avec le compte **administrateur** (et le code de double authentification pour Madrassa).
4. **Laisser faire** : une sauvegarde par jour et par outil, tant que le Coffre est ouvert ; **Sauvegarder maintenant** à tout moment.
5. **Consulter** les tableaux de bord, même sans Internet ; **exporter** en Excel si besoin.
6. **Copier** de temps en temps le dossier du Coffre sur une clé USB ou un disque externe.
7. En cas de perte d'un outil : **réinstaller** l'outil, puis **restaurer** ses données avec le fichier `restauration.sql`.

## 1. Installer

Téléchargez le fichier correspondant à votre ordinateur sur la page **Releases** du dépôt :

- **Windows** : `Coffre-installation-1.0.0.exe`. Double-cliquez. Le logiciel n'est pas signé (la signature coûte plusieurs centaines d'euros par an) :
  Windows affiche « Windows a protégé votre ordinateur ». Cliquez **Informations complémentaires**, puis **Exécuter quand même**.
- **Mac** : `Coffre-1.0.0-arm64.dmg` (Mac M1, M2, M3…) ou `Coffre-1.0.0-x64.dmg` (Mac Intel). Ouvrez-le, glissez **Coffre** dans **Applications**.
  Au premier lancement, macOS refuse d'ouvrir une application non signée : allez dans **Réglages Système → Confidentialité et sécurité**,
  en bas : **Ouvrir quand même**. (Sur certaines versions : clic droit sur l'application → **Ouvrir**.)

## 2. Créer le Coffre

Au premier lancement :

- **Emplacement** : par défaut le dossier `Documents/Coffre`. Vous pouvez en choisir un autre (par exemple un dossier synchronisé).
- **Mot de passe maître** : au moins 10 caractères. Une phrase est idéale (ex. « trois pommes vertes sous la table »).
- **Notez-le sur papier** et rangez-le avec les documents importants de l'association. **Sans lui, les sauvegardes sont illisibles** :
  personne, pas même les auteurs du logiciel, ne peut les ouvrir. Donnez-le à une deuxième personne de confiance.

À chaque ouverture, le Coffre demande ce mot de passe. Le bouton **🔒 Verrouiller** referme le Coffre sans quitter.

## 3. Ajouter vos outils

Onglet **Outils et sauvegardes** → **＋ Ajouter un outil** :

1. Choisissez l'outil (Madrassa, Ramadhan, Réservations, Aïd) et un nom (ex. « Aïd », « Madrassa »). Ce nom est aussi celui du dossier des sauvegardes.
2. Collez l'**adresse du site** de l'outil (ex. `https://aid-mastructure.pages.dev`). Le Coffre trouve tout seul le projet Supabase.
   S'il n'y arrive pas : ouvrez **Adresse non reconnue ?** et collez l'adresse du projet (`https://xxxx.supabase.co`) et la **clé publiable**
   (Supabase → Project Settings → API Keys). **Jamais la clé secrète** : le Coffre la refuse.
3. **Connexion** avec le compte **administrateur** de l'outil :
   - Ramadhan, Réservations, Aïd : numéro de portable et mot de passe ;
   - Madrassa : identifiant et mot de passe, puis le **code à 6 chiffres** de l'application d'authentification.
4. La **première sauvegarde** se fait aussitôt.

Le mot de passe de l'outil **n'est pas gardé** : le Coffre garde seulement une autorisation de lecture, chiffrée, qui se renouvelle à chaque usage.
Si elle expire (par exemple si le Coffre n'a pas été ouvert depuis longtemps, ou si le mot de passe de l'administrateur a été changé),
la sauvegarde échoue avec le message « Connexion expirée » : cliquez **Reconnecter**.

## 4. Sauvegardes

- **Automatiques** : une par jour et par outil, **tant que le Coffre est ouvert** (vérification toutes les heures). Le plus simple :
  ouvrir le Coffre une fois par jour, ou le laisser ouvert sur l'ordinateur de l'association.
- **Sauvegarder maintenant** : avant une opération importante (fin de campagne, clôture de l'année scolaire…).
- Les **30 dernières** sont gardées par outil ; les plus anciennes sont supprimées automatiquement.
- Chaque ligne d'outil indique la date de la dernière sauvegarde ; en **orange** si elle a plus de 2 jours, en **rouge** si elle a échoué.
- Les tables qu'un compte n'a pas le droit de lire, ou qui n'existent pas dans votre version de l'outil, sont signalées (« non lues ») sans bloquer le reste.
  Les secrets (jetons HelloAsso, sessions) ne sont jamais copiés.

**Copie de secours** : onglet **Réglages → Ouvrir le dossier**, copiez le dossier **Coffre** entier sur une clé USB ou un disque externe,
de temps en temps. Il reste **illisible sans le mot de passe maître**. Pour le relire sur un autre ordinateur : installez le Coffre,
puis à l'écran de verrouillage **Choisir un autre dossier** et désignez la copie.

## 5. Tableau de bord

Onglet **Tableau de bord** : choisissez l'**outil**, la **sauvegarde** (date), puis selon l'outil la **campagne** (Aïd), l'**événement** (Réservations),
la **saison** (Ramadhan) ou l'**année scolaire** (Madrassa). Les chiffres sont ceux **du moment de la sauvegarde** :

- **Aïd** : réservations, moutons, acomptes, arrivés, zone tampon, servis, pesées, encaissements par mode, quotas, montants manquants ;
- **Réservations** : réservations, arrivés, totaux des champs nombre et montant, répartition des champs à choix, liste ;
- **Ramadhan** : iftar (jours, inscriptions), colis (bénéficiaires, remis), chèques viande, recettes, dépenses, solde ;
- **Madrassa** : élèves, familles, classes, cotisations dues, encaissé, reste à encaisser, familles concernées.

**Toutes les données** (en bas) : chaque table de la sauvegarde, avec une recherche.

## 6. Exporter

**Outils et sauvegardes → Sauvegardes** → **Exporter** sur la date voulue, puis choisissez un dossier. Le Coffre crée un dossier avec :

- `donnees.xlsx` : une feuille par table ;
- `donnees.json` : tout le contenu ;
- `restauration.sql` : pour remettre les données dans une nouvelle installation (§ 7).

⚠️ Ces fichiers sont **en clair** et contiennent des données personnelles : gardez-les en lieu sûr et supprimez-les quand ils ne servent plus.

## 7. Restaurer un outil perdu

Si le projet Supabase d'un outil est perdu (supprimé, suspendu, compte inaccessible) :

1. **Réinstallez l'outil** sur un nouveau projet Supabase en suivant son guide d'installation, jusqu'à la **première mise à jour automatique** (les tables sont alors créées).
2. Dans le Coffre, **exportez** la dernière bonne sauvegarde de cet outil.
3. Supabase (nouveau projet) → **SQL Editor** → **New query** → collez tout le contenu de `restauration.sql` → **Run**.
   Le résultat affiche « Restauration terminée » ou la liste des tables non restaurées et la raison.
4. **Recréez le compte administrateur** dans l'outil (premier compte), puis les autres comptes : les mots de passe ne sont jamais sauvegardés.
5. **Madrassa** : les profils (et ce qui en dépend) ne passent qu'une fois les comptes recréés **avec les mêmes identifiants** ; relancez alors `restauration.sql`
   (les lignes déjà restaurées ne sont pas doublées).
6. Dans le Coffre : **Retirer** l'ancien outil (ses sauvegardes restent dans le dossier) et **ajouter** le nouveau.

## 8. Réglages

- **Changer le mot de passe maître** : toutes les sauvegardes sont rechiffrées. Les copies faites avant (clé USB) gardent l'ancien mot de passe.
- **Mot de passe maître perdu** : les sauvegardes sont définitivement illisibles. Créez un nouveau Coffre dans un autre dossier et reconnectez vos outils.

## 9. Sécurité, en résumé

- Le Coffre ne fait que **lire** les données, avec les droits du compte administrateur ; il ne modifie rien dans vos outils.
- Il ne contacte **que** les sites et projets Supabase de vos outils. Aucune donnée n'est envoyée aux auteurs du logiciel.
- Les sauvegardes et l'autorisation de lecture sont chiffrées (AES-256-GCM, clé tirée du mot de passe maître par scrypt).
- Un fichier de sauvegarde modifié, même d'un seul octet, est refusé.
- Verrouillez le Coffre quand vous quittez l'ordinateur ; utilisez une session Windows/Mac protégée par mot de passe.
