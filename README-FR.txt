ASDRICK — TRANSFERT IMPOSSIBLE
==============================

Cette application est distincte du site vitrine.

EFFET
- Le magicien ouvre l'application sur son téléphone : elle crée une session et affiche un QR code.
- Le spectateur scanne ce QR code. Sa page reste noire, avec seulement l'identité ASDRICK et un message d'attente.
- Le magicien approche sa bague NFC de son téléphone. La carte suivante de l'ordre imprimé est envoyée à la session.
- Les deux téléphones jouent une animation coordonnée. Le spectateur voit ensuite la photo HD de la carte dans l'éventail.
- Le code de régie 1006 remet la session à la carte 01.

ORDRE DES CARTES
Les 52 cartes suivent l'ordre de la feuille ASDRICK fournie. Après la carte 52, la séquence recommence à 01. Chaque nouvelle session démarre à 01.

DÉPLOIEMENT À FAIRE UNE FOIS
Le ZIP contient l'application et l'API, mais aucune URL Internet ni base de données n'est créée automatiquement. Il faut publier les fichiers statiques et déployer l'API avec une base PostgreSQL persistante.

1. Publier le contenu de ce dossier (index.html, app.js, style.css, config.js et images/) sur un hébergement HTTPS de pages statiques, par exemple GitHub Pages dans un nouveau dépôt.
2. Déployer le dossier sync-api comme service Node.js avec `npm install` puis `npm start` et ajouter une base PostgreSQL persistante.
3. Définir les variables d'environnement de l'API :
   - DATABASE_URL : chaîne de connexion PostgreSQL
   - DATABASE_SSL : mettre true si l'hébergeur demande TLS, sinon false
   - ALLOWED_ORIGINS : origine exacte de l'application, par exemple https://pseudo.github.io (sans chemin de dépôt)
4. Copier l'adresse HTTPS de l'API dans config.js, en ajoutant /api. Exemple :
   window.ASDRICK_API = 'https://mon-api.example.com/api';
5. Publier de nouveau l'application. Ouvrir son URL sur le téléphone du magicien et vérifier que le QR apparaît.
6. Avec une application d'écriture NFC, enregistrer sur la bague l'URL de l'application suivie de `?nfc=next`.
   Exemple : https://pseudo.github.io/asdrick-transfert/?nfc=next
   Le lien NFC ne contient aucun secret. Il faut d'abord ouvrir l'application sur le téléphone du magicien pour créer une session.
7. Le spectateur scanne le QR généré par la session, puis le magicien scanne la bague. Les deux téléphones doivent avoir une connexion Internet.

IMPORTANT
- La bague ne transmet pas directement des données d'un téléphone à l'autre. Elle ouvre une adresse web sur le téléphone du magicien; l'API sécurisée relaie l'événement aux téléphones associés au QR.
- Sur iPhone, la lecture NFC peut afficher une notification à toucher pour ouvrir le lien. Cela dépend d'iOS et de la configuration de la puce.
- Les photos de révélation sont les fichiers HD fournis dans images/cartes. Elles montrent la carte choisie dans l'éventail, et non une carte isolée.
- Une session dure au maximum quatre heures après le dernier transfert. Les jetons privés du magicien restent dans le stockage local du navigateur et ne sont pas inclus dans le QR.
- Conserver la base PostgreSQL pour éviter de perdre la synchronisation lorsque le service redémarre.

DOS DE CARTE OFFICIEL
L'animation utilise le verso noir et or de la carte ASDRICK « PRÉDICTION » fourni par Asdrick. La face de révélation utilise les photos HD fournies pour les 52 cartes.
