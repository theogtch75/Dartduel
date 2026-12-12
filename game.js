// Moteur de jeu : 501 et Cricket, match en N manches gagnantes.
// Event-sourcing : l'état est entièrement recalculé à partir de la liste d'événements.
// Événements :
//   {t:'d', s, m}   une fléchette (s = 0..20 ou 25, m = 1..3). s=0 = raté.
//   {t:'n'}         fin de volée (complète avec des ratés)
//   {t:'tot', v}    501 : total de la volée saisi d'un coup (compte 3 fléchettes)
// Annuler = retirer le dernier événement. Le futur comptage par caméra produira
// exactement les mêmes événements {t:'d'}.

export const CRICKET_NUMS = [20, 19, 18, 17, 16, 15, 25];

export function newConfig({ mode = '501', names = ['Joueur 1', 'Joueur 2'], legsToWin = 3, startScore = 501, doubleOut = true, firstPlayer = 0 } = {}) {
  return { id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36), mode, names, legsToWin, startScore, doubleOut, firstPlayer, createdAt: Date.now() };
}

function emptyStats() {
  return { darts: 0, points: 0, turns: 0, best: 0, n180: 0, n140: 0, n100: 0, coAttempts: 0, coHits: 0, bestCheckout: 0, marks: 0, legsWon: 0 };
}

function newLeg(cfg, starter) {
  const leg = { starter, current: starter, turn: [], turns: [], winner: null };
  if (cfg.mode === '501') leg.remaining = [cfg.startScore, cfg.startScore];
  else { leg.marks = [{}, {}]; leg.points = [0, 0]; for (const n of CRICKET_NUMS) { leg.marks[0][n] = 0; leg.marks[1][n] = 0; } }
  return leg;
}

const isDoubleOutDart = (d) => d.m === 2 && (d.s >= 1 && d.s <= 20 || d.s === 25);
const dartValue = (d) => d.s * d.m;
// finissable en une fléchette sur un double
const onDouble = (r) => (r <= 40 && r >= 2 && r % 2 === 0) || r === 50;

export function compute(cfg, events) {
  const st = { cfg, legsWon: [0, 0], legs: [], stats: [emptyStats(), emptyStats()], winner: null };
  let leg = newLeg(cfg, cfg.firstPlayer);
  st.legs.push(leg);

  const endTurn = (bust = false, total = null) => {
    const p = leg.current;
    const darts = leg.turn;
    const nd = total !== null ? 3 : Math.max(darts.length, 1);
    st.stats[p].darts += total !== null ? 3 : darts.length;
    st.stats[p].turns++;
    let score = 0;
    if (cfg.mode === '501') {
      score = bust ? 0 : (total !== null ? total : darts.reduce((a, d) => a + dartValue(d), 0));
      st.stats[p].points += score;
      st.stats[p].best = Math.max(st.stats[p].best, score);
      if (score === 180) st.stats[p].n180++; else if (score >= 140) st.stats[p].n140++; else if (score >= 100) st.stats[p].n100++;
    }
    leg.turns.push({ player: p, darts: darts.slice(), total, score, bust, nd });
    leg.turn = [];
    if (leg.winner === null) leg.current = 1 - p;
  };

  const winLeg = (p) => {
    leg.winner = p;
    st.legsWon[p]++;
    st.stats[p].legsWon++;
    endTurn();
    if (st.legsWon[p] >= cfg.legsToWin) { st.winner = p; return; }
    leg = newLeg(cfg, (cfg.firstPlayer + st.legs.length) % 2);
    st.legs.push(leg);
  };

  for (const ev of events) {
    if (st.winner !== null) break;
    const p = leg.current;
    if (ev.t === 'n') { endTurn(); continue; }
    if (ev.t === 'tot' && cfg.mode === '501') {
      if (leg.turn.length) continue; // seulement en début de volée
      const v = Math.max(0, Math.min(180, ev.v | 0));
      const rem = leg.remaining[p];
      if (cfg.doubleOut && (onDouble(rem) || v === rem)) st.stats[p].coAttempts++;
      const after = rem - v;
      if (after < 0 || (cfg.doubleOut && after === 1)) { endTurn(true, v); continue; }
      leg.remaining[p] = after;
      if (after === 0) { st.stats[p].coHits++; st.stats[p].bestCheckout = Math.max(st.stats[p].bestCheckout, v); winLegTotal(p, v); continue; }
      endTurn(false, v);
      continue;
    }
    if (ev.t !== 'd') continue;
    const d = { s: ev.s | 0, m: ev.s === 0 ? 1 : Math.max(1, Math.min(ev.s === 25 ? 2 : 3, ev.m | 0)) };
    leg.turn.push(d);
    if (cfg.mode === '501') {
      const remBefore = leg.remaining[p];
      if (!cfg.doubleOut ? false : onDouble(remBefore)) st.stats[p].coAttempts++;
      const after = remBefore - dartValue(d);
      const bust = after < 0 || (cfg.doubleOut && after === 1) || (after === 0 && cfg.doubleOut && !isDoubleOutDart(d));
      if (bust) {
        // on rétablit le score de début de volée
        leg.remaining[p] = remBefore + leg.turn.slice(0, -1).reduce((a, x) => a + dartValue(x), 0);
        endTurn(true);
        continue;
      }
      leg.remaining[p] = after;
      if (after === 0) {
        st.stats[p].coHits++;
        const co = leg.turn.reduce((a, x) => a + dartValue(x), 0);
        st.stats[p].bestCheckout = Math.max(st.stats[p].bestCheckout, co);
        winLeg(p);
        continue;
      }
    } else {
      // Cricket
      if (CRICKET_NUMS.includes(d.s)) {
        const o = 1 - p;
        let hits = d.m;
        const mine = leg.marks[p][d.s];
        const toClose = Math.max(0, 3 - mine);
        const closing = Math.min(hits, toClose);
        leg.marks[p][d.s] = mine + closing;
        const extra = hits - closing;
        if (extra > 0 && leg.marks[o][d.s] < 3) leg.points[p] += extra * d.s;
        st.stats[p].marks += closing + (leg.marks[o][d.s] < 3 ? extra : 0);
        const allClosed = CRICKET_NUMS.every((n) => leg.marks[p][n] >= 3);
        if (allClosed && leg.points[p] >= leg.points[o]) { winLeg(p); continue; }
      }
    }
    if (leg.turn.length >= 3) endTurn();
  }

  function winLegTotal(p, v) {
    // checkout saisi en total : on enregistre la volée puis on gagne la manche
    leg.winner = p;
    st.legsWon[p]++;
    st.stats[p].legsWon++;
    endTurn(false, v);
    if (st.legsWon[p] >= cfg.legsToWin) { st.winner = p; return; }
    leg = newLeg(cfg, (cfg.firstPlayer + st.legs.length) % 2);
    st.legs.push(leg);
  }

  st.leg = leg;
  st.current = leg.current;
  return st;
}

// Résumé de stats d'un joueur pour un match (utilisé pour l'historique)
export function summarize(st, p) {
  const s = st.stats[p];
  return {
    darts: s.darts,
    avg: s.darts ? +(s.points / s.darts * 3).toFixed(2) : 0,
    mpr: s.darts ? +(s.marks / s.darts * 3).toFixed(2) : 0,
    best: s.best, n180: s.n180, n140: s.n140, n100: s.n100,
    coAttempts: s.coAttempts, coHits: s.coHits, bestCheckout: s.bestCheckout,
    points: s.points, marks: s.marks, legsWon: s.legsWon,
  };
}

// Suggestion de finition (501, double out), jusqu'à 3 fléchettes.
const ALL = (() => {
  const a = [];
  for (let s = 20; s >= 1; s--) a.push({ s, m: 3 });
  a.push({ s: 25, m: 2 });
  for (let s = 20; s >= 1; s--) a.push({ s, m: 1 });
  a.push({ s: 25, m: 1 });
  for (let s = 20; s >= 1; s--) a.push({ s, m: 2 });
  return a;
})();
const DOUBLES = [20, 16, 18, 10, 8, 12, 14, 6, 4, 2, 19, 17, 15, 13, 11, 9, 7, 5, 3, 1].map((s) => ({ s, m: 2 })).concat([{ s: 25, m: 2 }]);
export const dartLabel = (d) => d.s === 0 ? 'Raté' : d.s === 25 ? (d.m === 2 ? 'Bull' : '25') : (d.m === 3 ? 'T' : d.m === 2 ? 'D' : '') + d.s;

export function checkout(rem, dartsLeft = 3) {
  if (rem > 170 || rem < 2) return null;
  for (const dbl of DOUBLES) if (dartValue(dbl) === rem) return [dbl];
  if (dartsLeft < 2) return null;
  for (const dbl of DOUBLES) for (const a of ALL) if (dartValue(a) + dartValue(dbl) === rem) return [a, dbl];
  if (dartsLeft < 3) return null;
  for (const dbl of DOUBLES) for (const a of ALL) for (const b of ALL) if (dartValue(a) + dartValue(b) + dartValue(dbl) === rem) return [a, b, dbl];
  return null;
}

// ---------- Validation de tout ce qui arrive du réseau ----------
export const MAX_EVENTS = 3000;
export function cleanName(n, fallback = 'Joueur') {
  const s = typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20) : '';
  return s || fallback;
}
export function cleanEvent(ev) {
  if (!ev || typeof ev !== 'object') return null;
  if (ev.t === 'n') return { t: 'n' };
  if (ev.t === 'tot') { const v = Number(ev.v); return Number.isInteger(v) && v >= 0 && v <= 180 ? { t: 'tot', v } : null; }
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
    legsToWin: Number.isInteger(legs) && legs >= 1 && legs <= 5 ? legs : 3,
    doubleOut: c.doubleOut !== false,
    firstPlayer: c.firstPlayer === 1 ? 1 : 0,
    names: [cleanName(c.names?.[0], 'Joueur 1'), cleanName(c.names?.[1], 'Joueur 2')],
    createdAt: Number(c.createdAt) || Date.now(),
  };
}
