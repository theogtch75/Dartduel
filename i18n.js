// FR/EN: English source strings are the keys; French is looked up, English is the fallback.
// {x} placeholders are filled from the vars object.
const FR = {
  // Landing
  'Skip to game': 'Passer à la partie', 'Your board': 'Ta cible', 'Opponent': 'Adversaire',
  '3-dart average': 'Moyenne 3 fl.', 'Best checkout': 'Meilleur checkout', 'Play': 'Jouer', '180s': '180',
  // Menu
  'Name': 'Nom', 'Online': 'En ligne', 'Password': 'Mot de passe', '8+ characters': '8 caractères min.',
  'Create game': 'Créer la partie', 'Join': 'Rejoindre', 'Paste the invite link': 'Colle le lien d’invitation',
  'Local': 'Local', 'New match': 'Nouveau match', 'Resume': 'Reprendre', 'Rejoin': 'Revenir', 'Match vs {n} in progress': 'Match contre {n} en cours', 'Stats': 'Stats', 'View': 'Voir',
  'Password: 8 characters minimum.': 'Mot de passe : 8 caractères minimum.', 'Invalid link.': 'Lien invalide.',
  // Setup
  'Home': 'Accueil', 'Player 1': 'Joueur 1', 'Player 2': 'Joueur 2', 'Player 3': 'Joueur 3', 'Players': 'Joueurs', 'Solo': 'Solo', 'Game': 'Jeu', 'First to': 'Premier à',
  'Double out': 'Double out', 'On': 'Oui', 'Off': 'Non', 'Throws first': 'Commence', 'Random': 'Au hasard',
  'Start match': 'Lancer le match',
  // Game
  'Avg': 'Moy.', 'Darts': 'Fl.', 'Last': 'Dernière', 'Bust': 'Bust', 'Legs won': 'Legs gagnés',
  'double out': 'double out', 'First to {n}': 'Premier à {n}', 'Leg {n}': 'Leg {n}',
  'Score': 'Score', 'Keyboard: score + Enter': 'Clavier : score + Entrée', 'Undo': 'Annuler', 'Back': 'Retour',
  'Enter visit total': 'Saisir le total de la visite', 'Enter each dart': 'Saisir chaque fléchette',
  'Single': 'Simple', 'Double': 'Double', 'Treble': 'Triple', 'Miss': 'Raté', 'End visit': 'Fin de visite',
  '{v} is not possible with 3 darts': '{v} impossible en 3 fléchettes',
  'Darts at a double': 'Fléchettes au double', 'Darts to check out': 'Fléchettes pour finir',
  'Match stats': 'Stats du match', '{name} wins': '{name} gagne', 'Rematch': 'Revanche',
  'The host starts the rematch': 'L’hôte lance la revanche', 'Undo last entry': 'Annuler la dernière saisie', 'End match': 'Fin de partie', 'Tap again to end': 'Appuie encore pour finir',
  'Waiting for the host…': 'En attente de l’hôte…',
  'Average': 'Moyenne', 'First 9': '9 premières', 'Best leg': 'Meilleur leg', 'Highest score': 'Plus grosse visite',
  'Darts thrown': 'Fléchettes', 'Marks per round': 'Marks par tour', ' darts': ' fl.',
  // Stats page
  'No matches yet.': 'Aucun match pour l’instant.', 'Matches': 'Matchs', '{w} won · {p}%': '{w} gagnés · {p} %',
  '501 average': 'Moyenne 501', 'First 9 average': 'Moyenne 9 premières', '{h} of {a}': '{h} sur {a}',
  '{n} darts': '{n} fl.', 'avg {x} darts': 'moy. {x} fl.', 'Cricket MPR': 'Cricket MPR',
  'Opponents': 'Adversaires', 'Recent matches': 'Derniers matchs', 'Saved on this device only.': 'Enregistré sur cet appareil uniquement.',
  'Clear history': 'Effacer l’historique', 'Delete all stats on this device?': 'Effacer toutes les stats de cet appareil ?',
  'local': 'local', 'online': 'en ligne', '{n} matches': '{n} matchs', '1 match': '1 match', 'W': 'V', 'L': 'D',
  'your avg': 'ta moy.', 'their avg': 'sa moy.', 'No opponents yet.': 'Aucun adversaire.', 'vs': 'contre', 'avg': 'moy.',
  // Online
  'Opponent’s board': 'Cible adverse', 'No feed yet': 'Pas encore de flux', 'My board': 'Ma cible',
  'Scan the QR with your iPhone': 'Scanne le QR avec ton iPhone', 'Me': 'Moi', 'Leave': 'Quitter', 'Connecting…': 'Connexion…',
  'Turn sound on': 'Activer le son', 'Mute mic': 'Couper le micro', 'Unmute mic': 'Réactiver le micro',
  'Phone and invite': 'Téléphone et invitation', 'Phone QR code': 'QR code du téléphone',
  'Scan this QR with the iPhone camera': 'Scanne ce QR avec l’appareil photo de l’iPhone',
  'Stand the iPhone next to your board': 'Pose l’iPhone à côté de ta cible',
  'Put headphones on (no echo)': 'Mets un casque (pas d’écho)',
  'Keep this QR private: it opens the room.': 'Ne montre ce QR à personne : il ouvre la salle.',
  'Send this link. Give the password another way.': 'Envoie ce lien. Le mot de passe, donne-le autrement.',
  'Copy': 'Copier', 'Copied': 'Copié', '{name} wants to join.': '{name} veut rejoindre.', 'Accept': 'Accepter', 'Decline': 'Refuser',
  'Opponent connected': 'Adversaire connecté', 'Connected · waiting for the host': 'Connecté · en attente de l’hôte',
  'Waiting for opponent': 'En attente de l’adversaire', 'Host not found: check the link and the password': 'Hôte introuvable : vérifie le lien et le mot de passe',
  'Server unreachable: ': 'Serveur injoignable : ', 'My board · your throw': 'Ma cible · à toi', '{n}’s board · their throw': 'Cible de {n} · son tour',
  '{n}’s board': 'Cible de {n}', 'Host': 'Hôte',
  'Switch lens': 'Changer d’objectif', 'Starting…': 'Démarrage…', 'Camera blocked: ': 'Caméra bloquée : ',
  'Game password': 'Mot de passe de la partie', 'Enter': 'Entrer', 'This site must be opened over HTTPS.': 'Ce site doit être ouvert en HTTPS.',
  // Network status
  'ID still in use, retrying…': 'Identifiant encore utilisé, nouvel essai…', 'Network error: ': 'Erreur réseau : ',
  'Connection refused: device not authenticated': 'Connexion refusée : appareil non authentifié',
  'Video call dropped: device not authenticated': 'Vidéo coupée : appareil non authentifié',
  'Video call refused: device not authenticated': 'Vidéo refusée : appareil non authentifié',
  // Account
  'Sign in with Google': 'Se connecter avec Google',
  'Continue with Google': 'Continuer avec Google', 'Create your player': 'Crée ton joueur', 'Username': 'Pseudo',
  '3 to 16 letters, digits or _': '3 à 16 lettres, chiffres ou _', 'Country': 'Pays', 'Create account': 'Créer le compte',
  'Username: 3 to 16 letters, digits or _.': 'Pseudo : 3 à 16 lettres, chiffres ou _.', 'Choose your country.': 'Choisis ton pays.',
  'This username is taken.': 'Ce pseudo est déjà pris.', 'This Google account is not allowed on DartDuel.': 'Ce compte Google n’est pas autorisé sur DartDuel.',
  'Session expired. Sign in again.': 'Session expirée. Reconnecte-toi.', 'Could not reach the server. Try again.': 'Serveur injoignable. Réessaie.',
  'Player': 'Joueur', 'Friends': 'Amis', 'Add': 'Ajouter', 'Loading…': 'Chargement…', 'Requests': 'Demandes', 'Sent': 'Envoyées',
  'Remove': 'Retirer', 'Cancel': 'Annuler', 'No friends yet.': 'Pas encore d’amis.', 'Remove {n} from your friends?': 'Retirer {n} de tes amis ?',
  'Request sent to {n}.': 'Demande envoyée à {n}.', 'No player with this username.': 'Aucun joueur avec ce pseudo.', 'That’s you.': 'C’est toi.',
  'Already friends or request pending.': 'Déjà amis ou demande en attente.', '{n} friends': '{n} amis', '1 friend': '1 ami',
  'Invite': 'Inviter', 'Add a friend to play online.': 'Ajoute un ami pour jouer en ligne.', 'Could not send the invite. Try again.': 'Invitation non envoyée. Réessaie.',
  '{n} invites you to play': '{n} t’invite à jouer', 'Waiting for {n}': 'En attente de {n}',
  'Sign up': 'Inscription', 'Sign in': 'Connexion', 'Create your account': 'Crée ton compte', 'Welcome back': 'Content de te revoir', 'Skip to sign in': 'Aller à la connexion',
  'No account yet for this Google account. Create your player to continue.': 'Pas encore de compte avec ce compte Google. Crée ton joueur pour continuer.',
  'You already have an account with this Google account. You are signed in.': 'Tu as déjà un compte avec ce compte Google. Tu es connecté.',
  'Account': 'Compte', 'Sign out': 'Se déconnecter', 'Sign-in failed. Try again.': 'La connexion a échoué. Réessaie.',
  'Synced with your Google account.': 'Synchronisé avec ton compte Google.',
  'Delete all stats, on every device signed in to this account?': 'Effacer toutes les stats, sur tous les appareils connectés à ce compte ?',
  'Could not reach the server. Nothing was deleted.': 'Serveur injoignable. Rien n’a été effacé.',
  'My computer': 'Mon ordinateur', 'Opponent computer': 'Ordinateur adverse', 'connected, verified': 'connecté, vérifié', 'waiting': 'en attente',
};

// English only for now (Théo's choice); the French strings stay here for later.
export let lang = 'en';
document.documentElement.lang = lang;

export const t = (s, vars) => {
  let r = (lang === 'fr' && FR[s]) || s;
  if (vars) r = r.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  return r;
};
export const setLang = (l) => { lang = l === 'fr' ? 'fr' : 'en'; localStorage.setItem('dd.lang', lang); document.documentElement.lang = lang; };
export const locale = () => (lang === 'fr' ? 'fr-FR' : 'en-GB');
