// Google sign-in + stats sync, without the Firebase SDK (no third-party script on the page).
// 1. Sign-in: OpenID Connect with Google in the same tab (response_type=id_token, random nonce + state).
//    Back on the page, the token is checked (state, nonce, audience, issuer, expiry), then exchanged
//    with Firebase Auth (REST, which verifies Google's signature) for a Firebase session.
// 2. Data: Firestore REST API, users/{uid}/matches/{matchId}; the rules only let a user touch their own data.
// The match list stays in localStorage (works offline, guest play unchanged); the cloud copy is merged in.
import { CLOUD } from './cloud-config.js';
import { cleanName } from './game.js';

export const cloudEnabled = !!(CLOUD.apiKey && CLOUD.projectId && CLOUD.clientId);
const ACCT = 'dd.acct', PENDING = 'dd.pending', OAUTH = 'dd.oauth';
const ID_RE = /^[a-z0-9]{1,40}$/;
const DB = () => `projects/${CLOUD.projectId}/databases/(default)/documents`;
const API = 'https://firestore.googleapis.com/v1/';
// The page sends no Referer by default; Google API calls send only the origin, so the API key can be
// restricted to this site in Google Cloud.
const gfetch = (url, opt = {}) => fetch(url, { referrerPolicy: 'strict-origin', cache: 'no-store', credentials: 'omit', ...opt });

const rand = () => { const b = crypto.getRandomValues(new Uint8Array(24)); return btoa(String.fromCharCode(...b)).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]); };
// Always the app's folder (…/Dartduel/), even if the page was opened as …/index.html: must match Google's allow-list exactly.
const redirectUri = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const readJSON = (k, store = localStorage) => { try { return JSON.parse(store.getItem(k) || 'null'); } catch { return null; } };

// ---------- Session ----------
let acct = readJSON(ACCT);
if (!acct || typeof acct.uid !== 'string' || typeof acct.refreshToken !== 'string') acct = null;
export const account = () => (acct ? { uid: acct.uid, name: acct.name, email: acct.email, username: acct.username || '', country: acct.country || '' } : null);
const saveAcct = () => (acct ? localStorage.setItem(ACCT, JSON.stringify(acct)) : localStorage.removeItem(ACCT));

export function signIn() {
  const nonce = rand(), state = rand();
  sessionStorage.setItem(OAUTH, JSON.stringify({ nonce, state, at: Date.now() }));
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({ client_id: CLOUD.clientId, redirect_uri: redirectUri(), response_type: 'id_token', scope: 'openid email profile', nonce, state, prompt: 'select_account' });
  location.assign(u.href);
}

export function signOut() {
  acct = null; saveAcct();
  localStorage.removeItem(PENDING);
}

// True if the URL hash is a sign-in answer from Google (the caller strips it from the address bar).
export const isAuthReturn = (p) => p.has('state') && (p.has('id_token') || p.has('error'));

function jwtPayload(jwt) {
  const part = String(jwt).split('.')[1] || '';
  const bin = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

// Finishes a sign-in (the caller then marks this device's matches to be sent up). Throws an Error whose message is a short reason.
export async function completeSignIn(p) {
  const pending = readJSON(OAUTH, sessionStorage);
  sessionStorage.removeItem(OAUTH);
  if (p.get('error')) throw new Error(p.get('error') === 'access_denied' ? 'cancelled' : 'google');
  if (!pending || pending.state !== p.get('state') || Date.now() - pending.at > 10 * 60e3) throw new Error('state');
  const idToken = p.get('id_token');
  let claims;
  try { claims = jwtPayload(idToken); } catch { throw new Error('token'); }
  if (claims.nonce !== pending.nonce || claims.aud !== CLOUD.clientId
    || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)
    || !(claims.exp * 1000 > Date.now())) throw new Error('token');
  const r = await gfetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${encodeURIComponent(CLOUD.apiKey)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postBody: new URLSearchParams({ id_token: idToken, providerId: 'google.com' }).toString(), requestUri: redirectUri(), returnSecureToken: true, returnIdpCredential: false }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.idToken || !j.localId) throw new Error('firebase');
  acct = { uid: j.localId, email: String(j.email || ''), name: cleanName(j.firstName || j.displayName || claims.given_name || '', ''), idToken: j.idToken, refreshToken: j.refreshToken, exp: Date.now() + Number(j.expiresIn || 3600) * 1000 };
  saveAcct();
}

async function token() {
  if (!acct) throw new Error('signed-out');
  if (acct.exp - 120e3 > Date.now()) return acct.idToken;
  const r = await gfetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(CLOUD.apiKey)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: acct.refreshToken }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id_token) {
    if (r.status === 400 || r.status === 401 || r.status === 403) { signOut(); throw new Error('signed-out'); }
    throw new Error('network');
  }
  acct.idToken = j.id_token; acct.refreshToken = j.refresh_token || acct.refreshToken;
  acct.exp = Date.now() + Number(j.expires_in || 3600) * 1000;
  saveAcct();
  return acct.idToken;
}

async function api(path, opt = {}) {
  const r = await gfetch(API + path, { ...opt, headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' } });
  if (r.status === 401) { signOut(); throw new Error('signed-out'); }
  if (!r.ok) { const e = new Error('http ' + r.status); e.status = r.status; throw e; }
  return r.json();
}

// ---------- Matches ----------
const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
// Everything that comes back from the cloud is rebuilt field by field (same shape as saveMatch in app.js).
export function cleanMatch(m) {
  if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !ID_RE.test(m.id) || !Array.isArray(m.names)) return null;
  const n = m.names.length; if (n < 1 || n > 3) return null;
  const stat = (s) => {
    const o = {}; if (!s || typeof s !== 'object') return o;
    for (const [k, v] of Object.entries(s)) {
      if (!/^[A-Za-z0-9]{1,20}$/.test(k)) continue;
      if (k === 'wonLegDarts') o[k] = Array.isArray(v) ? v.slice(0, 20).map(num) : [];
      else if (typeof v === 'number' && Number.isFinite(v)) o[k] = v;
    }
    return o;
  };
  const forfeit = Number.isInteger(m.forfeit) && m.forfeit >= 0 && m.forfeit < n ? { forfeit: m.forfeit } : {};
  return {
    ...forfeit,
    id: m.id, date: num(m.date) || Date.now(), mode: m.mode === 'cricket' ? 'cricket' : '501',
    start: Number(m.start) === 301 ? 301 : 501, online: m.online === true,
    names: m.names.map((x, i) => cleanName(x, 'Player ' + (i + 1))),
    legsWon: [...Array(n).keys()].map((i) => num(m.legsWon?.[i])),
    winner: Number.isInteger(m.winner) && m.winner >= 0 && m.winner < n ? m.winner : null,
    stats: [...Array(n).keys()].map((i) => stat(m.stats?.[i])),
  };
}

const docName = (id) => `${DB()}/users/${acct.uid}/matches/${id}`;
const toDoc = (m) => ({ name: docName(m.id), fields: { j: { stringValue: JSON.stringify(m) }, date: { integerValue: String(Math.round(m.date)) } } });

const pending = () => { const p = readJSON(PENDING); return Array.isArray(p) ? p.filter((x) => typeof x === 'string' && ID_RE.test(x)) : []; };
export function markPending(ids) { if (acct) localStorage.setItem(PENDING, JSON.stringify([...new Set([...pending(), ...ids])])); }

async function commit(writes) {
  for (let i = 0; i < writes.length; i += 200) await api(`${DB()}:commit`, { method: 'POST', body: JSON.stringify({ writes: writes.slice(i, i + 200) }) });
}

async function listAll() {
  const out = []; let page = '';
  for (let guard = 0; guard < 50; guard++) {
    const j = await api(`${DB()}/users/${acct.uid}/matches?pageSize=300${page ? '&pageToken=' + encodeURIComponent(page) : ''}`);
    for (const d of j.documents || []) { try { const m = cleanMatch(JSON.parse(d.fields?.j?.stringValue || 'null')); if (m) out.push(m); } catch {} }
    if (!j.nextPageToken) break; page = j.nextPageToken;
  }
  return out;
}

// Sends what is waiting, then returns the merged list: cloud matches + matches not sent yet.
// A match deleted on another device stays deleted (only unsent ids are pushed back up).
export async function sync(local) {
  if (!acct) return local;
  const wait = new Set(pending());
  const up = local.filter((m) => wait.has(m.id));
  if (up.length) await commit(up.map((m) => ({ update: toDoc(m) })));
  localStorage.removeItem(PENDING);
  const remote = await listAll();
  const byId = new Map(remote.map((m) => [m.id, m]));
  for (const m of up) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.date - b.date);
}

export async function pushMatch(m) {
  if (!acct) return;
  markPending([m.id]);
  await commit([{ update: toDoc(m) }]);
  const left = pending().filter((x) => x !== m.id);
  left.length ? localStorage.setItem(PENDING, JSON.stringify(left)) : localStorage.removeItem(PENDING);
}

export async function deleteAll() {
  if (!acct) return;
  const remote = await listAll();
  await commit(remote.map((m) => ({ delete: docName(m.id) })));
  localStorage.removeItem(PENDING);
}

// ---------- Profile (username + country) and friends ----------
export const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const COUNTRY_RE = /^[A-Z]{2}$/;
const str = (v) => ({ stringValue: String(v) });
const field = (d, k) => (typeof d?.fields?.[k]?.stringValue === 'string' ? d.fields[k].stringValue : '');
const path = (...p) => `${DB()}/${p.join('/')}`;
const cleanProfile = (uid, d) => {
  const username = field(d, 'username'), country = field(d, 'country');
  return USERNAME_RE.test(username) ? { uid, username, country: COUNTRY_RE.test(country) ? country : '' } : null;
};

async function getDoc(p) {
  try { return await api(p); } catch (e) { if (e.status === 404) return null; throw e; }
}

// Loads this account's profile into the session. Returns it, or null if no username yet.
export async function loadProfile() {
  if (!acct) return null;
  const p = cleanProfile(acct.uid, await getDoc(path('profiles', acct.uid)));
  if (p) { acct.username = p.username; acct.country = p.country; saveAcct(); }
  return p;
}

// Creates the profile and reserves the username in one go. Throws 'taken', 'denied' or 'network'.
// names = { first, last }: private (users/{uid}, only this account reads it), optional.
export const cleanPersonName = (v) => String(v || '').normalize('NFC').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);
export async function claimUsername(username, country, names) {
  if (!USERNAME_RE.test(username) || !COUNTRY_RE.test(country)) throw new Error('invalid');
  const first = cleanPersonName(names?.first), last = cleanPersonName(names?.last);
  try {
    await commit([
      { update: { name: path('profiles', acct.uid), fields: { username: str(username), country: str(country) } }, currentDocument: { exists: false } },
      { update: { name: path('usernames', username.toLowerCase()), fields: { uid: str(acct.uid) } }, currentDocument: { exists: false } },
      ...(first || last ? [{ update: { name: path('users', acct.uid), fields: { first: str(first), last: str(last) } } }] : []),
    ]);
  } catch (e) {
    if (e.status === 403) {
      // Either the account is not on the list, or the username belongs to someone else.
      const owner = await getDoc(path('usernames', username.toLowerCase())).catch(() => null);
      throw new Error(owner ? 'taken' : 'denied');
    }
    if (e.status === 409 || e.status === 400) throw new Error('taken');
    throw new Error(e.message === 'signed-out' ? 'signed-out' : 'network');
  }
  acct.username = username; acct.country = country; saveAcct();
}

export async function setCountry(country) {
  if (!COUNTRY_RE.test(country)) return;
  await api(`${path('profiles', acct.uid)}?updateMask.fieldPaths=country&currentDocument.exists=true`, { method: 'PATCH', body: JSON.stringify({ fields: { country: str(country) } }) });
  acct.country = country; saveAcct();
}

// Finds a player by username. Returns { uid, username, country } or null.
export async function findPlayer(username) {
  if (!USERNAME_RE.test(username)) return null;
  const u = await getDoc(path('usernames', username.toLowerCase()));
  const uid = field(u, 'uid');
  if (!/^[A-Za-z0-9]{1,128}$/.test(uid)) return null;
  return cleanProfile(uid, await getDoc(path('profiles', uid)));
}

// Usernames starting with what was typed (case-insensitive), for the add-friend box: [{ uid, username, country }].
export async function searchUsers(prefix) {
  const p = String(prefix || '').toLowerCase();
  if (!/^[a-z0-9_]{1,16}$/.test(p)) return [];
  const ref = (k) => ({ referenceValue: `${DB()}/usernames/${k}` });
  const rows = await api(`${DB()}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: {
    from: [{ collectionId: 'usernames' }],
    where: { compositeFilter: { op: 'AND', filters: [
      { fieldFilter: { field: { fieldPath: '__name__' }, op: 'GREATER_THAN_OR_EQUAL', value: ref(p) } },
      { fieldFilter: { field: { fieldPath: '__name__' }, op: 'LESS_THAN', value: ref(p + '\uf8ff') } },
    ] } },
    orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
    limit: 8,
  } }) });
  const uids = (Array.isArray(rows) ? rows : []).map((r) => field(r.document, 'uid')).filter((u) => /^[A-Za-z0-9]{1,128}$/.test(u) && u !== acct?.uid);
  const profs = await Promise.all(uids.map((u) => getDoc(path('profiles', u)).then((d) => cleanProfile(u, d)).catch(() => null)));
  return profs.filter(Boolean);
}

async function query(fieldPath, value) {
  const rows = await api(`${DB()}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'friends' }], where: { fieldFilter: { field: { fieldPath }, op: 'EQUAL', value: str(value) } }, limit: 500 } }) });
  return (Array.isArray(rows) ? rows : []).map((r) => r.document).filter(Boolean);
}

// All friendships of this account: { id, uid, username, status: 'friend' | 'incoming' | 'sent' }.
export async function listFriends() {
  const me = acct.uid;
  const docs = [...await query('a', me), ...await query('b', me)];
  const out = [];
  for (const d of docs) {
    const a = field(d, 'a'), b = field(d, 'b'), by = field(d, 'by'), st = field(d, 'status');
    if (a !== me && b !== me) continue;
    const other = a === me ? { uid: b, username: field(d, 'bn') } : { uid: a, username: field(d, 'an') };
    if (!USERNAME_RE.test(other.username)) continue;
    out.push({ id: d.name.split('/').pop(), ...other, status: st === 'accepted' ? 'friend' : (by === me ? 'sent' : 'incoming') });
  }
  return out.sort((x, y) => x.username.localeCompare(y.username));
}

// Sends a friend request. Throws 'self', 'unknown', 'exists' or 'network'.
export async function addFriend(username) {
  const p = await findPlayer(username);
  if (!p) throw new Error('unknown');
  if (p.uid === acct.uid) throw new Error('self');
  const [a, b] = [acct.uid, p.uid].sort();
  const names = { [acct.uid]: acct.username, [p.uid]: p.username };
  try {
    await commit([{ update: { name: path('friends', a + '_' + b), fields: { a: str(a), b: str(b), an: str(names[a]), bn: str(names[b]), by: str(acct.uid), status: str('pending') } }, currentDocument: { exists: false } }]);
  } catch (e) {
    if (e.status === 403 || e.status === 409 || e.status === 400) throw new Error('exists');
    throw new Error('network');
  }
  return p;
}

const pairOk = (id) => /^[A-Za-z0-9]{1,128}_[A-Za-z0-9]{1,128}$/.test(id) && id.split('_').includes(acct.uid);
export async function acceptFriend(id) {
  if (!pairOk(id)) return;
  await api(`${path('friends', id)}?updateMask.fieldPaths=status&currentDocument.exists=true`, { method: 'PATCH', body: JSON.stringify({ fields: { status: str('accepted') } }) });
}
export async function removeFriend(id) {
  if (!pairOk(id)) return;
  await api(path('friends', id), { method: 'DELETE' });
}

// ---------- Presence ----------
// presence/{uid} = { at: server time }, written every minute while the app is open; only friends can read it.
export const ONLINE_MS = 150e3;
let beatT = 0;
export function startPresence() {
  if (beatT || !acct?.username) return;
  const beat = () => {
    if (!acct?.username) { beatT = 0; return; }
    if (!document.hidden) commit([{ update: { name: path('presence', acct.uid), fields: {} }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] }]).catch(() => {});
    beatT = setTimeout(beat, 60e3);
  };
  beat();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && beatT) { clearTimeout(beatT); beat(); } });
}
// Last time each friend was seen: { uid: ms } (0 = never / unknown).
export async function lastSeen(uids) {
  const out = {};
  await Promise.all(uids.filter((u) => /^[A-Za-z0-9]{1,128}$/.test(u)).map(async (u) => {
    const d = await getDoc(path('presence', u)).catch(() => null);
    out[u] = Date.parse(d?.fields?.at?.timestampValue || '') || 0;
  }));
  return out;
}

// ---------- Game invites between friends ----------
// The host writes the room link + a random room key in invites/<pair>; only the two friends can read it.
const INVITE_TTL = 15 * 60e3;
export const GAME_RE = /^[A-Za-z0-9 ·]{0,60}$/;
export async function sendInvite(friend, link, key, game = '') {
  if (!GAME_RE.test(game)) game = '';
  const [a, b] = [acct.uid, friend.uid].sort();
  await commit([{
    update: { name: path('invites', a + '_' + b), fields: { from: str(acct.uid), to: str(friend.uid), fromName: str(acct.username), link: str(link), key: str(key), game: str(game) } },
    updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
  }]);
}
// Invites sent to me in the last 15 minutes: { id, from, username, link, key }.
export async function listInvites() {
  const rows = await api(`${DB()}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'invites' }], where: { fieldFilter: { field: { fieldPath: 'to' }, op: 'EQUAL', value: str(acct.uid) } }, limit: 50 } }) });
  return (Array.isArray(rows) ? rows : []).map((r) => r.document).filter(Boolean).map((d) => ({
    id: d.name.split('/').pop(), from: field(d, 'from'), username: field(d, 'fromName'), link: field(d, 'link'), key: field(d, 'key'), game: GAME_RE.test(field(d, 'game')) ? field(d, 'game') : '',
    at: Date.parse(d.fields?.at?.timestampValue || '') || 0,
  })).filter((i) => USERNAME_RE.test(i.username) && /^[A-Za-z0-9]{22}$/.test(i.link) && /^[0-9a-f]{64}$/.test(i.key) && Date.now() - i.at < INVITE_TTL && pairOk(i.id));
}
export async function deleteInvite(id) {
  if (!pairOk(id)) return;
  await api(path('invites', id), { method: 'DELETE' }).catch((e) => { if (e.status !== 404) throw e; });
}
// Host side, while waiting: is my invite still there? (gone = declined, or accepted and cleaned up by me)
export async function inviteExists(id) {
  if (!pairOk(id)) return false;
  return !!(await getDoc(path('invites', id)));
}
export const inviteId = (uid) => [acct.uid, uid].sort().join('_');

// ---------- Online screen layout (set by the admin, read by everyone) ----------
// config/online = { side: 'left'|'right', score: px width of the score column, thumbs: px height of the small
// feeds row, board: % of the video area width for the board column (the rest: the webcam column). thumbs is no longer used }.
export const LAYOUT_DEFAULT = { side: 'left', score: 460, thumbs: 170, board: 55 };
const clampInt = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
export function cleanLayout(o) {
  const d = LAYOUT_DEFAULT;
  return { side: o?.side === 'right' ? 'right' : 'left', score: clampInt(o?.score, 360, 760, d.score), thumbs: clampInt(o?.thumbs, 0, 220, d.thumbs), board: clampInt(o?.board, 30, 80, d.board) };
}
const intField = (d, k) => d?.fields?.[k]?.integerValue;
export async function loadLayout() {
  if (!acct) return { ...LAYOUT_DEFAULT };
  const d = await getDoc(path('config', 'online')).catch(() => null);
  return d ? cleanLayout({ side: field(d, 'side'), score: intField(d, 'score'), thumbs: intField(d, 'thumbs'), board: intField(d, 'board') }) : { ...LAYOUT_DEFAULT };
}
export async function saveLayout(l) {
  if (!acct) throw new Error('signed-out');
  const c = cleanLayout(l);
  const int = (v) => ({ integerValue: String(v) });
  await api(path('config', 'online'), { method: 'PATCH', body: JSON.stringify({ fields: { side: str(c.side), score: int(c.score), thumbs: int(c.thumbs), board: int(c.board) } }) });
  return c;
}
// Admin = a document admins/{uid} that only exists if it was created by hand in the Firebase console.
export async function isAdmin() {
  if (!acct) return false;
  return !!(await getDoc(path('admins', acct.uid)).catch(() => null));
}
