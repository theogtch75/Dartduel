// Moteur de jeu : 501/301 et Cricket, match en N manches gagnantes.
// Event-sourcing : l'état est entièrement recalculé à partir de la liste d'événements.
// Événements :
//   {t:'d', s, m}         une fléchette (s = 0..20 ou 25, m = 1..3). s=0 = ratée.
//   {t:'n'}               fin de volée (le reste compte comme raté)
//   {t:'tot', v, d, dd}   501 : total de la volée (v), fléchettes utilisées si finish (d, 1..3),
//                         fléchettes tentées sur un double (dd, 0..3)
// Annuler = retirer le dernier événement. Le futur comptage par caméra produira
// exactement les mêmes événements {t:'d'}.

export const CRICKET_NUMS = [20, 19, 18, 17, 16, 15, 25];

export function newConfig({ mode = '501', names = ['Player 1', 'Player 2'], legsToWin = 3, startScore = 501, doubleOut = true, firstPlayer = 0 } = {}) {
  return { id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36), mode, names, legsToWin, startScore, doubleOut, firstPlayer, createdAt: Date.now() };
}

function emptyStats() {
  return {
    darts: 0, points: 0, turns: 0, best: 0, n180: 0, n140: 0, n100: 0, n60: 0,
    f9Points: 0, f9Darts: 0, coAttempts: 0, coHits: 0, bestCheckout: 0,
    marks: 0, legsWon: 0, wonLegDarts: [],
  };
}

function newLeg(cfg, starter) {
  const N = cfg.names.length;
  const arr = (v) => Array.from({ length: N }, () => (typeof v === 'function' ? v() : v));
  const leg = { starter, current: starter, turn: [], turns: [], winner: null, darts: arr(0), visits: arr(0) };
  if (cfg.mode === '501') leg.remaining = arr(cfg.startScore);
  else { leg.marks = arr(() => Object.fromEntries(CRICKET_NUMS.map((n) => [n, 0]))); leg.points = arr(0); }
  return leg;
}

const isDoubleOutDart = (d) => d.m === 2 && ((d.s >= 1 && d.s <= 20) || d.s === 25);
export const dartValue = (d) => d.s * d.m;
// finissable en une fléchette sur un double
export const onDouble = (r) => (r <= 40 && r >= 2 && r % 2 === 0) || r === 50;

export function compute(cfg, events) {
  const N = cfg.names.length; // 2 or 3 players
  const st = { cfg, legsWon: Array(N).fill(0), legs: [], stats: Array.from({ length: N }, emptyStats), winner: null };
  let leg = newLeg(cfg, cfg.firstPlayer);
  st.legs.push(leg);

  // Clôture de la volée du joueur courant
  const endTurn = ({ bust = false, total = null, nd = null } = {}) => {
    const p = leg.current;
    const s = st.stats[p];
    const darts = leg.turn;
    const n = nd ?? darts.length;
    s.darts += n;
    s.turns++;
    leg.darts[p] += n;
    let score = 0;
    if (cfg.mode === '501') {
      score = bust ? 0 : (total ?? darts.reduce((a, d) => a + dartValue(d), 0));
      s.points += score;
      if (leg.visits[p] < 3) { s.f9Points += score; s.f9Darts += n; }
      s.best = Math.max(s.best, score);
      if (score === 180) s.n180++; else if (score >= 140) s.n140++; else if (score >= 100) s.n100++; else if (score >= 60) s.n60++;
    }
    leg.visits[p]++;
    leg.turns.push({ player: p, darts: darts.slice(), total, score, bust, nd: n });
    leg.turn = [];
    if (leg.winner === null) leg.current = (p + 1) % N;
  };

  const winLeg = (p, turnOpts) => {
    leg.winner = p;
    st.legsWon[p]++;
    st.stats[p].legsWon++;
    endTurn(turnOpts);
    st.stats[p].wonLegDarts.push(leg.darts[p]);
    if (st.legsWon[p] >= cfg.legsToWin) { st.winner = p; return; }
    leg = newLeg(cfg, (cfg.firstPlayer + st.legs.length) % N);
    st.legs.push(leg);
  };

  for (const ev of events) {
    if (st.winner !== null) break;
    const p = leg.current;
    const s = st.stats[p];
    if (ev.t === 'n') { endTurn(); continue; }
    if (ev.t === 'tot') {
      if (cfg.mode !== '501' || leg.turn.length) continue; // seulement en début de volée
      const v = Math.max(0, Math.min(180, ev.v | 0));
      const rem = leg.remaining[p];
      const after = rem - v;
      const dd = Math.max(0, Math.min(3, ev.dd | 0));
      if (after === 0 && cfg.doubleOut && !checkout(rem, 3)) { endTurn({ bust: true, total: v, nd: 3 }); continue; }
      if (after < 0 || (cfg.doubleOut && after === 1)) { if (cfg.doubleOut) s.coAttempts += dd; endTurn({ bust: true, total: v, nd: 3 }); continue; }
      leg.remaining[p] = after;
      if (after === 0) {
        if (cfg.doubleOut) { s.coAttempts += Math.max(1, dd); s.coHits++; }
        s.bestCheckout = Math.max(s.bestCheckout, v);
        winLeg(p, { total: v, nd: Math.max(1, Math.min(3, ev.d | 0 || 3)) });
        continue;
      }
      if (cfg.doubleOut) s.coAttempts += dd;
      endTurn({ total: v, nd: 3 });
      continue;
    }
    if (ev.t !== 'd') continue;
    const d = { s: ev.s | 0, m: ev.s === 0 ? 1 : Math.max(1, Math.min(ev.s === 25 ? 2 : 3, ev.m | 0)) };
    leg.turn.push(d);
    if (cfg.mode === '501') {
      const remBefore = leg.remaining[p];
      if (cfg.doubleOut && onDouble(remBefore)) s.coAttempts++;
      const after = remBefore - dartValue(d);
      const bust = after < 0 || (cfg.doubleOut && after === 1) || (after === 0 && cfg.doubleOut && !isDoubleOutDart(d));
      if (bust) {
        leg.remaining[p] = remBefore + leg.turn.slice(0, -1).reduce((a, x) => a + dartValue(x), 0);
        endTurn({ bust: true });
        continue;
      }
      leg.remaining[p] = after;
      if (after === 0) {
        if (cfg.doubleOut) s.coHits++;
        s.bestCheckout = Math.max(s.bestCheckout, leg.turn.reduce((a, x) => a + dartValue(x), 0));
        winLeg(p);
        continue;
      }
    } else {
      if (CRICKET_NUMS.includes(d.s)) {
        const others = [...Array(N).keys()].filter((i) => i !== p);
        const mine = leg.marks[p][d.s];
        const closing = Math.min(d.m, Math.max(0, 3 - mine));
        leg.marks[p][d.s] = mine + closing;
        const extra = d.m - closing;
        const scoring = extra > 0 && others.some((o) => leg.marks[o][d.s] < 3);
        if (scoring) leg.points[p] += extra * d.s;
        s.marks += closing + (scoring ? extra : 0);
        const allClosed = CRICKET_NUMS.every((n) => leg.marks[p][n] >= 3);
        if (allClosed && others.every((o) => leg.points[p] >= leg.points[o])) { winLeg(p); continue; }
      }
    }
    if (leg.turn.length >= 3) endTurn();
  }

  st.leg = leg;
  st.current = leg.current;
  return st;
}

// Résumé de stats d'un joueur pour un match (utilisé pour l'affichage et l'historique)
export function summarize(st, p) {
  const s = st.stats[p];
  const r2 = (x) => Math.round(x * 100) / 100;
  return {
    darts: s.darts,
    avg: s.darts ? r2(s.points / s.darts * 3) : 0,
    f9: s.f9Darts ? r2(s.f9Points / s.f9Darts * 3) : 0,
    mpr: s.darts ? r2(s.marks / s.darts * 3) : 0,
    best: s.best, n180: s.n180, n140: s.n140, n100: s.n100, n60: s.n60,
    coAttempts: s.coAttempts, coHits: s.coHits, bestCheckout: s.bestCheckout,
    coPct: s.coAttempts ? Math.round(s.coHits / s.coAttempts * 1000) / 10 : 0,
    bestLeg: s.wonLegDarts.length ? Math.min(...s.wonLegDarts) : 0,
    avgLeg: s.wonLegDarts.length ? r2(s.wonLegDarts.reduce((a, b) => a + b, 0) / s.wonLegDarts.length) : 0,
    points: s.points, marks: s.marks, legsWon: s.legsWon,
    f9Points: s.f9Points, f9Darts: s.f9Darts, wonLegDarts: s.wonLegDarts.slice(),
  };
}

// ---------- Propositions de finish (double out) ----------
const T = (s) => ({ s, m: 3 }), S = (s) => ({ s, m: 1 }), D = (s) => ({ s, m: 2 });
const BULL = { s: 25, m: 2 }, OUTER = { s: 25, m: 1 };
export const dartLabel = (d) => d.s === 0 ? '—' : d.s === 25 ? (d.m === 2 ? 'Bull' : '25') : (d.m === 3 ? 'T' : d.m === 2 ? 'D' : '') + d.s;

// Finitions en 2 fléchettes avec une treble, d'après les tables de checkout usuelles.
const TWO_TREBLE = {
  61: [15, 8], 62: [10, 16], 63: [13, 12], 64: [16, 8], 65: [19, 4], 66: [10, 18], 67: [17, 8], 68: [20, 4], 69: [19, 6], 70: [18, 8],
  71: [13, 16], 72: [16, 12], 73: [19, 8], 74: [14, 16], 75: [17, 12], 76: [20, 8], 77: [19, 10], 78: [18, 12], 79: [19, 11], 80: [20, 10],
  81: [19, 12], 82: [14, 20], 83: [17, 16], 84: [20, 12], 85: [15, 20], 86: [18, 16], 87: [17, 18], 88: [20, 14], 89: [19, 16], 90: [20, 15],
  91: [17, 20], 92: [20, 16], 93: [19, 18], 94: [18, 20], 95: [19, 19], 96: [20, 18], 97: [19, 20], 98: [20, 19], 100: [20, 20],
  101: [17, 25], 104: [18, 25], 107: [19, 25], 110: [20, 25],
};

function oneDart(r) { return r === 50 ? [BULL] : (r >= 2 && r <= 40 && r % 2 === 0 ? [D(r / 2)] : null); }
function twoDarts(r) {
  if (r <= 40 && r % 2 === 1 && r >= 3) { // impair : on laisse le plus grand double « puissance de 2 »
    for (const left of [32, 16, 8, 4, 2]) if (r - left >= 1 && r - left <= 20) return [S(r - left), D(left / 2)];
  }
  if (r >= 41 && r <= 60) { const left = r - 32 <= 20 ? 32 : 40; return [S(r - left), D(left / 2)]; }
  const t = TWO_TREBLE[r];
  if (t) return [T(t[0]), t[1] === 25 ? BULL : D(t[1])];
  return null;
}
export function checkout(rem, dartsLeft = 3) {
  if (rem < 2 || rem > 170) return null;
  const one = oneDart(rem);
  if (one && (rem <= 40 || dartsLeft === 1)) return one;
  if (dartsLeft === 1) return null;
  const two = twoDarts(rem);
  if (two) return two;
  if (one) return one; // 50 : Bull
  if (dartsLeft === 2) return null;
  for (const first of [T(20), T(19), T(18), T(17), BULL, OUTER]) {
    const r2 = rem - dartValue(first);
    const rest = r2 <= 40 && oneDart(r2) ? oneDart(r2) : twoDarts(r2) || oneDart(r2);
    if (rest) return [first, ...rest];
  }
  return null;
}

// ---------- Validation de tout ce qui arrive du réseau ----------
export const MAX_EVENTS = 3000;
export function cleanName(n, fallback = 'Player') {
  const s = typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20) : '';
  return s || fallback;
}
export function cleanEvent(ev) {
  if (!ev || typeof ev !== 'object') return null;
  if (ev.t === 'n') return { t: 'n' };
  if (ev.t === 'tot') {
    const v = Number(ev.v), d = Number(ev.d ?? 3), dd = Number(ev.dd ?? 0);
    if (!Number.isInteger(v) || v < 0 || v > 180 || !Number.isInteger(d) || d < 1 || d > 3 || !Number.isInteger(dd) || dd < 0 || dd > 3) return null;
    return { t: 'tot', v, d, dd };
  }
  if (ev.t === 'd') {
    const s = Number(ev.s), m = Number(ev.m);
    if (!Number.isInteger(s) || !Number.isInteger(m) || !((s >= 0 && s <= 20) || s === 25) || m < 1 || m > 3 || (s === 25 && m > 2)) return null;
    return { t: 'd', s, m: s === 0 ? 1 : m };
  }
  return null;
}
export function cleanEvents(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_EVENTS).map(cleanEvent).filter(Boolean);
}
export function cleanConfig(c) {
  if (!c || typeof c !== 'object') return null;
  const legs = Number(c.legsToWin);
  return {
    id: typeof c.id === 'string' && /^[a-z0-9]{1,40}$/.test(c.id) ? c.id : 'x' + Date.now().toString(36),
    mode: c.mode === 'cricket' ? 'cricket' : '501',
    startScore: Number(c.startScore) === 301 ? 301 : 501,
    legsToWin: Number.isInteger(legs) && legs >= 1 && legs <= 7 ? legs : 3,
    doubleOut: c.doubleOut !== false,
    // 1 to 3 players (anything else falls back to 2).
    names: [...Array(Array.isArray(c.names) && c.names.length >= 1 && c.names.length <= 3 ? c.names.length : 2).keys()].map((i) => cleanName(c.names?.[i], 'Player ' + (i + 1))),
    firstPlayer: Number.isInteger(c.firstPlayer) && c.firstPlayer >= 0 && c.firstPlayer < (Array.isArray(c.names) && c.names.length >= 1 && c.names.length <= 3 ? c.names.length : 2) ? c.firstPlayer : 0,
    createdAt: Number(c.createdAt) || Date.now(),
  };
}
