// Runs before every other module. On the staging copy (…/Dartduel-staging/, or localhost with ?demo) the app is a
// front-end demo: fake account and data, and its own storage space so it never touches the real site's data
// (both sites share the github.io origin, hence the same localStorage).
export const DEMO = /^\/dartduel-staging\//i.test(location.pathname)
  || (location.hostname === 'localhost' && (new URLSearchParams(location.search).has('demo') || sessionStorage.getItem('stg:demo') === '1'));

if (DEMO) {
  const P = 'stg:';
  const S = Storage.prototype;
  const get = S.getItem, set = S.setItem, rem = S.removeItem;
  S.getItem = function (k) { return get.call(this, P + k); };
  S.setItem = function (k, v) { return set.call(this, P + k, v); };
  S.removeItem = function (k) { return rem.call(this, P + k); };
  sessionStorage.setItem('demo', '1');
}
