// Landing entry point. Loaded on demand from the home screen only, so game screens never pay for three.js.
// One sticky stage (canvas + text layers) inside a tall track; a single GSAP timeline, scrubbed by the
// scroll position, drives camera, light, darts and text. Rendering happens only when something changed.
import * as THREE from '../vendor/three.min.js';
import { gsap, ScrollTrigger } from '../vendor/gsap.min.js';
import Lenis from '../vendor/lenis.min.js';
import { createScene, boardPoint, segmentAngle } from './scene.js';
import { createLogo } from './logo.js';

gsap.registerPlugin(ScrollTrigger);

const TXT = {
  title: 'DartDuel',
  line: 'Online 1v1 darts. Each player streams their own board from an iPhone.',
  t20: 'T20 · 60',
  you: 'Your board', opp: 'Opponent', live: 'LIVE',
  feeds: 'Each player props an iPhone next to their board. You see their board, they see yours, and the scores stay in sync.',
  scoreCap: '501, double out. Checkout suggestions as you go.',
  avg: '3-dart average', co: 'Checkout %', s180: '180s', best: 'Best checkout',
  statsCap: 'Stats from the leg above. Every leg is saved: average, checkout %, 180s, best finish, head to head.',
  play: 'Play',
};

// The leg shown in sections 4 and 5: 180, 100, 80, then 141 out with T20 T19 D12 (12 darts).
const VISITS = [[180, 321], [100, 221], [80, 141]];
const CHECKOUT = [['T20', 81], ['T19', 24], ['D12', 0]];

// Dart flight: quadratic Bézier ending on the board with the dart slightly nose-down, as a real throw lands.
function flight(dart, hit, from) {
  const end = hit.clone().add(new THREE.Vector3(0, 0, -0.12)); // tip sinks ~12 mm into the sisal
  const back = new THREE.Vector3(-0.03, 0.16, 1).normalize();
  const p1 = end.clone().addScaledVector(back, 2.6);
  const p0 = p1.clone().add(from);
  const pos = new THREE.Vector3(), tan = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
  return (t, wob = 0) => {
    dart.visible = t > 0;
    if (!dart.visible) return;
    const u = 1 - t;
    pos.set(0, 0, 0).addScaledVector(p0, u * u).addScaledVector(p1, 2 * u * t).addScaledVector(end, t * t);
    tan.copy(p1).sub(p0).multiplyScalar(2 * u).addScaledVector(tmp.copy(end).sub(p1), 2 * t).normalize();
    dart.position.copy(pos);
    dart.lookAt(look.copy(pos).sub(tan)); // the tail (+Z) trails behind the direction of travel
    if (wob > 0) { // barrel shiver after impact, damped by the timeline
      const now = performance.now() / 1000;
      dart.rotateX(Math.sin(now * 55) * 0.035 * wob);
      dart.rotateY(Math.cos(now * 47) * 0.02 * wob);
    }
  };
}

// Tiny noise tile for the "video feed" frames (data: URL, allowed by the CSP's img-src).
function noiseURL() {
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const x = c.getContext('2d'), img = x.createImageData(96, 96);
  for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  x.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

const feed = (cls, who) => `<figure class="feed ${cls}"><figcaption><span class="live">${TXT.live}</span><span>${who}</span><time>00:00:00</time></figcaption></figure>`;

export function mountLanding(root) {
  root.innerHTML = `<div class="ld-track">
    <div class="ld-stage">
      <canvas class="ld-canvas" aria-hidden="true"></canvas>
      <div class="ld-layer ld-l1"><h1 class="ld-title"><span class="ld-logo" aria-hidden="true"></span><span class="sr">${TXT.title}</span></h1><p class="ld-line">${TXT.line}</p></div>
      <div class="ld-layer ld-l2"><p class="ld-tag">${TXT.t20}</p></div>
      <div class="ld-full ld-l3">
        <div class="ld-feeds">${feed('f1', TXT.you)}${feed('f2', TXT.opp)}</div>
        <p class="ld-cap">${TXT.feeds}</p>
      </div>
      <div class="ld-layer ld-l4">
        <div class="ld-rem" aria-label="Remaining">501</div>
        <ol class="ld-visits">${VISITS.map(([v, r]) => `<li><span>${v}</span><span>${r}</span></li>`).join('')}
          <li class="co"><span>${CHECKOUT.map(([d]) => `<i>${d}</i>`).join(' ')}</span><span>0</span></li></ol>
        <p class="ld-cap">${TXT.scoreCap}</p>
      </div>
      <div class="ld-layer ld-l5">
        <dl class="ld-stats">
          <div><dt>${TXT.avg}</dt><dd data-v="125.25" data-d="2">0</dd></div>
          <div><dt>${TXT.co}</dt><dd data-v="100" data-s="%">0</dd></div>
          <div><dt>${TXT.s180}</dt><dd data-v="1">0</dd></div>
          <div><dt>${TXT.best}</dt><dd data-v="141">0</dd></div>
        </dl>
        <p class="ld-cap">${TXT.statsCap}</p>
        <button class="primary ld-play" type="button">${TXT.play}</button>
      </div>
    </div>
  </div>`;
  root.classList.add('ld-on');
  const q = (sel) => root.querySelector(sel);
  const canvas = q('canvas');
  const lite = matchMedia('(max-width: 767px)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const s = createScene(canvas, { lite });
  const { camera, spot, renderer, scene } = s;
  root.style.setProperty('--noise', `url(${noiseURL()})`);
  const logo = createLogo(renderer, { lite });
  const logoEl = q('.ld-logo');
  logoEl.style.aspectRatio = logo.aspect.toFixed(3);

  // Darts: D are ours (T20, T19, D12), O sit on the opponent's board in section 3.
  const mk = () => { const d = s.dart.clone(); scene.add(d); return d; };
  const D = [s.dart, mk(), mk()], O = [mk(), mk()];
  const fly = [
    flight(D[0], boardPoint(1.03, segmentAngle(20)), new THREE.Vector3(2.2, 0.9, 6)),
    flight(D[1], boardPoint(1.035, segmentAngle(19) + 0.02), new THREE.Vector3(2.4, 0.7, 6)),
    flight(D[2], boardPoint(1.66, segmentAngle(12) - 0.03), new THREE.Vector3(2.0, 1.2, 6)),
  ];
  const oppFly = [flight(O[0], boardPoint(1.02, 0.06), new THREE.Vector3()), flight(O[1], boardPoint(0.6, -0.05), new THREE.Vector3())];
  const camB = new THREE.PerspectiveCamera(48, 1, 0.05, 60);
  camB.position.set(-1.5, -1.5, 3.9);
  camB.lookAt(0, 0.15, 0);

  // Animated state: everything the timeline touches lives here.
  const st = { cx: 1.9, cy: -0.2, cz: 2.3, lx: -0.25, ly: 0.55, lz: 0, light: 0.6, env: 0.05, fov: 30, split: 0, logo: 1, d: [0, 0, 0], w: [0, 0, 0], rem: 501 };

  let dirty = true;
  const look = new THREE.Vector3(), full = new THREE.Vector4(), rect = new THREE.Vector4();
  const domRect = (el, out) => {
    const c = canvas.getBoundingClientRect(), r = el.getBoundingClientRect();
    return out.set(r.left - c.left, c.bottom - r.bottom, r.width, r.height); // WebGL viewport: origin bottom-left
  };
  const f1 = q('.f1'), f2 = q('.f2');
  // Camera from the animated state, framed for the viewport's shape.
  const placeCam = (w, h) => {
    if (w < h) {
      // Portrait (phones): board centred in the upper half, pulled back to fit the narrow frame; text sits below.
      const k = Math.min(2.2, Math.pow(h / w, 0.85));
      look.set(st.lx * 0.1, st.ly - 0.9, st.lz);
      camera.position.set(look.x + (st.cx - st.lx) * k, look.y + (st.cy - st.ly) * k, look.z + (st.cz - st.lz) * k);
    } else {
      look.set(st.lx, st.ly, st.lz);
      camera.position.set(st.cx, st.cy, st.cz);
    }
    camera.lookAt(look);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const draw = () => {
    camera.fov = st.fov;
    spot.intensity = st.light;
    s.setRoom(st.env);
    fly.forEach((f, i) => f(st.d[i], st.w[i]));
    O.forEach((d) => { d.visible = false; });
    full.set(0, 0, canvas.clientWidth, canvas.clientHeight);
    renderer.setScissorTest(true);
    renderer.setViewport(full); renderer.setScissor(full);
    if (st.split <= 0) {
      placeCam(full.z, full.w);
      renderer.render(scene, camera);
      if (st.logo > 0) logo.render(domRect(logoEl, rect), st.logo);
    } else {
      renderer.clear();
      const k = st.split;
      domRect(f1, rect);
      rect.set(full.x + (rect.x - full.x) * k, full.y + (rect.y - full.y) * k, full.z + (rect.z - full.z) * k, full.w + (rect.w - full.w) * k);
      renderer.setViewport(rect); renderer.setScissor(rect);
      placeCam(rect.z, rect.w);
      renderer.render(scene, camera);
      // Opponent feed "switches on" with a wipe; their board carries their darts, not ours.
      domRect(f2, rect);
      const vis = D.map((d) => d.visible);
      D.forEach((d) => { d.visible = false; });
      oppFly.forEach((f) => f(1));
      renderer.setViewport(rect);
      const wipe = Math.min(1, Math.max(0, (k - 0.25) / 0.6));
      renderer.setScissor(rect.x, rect.y, rect.z * wipe, rect.w);
      camB.aspect = rect.z / rect.w; camB.updateProjectionMatrix();
      renderer.render(scene, camB);
      D.forEach((d, i) => { d.visible = vis[i]; });
    }
    renderer.setScissorTest(false);
    dirty = false;
  };

  const tl = gsap.timeline({ defaults: { ease: 'none' }, onUpdate: () => { dirty = true; } });
  const wobble = (i) => () => {
    if (tl.scrollTrigger?.direction === -1) return;
    if (reduce) return;
    gsap.fromTo(st.w, { [i]: 1 }, { [i]: 0, duration: 0.7, ease: 'power2.out' });
  };
  const show = (el, at, dur = 0.3) => tl.fromTo(el, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: dur, immediateRender: false }, at);
  const hide = (el, at, dur = 0.3) => tl.to(el, { autoAlpha: 0, y: -16, duration: dur }, at);
  const remEl = q('.ld-rem');
  const setRem = () => { remEl.textContent = Math.round(st.rem); };

  // 1. Close-up in the dark, the light comes up.
  tl.to(st, { light: 150, env: 1, duration: 1.2, ease: 'power2.in' }, 0)
    .to(st, { cx: 1.5, cz: 2.9, duration: 1.2 }, 0);
  hide(q('.ld-l1'), 1.1, 0.4);
  tl.to(st, { logo: 0, duration: 0.4 }, 1.1);
  // 2. Camera pulls back and swings ~30°, a dart flies in and sticks in the treble 20.
  tl.to(st, { cx: 3.3, cy: 1.1, cz: 6.9, lx: -0.8, ly: 0.2, fov: 30, duration: 1.6, ease: 'power2.inOut' }, 1.2)
    .to(st.d, { 0: 1, duration: 0.55, ease: 'power1.in' }, 2.1)
    .call(wobble(0), null, 2.66);
  show(q('.ld-l2'), 2.7, 0.25);
  hide(q('.ld-l2'), 3.3, 0.25);
  // 3. Two video feeds side by side: the main view shrinks into "your board", the opponent's feed wipes in.
  tl.to(st, { cx: 1.5, cy: -1.5, cz: 3.8, lx: 0, ly: 0.15, fov: 48, duration: 0.7, ease: 'power2.inOut' }, 3.4)
    .to(st, { split: 1, duration: 0.7, ease: 'power2.inOut' }, 3.5);
  show(q('.ld-l3'), 3.6, 0.5);
  tl.to(st, { cx: 1.3, cy: -1.4, cz: 3.6, duration: 1.1 }, 4.2) // slight handheld drift while held
    .to(st, { split: 0, duration: 0.6, ease: 'power2.inOut' }, 5.3);
  hide(q('.ld-l3'), 5.2, 0.4);
  // 4. 501 counts down to the checkout: T20 (already in), T19, D12.
  tl.to(st, { cx: 2.6, cy: 0.8, cz: 6.2, lx: -0.75, ly: 0.35, fov: 30, duration: 0.8, ease: 'power2.inOut' }, 5.3);
  show(q('.ld-l4'), 5.7, 0.3);
  const rows = root.querySelectorAll('.ld-visits li');
  let t = 6.0;
  VISITS.forEach(([, r], i) => {
    tl.to(st, { rem: r, duration: 0.3, onUpdate: setRem }, t);
    tl.fromTo(rows[i], { autoAlpha: 0, x: -10 }, { autoAlpha: 1, x: 0, duration: 0.2, immediateRender: false }, t);
    t += 0.35;
  });
  const coTags = root.querySelectorAll('.ld-visits .co i');
  tl.fromTo(rows[3], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.1, immediateRender: false }, t);
  CHECKOUT.forEach(([, r], i) => {
    if (i > 0) { tl.to(st.d, { [i]: 1, duration: 0.35, ease: 'power1.in' }, t); tl.call(wobble(i), null, t + 0.36); t += 0.36; }
    tl.to(st, { rem: r, duration: 0.15, onUpdate: setRem }, t);
    tl.fromTo(coTags[i], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.1, immediateRender: false }, t);
    t += 0.25;
  });
  const coDone = t;
  // 5. Leg stats, then the way into the menu.
  t += 0.3;
  hide(q('.ld-l4'), t, 0.3);
  tl.to(st, { light: 45, cx: 3.6, cy: 1.5, cz: 9.4, lx: -3.0, ly: 0.6, duration: 0.8, ease: 'power2.inOut' }, t);
  show(q('.ld-l5'), t + 0.3, 0.3);
  root.querySelectorAll('.ld-stats dd').forEach((dd, i) => {
    const o = { v: 0 }, dec = +(dd.dataset.d || 0), suf = dd.dataset.s || '';
    tl.to(o, { v: +dd.dataset.v, duration: 0.5, ease: 'power1.out', onUpdate: () => { dd.textContent = o.v.toFixed(dec) + suf; } }, t + 0.35 + i * 0.1);
  });
  tl.to({}, { duration: 0.6 });

  const skip = document.getElementById('skip');
  let lenis = null;
  if (!reduce) {
    lenis = new Lenis({ lerp: 0.12 });
    lenis.on('scroll', ScrollTrigger.update);
  }
  // Clock in the feed captions, once a second.
  const times = root.querySelectorAll('.feed time');
  let lastSec = -1;
  const raf = (time) => {
    lenis?.raf(time * 1000);
    if (st.split > 0) {
      const sec = Math.floor(Date.now() / 1000);
      if (sec !== lastSec) { lastSec = sec; const txt = new Date().toTimeString().slice(0, 8); times.forEach((e) => { e.textContent = txt; }); }
    }
    if (onScreen && (dirty || st.w.some((v) => v > 0))) {
      draw();
      // Adaptive resolution: if continuous redraws run well under 60 fps, step the pixel ratio down (2 -> 1.5 -> 1.25 -> 1).
      const now = performance.now();
      if (now - lastDraw < 100) { acc += now - lastDraw; n++; }
      lastDraw = now;
      if (n >= 45) {
        const pr = renderer.getPixelRatio();
        if (acc / n > 21 && pr > 1) { renderer.setPixelRatio(Math.max(1, pr > 1.5 ? 1.5 : pr - 0.25)); s.resize(); dirty = true; }
        acc = 0; n = 0;
      }
    }
  };
  let lastDraw = 0, acc = 0, n = 0;
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(0);
  let trig;
  if (!reduce) trig = ScrollTrigger.create({ trigger: q('.ld-track'), start: 'top top', end: 'bottom bottom', scrub: true, animation: tl });
  else {
    // Reduced motion: no scrubbing. Each fifth of the track shows one section in its settled state, switched instantly.
    const settle = [1.05, 3.2, 4.9, coDone, tl.duration()].map((x) => x / tl.duration());
    tl.pause();
    let cur = -1;
    const pick = (p) => { const i = Math.min(4, Math.floor(p * 5)); if (i !== cur) { cur = i; tl.progress(settle[i]); dirty = true; } };
    trig = ScrollTrigger.create({ trigger: q('.ld-track'), start: 'top top', end: 'bottom bottom', onUpdate: (self) => pick(self.progress), onRefresh: (self) => pick(self.progress) });
    pick(0);
  }
  // Nothing to draw while the landing is off screen (menu, stats): skip rendering entirely.
  let onScreen = true;
  const io = new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    if (skip) skip.hidden = !e.isIntersecting;
    if (onScreen) dirty = true;
  });
  io.observe(q('.ld-stage'));

  const ro = new ResizeObserver(() => { s.resize(); dirty = true; });
  ro.observe(canvas);
  s.resize();
  draw();

  // Skip link and Play button: jump to the menu (Lenis-aware so it does not fight the smooth scroll).
  const toMenu = (smooth) => {
    const menu = document.getElementById('menu');
    if (lenis) lenis.scrollTo(menu, { immediate: !smooth, duration: 1.2 }); else menu.scrollIntoView();
    document.getElementById('name')?.focus({ preventScroll: true });
  };
  if (skip) skip.onclick = (e) => { e.preventDefault(); toMenu(false); };
  q('.ld-play').onclick = () => toMenu(true);

  // The home screen is replaced wholesale when a game starts: free everything as soon as we leave the DOM.
  const mo = new MutationObserver(() => {
    if (root.isConnected) return;
    mo.disconnect(); ro.disconnect(); io.disconnect();
    gsap.ticker.remove(raf);
    ScrollTrigger.getAll().forEach((tr) => tr.kill());
    tl.kill(); gsap.killTweensOf([st, st.d, st.w]);
    lenis?.destroy();
    logo.dispose();
    s.dispose();
  });
  mo.observe(document.getElementById('app'), { childList: true });
  if (location.hostname === 'localhost') window.__ld = { s, st, tl, draw, trig }; // dev only: inspect the scene from tests
  return s;
}
