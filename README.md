# DartDuel

Appli web pour jouer aux fléchettes 1 contre 1 en ligne (ou en local).

- Ordi : webcam + micro (visage et voix de l'adversaire), tableau des scores, saisie des fléchettes.
- iPhone près de la cible : scanne le QR code affiché sur l'ordi, il envoie la vidéo de la cible aux deux ordis.
- Modes : 501 / 301 (double out), Cricket. Match en N manches gagnantes (3 par défaut).
- Saisie au choix : score de la volée (pavé + scores rapides) ou fléchette par fléchette. Propositions de finish.
- Stats : moyenne, 9 premières, réussite au double, meilleur finish, meilleure manche, 180/140+/100+/60+.
- Stats enregistrées dans le navigateur de chaque appareil ; connexion Google facultative pour les synchroniser (Mac, iPhone…).

## Technique
- Site statique (HTML/JS, aucune compilation). Vidéo/voix/données en WebRTC pair-à-pair via PeerJS
  (serveur de mise en relation public et gratuit 0.peerjs.com, relais TURN PeerJS si besoin).
- L'ordi qui crée la salle (A) est l'arbitre : il garde la liste des fléchettes et la renvoie à B.
- `ui.js` : tableau de score, saisie, fin de match. Polices Space Grotesk et Chakra Petch auto-hébergées (`fonts/`).
- `game.js` : moteur de jeu pur, recalculé à partir de la liste des fléchettes (annuler = retirer la dernière).
- Comptage auto futur : il suffira de produire les mêmes événements, via `window.dartInput(20, 3)` (triple 20).

## Sécurité
- Mot de passe obligatoire (dit à l'oral) : clé de salle = PBKDF2(mot de passe, secret du lien), 310 000 itérations.
  Le lien seul ne sert à rien. L'hôte doit aussi accepter l'adversaire avant tout échange (vidéo, voix, score).
- Salle = secret aléatoire de ~131 bits, uniquement dans le lien après le `#` (jamais envoyé au serveur web).
- Les identifiants sur le serveur de mise en relation sont des SHA-256 du secret : il ne connaît pas le secret.
- Chaque appareil prouve qu'il connaît le secret (HMAC lié à l'empreinte de son certificat WebRTC). Une connexion
  dont le certificat ne correspond pas est coupée : pas d'usurpation ni d'interception possible, même par le serveur.
- Vidéo, voix et score sont chiffrés de bout en bout (DTLS-SRTP), y compris quand ils passent par le relais TURN.
- Tout ce qui arrive du réseau est validé ; noms échappés ; Content-Security-Policy stricte ; aucune dépendance chargée
  depuis un CDN (PeerJS et qrcode sont copiés dans `vendor/`) ; aucun secret dans le code.
- Limites : qui a le lien peut rejoindre la salle ; en pair-à-pair chaque joueur voit l'adresse IP de l'autre ;
  si 0.peerjs.com tombe, on ne peut pas se connecter (on pourra héberger notre propre serveur).

## Compte Google (facultatif)
- Sans compte, tout marche comme avant (stats sur l'appareil). Connecté, chaque match est aussi copié dans Firestore,
  sous `users/{uid}/matches/{id}`, et fusionné sur les autres appareils. À la connexion, les matchs déjà sur l'appareil montent sur le compte.
- Pas de SDK Firebase ni de script tiers : `cloud.js` fait la connexion OpenID Connect Google dans le même onglet
  (nonce + state vérifiés, ainsi que l'audience, l'émetteur et l'expiration du jeton), puis appelle les API REST
  Firebase Auth et Firestore. CSP : seuls `identitytoolkit`, `securetoken` et `firestore.googleapis.com` sont ajoutés.
- `cloud-config.js` : clé d'API web, id du projet, id client OAuth. Valeurs publiques par nature ; la protection,
  ce sont les règles `firestore.rules` (chacun ne lit et n'écrit que ses propres matchs, format et taille contrôlés).
- Mise en place : voir la PR (créer le projet Firebase, activer Google, autoriser l'adresse de retour, coller les règles).

## Hébergement
Doit être servi en HTTPS (obligatoire pour la caméra de l'iPhone) : GitHub Pages, Netlify, etc.
Test local sur l'ordi seulement : `python3 -m http.server 8080` puis http://localhost:8080

## Installer l'appli (icône)
- iPhone : Safari > Partager > « Sur l'écran d'accueil ».
- Mac : Safari > Fichier > « Ajouter au Dock » (ou Chrome > icône d'installation dans la barre d'adresse).
Les parties locales marchent hors ligne (service worker `sw.js`, réseau d'abord, cache en secours ; rien de PeerJS n'est mis en cache).
