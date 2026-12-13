# Coffre

Logiciel libre et gratuit, pour **Windows et Mac**, qui garde **sur l'ordinateur de l'association** une copie **chiffrée** des données
de ses outils libres (**Madrassa**, **Ramadhan**, **Réservations**, **Aïd**) et en affiche les **tableaux de bord même sans Internet**.

- **Une sauvegarde par jour et par outil**, automatiquement, tant que le Coffre est ouvert, et un bouton **Sauvegarder maintenant**.
  Les **30 dernières** sont gardées, rangées **par outil**, une par fichier daté.
- **Chiffrement** : tout est protégé par un **mot de passe maître** (scrypt + AES-256-GCM). Sans lui, les fichiers sont illisibles.
- **Lecture seule** : le Coffre se connecte une fois avec le compte **administrateur** de chaque outil (code de double authentification
  pour Madrassa) ; il ne garde **pas** le mot de passe, seulement une autorisation de lecture, chiffrée. Il ne modifie jamais rien.
- **Tableaux de bord hors ligne** : choisissez l'outil, la sauvegarde (date), puis la campagne, l'événement, la saison ou l'année scolaire.
  Toutes les tables sont aussi consultables, avec recherche.
- **Export** d'une sauvegarde : **Excel** (une feuille par table), **JSON**, et **restauration.sql** pour remettre les données
  dans une **nouvelle installation** de l'outil (par exemple si le projet Supabase a été perdu ou suspendu).
- **Aucune donnée n'est envoyée ailleurs** que vers les sites de vos propres outils.

## Installer

Téléchargez l'installateur dans **[Releases](../../releases)** (`Coffre-installation-….exe` pour Windows, `Coffre-….dmg` pour Mac)
et suivez **[docs/GUIDE.md](docs/GUIDE.md)** (PDF : `Guide_Coffre.pdf`).

## Développement

- `main.js` : fenêtre et opérations sensibles (fichiers, réseau, chiffrement) ; `preload.js` : les seules fonctions accessibles à l'interface ;
- `coffre/` : chiffrement, connexion Supabase (mot de passe, double authentification, renouvellement), sauvegarde, export, liste des tables par outil ;
- `ui/` : interface et calcul des tableaux de bord ;
- `npm install && npm test` : tests sans Internet (faux serveur Supabase, restauration réelle dans une base PGlite avec les migrations de l'outil Aïd) ;
- `npm start` : lancer ; `npm run dist:win` / `dist:mac` : construire l'installateur. Une étiquette `v*` poussée construit et publie
  les installateurs Windows et Mac (GitHub Actions). Les installateurs ne sont pas signés (voir le guide pour le premier lancement).

## Mis à disposition gratuitement

Si le Coffre vous rend service, vous pouvez, si vous le souhaitez, faire un don : il est versé directement à une mosquée, sans intermédiaire :
https://www.helloasso.com/associations/association-cultuelle-musulmane-vendomoise/formulaires/8
