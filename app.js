import { newConfig, compute, summarize, checkout, dartLabel, CRICKET_NUMS, cleanName, cleanEvent, cleanEvents, cleanConfig, MAX_EVENTS } from './game.js';
import { startComputer, startCamera, newRoomSecret, validSecret, validKey, deriveRoomKey } from './net.js';

const $app = document.getElementById('app');
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Le secret de la salle est toujours après le # : il n'est jamais envoyé au serveur web.
const params = new URLSearchParams(location.hash.slice(1));
const isLocalDev = ['localhost', '127.0.0.1'].includes(location.hostname);
const baseUrl = location.origin + location.pathname + (isLocalDev ? location.search : '');
const store = {
  get name() { return localStorage.getItem('dd.name') || ''; },
  set name(v) { localStorage.setItem('dd.name', v); },
  get matches() { try { return JSON.parse(localStorage.getItem('dd.matches') || '[]'); } catch { return []; } },
  set matches(v) { localStorage.setItem('dd.matches', JSON.stringify(v)); },
};

function qrImg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createDataURL(4, 2);
}

// ---------- Stats ----------
function saveMatch(st, online) {
  const all = store.matches;
  if (all.some((m) => m.id === st.cfg.id)) return;
  all.push({ id: st.cfg.id, date: Date.now(), mode: st.cfg.mode, online, names: st.cfg.names, legsWon: st.legsWon, winner: st.winner, stats: [summarize(st, 0), summarize(st, 1)] });
  store.matches = all;
}

function statsPage() {
  const per = {};
  for (const m of store.matches) m.names.forEach((n, i) => {
    const p = per[n] ||= { matches: 0, wins: 0, legs: 0, x01: { darts: 0, points: 0, best: 0, n180: 0, coA: 0, coH: 0, bestCo: 0 }, cr: { darts: 0, marks: 0 } };
    const s = m.stats[i];
    p.matches++; if (m.winner === i) p.wins++; p.legs += m.legsWon[i];
    if (m.mode === '501') { p.x01.darts += s.darts; p.x01.points += s.points; p.x01.best = Math.max(p.x01.best, s.best); p.x01.n180 += s.n180; p.x01.coA += s.coAttempts; p.x01.coH += s.coHits; p.x01.bestCo = Math.max(p.x01.bestCo, s.bestCheckout); }
    else { p.cr.darts += s.darts; p.cr.marks += s.marks; }
  });
  const rows = Object.entries(per).map(([n, p]) => `<tr><td>${esc(n)}</td><td>${p.matches}</td><td>${p.wins}</td><td>${p.x01.darts ? (p.x01.points / p.x01.darts * 3).toFixed(1) : '–'}</td><td>${p.x01.best || '–'}</td><td>${p.x01.n180}</td><td>${p.x01.coA ? Math.round(p.x01.coH / p.x01.coA * 100) + ' %' : '–'}</td><td>${p.x01.bestCo || '–'}</td><td>${p.cr.darts ? (p.cr.marks / p.cr.darts * 3).toFixed(2) : '–'}</td></tr>`).join('');
  const hist = store.matches.slice().reverse().slice(0, 30).map((m) => `<tr><td>${new Date(m.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${m.mode === '501' ? '501' : 'Cricket'}${m.online ? ' 🌐' : ''}</td><td>${esc(m.names[0])} ${m.legsWon[0]} – ${m.legsWon[1]} ${esc(m.names[1])}</td><td>${m.mode === '501' ? m.stats[0].avg + ' / ' + m.stats[1].avg : m.stats[0].mpr + ' / ' + m.stats[1].mpr}</td></tr>`).join('');
  $app.innerHTML = '';
  const el = h(`<div class="page" style="max-width:900px">
    <div class="row"><button id="back">← Accueil</button><h2>Statistiques</h2></div>
    <div class="card"><table class="stats"><tr><th>Joueur</th><th>Matchs</th><th>Victoires</th><th>Moy. 501</th><th>Meilleure volée</th><th>180</th><th>% finition</th><th>Meilleure finition</th><th>MPR Cricket</th></tr>${rows || '<tr><td colspan="9" class="muted">Aucun match terminé pour l’instant.</td></tr>'}</table></div>
    <h3>Derniers matchs</h3>
    <div class="card"><table class="stats"><tr><th>Date</th><th>Mode</th><th>Score</th><th>Moy./MPR</th></tr>${hist}</table></div>
    <p class="muted">Les stats sont enregistrées sur cet ordinateur. Moyenne = points par 3 fléchettes. MPR = marques par 3 fléchettes. % finition = fléchettes réussies sur un double de finition.</p>
    <button id="clear">Effacer l’historique</button>
  </div>`);
  el.querySelector('#back').onclick = home;
  el.querySelector('#clear').onclick = () => { if (confirm('Effacer toutes les stats ?')) { store.matches = []; statsPage(); } };
  $app.append(el);
}

// ---------- Tableau de score + saisie (commun local / en ligne) ----------
function gameView({ getState, onEvent, onUndo, canInput = () => true, extraTop = '' }) {
  const root = h(`<div class="gv"></div>`);
  let mult = 1;
  let totalMode = false;

  function render() {
    const { cfg, events } = getState();
    if (!cfg) { root.innerHTML = `<div class="card muted">En attente du lancement du match…</div>`; return; }
    const st = compute(cfg, events);
    if (st.winner !== null) saveMatch(st, !!getState().online);
    const leg = st.leg;
    const cur = st.current;
    let board = '';
    if (cfg.mode === '501') {
      board = `<div class="score">${[0, 1].map((p) => {
        const s = summarize(st, p);
        const isCur = p === cur && st.winner === null;
        const rem = leg.remaining[p];
        const co = isCur ? checkout(rem, 3 - leg.turn.length) : null;
        return `<div class="pl ${isCur ? 'cur' : ''}"><div class="name"><span>${esc(cfg.names[p])}</span><span>${st.legsWon[p]} 🏆</span></div>
          <div class="rem">${rem}</div>
          <div class="info">Moy. ${s.avg} · Fl. ${s.darts}</div>
          <div class="darts">${isCur ? leg.turn.map((d) => `<span>${dartLabel(d)}</span>`).join('') : ''}</div>
          <div class="co">${co ? co.map(dartLabel).join(' · ') : '&nbsp;'}</div></div>`;
      }).join('')}</div>`;
    } else {
      const mk = (n) => ['', '/', '✕', 'Ⓧ'][Math.min(3, n)];
      board = `<div class="score">${[0, 1].map((p) => `<div class="pl ${p === cur && st.winner === null ? 'cur' : ''}"><div class="name"><span>${esc(cfg.names[p])}</span><span>${st.legsWon[p]} 🏆</span></div><div class="rem">${leg.points[p]}</div><div class="info">MPR ${summarize(st, p).mpr}</div><div class="darts">${p === cur ? leg.turn.map((d) => `<span>${dartLabel(d)}</span>`).join('') : ''}</div></div>`).join('')}</div>
      <table class="cr">${CRICKET_NUMS.map((n) => `<tr><td class="${leg.marks[0][n] >= 3 ? 'closed' : ''}">${mk(leg.marks[0][n])}</td><td class="n">${n === 25 ? 'Bull' : n}</td><td class="${leg.marks[1][n] >= 3 ? 'closed' : ''}">${mk(leg.marks[1][n])}</td></tr>`).join('')}</table>`;
    }
    const lastTurns = st.legs.flatMap((l, i) => l.turns.map((t) => ({ ...t, leg: i + 1 }))).slice(-8).reverse()
      .map((t) => `<div>Manche ${t.leg} · ${esc(cfg.names[t.player])} : ${t.total !== null ? 'total ' + t.total : t.darts.map(dartLabel).join(', ') || '—'}${cfg.mode === '501' ? ` = ${t.bust ? 'BUST' : t.score}` : ''}</div>`).join('');
    const can = canInput() && st.winner === null;
    const n = [];
    for (let i = 1; i <= 20; i++) n.push(`<button data-s="${i}" ${!can ? 'disabled' : ''}>${i}</button>`);
    root.innerHTML = `${extraTop}
      <div class="muted">${cfg.mode === '501' ? cfg.startScore + (cfg.doubleOut ? ' double out' : '') : 'Cricket'} · Premier à ${cfg.legsToWin} manches · Manche ${st.legs.length}</div>
      ${board}
      ${st.winner !== null ? `<div class="winner">🏆 ${esc(cfg.names[st.winner])} gagne ${st.legsWon[st.winner]}–${st.legsWon[1 - st.winner]} !</div>` : `<div class="muted">À ${esc(cfg.names[cur])} de jouer</div>`}
      <div class="card">
        <div class="mults">${[1, 2, 3].map((m) => `<button data-m="${m}" class="${mult === m ? 'on' : ''}" ${!can ? 'disabled' : ''}>${['Simple', 'Double', 'Triple'][m - 1]}</button>`).join('')}</div>
        <div class="pad">${n.join('')}<button data-s="25" ${!can || mult === 3 ? 'disabled' : ''}>${mult === 2 ? 'Bull' : '25'}</button><button data-s="0" class="wide" ${!can ? 'disabled' : ''}>Raté</button></div>
        <div class="actions"><button id="undo" ${!events.length || !canInput() ? 'disabled' : ''}>↶ Annuler</button><button id="next" ${!can || !leg.turn.length ? 'disabled' : ''}>Fin de volée</button>${cfg.mode === '501' ? `<button id="tot" ${!can || leg.turn.length ? 'disabled' : ''}>Total volée</button>` : '<span></span>'}</div>
        ${totalMode ? `<div class="row"><input id="totv" type="number" min="0" max="180" placeholder="Score de la volée" style="width:150px"><button id="totok" class="primary">OK</button></div>` : ''}
      </div>
      <div class="log">${lastTurns}</div>`;
    root.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { mult = +b.dataset.m; render(); });
    root.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => { const s = +b.dataset.s; onEvent({ t: 'd', s, m: s === 0 ? 1 : mult }); mult = 1; });
    root.querySelector('#undo').onclick = () => onUndo();
    root.querySelector('#next').onclick = () => onEvent({ t: 'n' });
    const tot = root.querySelector('#tot');
    if (tot) tot.onclick = () => { totalMode = !totalMode; render(); root.querySelector('#totv')?.focus(); };
    const totok = root.querySelector('#totok');
    if (totok) {
      const go = () => { const v = parseInt(root.querySelector('#totv').value, 10); if (v >= 0 && v <= 180) { totalMode = false; onEvent({ t: 'tot', v }); } };
      totok.onclick = go;
      root.querySelector('#totv').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    }
  }
  render();
  return { el: root, render };
}

// Point d'entrée pour un futur comptage automatique : window.dartInput(20, 3) = triple 20.
let currentDartSink = null;
window.dartInput = (s, m = 1) => currentDartSink?.({ t: 'd', s, m });

function setupForm(defaults = {}) {
  return `<div class="row"><label>Mode <select id="mode"><option value="501">501</option><option value="301">301</option><option value="cricket">Cricket</option></select></label>
    <label>Manches gagnantes <select id="legs">${[1, 2, 3, 4, 5].map((n) => `<option ${n === (defaults.legs || 3) ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div class="row"><label><input type="checkbox" id="dout" checked> Double out</label>
    <label>Commence <select id="first"><option value="0">Joueur 1</option><option value="1">Joueur 2</option><option value="r">Au hasard</option></select></label></div>`;
}
function readSetup(el, names) {
  const mode = el.querySelector('#mode').value;
  const f = el.querySelector('#first').value;
  return newConfig({ mode: mode === 'cricket' ? 'cricket' : '501', startScore: mode === '301' ? 301 : 501, legsToWin: +el.querySelector('#legs').value, doubleOut: el.querySelector('#dout').checked, names, firstPlayer: f === 'r' ? Math.round(Math.random()) : +f });
}

// ---------- Partie locale ----------
function localGame() {
  $app.innerHTML = '';
  const el = h(`<div class="page">
    <div class="row"><button id="back">← Accueil</button><h2>Partie locale</h2></div>
    <div class="card"><div class="row"><input id="n1" placeholder="Joueur 1" value="${esc(store.name)}"><input id="n2" placeholder="Joueur 2"></div>${setupForm()}<button class="primary" id="go">Lancer le match</button></div>
  </div>`);
  el.querySelector('#back').onclick = home;
  el.querySelector('#go').onclick = () => {
    const names = [el.querySelector('#n1').value.trim() || 'Joueur 1', el.querySelector('#n2').value.trim() || 'Joueur 2'];
    const state = { cfg: readSetup(el, names), events: [] };
    localStorage.setItem('dd.local', JSON.stringify(state));
    playLocal(state);
  };
  $app.append(el);
}
function playLocal(state) {
  $app.innerHTML = '';
  const page = h(`<div class="page"><div class="row"><button id="back">← Accueil</button><button id="again">Nouveau match</button></div></div>`);
  const persist = () => localStorage.setItem('dd.local', JSON.stringify(state));
  const gv = gameView({
    getState: () => state,
    onEvent: (ev) => { state.events.push(ev); persist(); gv.render(); },
    onUndo: () => { state.events.pop(); persist(); gv.render(); },
  });
  currentDartSink = (ev) => { state.events.push(ev); persist(); gv.render(); };
  page.append(gv.el);
  page.querySelector('#back').onclick = home;
  page.querySelector('#again').onclick = () => { const c = state.cfg; const ns = { cfg: newConfig({ ...c, firstPlayer: 1 - c.firstPlayer }), events: [] }; localStorage.setItem('dd.local', JSON.stringify(ns)); playLocal(ns); };
  $app.append(page);
}

// ---------- Partie en ligne (ordinateur) ----------
// room = clé dérivée (lien + mot de passe), link = secret du lien
async function onlineGame(room, link, slot) {
  const isHost = slot === 'A';
  const myName = cleanName(store.name, isHost ? 'Joueur 1' : 'Joueur 2');
  const state = { cfg: null, events: [], online: true, names: isHost ? [myName, '…'] : ['…', myName] };
  if (isHost) { try { const saved = JSON.parse(sessionStorage.getItem('dd.host.' + room) || 'null'); if (saved) { state.cfg = cleanConfig(saved.cfg); state.events = cleanEvents(saved.events); state.names = [cleanName(saved.names?.[0]), cleanName(saved.names?.[1])]; } } catch {} }
  // Le QR du téléphone contient directement la clé (il n'est affiché que sur ton propre écran).
  const camUrl = `${baseUrl}#k=${room}&s=${slot}&cam=1`;
  const joinUrl = `${baseUrl}#join=${link}`;
  $app.innerHTML = '';
  const el = h(`<div class="online">
    <div class="videos">
      <div class="vbox"><video id="oppBoard" autoplay playsinline muted></video><div class="lbl">Cible adverse</div></div>
      <div class="vsmall">
        <div class="vbox"><video id="oppFace" autoplay playsinline></video><div class="lbl">Adversaire</div></div>
        <div class="vbox"><video id="myBoard" autoplay playsinline muted></video><div class="lbl">Ma cible</div></div>
        <div class="vbox"><video id="myFace" autoplay playsinline muted></video><div class="lbl">Moi</div></div>
      </div>
    </div>
    <div class="side">
      <div class="row"><button id="back">← Quitter</button><button id="mic">🎤 Micro</button><button id="snd" style="display:none">🔊 Activer le son</button><span class="muted" id="conn">Connexion…</span></div>
      <details class="card" id="setup" open><summary>🔒 Salle privée · connecter mon téléphone</summary>
        <div class="row"><div class="qr"><img src="${qrImg(camUrl)}"></div><div class="muted">Scanne avec l’iPhone posé près de ta cible (appareil photo → lien). Il enverra la vidéo de ta cible aux deux ordis.</div></div>
        <div class="muted">Ne montre pas ce QR code : il donne accès à la salle sans mot de passe.</div>
        ${isHost ? `<div class="muted">Lien à envoyer à ton adversaire. Donne-lui le mot de passe par un autre moyen (à l’oral, par téléphone).</div><div class="row"><input readonly value="${esc(joinUrl)}" style="flex:1" id="jl"><button id="copy">Copier</button></div>` : ''}
      </details>
      ${isHost ? `<details class="card" id="matchsetup" ${state.cfg ? '' : 'open'}><summary>Nouveau match</summary>${setupForm()}<button class="primary" id="go">Lancer le match</button></details>` : ''}
      <div id="approve"></div>
      <div id="gv"></div>
    </div>
  </div>`);
  $app.append(el);
  el.querySelector('#back').onclick = () => { location.href = baseUrl; };
  el.querySelector('#copy')?.addEventListener('click', () => { navigator.clipboard?.writeText(joinUrl); });

  let localStream = null;
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    try { localStream = await navigator.mediaDevices.getUserMedia({ video: true }); } catch { /* pas de webcam : on joue quand même */ }
  }
  if (localStream) el.querySelector('#myFace').srcObject = localStream;
  const micBtn = el.querySelector('#mic');
  const setMic = (on) => { localStream?.getAudioTracks().forEach((t) => t.enabled = on); micBtn.textContent = on ? '🎤 Micro' : '🔇 Micro coupé'; micBtn.classList.toggle('on', !on); };
  micBtn.onclick = () => setMic(!(localStream?.getAudioTracks()[0]?.enabled));
  if (!localStream?.getAudioTracks().length) micBtn.disabled = true;

  const sndBtn = el.querySelector('#snd');
  const showVideo = (kind, stream) => {
    const v = el.querySelector('#' + kind);
    v.srcObject = stream;
    if (stream) v.play().catch(() => { sndBtn.style.display = ''; });
  };
  sndBtn.onclick = () => { el.querySelectorAll('video').forEach((v) => v.play().catch(() => {})); sndBtn.style.display = 'none'; };

  let net;
  // L'hôte valide qui entre : rien n'est envoyé ni reçu (score, vidéo, voix) avant son accord.
  let approval = isHost ? (sessionStorage.getItem('dd.ok.' + room) || 'pending') : 'yes';
  let approvalWaiters = [];
  const decide = (v) => {
    approval = v;
    sessionStorage.setItem('dd.ok.' + room, v);
    approvalWaiters.splice(0).forEach((w) => w(v === 'yes'));
    el.querySelector('#approve').innerHTML = '';
    if (v === 'yes') { if (pendingName) { state.names[1] = pendingName; if (state.cfg) state.cfg.names[1] = pendingName; } gv.render(); broadcast(); } else net?.kick();
  };
  const approve = () => approval === 'pending' ? new Promise((r) => approvalWaiters.push(r)) : Promise.resolve(approval === 'yes');
  let pendingName = null;
  const askApproval = (name) => {
    pendingName = name;
    if (approval === 'no') { net?.kick(); return; }
    if (approval !== 'pending') return;
    const box = el.querySelector('#approve');
    box.innerHTML = `<div class="card" style="border-color:#e0a80d"><b>${esc(name)}</b> veut rejoindre la partie (il a le lien et le mot de passe).<div class="row"><button class="primary" id="ok">Accepter</button><button id="ko">Refuser</button></div></div>`;
    box.querySelector('#ok').onclick = () => decide('yes');
    box.querySelector('#ko').onclick = () => decide('no');
  };
  const broadcast = () => { sessionStorage.setItem('dd.host.' + room, JSON.stringify({ cfg: state.cfg, events: state.events, names: state.names })); if (approval === 'yes') net?.send({ type: 'state', cfg: state.cfg, events: state.events, names: state.names }); };
  const apply = (msg) => {
    if (!state.cfg || !msg) return;
    if (msg.type === 'ev') { const ev = cleanEvent(msg.ev); if (!ev || state.events.length >= MAX_EVENTS) return; state.events.push(ev); }
    else if (msg.type === 'undo') state.events.pop();
    else return;
    gv.render(); broadcast();
  };
  const gv = gameView({
    getState: () => state,
    onEvent: (ev) => isHost ? apply({ type: 'ev', ev }) : net?.send({ type: 'ev', ev }),
    onUndo: () => isHost ? apply({ type: 'undo' }) : net?.send({ type: 'undo' }),
    canInput: () => isHost || !!net?.connected,
  });
  currentDartSink = (ev) => isHost ? apply({ type: 'ev', ev }) : net?.send({ type: 'ev', ev });
  el.querySelector('#gv').append(gv.el);

  if (isHost) {
    el.querySelector('#go').onclick = () => {
      state.cfg = readSetup(el.querySelector('#matchsetup'), state.names.slice());
      state.events = [];
      el.querySelector('#matchsetup').open = false;
      el.querySelector('#setup').open = false;
      gv.render(); broadcast();
    };
  }

  const connEl = el.querySelector('#conn');
  try {
    net = await startComputer({
      secret: room, slot, localStream, approve: isHost ? approve : undefined,
      onVideo: showVideo,
      onStatus: (s) => connEl.textContent = s,
      onConn: (ok) => {
        connEl.textContent = ok ? (isHost ? '🟢 Adversaire connecté' : '🟢 Connecté · en attente de l’accord de l’hôte si besoin') : '🟠 En attente de l’adversaire…';
        if (ok && !isHost) net?.send({ type: 'hello', name: myName });
        if (ok && isHost) broadcast();
        gv.render();
      },
      onData: (msg) => {
        if (isHost) {
          if (msg?.type === 'hello') {
            const nm = cleanName(msg.name, 'Joueur 2');
            if (approval === 'pending') { askApproval(nm); return; }
            if (approval !== 'yes') { net?.kick(); return; }
            state.names[1] = nm; if (state.cfg) state.cfg.names[1] = nm; gv.render(); broadcast();
          } else if (approval === 'yes') apply(msg);
        } else if (msg?.type === 'state') {
          state.cfg = msg.cfg ? cleanConfig(msg.cfg) : null;
          state.events = cleanEvents(msg.events);
          state.names = [cleanName(msg.names?.[0], 'Joueur 1'), cleanName(msg.names?.[1], 'Joueur 2')];
          connEl.textContent = '🟢 Adversaire connecté';
          gv.render();
        }
      },
    });
    connEl.textContent = '🟠 En attente de l’adversaire…';
    if (!isHost) setTimeout(() => { if (!net.connected) connEl.textContent = '🟠 Hôte introuvable : vérifie le lien et le mot de passe (et que l’hôte a bien la page ouverte).'; }, 20000);
  } catch (e) {
    connEl.textContent = '❌ Impossible de joindre le serveur : ' + (e.type || e.message);
  }
}

// ---------- Téléphone = caméra de la cible ----------
async function cameraMode(room, slot) { // room = clé dérivée
  $app.innerHTML = '';
  const el = h(`<div class="cam"><video autoplay playsinline muted></video>
    <div class="bar"><button id="sw">🔄 Caméra</button><span id="st" class="muted">Démarrage…</span></div></div>`);
  $app.append(el);
  const video = el.querySelector('video');
  const stEl = el.querySelector('#st');
  let devices = [];
  let idx = -1;
  const getStream = async (deviceId) => navigator.mediaDevices.getUserMedia({
    audio: false,
    video: deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } } : { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  let stream;
  try { stream = await getStream(); } catch (e) { stEl.textContent = 'Caméra refusée : ' + e.message; return; }
  video.srcObject = stream;
  try { devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); } catch {}
  const curId = stream.getVideoTracks()[0]?.getSettings().deviceId;
  idx = devices.findIndex((d) => d.deviceId === curId);
  // Garder l'écran allumé
  const wake = async () => { try { await navigator.wakeLock?.request('screen'); } catch {} };
  wake(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); });

  let cam;
  try { cam = await startCamera({ secret: room, slot, stream, onStatus: (s) => stEl.textContent = s }); }
  catch (e) { stEl.textContent = 'Serveur injoignable : ' + (e.type || e.message); }
  el.querySelector('#sw').onclick = async () => {
    if (devices.length < 2) return;
    idx = (idx + 1) % devices.length;
    stream.getTracks().forEach((t) => t.stop());
    stream = await getStream(devices[idx].deviceId);
    video.srcObject = stream;
    cam?.setStream(stream);
  };
}

// ---------- Accueil ----------
function home() {
  currentDartSink = null;
  const pendingJoin = validSecret(params.get('join')) ? params.get('join') : '';
  history.replaceState(null, '', baseUrl + (pendingJoin ? '#join=' + pendingJoin : ''));
  $app.innerHTML = '';
  const hasLocal = !!localStorage.getItem('dd.local');
  const el = h(`<div class="page">
    <h1>🎯 DartDuel</h1>
    <div class="row"><label>Ton prénom <input id="name" value="${esc(store.name)}" placeholder="Prénom"></label></div>
    <div class="big-btns">
      <div class="card"><div class="row"><input id="pwd" type="password" placeholder="Mot de passe de la partie (8 caractères min.)" autocomplete="off" style="flex:1"></div>
        <button class="primary" id="host">Créer une partie en ligne</button>
        <div class="row"><input id="code" placeholder="Ou colle ici le lien reçu" value="${pendingJoin ? esc(baseUrl + '#join=' + pendingJoin) : ''}" style="flex:1"><button id="join">Rejoindre</button></div>
        <div class="muted" id="perr"></div></div>
      <button id="local">Partie locale (même cible)</button>
      ${hasLocal ? '<button id="resume">Reprendre la partie locale</button>' : ''}
      <button id="stats">Statistiques</button>
    </div>
    <p class="muted">Pour jouer en ligne : chacun ouvre ce site sur son ordi (webcam + micro), puis scanne le QR code avec son iPhone posé près de sa cible. Un casque évite l’écho.</p>
  </div>`);
  const saveName = () => { store.name = el.querySelector('#name').value.trim(); };
  const perr = el.querySelector('#perr');
  const getPwd = () => { const p = el.querySelector('#pwd').value; if (p.length < 8) { perr.textContent = 'Choisis un mot de passe d’au moins 8 caractères.'; return null; } return p; };
  el.querySelector('#host').onclick = async () => { saveName(); const p = getPwd(); if (!p) return; perr.textContent = 'Préparation…'; enterRoom(newRoomSecret(), p, 'A'); };
  el.querySelector('#join').onclick = async () => {
    saveName();
    const v = el.querySelector('#code').value.trim();
    const r = (v.match(/join=([A-Za-z0-9]{22})/) || v.match(/^([A-Za-z0-9]{22})$/) || [])[1];
    if (!r) { perr.textContent = 'Lien invalide.'; return; }
    const p = getPwd(); if (!p) return;
    perr.textContent = 'Connexion…';
    enterRoom(r, p, 'B');
  };
  el.querySelector('#local').onclick = () => { saveName(); localGame(); };
  el.querySelector('#resume')?.addEventListener('click', () => playLocal(JSON.parse(localStorage.getItem('dd.local'))));
  el.querySelector('#stats').onclick = statsPage;
  $app.append(el);
}

async function enterRoom(link, password, slot) {
  const key = await deriveRoomKey(link, password);
  sessionStorage.setItem('dd.key.' + link, key); // pour survivre à un rechargement de page (effacé à la fermeture de l'onglet)
  history.replaceState(null, '', `${baseUrl}#r=${link}&s=${slot}`);
  onlineGame(key, link, slot);
}
// Rechargement d'une salle sans clé en mémoire : on redemande le mot de passe.
function passwordPage(link, slot) {
  $app.innerHTML = '';
  const el = h(`<div class="page"><h2>🔒 Mot de passe de la partie</h2><div class="row"><input id="pwd" type="password" autocomplete="off" style="flex:1"><button class="primary" id="ok">Entrer</button></div><button id="back">← Accueil</button></div>`);
  el.querySelector('#ok').onclick = () => { const p = el.querySelector('#pwd').value; if (p) enterRoom(link, p, slot); };
  el.querySelector('#back').onclick = () => { location.href = baseUrl; };
  $app.append(el);
}

// ---------- Routage ----------
const room = params.get('r');
const slot = params.get('s');
if (!window.isSecureContext || !crypto.subtle) $app.innerHTML = '<div class="page">Ce site doit être ouvert en HTTPS.</div>';
else if (validKey(params.get('k')) && (slot === 'A' || slot === 'B') && params.get('cam') === '1') cameraMode(params.get('k'), slot);
else if (validSecret(room) && (slot === 'A' || slot === 'B')) {
  const key = sessionStorage.getItem('dd.key.' + room);
  if (validKey(key)) onlineGame(key, room, slot); else passwordPage(room, slot);
}
else home();
