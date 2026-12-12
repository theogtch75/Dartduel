import { newConfig, summarize, cleanName, cleanEvent, cleanEvents, cleanConfig, MAX_EVENTS } from './game.js';
import { startComputer, startCamera, newRoomSecret, validSecret, validKey, deriveRoomKey } from './net.js';
import { h, esc, icon, gameView, setupForm, wireSegs, segVal } from './ui.js';

const $app = document.getElementById('app');
// Fond animé : dégradé rouge et noir façon club, fléchettes qui traversent l'écran.
// Coupé pendant une partie en ligne et sur le téléphone ; sans fléchettes pendant une partie locale.
(() => {
  const dart = '<svg viewBox="0 0 140 20"><polygon class="fl" points="0,1 30,8 30,12 0,19 8,10"/><rect class="sh" x="28" y="9" width="44" height="2"/><rect class="br" x="70" y="6.5" width="34" height="7" rx="2"/><path class="br2" d="M76 6.5v7M82 6.5v7M88 6.5v7M94 6.5v7"/><polygon class="tp" points="104,8.5 140,10 104,11.5"/></svg>';
  const darts = Array.from({ length: 7 }, (_, i) => `<div class="dart d${i}"><i class="trail"></i>${dart}</div>`).join('');
  const bg = document.createElement('div');
  bg.className = 'bg';
  bg.innerHTML = `<div class="haze h1"></div><div class="haze h2"></div><div class="haze h3"></div><div class="grain"></div>${darts}`;
  document.body.prepend(bg);
})();
const setBg = (mode) => { document.body.classList.toggle('nobg', mode === false); document.body.classList.toggle('calm', mode === 'calm'); };
// Le secret de la salle est toujours après le # : il n'est jamais envoyé au serveur web.
const params = new URLSearchParams(location.hash.slice(1));
const isLocalDev = ['localhost', '127.0.0.1'].includes(location.hostname);
const baseUrl = location.origin + location.pathname + (isLocalDev ? location.search : '');
const store = {
  get name() { return localStorage.getItem('dd.name') || ''; },
  set name(v) { localStorage.setItem('dd.name', v); },
  get matches() { try { const m = JSON.parse(localStorage.getItem('dd.matches') || '[]'); return Array.isArray(m) ? m : []; } catch { return []; } },
  set matches(v) { localStorage.setItem('dd.matches', JSON.stringify(v)); },
};
const fmt = (x, d = 1) => Number.isFinite(x) ? x.toFixed(d) : '–';

function qrImg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createDataURL(5, 2);
}

// ---------- Historique / stats ----------
function saveMatch(st, online) {
  const all = store.matches;
  if (all.some((m) => m.id === st.cfg.id)) return;
  all.push({ id: st.cfg.id, date: Date.now(), mode: st.cfg.mode, start: st.cfg.startScore, online, names: st.cfg.names, legsWon: st.legsWon, winner: st.winner, stats: [summarize(st, 0), summarize(st, 1)] });
  store.matches = all;
}

function aggregate(name) {
  const a = { matches: 0, wins: 0, legs: 0, x01: { n: 0, darts: 0, points: 0, f9p: 0, f9d: 0, coA: 0, coH: 0, bestCo: 0, bestLeg: 0, legDarts: [], best: 0, n180: 0, n140: 0, n100: 0, n60: 0 }, cr: { n: 0, darts: 0, marks: 0 } };
  for (const m of store.matches) {
    const i = m.names.indexOf(name); if (i < 0) continue;
    const s = m.stats[i] || {};
    a.matches++; if (m.winner === i) a.wins++; a.legs += m.legsWon[i] || 0;
    if (m.mode === '501') {
      const x = a.x01; x.n++;
      x.darts += s.darts || 0; x.points += s.points || 0; x.f9p += s.f9Points || 0; x.f9d += s.f9Darts || 0;
      x.coA += s.coAttempts || 0; x.coH += s.coHits || 0; x.bestCo = Math.max(x.bestCo, s.bestCheckout || 0);
      if (s.bestLeg) x.bestLeg = x.bestLeg ? Math.min(x.bestLeg, s.bestLeg) : s.bestLeg;
      x.legDarts.push(...(s.wonLegDarts || []));
      x.best = Math.max(x.best, s.best || 0);
      for (const k of ['n180', 'n140', 'n100', 'n60']) x[k] += s[k] || 0;
    } else { a.cr.n++; a.cr.darts += s.darts || 0; a.cr.marks += s.marks || 0; }
  }
  return a;
}

// Tous les adversaires rencontrés (local et en ligne) avec le face-à-face et leurs stats.
function opponents(me) {
  const opp = {};
  for (const m of store.matches) {
    const i = m.names.indexOf(me); if (i < 0) continue;
    const o = 1 - i, name = m.names[o];
    const r = opp[name] ||= { n: 0, w: 0, l: 0, local: 0, online: 0, myD: 0, myP: 0, thD: 0, thP: 0, last: 0 };
    r.n++; if (m.winner === i) r.w++; else if (m.winner === o) r.l++;
    if (m.online) r.online++; else r.local++;
    if (m.mode === '501') { r.myD += m.stats[i]?.darts || 0; r.myP += m.stats[i]?.points || 0; r.thD += m.stats[o]?.darts || 0; r.thP += m.stats[o]?.points || 0; }
    r.last = Math.max(r.last, m.date);
  }
  const rows = Object.entries(opp).sort((a, b) => b[1].last - a[1].last).map(([n, r]) => `<tr data-o="${esc(n)}">
    <td class="nm">${esc(n)}</td>
    <td>${r.local ? '<span class="tag">local</span>' : ''}${r.online ? '<span class="tag">online</span>' : ''}</td>
    <td class="n">${r.n} match${r.n > 1 ? 'es' : ''}</td>
    <td class="res ${r.w >= r.l ? 'w' : 'l'}">${r.w} W – ${r.l} L</td>
    <td class="n">your avg <b>${r.myD ? fmt(r.myP / r.myD * 3, 1) : '–'}</b></td>
    <td class="n">their avg <b>${r.thD ? fmt(r.thP / r.thD * 3, 1) : '–'}</b></td>
  </tr>`).join('');
  return rows ? `<table class="hist opp">${rows}</table><p class="note">Click an opponent to see all their stats.</p>` : '<div class="empty">No opponents yet.</div>';
}

function statsPage(selected) {
  setBg(true);
  const names = [...new Set(store.matches.flatMap((m) => m.names))];
  const me = selected && names.includes(selected) ? selected : (names.includes(store.name) ? store.name : names[0]);
  $app.innerHTML = '';
  const el = h(`<div class="page wide">
    <header class="topbar"><button class="ghost" id="back">${icon.back}Home</button><h2>Stats</h2><span></span></header>
    <div id="body"></div>
  </div>`);
  el.querySelector('#back').onclick = home;
  const body = el.querySelector('#body');
  if (!me) { body.innerHTML = '<div class="empty">No finished matches yet. Your stats will appear after your first game.</div>'; $app.append(el); return; }
  const a = aggregate(me);
  const x = a.x01;
  const tile = (label, value, note = '') => `<div class="tile"><span class="lbl">${label}</span><b>${value}</b>${note ? `<small>${note}</small>` : ''}</div>`;
  const hist = store.matches.filter((m) => m.names.includes(me)).reverse().slice(0, 40).map((m) => {
    const i = m.names.indexOf(me), o = 1 - i, s = m.stats[i] || {};
    const won = m.winner === i;
    return `<tr><td class="d">${new Date(m.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</td><td>${m.mode === 'cricket' ? 'Cricket' : (m.start || 501)}${m.online ? ' <span class="tag">online</span>' : ''}</td><td>vs ${esc(m.names[o])}</td><td class="res ${won ? 'w' : 'l'}">${won ? 'W' : 'L'} ${m.legsWon[i]}–${m.legsWon[o]}</td><td class="n">${m.mode === 'cricket' ? fmt(s.mpr, 2) + ' MPR' : fmt(s.avg, 1) + ' avg'}</td></tr>`;
  }).join('');
  body.innerHTML = `
    <div class="chips">${names.map((n) => `<button data-n="${esc(n)}" class="${n === me ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>
    <div class="tiles">
      ${tile('Matches', a.matches, `${a.wins} won · ${a.matches ? Math.round(a.wins / a.matches * 100) : 0}%`)}
      ${tile('501 average', x.darts ? fmt(x.points / x.darts * 3, 2) : '–', 'per 3 darts')}
      ${tile('First 9 average', x.f9d ? fmt(x.f9p / x.f9d * 3, 2) : '–', 'first 3 visits of each leg')}
      ${tile('Checkout %', x.coA ? fmt(x.coH / x.coA * 100, 1) + '%' : '–', `${x.coH} of ${x.coA}`)}
      ${tile('Best checkout', x.bestCo || '–')}
      ${tile('Best leg', x.bestLeg ? x.bestLeg + ' darts' : '–', x.legDarts.length ? `avg ${fmt(x.legDarts.reduce((p, q) => p + q, 0) / x.legDarts.length, 1)} darts` : '')}
      ${tile('Highest score', x.best || '–')}
      ${tile('180', x.n180, `140+ ${x.n140} · 100+ ${x.n100} · 60+ ${x.n60}`)}
      ${tile('Cricket', a.cr.darts ? fmt(a.cr.marks / a.cr.darts * 3, 2) : '–', 'marks per round')}
    </div>
    <h3 class="sec">${esc(me)}’s opponents</h3>
    ${opponents(me)}
    <h3 class="sec">Recent matches</h3>
    <table class="hist">${hist}</table>
    <p class="note">Stats are saved in this browser, on this computer.</p>
    <button class="ghost danger" id="clear">Clear history</button>`;
  body.querySelectorAll('[data-n]').forEach((b) => b.onclick = () => statsPage(b.dataset.n));
  body.querySelectorAll('[data-o]').forEach((r) => r.onclick = () => statsPage(r.dataset.o));
  body.querySelector('#clear').onclick = () => { if (confirm('Delete all stats on this computer?')) { store.matches = []; statsPage(); } };
  $app.append(el);
}

// Point d'entrée pour un futur comptage automatique : window.dartInput(20, 3) = triple 20.
let currentDartSink = null;
window.dartInput = (s, m = 1) => currentDartSink?.({ t: 'd', s, m });

function readSetup(el, names) {
  const mode = segVal(el, 'mode');
  const f = segVal(el, 'first');
  return newConfig({ mode: mode === 'cricket' ? 'cricket' : '501', startScore: mode === '301' ? 301 : 501, legsToWin: +segVal(el, 'legs'), doubleOut: segVal(el, 'dout') === '1', names, firstPlayer: f === 'r' ? Math.round(Math.random()) : +f });
}

// ---------- Partie locale ----------
function localGame() {
  setBg(true);
  $app.innerHTML = '';
  const el = h(`<div class="page">
    <header class="topbar"><button class="ghost" id="back">${icon.back}Home</button><h2>Local game</h2><span></span></header>
    <div class="card">
      <div class="two"><label class="field"><span class="lbl">Player 1</span><input id="n1" value="${esc(store.name)}" placeholder="Player 1" maxlength="20"></label>
      <label class="field"><span class="lbl">Player 2</span><input id="n2" placeholder="Player 2" maxlength="20"></label></div>
      ${setupForm()}
      <button class="primary block" id="go">Start match</button>
    </div>
  </div>`);
  wireSegs(el);
  el.querySelector('#back').onclick = home;
  el.querySelector('#go').onclick = () => {
    const names = [cleanName(el.querySelector('#n1').value, 'Player 1'), cleanName(el.querySelector('#n2').value, 'Player 2')];
    const state = { cfg: readSetup(el, names), events: [] };
    localStorage.setItem('dd.local', JSON.stringify(state));
    playLocal(state);
  };
  $app.append(el);
}
function playLocal(state) {
  setBg('calm');
  state.cfg = cleanConfig(state.cfg); state.events = cleanEvents(state.events);
  $app.innerHTML = '';
  const page = h(`<div class="page game"><header class="topbar"><button class="ghost" id="back">${icon.back}Home</button><span class="brand-s">DartDuel</span><span></span></header></div>`);
  const persist = () => localStorage.setItem('dd.local', JSON.stringify(state));
  const push = (ev) => { state.events.push(ev); persist(); gv.render(); };
  const gv = gameView({
    getState: () => state,
    onEvent: push,
    onUndo: () => { state.events.pop(); persist(); gv.render(); },
    canInput: () => true,
    onSaveMatch: (st) => saveMatch(st, false),
    onRematch: () => { const c = state.cfg; const ns = { cfg: newConfig({ ...c, firstPlayer: 1 - c.firstPlayer }), events: [] }; localStorage.setItem('dd.local', JSON.stringify(ns)); playLocal(ns); },
  });
  currentDartSink = push;
  page.append(gv.el);
  page.querySelector('#back').onclick = home;
  $app.append(page);
}

// ---------- Partie en ligne (ordinateur) ----------
// room = clé dérivée (lien + mot de passe), link = secret du lien
async function onlineGame(room, link, slot) {
  setBg(false);
  const isHost = slot === 'A';
  const myName = cleanName(store.name, isHost ? 'Player 1' : 'Player 2');
  const state = { cfg: null, events: [], names: isHost ? [myName, 'Opponent'] : ['Host', myName] };
  if (isHost) { try { const saved = JSON.parse(sessionStorage.getItem('dd.host.' + room) || 'null'); if (saved) { state.cfg = cleanConfig(saved.cfg); state.events = cleanEvents(saved.events); state.names = [cleanName(saved.names?.[0]), cleanName(saved.names?.[1])]; } } catch {} }
  // Le QR du téléphone contient directement la clé (il n'est affiché que sur ton propre écran).
  const camUrl = `${baseUrl}#k=${room}&s=${slot}&cam=1`;
  const joinUrl = `${baseUrl}#join=${link}`;
  $app.innerHTML = '';
  const el = h(`<div class="online">
    <section class="stage">
      <div class="vbox board focus" id="oppBoardBox"><video id="oppBoard" autoplay playsinline muted></video><span class="vl">Opponent’s board</span><span class="vempty">Your opponent’s board will show up here</span></div>
      <div class="vbox board" id="myBoardBox"><video id="myBoard" autoplay playsinline muted></video><span class="vl">My board</span><span class="vempty">Scan the QR code with your iPhone</span></div>
      <div class="vbox face"><video id="oppFace" autoplay playsinline></video><span class="vl">Opponent</span></div>
      <div class="vbox face"><video id="myFace" autoplay playsinline muted></video><span class="vl">Me</span></div>
    </section>
    <aside class="side">
      <header class="topbar"><button class="ghost" id="back">${icon.back}Leave</button><span class="conn" id="conn"><i></i><span>Connecting…</span></span><span class="tb-r"><button class="ghost icon" id="snd" hidden title="Turn sound on">${icon.sound}</button><button class="ghost icon" id="mic" title="Mute mic">${icon.mic}</button></span></header>
      <details class="card fold" id="setup" ${state.cfg ? '' : 'open'}><summary>${icon.lock}<span>Private room · invite and phone</span></summary>
        <div class="qrrow"><div class="qr"><img alt="Phone QR code" src="${qrImg(camUrl)}"></div><div><b>Your iPhone</b><p>Scan this code with the camera of the iPhone placed next to your board. Don’t show it to anyone: it gives access to the room.</p></div></div>
        ${isHost ? `<div class="invite"><b>Your opponent</b><p>Send them this link, and give them the password another way (say it out loud).</p><div class="copyrow"><input readonly value="${esc(joinUrl)}" id="jl"><button class="ghost" id="copy">Copy</button></div></div>` : ''}
      </details>
      <div id="approve"></div>
      ${isHost ? `<details class="card fold" id="matchsetup" ${state.cfg ? '' : 'open'}><summary><span>New match</span></summary>${setupForm({ p1: state.names[0], p2: 'Opponent' })}<button class="primary block" id="go">Start match</button></details>` : ''}
      <div id="gv"></div>
    </aside>
  </div>`);
  $app.append(el);
  wireSegs(el);
  el.querySelector('#back').onclick = () => { location.href = baseUrl; };
  el.querySelector('#copy')?.addEventListener('click', (e) => { navigator.clipboard?.writeText(joinUrl); e.target.textContent = 'Copied'; });

  const connEl = el.querySelector('#conn');
  const setConn = (s, text) => { connEl.dataset.s = s; connEl.querySelector('span').textContent = text; };

  let localStream = null;
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    try { localStream = await navigator.mediaDevices.getUserMedia({ video: true }); } catch { /* pas de webcam : on joue quand même */ }
  }
  if (localStream) { el.querySelector('#myFace').srcObject = localStream; el.querySelector('#myFace').closest('.vbox').classList.add('live'); }
  const micBtn = el.querySelector('#mic');
  const setMic = (on) => { localStream?.getAudioTracks().forEach((t) => t.enabled = on); micBtn.innerHTML = on ? icon.mic : icon.micOff; micBtn.classList.toggle('off', !on); micBtn.title = on ? 'Mute mic' : 'Unmute mic'; };
  micBtn.onclick = () => setMic(!(localStream?.getAudioTracks()[0]?.enabled));
  if (!localStream?.getAudioTracks().length) micBtn.disabled = true;

  const sndBtn = el.querySelector('#snd');
  const showVideo = (kind, stream) => {
    const v = el.querySelector('#' + kind);
    v.srcObject = stream;
    v.closest('.vbox').classList.toggle('live', !!stream);
    if (stream) v.play().catch(() => { sndBtn.hidden = false; });
  };
  sndBtn.onclick = () => { el.querySelectorAll('video').forEach((v) => v.play().catch(() => {})); sndBtn.hidden = true; };

  // La grande vue montre la cible du joueur qui lance ; l'autre cible passe en vignette.
  const myIndex = isHost ? 0 : 1;
  const focusBoard = (st) => {
    const mine = st && st.winner === null && st.current === myIndex;
    el.querySelector('#myBoardBox').classList.toggle('focus', mine);
    el.querySelector('#oppBoardBox').classList.toggle('focus', !mine);
    const oppName = st ? st.cfg.names[1 - myIndex] : 'Opponent';
    el.querySelector('#myBoardBox .vl').textContent = mine ? 'My board · your throw' : 'My board';
    el.querySelector('#oppBoardBox .vl').textContent = st && !mine && st.winner === null ? `${oppName}’s board · their throw` : (st ? `${oppName}’s board` : 'Opponent’s board');
  };

  let net;
  // L'hôte valide qui entre : rien n'est envoyé ni reçu (score, vidéo, voix) avant son accord.
  let approval = isHost ? (sessionStorage.getItem('dd.ok.' + room) || 'pending') : 'yes';
  const approvalWaiters = [];
  let pendingName = null;
  const decide = (v) => {
    approval = v;
    sessionStorage.setItem('dd.ok.' + room, v);
    approvalWaiters.splice(0).forEach((w) => w(v === 'yes'));
    el.querySelector('#approve').innerHTML = '';
    if (v === 'yes') { if (pendingName) { state.names[1] = pendingName; if (state.cfg) state.cfg.names[1] = pendingName; } gv.render(); broadcast(); } else net?.kick();
  };
  const approve = () => approval === 'pending' ? new Promise((r) => approvalWaiters.push(r)) : Promise.resolve(approval === 'yes');
  const askApproval = (name) => {
    pendingName = name;
    if (approval === 'no') { net?.kick(); return; }
    if (approval !== 'pending') return;
    const box = el.querySelector('#approve');
    box.innerHTML = `<div class="card alert"><p><b>${esc(name)}</b> wants to join. They have the link and the password.</p><div class="two"><button class="primary" id="ok">Accept</button><button class="ghost" id="ko">Decline</button></div></div>`;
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
  const startMatch = (cfg) => {
    state.cfg = cfg; state.events = [];
    el.querySelector('#matchsetup').open = false;
    el.querySelector('#setup').open = false;
    gv.render(); broadcast();
  };
  const gv = gameView({
    getState: () => state,
    onEvent: (ev) => isHost ? apply({ type: 'ev', ev }) : net?.send({ type: 'ev', ev }),
    onUndo: () => isHost ? apply({ type: 'undo' }) : net?.send({ type: 'undo' }),
    canInput: () => isHost || !!net?.connected,
    onSaveMatch: (st) => saveMatch(st, true),
    onState: (st) => focusBoard(st),
    onRematch: isHost ? () => { const c = state.cfg; startMatch(newConfig({ ...c, names: state.names.slice(), firstPlayer: 1 - c.firstPlayer })); } : undefined,
  });
  currentDartSink = (ev) => isHost ? apply({ type: 'ev', ev }) : net?.send({ type: 'ev', ev });
  el.querySelector('#gv').append(gv.el);
  if (isHost) el.querySelector('#go').onclick = () => startMatch(readSetup(el.querySelector('#matchsetup'), state.names.slice()));

  try {
    net = await startComputer({
      secret: room, slot, localStream, approve: isHost ? approve : undefined,
      onVideo: showVideo,
      onStatus: (s) => setConn('warn', s),
      onConn: (ok) => {
        if (ok) setConn('ok', isHost ? 'Opponent connected' : 'Connected · waiting for the host');
        else setConn('wait', 'Waiting for opponent');
        if (ok && !isHost) net?.send({ type: 'hello', name: myName });
        if (ok && isHost) broadcast();
        gv.render();
      },
      onData: (msg) => {
        if (isHost) {
          if (msg?.type === 'hello') {
            const nm = cleanName(msg.name, 'Player 2');
            if (approval === 'pending') { askApproval(nm); return; }
            if (approval !== 'yes') { net?.kick(); return; }
            state.names[1] = nm; if (state.cfg) state.cfg.names[1] = nm; gv.render(); broadcast();
          } else if (approval === 'yes') apply(msg);
        } else if (msg?.type === 'state') {
          state.cfg = msg.cfg ? cleanConfig(msg.cfg) : null;
          state.events = cleanEvents(msg.events);
          state.names = [cleanName(msg.names?.[0], 'Player 1'), cleanName(msg.names?.[1], 'Player 2')];
          setConn('ok', 'Opponent connected');
          gv.render();
        }
      },
    });
    setConn('wait', 'Waiting for opponent');
    if (!isHost) setTimeout(() => { if (!net.connected) setConn('warn', 'Host not found: check the link and the password'); }, 20000);
  } catch (e) {
    setConn('err', 'Server unreachable: ' + (e.type || e.message));
  }
}

// ---------- Téléphone = caméra de la cible ----------
async function cameraMode(room, slot) { // room = clé dérivée
  setBg(false);
  $app.innerHTML = '';
  const el = h(`<div class="cam"><video autoplay playsinline muted></video>
    <div class="cam-bar"><button class="ghost" id="sw">Switch lens</button><span id="st">Starting…</span></div></div>`);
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
  try { stream = await getStream(); } catch (e) { stEl.textContent = 'Camera blocked: ' + e.message; return; }
  video.srcObject = stream;
  try { devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); } catch {}
  const curId = stream.getVideoTracks()[0]?.getSettings().deviceId;
  idx = devices.findIndex((d) => d.deviceId === curId);
  if (devices.length < 2) el.querySelector('#sw').hidden = true;
  // Garder l'écran allumé
  const wake = async () => { try { await navigator.wakeLock?.request('screen'); } catch {} };
  wake(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); });

  let cam;
  try { cam = await startCamera({ secret: room, slot, stream, onStatus: (s) => stEl.textContent = s }); }
  catch (e) { stEl.textContent = 'Server unreachable: ' + (e.type || e.message); }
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
  setBg(true);
  const el = h(`<div class="homewrap">
  <section class="hero">
    <div class="hero-in">
      <div class="kicker">Darts · one on one</div>
      <h1 class="hero-t">Dart<span>Duel</span></h1>
      <p class="hero-p">Your board, their board, head to head. Play online with a live feed of each board, or locally on the same one.</p>
      <ul class="hero-f">
        <li><b>Live</b><span>Board feed from your iPhone, webcam and voice</span></li>
        <li><b>501 · Cricket</b><span>Checkout suggestions, score by visit or by dart</span></li>
        <li><b>Stats</b><span>Average, checkout %, 180s, head to head</span></li>
      </ul>
    </div>
    <button class="scroll-cue" id="cue" aria-label="Scroll to the menu"><span>Play</span><svg viewBox="0 0 24 24" class="ic"><path d="M6 9l6 6 6-6"/></svg></button>
  </section>
  <div class="page home" id="menu">
    <label class="field"><span class="lbl">Your name</span><input id="name" value="${esc(store.name)}" placeholder="Name" maxlength="20"></label>
    <section class="card">
      <div class="card-h"><h2>Online game</h2></div>
      <label class="field"><span class="lbl">Game password</span><input id="pwd" type="password" placeholder="At least 8 characters" autocomplete="off"></label>
      <div class="two">
        <button class="primary" id="host">Create a game</button>
        <button class="ghost" id="showjoin">Join a game</button>
      </div>
      <div class="joinrow" ${pendingJoin ? '' : 'hidden'}><input id="code" placeholder="Paste the link you received" value="${pendingJoin ? esc(baseUrl + '#join=' + pendingJoin) : ''}"><button class="primary" id="join">Join</button></div>
      <div class="err" id="perr"></div>
    </section>
    <section class="card">
      <div class="card-h"><h2>Local game</h2></div>
      <div class="two"><button class="ghost" id="local">New game</button>${hasLocal ? '<button class="ghost" id="resume">Resume</button>' : '<span></span>'}</div>
    </section>
    <button class="ghost block" id="stats">Stats</button>
    <p class="foot">Each player opens the site on their computer, then scans the QR code with an iPhone placed next to their board. Headphones prevent echo.</p>
  </div></div>`);
  el.querySelector('#cue').onclick = () => el.querySelector('#menu').scrollIntoView({ behavior: 'smooth' });
  const saveName = () => { store.name = cleanName(el.querySelector('#name').value, ''); };
  const perr = el.querySelector('#perr');
  const getPwd = () => { const p = el.querySelector('#pwd').value; if (p.length < 8) { perr.textContent = 'Pick a password with at least 8 characters.'; el.querySelector('#pwd').focus(); return null; } return p; };
  el.querySelector('#host').onclick = () => { saveName(); const p = getPwd(); if (!p) return; perr.textContent = ''; enterRoom(newRoomSecret(), p, 'A'); };
  el.querySelector('#showjoin').onclick = () => { const r = el.querySelector('.joinrow'); if (!r.hidden && pendingJoin) { el.querySelector('#join').click(); return; } r.hidden = false; el.querySelector('#code').focus(); };
  el.querySelector('#join').onclick = () => {
    saveName();
    const v = el.querySelector('#code').value.trim();
    const r = (v.match(/join=([A-Za-z0-9]{22})/) || v.match(/^([A-Za-z0-9]{22})$/) || [])[1];
    if (!r) { perr.textContent = 'This link is not valid.'; return; }
    const p = getPwd(); if (!p) return;
    perr.textContent = '';
    enterRoom(r, p, 'B');
  };
  el.querySelector('#local').onclick = () => { saveName(); localGame(); };
  el.querySelector('#resume')?.addEventListener('click', () => { try { playLocal(JSON.parse(localStorage.getItem('dd.local'))); } catch { localGame(); } });
  el.querySelector('#stats').onclick = () => statsPage();
  $app.append(el);
  if (pendingJoin) el.querySelector('#menu').scrollIntoView();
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
  const el = h(`<div class="page narrow"><section class="card"><div class="card-h"><h2>Game password</h2></div><label class="field"><input id="pwd" type="password" autocomplete="off"></label><button class="primary block" id="ok">Enter</button></section><button class="ghost" id="back">${icon.back}Home</button></div>`);
  el.querySelector('#ok').onclick = () => { const p = el.querySelector('#pwd').value; if (p) enterRoom(link, p, slot); };
  el.querySelector('#back').onclick = () => { location.href = baseUrl; };
  $app.append(el);
}

// ---------- Routage ----------
const room = params.get('r');
const slot = params.get('s');
if (!window.isSecureContext || !crypto.subtle) $app.innerHTML = '<div class="page narrow"><div class="empty">This site must be opened over HTTPS.</div></div>';
else if (validKey(params.get('k')) && (slot === 'A' || slot === 'B') && params.get('cam') === '1') cameraMode(params.get('k'), slot);
else if (validSecret(room) && (slot === 'A' || slot === 'B')) {
  const key = sessionStorage.getItem('dd.key.' + room);
  if (validKey(key)) onlineGame(key, room, slot); else passwordPage(room, slot);
}
else home();

// Installable app: service worker for offline local games (not on localhost test ports other than the main one).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
}
