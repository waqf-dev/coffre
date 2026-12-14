# Confidentialité

Coffre est un logiciel installé sur votre ordinateur. **Il n'envoie aucune information à ses auteurs ni à un service tiers**
(pas de statistiques, pas de traceur, pas de compte à créer).

Le logiciel ne se connecte qu'à :

1. **Les sites de vos outils en ligne** (Cotisations, Madrassa, Ramadhan, Réservations, Aïd), et seulement ceux que **vous** avez liés
   dans *Réglages → Applications liées*, à l'adresse que **vous** avez saisie. C'est là qu'il lit vos données pour les sauvegarder.
   La fenêtre « Ouvrir l'espace admin » affiche le site de l'outil, comme un navigateur.
2. **GitHub** (`github.com/waqf-dev/coffre`), pour savoir si une nouvelle version existe et la télécharger.
   Seule votre adresse IP et la version installée sont visibles de GitHub, comme pour toute visite de page.
   Cette recherche automatique peut être **désactivée** dans *Réglages → Mises à jour du logiciel* ;
   le bouton « Vérifier maintenant » reste disponible.

Toutes vos données (documents, sauvegardes, registre, reçus) restent **sur votre ordinateur**, chiffrées avec votre mot de passe maître
(scrypt + AES-256-GCM). Ni les auteurs du logiciel ni personne d'autre ne peut les lire.

En anglais : *This program will not transfer any information to other networked systems unless specifically requested by the user
or the person installing or operating it*, except the update check on GitHub described above, which can be turned off in the settings.
