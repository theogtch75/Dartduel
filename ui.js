// Composants d'interface : tableau de score, saisie, fin de match, réglages.
import { compute, summarize, checkout, dartLabel, CRICKET_NUMS, onDouble } from './game.js';
import { t } from './i18n.js';

export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (x, d = 1) => (x || x === 0) && Number.isFinite(x) ? x.toFixed(d) : '–';

export const icon = {
  google: '<svg viewBox="0 0 24 24" class="ic g" aria-hidden="true"><path d="M20.6 12.2c0-.6-.1-1.2-.2-1.8H12v3.4h4.8a4.1 4.1 0 01-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z" fill="#4285F4"/><path d="M12 21c2.4 0 4.5-.8 5.9-2.2l-2.9-2.2c-.8.5-1.8.9-3 .9-2.3 0-4.3-1.6-5-3.7H4v2.3A9 9 0 0012 21z" fill="#34A853"/><path d="M7 13.8a5.4 5.4 0 010-3.5V8H4a9 9 0 000 8.1l3-2.3z" fill="#FBBC05"/><path d="M12 6.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6A9 9 0 004 8l3 2.3c.7-2.1 2.7-3.7 5-3.7z" fill="#EA4335"/></svg>',
  back: '<svg viewBox="0 0 24 24" class="ic"><path d="M15 5l-7 7 7 7"/></svg>',
  undo: '<svg viewBox="0 0 24 24" class="ic"><path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 010 12h-2" transform="translate(0 -6)"/></svg>',
  del: '<svg viewBox="0 0 24 24" class="ic"><path d="M9 6h11v12H9l-6-6z"/><path d="M12 10l4 4m0-4l-4 4"/></svg>',
  mic: '<svg viewBox="0 0 24 24" class="ic"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>',
  micOff: '<svg viewBox="0 0 24 24" class="ic"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3M4 4l16 16"/></svg>',
  lock: '<svg viewBox="0 0 24 24" class="ic"><rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
  keypad: '<svg viewBox="0 0 24 24" class="ic"><rect x="4" y="3" width="4" height="4" rx="1"/><rect x="10" y="3" width="4" height="4" rx="1"/><rect x="16" y="3" width="4" height="4" rx="1"/><rect x="4" y="10" width="4" height="4" rx="1"/><rect x="10" y="10" width="4" height="4" rx="1"/><rect x="16" y="10" width="4" height="4" rx="1"/><rect x="4" y="17" width="4" height="4" rx="1"/><rect x="10" y="17" width="4" height="4" rx="1"/><rect x="16" y="17" width="4" height="4" rx="1"/></svg>',
  darts: '<svg viewBox="0 0 24 24" class="ic"><path d="M5 9v12M12 9v12M19 9v12"/><path d="M3 3l2 6 2-6M10 3l2 6 2-6M17 3l2 6 2-6"/></svg>',
  sound: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9a4 4 0 010 6"/></svg>',
};

// Marques du Cricket dessinées (/, X, cercle barré)
const mark = (n) => {
  if (!n) return '<span class="mk"></span>';
  const l1 = '<line x1="5" y1="19" x2="19" y2="5"/>', l2 = '<line x1="5" y1="5" x2="19" y2="19"/>';
  return `<span class="mk"><svg viewBox="0 0 24 24">${l1}${n >= 2 ? l2 : ''}${n >= 3 ? '<circle cx="12" cy="12" r="10"/>' : ''}</svg></span>`;
};

const IMPOSSIBLE = new Set([163, 166, 169, 172, 173, 175, 176, 178, 179]);
const QUICK = [26, 41, 45, 60, 81, 85, 100, 140, 180];

// ---------- Réglages d'un match (contrôles segmentés) ----------
const seg = (name, opts, val) => `<div class="seg" data-name="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(v) === String(val) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
export function setupForm(d = {}) {
  return `<div class="setup">
    <label class="lbl">${t('Game')}</label>${seg('mode', [['501', '501'], ['301', '301'], ['cricket', 'Cricket']], d.mode || '501')}
    <label class="lbl">${t('First to')}</label>${seg('legs', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [7, '7']], d.legs || 3)}
    <label class="lbl dout">${t('Double out')}</label>${seg('dout', [['1', t('On')], ['0', t('Off')]], '1').replace('class="seg"', 'class="seg dout"')}
    <label class="lbl">${t('Throws first')}</label>${seg('first', [['0', esc(d.p1 || t('Player 1'))], ['1', esc(d.p2 || t('Player 2'))], ...(d.three ? [['2', esc(t('Player 3'))]] : []), ['r', t('Random')]], '0')}
  </div>`;
}
export function wireSegs(root) {
  // Cricket has no double out: hide that setting while Cricket is selected.
  const syncMode = () => { const cr = segVal(root, 'mode') === 'cricket'; root.querySelectorAll('.dout').forEach((e) => { e.hidden = cr; }); };
  root.querySelector('.seg[data-name="mode"]')?.addEventListener('change', syncMode);
  root.querySelectorAll('.seg').forEach((s) => s.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    s.dispatchEvent(new Event('change', { bubbles: true }));
  }));
}
export const segVal = (root, name) => root.querySelector(`.seg[data-name="${name}"] .on`)?.dataset.v;

// ---------- Statistiques comparées ----------
export function statRows(cfg, a, b) {
  const rows = cfg.mode === '501' ? [
    [t('Average'), a.avg, b.avg, 2, 1], [t('First 9'), a.f9, b.f9, 2, 1],
    ['Checkout %', a.coAttempts ? a.coPct : null, b.coAttempts ? b.coPct : null, 1, 1, '%', `${a.coHits}/${a.coAttempts}`, `${b.coHits}/${b.coAttempts}`],
    [t('Best checkout'), a.bestCheckout, b.bestCheckout, 0, 1], [t('Best leg'), a.bestLeg || null, b.bestLeg || null, 0, -1, t(' darts')],
    [t('Highest score'), a.best, b.best, 0, 1], ['180', a.n180, b.n180, 0, 1], ['140+', a.n140, b.n140, 0, 1], ['100+', a.n100, b.n100, 0, 1], ['60+', a.n60, b.n60, 0, 1],
    [t('Darts thrown'), a.darts, b.darts, 0, 0],
  ] : [[t('Marks per round'), a.mpr, b.mpr, 2, 1], [t('Darts thrown'), a.darts, b.darts, 0, 0]];
  return rows.map(([label, x, y, dec, dir, unit = '', sx = '', sy = '']) => {
    const better = dir && x !== null && y !== null && x !== y ? ((x > y) === (dir > 0) ? 0 : 1) : -1;
    const v = (n) => n === null || n === undefined ? '–' : fmt(n, dec) + unit;
    return `<tr><td class="${better === 0 ? 'win' : ''}">${v(x)}${sx ? `<small>${sx}</small>` : ''}</td><th>${label}</th><td class="${better === 1 ? 'win' : ''}">${v(y)}${sy ? `<small>${sy}</small>` : ''}</td></tr>`;
  }).join('');
}

// ---------- Tableau de score + saisie (commun local / en ligne) ----------
// opts: getState() -> {cfg, events}, onEvent(ev), onUndo(), canInput(), onRematch?, onSaveMatch(st)
export function gameView(opts) {
  const root = h('<div class="gv"></div>');
  let mode = localStorage.getItem('dd.input') === 'dart' ? 'dart' : 'visit';
  let typed = '';
  let mult = 1;
  let ask = null; // question complémentaire après un total (finish / fléchettes au double)
  let flash = '';
  let endArmed = false, endT = 0; // End match needs two taps (no browser dialog)

  const send = (ev) => { typed = ''; ask = null; mult = 1; flash = ''; opts.onEvent(ev); };

  function submitVisit(st, v) {
    const { cfg } = st;
    if (!Number.isInteger(v) || v < 0 || v > 180 || IMPOSSIBLE.has(v)) { flash = t('{v} is not possible with 3 darts', { v }); typed = ''; render(); return; }
    const rem = st.leg.remaining[st.current];
    const after = rem - v;
    if (!cfg.doubleOut) { send({ t: 'tot', v, d: after === 0 ? 3 : 3, dd: 0 }); return; }
    const canFinish = rem <= 170 && !!checkout(rem, 3);
    if (after === 0 && canFinish) {
      const ds = [1, 2, 3].filter((k) => checkout(rem, k));
      const askDd = (d) => d === 1 ? send({ t: 'tot', v, d, dd: 1 }) : (ask = { title: t('Darts at a double'), opts: Array.from({ length: d }, (_, i) => i + 1), pick: (dd) => send({ t: 'tot', v, d, dd }) }, render());
      if (ds.length === 1) askDd(ds[0]);
      else { ask = { title: t('Darts to check out'), opts: ds, pick: askDd }; render(); }
      return;
    }
    if (canFinish && (after <= 50)) { ask = { title: t('Darts at a double'), opts: [0, 1, 2, 3], pick: (dd) => send({ t: 'tot', v, d: 3, dd }) }; render(); return; }
    send({ t: 'tot', v, d: 3, dd: 0 });
  }

  // Clavier : chiffres, Entrée, Retour arrière
  const onKey = (e) => {
    if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (e.target.closest?.('input, textarea')) return;
    const st = lastSt; if (!st || st.winner !== null || !opts.canInput()) return;
    if (st.cfg.mode !== '501' || mode !== 'visit' || ask) return;
    if (/^[0-9]$/.test(e.key) && typed.length < 3) { typed += e.key; flash = ''; render(); }
    else if (e.key === 'Backspace') { typed = typed.slice(0, -1); render(); }
    else if (e.key === 'Enter' && typed) submitVisit(st, +typed);
    else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', onKey);
  let lastSt = null;

  function board(st) {
    const { cfg, leg } = st;
    const playing = st.winner === null;
    return `<div class="board n${cfg.names.length}">${cfg.names.map((_, p) => {
      const s = summarize(st, p);
      const active = playing && p === st.current;
      const pips = Array.from({ length: cfg.legsToWin }, (_, i) => `<i class="${i < st.legsWon[p] ? 'on' : ''}"></i>`).join('');
      const lastTurn = [...leg.turns].reverse().find((t) => t.player === p);
      let main, sub, extra = '';
      if (cfg.mode === '501') {
        const rem = leg.remaining[p];
        main = rem;
        // Average of the current leg (the match average is in the match stats).
        const mine = leg.turns.filter((x) => x.player === p);
        const legDarts = mine.reduce((a, x) => a + x.nd, 0);
        const legAvg = legDarts ? mine.reduce((a, x) => a + x.score, 0) / legDarts * 3 : 0;
        sub = `<span>${t('Avg')} <b>${fmt(legAvg, 1)}</b></span><span>${t('Darts')} <b>${leg.darts[p] + (active ? leg.turn.length : 0)}</b></span><span>${t('Last')} <b>${lastTurn ? (lastTurn.bust ? t('Bust') : lastTurn.score) : '–'}</b></span>`;
        // Finish shown for every player as soon as it exists, not only on their turn.
        const co = cfg.doubleOut && playing ? checkout(rem, active ? 3 - leg.turn.length : 3) : null;
        extra = `<div class="route">${co ? co.map((d) => `<span>${dartLabel(d)}</span>`).join('') : ''}</div>`;
      } else {
        main = leg.points[p];
        sub = `<span>MPR <b>${fmt(s.mpr, 2)}</b></span><span>${t('Darts')} <b>${leg.darts[p] + (active ? leg.turn.length : 0)}</b></span>`;
      }
      const turn = active && leg.turn.length ? `<div class="turn">${[0, 1, 2].map((i) => `<span class="${leg.turn[i] ? 'f' : ''}">${leg.turn[i] ? dartLabel(leg.turn[i]) : ''}</span>`).join('')}</div>` : '<div class="turn"></div>';
      return `<div class="pl ${active ? 'active' : ''} ${st.winner === p ? 'won' : ''}">
        <div class="pl-top"><span class="pl-name">${esc(cfg.names[p])}</span><span class="pips" title="${t('Legs won')}">${pips}</span></div>
        <div class="pl-score">${main}</div>
        <div class="pl-sub">${sub}</div>
        ${turn}${extra}
      </div>`;
    }).join('')}</div>`;
  }

  function cricketTable(st) {
    const { leg } = st;
    const N = leg.marks.length;
    return `<table class="cricket n${N}">${CRICKET_NUMS.map((n) => {
      const dead = leg.marks.every((m) => m[n] >= 3);
      const lbl = `<th>${n === 25 ? 'Bull' : n}</th>`;
      const cells = leg.marks.map((m) => `<td>${mark(m[n])}</td>`);
      return `<tr class="${dead ? 'dead' : ''}">${N === 2 ? cells[0] + lbl + cells[1] : lbl + cells.join('')}</tr>`;
    }).join('')}</table>`;
  }

  function sheet(st) {
    // Feuille de match de la manche en cours : score de chaque volée et reste
    const { cfg, leg } = st;
    if (cfg.mode !== '501' || cfg.names.length !== 2) return '';
    const rows = [[], []];
    const rem = [cfg.startScore, cfg.startScore];
    for (const t of leg.turns) { rem[t.player] -= t.score; rows[t.player].push({ s: t.bust ? 'Bust' : t.score, r: rem[t.player] }); }
    const n = Math.max(rows[0].length, rows[1].length);
    if (!n) return '';
    let html = '';
    for (let i = n - 1; i >= Math.max(0, n - 6); i--) {
      const a = rows[0][i], b = rows[1][i];
      html += `<tr><td>${a ? a.s : ''}</td><td class="r">${a ? a.r : ''}</td><th>${(i + 1) * 3}</th><td class="r">${b ? b.r : ''}</td><td>${b ? b.s : ''}</td></tr>`;
    }
    return `<table class="sheet"><thead><tr><th class="l" colspan="2">${esc(cfg.names[0])}</th><th>${t('Darts')}</th><th class="r2" colspan="2">${esc(cfg.names[1])}</th></tr></thead><tbody>${html}</tbody></table>`;
  }

  function inputArea(st) {
    const { cfg, leg } = st;
    const can = opts.canInput();
    const dis = can ? '' : 'disabled';
    const undoBtn = `<button class="ghost" id="undo" ${!opts.getState().events.length || !can || (opts.canUndo && !opts.canUndo()) ? 'disabled' : ''} ${opts.canUndo && !opts.canUndo() ? `title="${t('You can only undo your own score')}"` : ''}>${icon.undo}${t('Undo')}</button>${opts.onEnd ? `<button class="primary end-m ${endArmed ? 'armed' : ''}" id="endm">${endArmed ? t('Tap again to end') : t('End match')}</button>` : ''}`;
    if (ask) {
      return `<div class="ask"><div class="ask-t">${ask.title}</div><div class="ask-o">${ask.opts.map((o) => `<button data-ask="${o}">${o}</button>`).join('')}</div><button class="ghost" id="askcancel">${t('Back')}</button></div>`;
    }
    const switcher = cfg.mode === '501' ? `<div class="seg small icons" id="modesw"><button data-v="visit" class="${mode === 'visit' ? 'on' : ''}" title="${t('Enter visit total')}" aria-label="${t('Enter visit total')}">${icon.keypad}</button><button data-v="dart" class="${mode === 'dart' ? 'on' : ''}" title="${t('Enter each dart')}" aria-label="${t('Enter each dart')}">${icon.darts}</button></div>` : '';
    if (cfg.mode === '501' && mode === 'visit') {
      return `${switcher}
        <div class="entry"><span class="entry-v ${typed ? '' : 'ph'}">${typed || t('Score')}</span><span class="entry-msg">${esc(flash)}</span></div>
        <div class="quick">${QUICK.map((q) => `<button data-q="${q}" ${dis}>${q}</button>`).join('')}</div>
        <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => `<button data-k="${k}" ${dis}>${k}</button>`).join('')}<button data-k="del" ${dis}>${icon.del}</button><button data-k="0" ${dis}>0</button><button data-k="ok" class="ok" ${dis || (typed ? '' : 'disabled')}>OK</button></div>
        <div class="row-actions">${undoBtn}<span class="hint">${t('Keyboard: score + Enter')}</span></div>`;
    }
    const nums = cfg.mode === '501' ? Array.from({ length: 20 }, (_, i) => i + 1) : [20, 19, 18, 17, 16, 15];
    return `${switcher}
      <div class="mult">${[1, 2, 3].map((m) => `<button data-m="${m}" class="${mult === m ? 'on' : ''} m${m}" ${dis}>${[t('Single'), t('Double'), t('Treble')][m - 1]}</button>`).join('')}</div>
      <div class="pad ${cfg.mode === 'cricket' ? 'cr' : ''}">${nums.map((n) => `<button data-s="${n}" ${dis}>${n}</button>`).join('')}<button data-s="25" ${dis || (mult === 3 ? 'disabled' : '')}>${mult === 2 ? 'Bull' : '25'}</button><button data-s="0" class="miss" ${dis}>${t('Miss')}</button></div>
      <div class="row-actions">${undoBtn}<button class="ghost" id="next" ${!can || !leg.turn.length ? 'disabled' : ''}>${t('End visit')}</button></div>`;
  }

  // Stats du match en direct (repliables)
  function liveStats(st, forceOpen) {
    if (st.cfg.names.length !== 2) return '';
    const open = forceOpen || localStorage.getItem('dd.live') !== '0';
    const head = `<span>${esc(st.cfg.names[0])}</span><b>${t('Match stats')}</b><span>${esc(st.cfg.names[1])}</span>`;
    const table = `<table class="cmp">${statRows(st.cfg, summarize(st, 0), summarize(st, 1))}</table>`;
    // Always-open panel (local game): a plain block so the table can stretch to the panel height.
    if (forceOpen) return `<section class="live fixed"><summary>${head}</summary>${table}</section>`;
    return `<details class="live" id="live" ${open ? 'open' : ''}><summary>${head}</summary>
      ${table}</details>`;
  }

  function saveBar() {
    if (!opts.askSave) return '';
    const v = opts.askSave();
    if (v === null) return `<div class="savebar"><span>${t('Save this match to your stats?')}</span><div class="two"><button class="primary" id="svyes">${t('Save')}</button><button class="ghost" id="svno">${t('Don’t save')}</button></div></div>`;
    return `<div class="savebar done"><span>${v ? t('Saved to your stats') : t('Not saved')}</span></div>`;
  }
  function endPanel(st) {
    const { cfg } = st;
    const w = st.winner;
    if (cfg.names.length !== 2) {
      // 3 players: legs won and the main average for each.
      const rows = cfg.names.map((n, i) => { const s = summarize(st, i); return `<tr><th>${esc(n)}</th><td>${st.legsWon[i]}</td><td>${cfg.mode === 'cricket' ? fmt(s.mpr, 2) + ' MPR' : fmt(s.avg, 1) + ' ' + t('avg')}</td></tr>`; }).join('');
      return `<div class="end">
      <div class="end-head"><div class="end-title">${t('{name} wins', { name: esc(cfg.names[w]) })}</div></div>
      ${saveBar()}<table class="cmp three">${rows}</table>
      <div class="row-actions">${opts.onRematch ? `<button class="primary" id="rematch">${t('Rematch')}</button>` : `<span class="hint">${t('The host starts the rematch')}</span>`}<button class="ghost" id="undo" ${opts.canInput() && !(opts.canUndo && !opts.canUndo()) ? '' : 'disabled'}>${icon.undo}${t('Undo last entry')}</button></div>
    </div>`;
    }
    const a = summarize(st, 0), b = summarize(st, 1);
    return `<div class="end">
      <div class="end-head"><div class="end-title">${t('{name} wins', { name: esc(cfg.names[w]) })}</div><div class="end-score"><span>${esc(cfg.names[0])}</span><b>${st.legsWon[0]}</b><i>–</i><b>${st.legsWon[1]}</b><span>${esc(cfg.names[1])}</span></div></div>
      ${saveBar()}<table class="cmp">${statRows(cfg, a, b)}</table>
      <div class="row-actions">${opts.onRematch ? `<button class="primary" id="rematch">${t('Rematch')}</button>` : `<span class="hint">${t('The host starts the rematch')}</span>`}<button class="ghost" id="undo" ${opts.canInput() && !(opts.canUndo && !opts.canUndo()) ? '' : 'disabled'}>${icon.undo}${t('Undo last entry')}</button></div>
    </div>`;
  }

  function render() {
    const { cfg, events } = opts.getState();
    if (!cfg) { root.innerHTML = `<div class="empty">${t('Waiting for the host…')}</div>`; return; }
    const st = compute(cfg, events);
    lastSt = st;
    if (st.winner !== null && !opts.askSave) opts.onSaveMatch?.(st);
    opts.onState?.(st);
    const head = `<div class="gv-head"><span>${cfg.mode === 'cricket' ? 'Cricket' : cfg.startScore + (cfg.doubleOut ? ' · ' + t('double out') : '')}</span><span>${t('First to {n}', { n: cfg.legsToWin })}</span><span>${t('Leg {n}', { n: st.legs.length })}</span></div>`;
    if (opts.statsEl) {
      // Split layout (local game): stats and match sheet on the left, score and input on the right.
      root.innerHTML = `${head}${board(st)}${st.winner !== null ? endPanel(st) : `<div class="input">${inputArea(st)}</div>`}`;
      opts.statsEl.innerHTML = `${cfg.mode === 'cricket' ? cricketTable(st) : ''}${st.winner !== null ? '' : liveStats(st, true)}${st.winner !== null ? '' : `<div class="lsheet">${sheet(st)}</div>`}`;
      opts.statsEl.querySelector('#live')?.addEventListener('toggle', (e) => localStorage.setItem('dd.live', e.target.open ? '1' : '0'));
    } else {
      root.innerHTML = `${head}${board(st)}${cfg.mode === 'cricket' ? cricketTable(st) : ''}
      ${st.winner !== null ? endPanel(st) : `<div class="input">${inputArea(st)}</div>${liveStats(st)}${sheet(st)}`}`;
    }
    wire(st);
  }

  function wire(st) {
    const $ = (s) => root.querySelector(s);
    $('#undo')?.addEventListener('click', () => { ask = null; typed = ''; opts.onUndo(); });
    $('#endm')?.addEventListener('click', () => {
      clearTimeout(endT);
      if (endArmed) { endArmed = false; opts.onEnd(); return; }
      endArmed = true; render();
      endT = setTimeout(() => { endArmed = false; if (root.isConnected) render(); }, 4000);
    });
    $('#live')?.addEventListener('toggle', (e) => localStorage.setItem('dd.live', e.target.open ? '1' : '0'));
    $('#rematch')?.addEventListener('click', () => opts.onRematch());
    $('#svyes')?.addEventListener('click', () => opts.onSaveChoice(true, st));
    $('#svno')?.addEventListener('click', () => opts.onSaveChoice(false, st));
    $('#next')?.addEventListener('click', () => send({ t: 'n' }));
    $('#askcancel')?.addEventListener('click', () => { ask = null; render(); });
    root.querySelectorAll('[data-ask]').forEach((b) => b.onclick = () => ask.pick(+b.dataset.ask));
    $('#modesw')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; mode = b.dataset.v; localStorage.setItem('dd.input', mode); render(); });
    root.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => submitVisit(st, +b.dataset.q));
    root.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => {
      const k = b.dataset.k;
      if (k === 'del') typed = typed.slice(0, -1);
      else if (k === 'ok') { if (typed) submitVisit(st, +typed); return; }
      else if (typed.length < 3) typed += k;
      flash = ''; render();
    });
    root.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { mult = mult === +b.dataset.m ? 1 : +b.dataset.m; render(); });
    root.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => { const s = +b.dataset.s; send({ t: 'd', s, m: s === 0 ? 1 : mult }); });
  }

  render();
  return { el: root, render };
}

export { onDouble };

// Dropdown in the site's style instead of the browser's own menu (Safari's looks out of place).
// Keeps the <select> as the source of truth (hidden), so forms read .value and get 'change' as before.
export function niceSelect(sel, { search = false, placeholder = '' } = {}) {
  sel.classList.add('ns-native');
  sel.tabIndex = -1;
  const w = h(`<div class="ns"><button type="button" class="ns-btn" aria-haspopup="listbox" aria-expanded="false"><span class="ns-val"></span><svg class="ns-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <div class="ns-pop" hidden>${search ? `<input class="ns-q" placeholder="${t('Search')}" autocomplete="off" spellcheck="false">` : ''}<ul class="ns-list" role="listbox"></ul></div></div>`);
  sel.after(w);
  const btn = w.querySelector('.ns-btn'), pop = w.querySelector('.ns-pop'), list = w.querySelector('.ns-list'), q = w.querySelector('.ns-q');
  const opts = () => [...sel.options].filter((o) => o.value !== '');
  const sync = () => { const o = sel.selectedOptions[0]; const v = o && o.value !== '' ? o.textContent : (placeholder || o?.textContent || ''); w.querySelector('.ns-val').textContent = v; btn.classList.toggle('ph', !o || o.value === ''); };
  let hi = 0;
  const render = () => {
    const f = (q?.value || '').trim().toLowerCase();
    // Best matches first: the name starts with the search, then a word in it does, then it just contains it.
    const name = (o) => o.textContent.toLowerCase().replace(/^[^a-z0-9]+/, '');
    const rank = (o) => { const n = name(o); return n.startsWith(f) ? 0 : n.split(/[\s\-(]+/).some((w) => w.startsWith(f)) ? 1 : 2; };
    const items = opts().filter((o) => !f || o.textContent.toLowerCase().includes(f)).map((o, i) => [o, f ? rank(o) : 0, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([o]) => o);
    hi = Math.max(0, Math.min(hi, items.length - 1));
    list.innerHTML = items.length ? items.map((o, i) => `<li role="option" data-v="${esc(o.value)}" class="${o.selected ? 'sel' : ''} ${i === hi ? 'hi' : ''}" aria-selected="${o.selected}">${esc(o.textContent)}</li>`).join('') : `<li class="none">${t('No match')}</li>`;
  };
  const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); w.classList.remove('open'); };
  const open = () => {
    pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); w.classList.add('open');
    if (q) q.value = '';
    hi = Math.max(0, opts().findIndex((o) => o.selected));
    render();
    (q || btn).focus();
    list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  };
  const pick = (v) => { sel.value = v; sync(); close(); sel.dispatchEvent(new Event('change', { bubbles: true })); btn.focus(); };
  btn.onclick = () => (pop.hidden ? open() : close());
  list.onclick = (e) => { const li = e.target.closest('li[data-v]'); if (li) pick(li.dataset.v); };
  const keys = (e) => {
    const items = [...list.querySelectorAll('li[data-v]')];
    if (e.key === 'Escape') { close(); btn.focus(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (pop.hidden) { open(); return; } hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(1, items.length); items.forEach((li, i) => li.classList.toggle('hi', i === hi)); items[hi]?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && !pop.hidden) { e.preventDefault(); if (items[hi]) pick(items[hi].dataset.v); }
  };
  w.addEventListener('keydown', keys);
  q?.addEventListener('input', () => { hi = 0; render(); });
  document.addEventListener('pointerdown', (e) => { if (!w.contains(e.target)) close(); });
  sel.addEventListener('change', sync);
  sync();
  return w;
}
