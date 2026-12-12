// Réseau : WebRTC via PeerJS (serveur de mise en relation public 0.peerjs.com + STUN/TURN de PeerJS).
// 4 appareils par partie : ordi A (hôte), ordi B, téléphone A, téléphone B.
//
// Sécurité :
// - La salle est un secret aléatoire de ~131 bits, transmis uniquement dans le lien (après le #,
//   donc jamais envoyé au serveur web). Les identifiants PeerJS sont des empreintes SHA-256 de ce
//   secret : le serveur de mise en relation ne voit pas le secret et personne ne peut deviner les ids.
// - Chaque appareil utilise un seul certificat WebRTC pour toutes ses connexions. Dès qu'un canal
//   de données s'ouvre, chacun envoie HMAC(secret, id + empreinte de son certificat). Le receveur
//   vérifie le HMAC et que l'empreinte correspond bien au certificat vu dans la connexion chiffrée.
//   Un intermédiaire (même le serveur de mise en relation) ne peut donc ni se faire passer pour
//   un joueur ni s'intercaler dans la connexion.
// - Les appels vidéo ne sont acceptés / émis qu'avec des appareils vérifiés, et l'empreinte du
//   certificat de l'appel vidéo doit être la même que celle vérifiée sur le canal de données.
// - Tout ce qui arrive du réseau est validé avant usage (voir app.js).
/* global Peer, peerjs */

const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

export function newRoomSecret() {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const out = [];
  const buf = new Uint8Array(64);
  crypto.getRandomValues(buf);
  for (const b of buf) { if (b < 248 && out.length < 22) out.push(abc[b % 62]); } // pas de biais modulo
  return out.join('');
}
export const validSecret = (s) => typeof s === 'string' && /^[A-Za-z0-9]{22}$/.test(s);
export const validKey = (s) => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);

// Clé de salle = PBKDF2(mot de passe, secret du lien). Sans le mot de passe, le lien seul ne permet
// ni de trouver les appareils de la salle, ni de s'y authentifier. 310 000 itérations ralentissent
// les essais de mots de passe.
export async function deriveRoomKey(linkSecret, password) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('dartduel-room|' + linkSecret), iterations: 310000 }, base, 256);
  return hex(bits);
}

async function roomIds(secret) {
  const ids = {};
  for (const slot of ['A', 'B']) for (const role of ['pc', 'cam']) ids[slot + role] = 'dd' + (await sha256(`dartduel-id|${secret}|${slot}${role}`)).slice(0, 40);
  return ids;
}

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode('dartduel-auth|' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
const fromHex = (h) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16)));

// Empreinte SHA-256 d'un certificat, lue dans une offre SDP (fonctionne sur tous les navigateurs).
const sdpFp = (sdp) => (sdp || '').match(/a=fingerprint:sha-256 ([0-9A-Fa-f:]+)/)?.[1]?.toUpperCase() || null;
async function certFingerprint(cert) {
  const pc = new RTCPeerConnection({ certificates: [cert] });
  pc.createDataChannel('x');
  const offer = await pc.createOffer();
  pc.close();
  return sdpFp(offer.sdp);
}

const alive = (pc) => pc && !['failed', 'closed', 'disconnected'].includes(pc.connectionState) && !['failed', 'closed'].includes(pc.iceConnectionState);
// Connexion à refaire : morte, ou pas établie après 10 s (l'autre n'était pas en ligne).
const stale = (c) => !c || (c.peerConnection && !alive(c.peerConnection)) || (c.peerConnection?.connectionState !== 'connected' && Date.now() - (c.__t || 0) > 10000);
const stamp = (c) => { c.__t = Date.now(); return c; };
const remoteFp = (c) => sdpFp(c.peerConnection?.remoteDescription?.sdp) || sdpFp(c.options?._payload?.sdp?.sdp);

// Serveur de mise en relation local, uniquement pour les tests en local : ?peerhost=localhost:9000
function peerOpts() {
  const ph = new URLSearchParams(location.search).get('peerhost');
  if (!ph || !['localhost', '127.0.0.1'].includes(location.hostname)) return {};
  const [host, port] = ph.split(':');
  if (!['localhost', '127.0.0.1'].includes(host)) return {};
  return { host, port: +(port || 9000), path: '/', secure: false };
}

function makePeer(id, cert, onStatus) {
  const config = { ...peerjs.util.defaultConfig, certificates: [cert] };
  return new Promise((resolve, reject) => {
    let tries = 0;
    const attempt = () => {
      const p = new Peer(id, { debug: 0, config, ...peerOpts() });
      p.on('open', () => resolve(p));
      p.on('error', (e) => {
        if (e.type === 'unavailable-id' && tries++ < 10) { onStatus?.('Identifiant encore occupé, nouvel essai…'); p.destroy(); setTimeout(attempt, 2500); }
        else if (e.type === 'peer-unavailable') { /* l'autre n'est pas encore là : les boucles de reconnexion s'en chargent */ }
        else if (!p.open) reject(e);
        else onStatus?.('Erreur réseau : ' + e.type);
      });
      p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => { if (!p.destroyed) p.reconnect(); }, 1000); });
    };
    attempt();
  });
}

// Base commune : identité, authentification des canaux de données, vérification des appels vidéo.
async function secureNode(secret, myKey, allowed, onStatus) {
  const ids = await roomIds(secret);
  const key = await hmacKey(secret);
  const cert = await RTCPeerConnection.generateCertificate({ name: 'ECDSA', namedCurve: 'P-256' });
  const myFp = await certFingerprint(cert);
  const myId = ids[myKey];
  const myMac = hex(await crypto.subtle.sign('HMAC', key, enc.encode(myId + '|' + myFp)));
  const keyOf = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v, k]));
  const peer = await makePeer(myId, cert, onStatus);
  const verified = {}; // peerId -> empreinte vérifiée
  const waiters = [];

  // Brancher un canal de données : envoie notre preuve, vérifie celle de l'autre.
  const wireData = (c, onVerified, onMsg) => {
    c.on('open', () => c.send({ type: 'auth', id: myId, fp: myFp, mac: myMac }));
    c.on('data', async (msg) => {
      if (c.__ok) { onMsg?.(msg); return; }
      if (!msg || msg.type !== 'auth' || typeof msg.fp !== 'string' || typeof msg.mac !== 'string') {
        // message arrivé avant la fin de la vérification : mis de côté (pas traité tant que non vérifié)
        (c.__q ||= []).length < 50 && c.__q.push(msg);
        return;
      }
      const good = msg.id === c.peer && remoteFp(c) === msg.fp
        && await crypto.subtle.verify('HMAC', key, fromHex(msg.mac), enc.encode(c.peer + '|' + msg.fp));
      if (!good) { onStatus?.('Connexion refusée : appareil non authentifié'); c.close(); return; }
      c.__ok = true;
      verified[c.peer] = msg.fp;
      waiters.splice(0).forEach((w) => w());
      onVerified?.(c);
      (c.__q || []).splice(0).forEach((m) => onMsg?.(m));
    });
  };
  // Une connexion entrante n'est gardée que si elle vient d'un des appareils attendus de la salle.
  const isAllowed = (pid) => allowed.includes(keyOf[pid]);
  // Vérifie qu'un appel vidéo vient bien d'un appareil authentifié (même certificat).
  const callOk = (call) => verified[call.peer] && remoteFp(call) === verified[call.peer];
  const whenVerified = (pid, ms = 10000) => new Promise((res) => {
    if (verified[pid]) return res(true);
    const t = setTimeout(() => res(!!verified[pid]), ms);
    waiters.push(() => { if (verified[pid]) { clearTimeout(t); res(true); } });
  });
  // Pour un appel qu'on émet : on raccroche si le certificat de la réponse n'est pas le bon.
  const guardOutgoing = (call) => {
    const check = () => { if (call.peerConnection?.remoteDescription && !callOk(call)) { onStatus?.('Appel vidéo coupé : certificat inattendu'); call.close(); } };
    call.peerConnection?.addEventListener('signalingstatechange', check);
    call.on('stream', check);
  };
  return { peer, ids, keyOf, verified, wireData, isAllowed, callOk, whenVerified, guardOutgoing, myId };
}

// Ordinateur d'un joueur
// approve(k) : appelé (côté hôte) avant d'accepter la vidéo d'un appareil adverse ('Bpc' ou 'Bcam').
export async function startComputer({ secret, slot, localStream, onVideo, onData, onStatus, onConn, approve }) {
  const other = slot === 'A' ? 'B' : 'A';
  const allowed = [other + 'pc', 'Acam', 'Bcam'];
  const n = await secureNode(secret, slot + 'pc', allowed, onStatus);
  const { peer: me, ids, keyOf } = n;
  let dataConn = null; // canal avec l'autre ordi
  let faceCall = null;
  const camData = {};
  const camCalls = {};

  const setData = (c) => {
    dataConn = c;
    n.wireData(c, () => onConn?.(true), (d) => onData?.(d));
    c.on('close', () => { if (dataConn === c) { dataConn = null; onConn?.(false); } });
  };

  me.on('connection', (c) => {
    if (!n.isAllowed(c.peer)) { c.close(); return; }
    const k = keyOf[c.peer];
    if (k.endsWith('pc')) { dataConn?.close(); setData(c); }
    else { camData[k]?.close(); camData[k] = c; n.wireData(c); }
  });

  me.on('call', async (call) => {
    if (!n.isAllowed(call.peer)) { call.close(); return; }
    // On attend que l'appareil se soit authentifié sur le canal de données, puis on compare les certificats.
    if (!(await n.whenVerified(call.peer)) || !n.callOk(call)) { onStatus?.('Appel vidéo refusé : appareil non authentifié'); call.close(); return; }
    const k = keyOf[call.peer];
    if (approve && k[0] !== slot && !(await approve(k))) { call.close(); return; }
    const kind = k.endsWith('cam') ? (k[0] === slot ? 'myBoard' : 'oppBoard') : 'oppFace';
    if (k.endsWith('pc')) { faceCall?.close(); faceCall = call; call.answer(localStream || undefined); }
    else { camCalls[k]?.close(); camCalls[k] = call; call.answer(); }
    call.on('stream', (s) => onVideo?.(kind, s));
    call.on('close', () => onVideo?.(kind, null));
  });

  // B est l'initiateur vers A ; il relance tant que la connexion n'est pas établie.
  if (slot === 'B') {
    const target = ids.Apc;
    const tick = () => {
      if (me.destroyed) return;
      if (!dataConn?.open && stale(dataConn)) { dataConn?.close(); setData(stamp(me.connect(target, { reliable: true }))); }
      if (n.verified[target] && dataConn?.__ok && localStream && stale(faceCall)) {
        faceCall?.close();
        faceCall = stamp(me.call(target, localStream));
        n.guardOutgoing(faceCall);
        faceCall.on('stream', (s) => onVideo?.('oppFace', s));
        faceCall.on('close', () => onVideo?.('oppFace', null));
      }
    };
    tick();
    setInterval(tick, 3000);
  }

  return {
    send: (msg) => { if (dataConn?.open && dataConn.__ok) dataConn.send(msg); },
    get connected() { return !!(dataConn?.open && dataConn.__ok); },
    kick: () => { dataConn?.close(); dataConn = null; faceCall?.close(); faceCall = null; for (const k of Object.keys(camCalls)) if (k[0] !== slot) { camCalls[k].close(); delete camCalls[k]; } },
  };
}

// Téléphone posé près de la cible : s'authentifie auprès des deux ordis puis leur envoie la vidéo.
export async function startCamera({ secret, slot, stream, onStatus }) {
  let lastMsg = '';
  const n = await secureNode(secret, slot + 'cam', ['Apc', 'Bpc'], (m) => { lastMsg = m; });
  const { peer: me, ids } = n;
  const data = {};
  const calls = {};
  let current = stream;
  me.on('connection', (c) => c.close());
  me.on('call', (c) => c.close());
  const tick = () => {
    if (me.destroyed) return;
    const st = [];
    for (const s of ['A', 'B']) {
      const target = ids[s + 'pc'];
      let d = data[s];
      if (!d?.open && stale(d)) { d?.close(); d = data[s] = stamp(me.connect(target, { reliable: true })); n.wireData(d); }
      const c = calls[s];
      if (d.__ok && (stale(c) || c.__stream !== current)) {
        c?.close();
        const call = stamp(me.call(target, current));
        call.__stream = current;
        n.guardOutgoing(call);
        calls[s] = call;
      }
      const ok = calls[s]?.peerConnection?.connectionState === 'connected' && n.callOk(calls[s]);
      st.push(`${s === slot ? 'Mon ordi' : 'Ordi adverse'} : ${ok ? 'connecté, vérifié' : 'en attente'}`);
    }
    onStatus?.(st.join(' · ') + (/refus|coupé/i.test(lastMsg) ? ' · ' + lastMsg : ''));
  };
  tick();
  setInterval(tick, 3000);
  return { setStream: (s) => { current = s; tick(); } };
}
