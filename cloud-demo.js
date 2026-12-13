// Front-end demo backend (staging only): same API as cloud.js, all in memory / sessionStorage, no network.
export { USERNAME_RE, LAYOUT_DEFAULT, cleanLayout, cleanMatch } from './cloud.js';
import { LAYOUT_DEFAULT, cleanLayout } from './cloud.js';
import { AS } from './env.js';

export const cloudEnabled = true;
const ME = AS === 'vincent'
  ? { uid: 'v1', name: 'Vincent', email: 'vincent@example.com', username: 'Vincent', country: 'FR' }
  : { uid: 'demo-me', name: 'Demo', email: 'demo@example.com', username: 'Theo_gtch75', country: 'FR' };
const signedIn = () => sessionStorage.getItem('dd.demo.in') === '1';
const hasProfile = () => sessionStorage.getItem('dd.demo.profile') !== '0';
export const account = () => (signedIn() ? { ...ME, username: hasProfile() ? ME.username : '', country: hasProfile() ? ME.country : '' } : null);
export function signIn() { sessionStorage.setItem('dd.demo.in', '1'); location.reload(); }
export function signOut() { sessionStorage.removeItem('dd.demo.in'); }
export const isAuthReturn = () => false;
export async function completeSignIn() { sessionStorage.setItem('dd.demo.in', '1'); }
export async function sync(local) { return local; }
export async function pushMatch() {}
export function markPending() {}
export async function deleteAll() {}
export async function loadProfile() { return hasProfile() ? { uid: ME.uid, username: ME.username, country: ME.country } : null; }
export const cleanPersonName = (v) => String(v || '').trim().slice(0, 40);
export async function claimUsername(username, country) { ME.username = username; ME.country = country; sessionStorage.setItem('dd.demo.profile', '1'); }
export async function setCountry(c) { ME.country = c; }

let friends = [
  { id: 'demo-me_v1', uid: 'v1', username: 'Vincent', status: 'friend' },
  { id: 'demo-me_m2', uid: 'm2', username: 'MaxTreble', status: 'friend' },
  { id: 'demo-me_l3', uid: 'l3', username: 'Lea_180', status: 'incoming' },
  { id: 'demo-me_s4', uid: 's4', username: 'Sam', status: 'sent' },
];
export async function findPlayer(u) { return { uid: 'x' + u, username: u, country: 'GB' }; }
export async function listFriends() { return friends.map((f) => ({ ...f })); }
export async function addFriend(u) { const p = await findPlayer(u); friends.push({ id: 'demo-me_' + p.uid, uid: p.uid, username: u, status: 'sent' }); return p; }
export async function acceptFriend(id) { friends = friends.map((f) => (f.id === id ? { ...f, status: 'friend' } : f)); }
export async function removeFriend(id) { friends = friends.filter((f) => f.id !== id); }
export async function sendInvite() {}
export async function listInvites() { return []; }
export async function deleteInvite() {}
export const inviteId = (uid) => ['demo-me', uid].sort().join('_');
let layout = { ...LAYOUT_DEFAULT };
export async function loadLayout() { return { ...layout }; }
export async function saveLayout(l) { layout = cleanLayout(l); return layout; }
export async function isAdmin() { return true; }

// Presence: Vincent is online, MaxTreble was here 3 hours ago (the other frame of the duo view counts as online).
export const ONLINE_MS = 150e3;
export function startPresence() {}
export async function lastSeen(uids) {
  const at = { v1: Date.now() - 20e3, 'demo-me': Date.now() - 20e3, m2: Date.now() - 3 * 3600e3 };
  return Object.fromEntries(uids.map((u) => [u, at[u] || 0]));
}
