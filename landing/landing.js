// Landing intro, driven by the scroll: a sticky stage inside a tall track. As the page scrolls,
// the lit board turns a full 360° while the camera closes in, then fades out onto the red/black brushed-metal
// background, where the 3D logo stays. Loaded on demand from the home screen only.
import * as THREE from '../vendor/three.min.js';
import { gsap, ScrollTrigger } from '../vendor/gsap.min.js';
import Lenis from '../vendor/lenis.min.js';
import { createScene } from './scene.js';
import { logoImage } from './logo.js';

gsap.registerPlugin(ScrollTrigger);

export function mountLanding(root) {
  root.innerHTML = `<div class="ld-track ld-scroll"><div class="ld-stage">
      <canvas class="ld-canvas" aria-hidden="true"></canvas>
      <div class="ld-layer ld-l1"><h1 class="ld-title"><img class="ld-logo" alt="DartDuel"></h1></div>
      <div class="ld-hud" aria-hidden="true"><svg class="ld-hud-lines"></svg>
        <div class="ld-read"><span>ROT <b id="hr">0.0°</b></span><span>DIST <b id="hd">0.00 m</b></span><span>LUX <b id="hl">0</b></span></div>
        <i class="ld-corner tl"></i><i class="ld-corner tr"></i><i class="ld-corner bl"></i><i class="ld-corner br"></i>
      </div>
      <span class="ld-hint" aria-hidden="true"></span>
    </div></div>`;
  root.classList.add('ld-on');
  const q = (sel) => root.querySelector(sel);
  const canvas = q('canvas');
  const lite = matchMedia('(max-width: 767px)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Logo as a still image (transparent PNG), so the WebGL canvas can fade out on its own.
  const img = q('.ld-logo');
  // Rendered after the board's first frame, so the board shows as early as possible.
  const makeLogo = () => {
    const { url } = logoImage(Math.min(1400, Math.max(700, innerWidth * 0.45 * Math.min(2, devicePixelRatio || 1))), { lite });
    img.src = url;
  };

  const s = createScene(canvas, { lite, rig: true });
  const { camera, spot, renderer, scene, board } = s;
  renderer.setClearColor(0x000000, 0);
  scene.background = null; // the canvas is drawn over the metal background
  s.wall.visible = false;  // free space for the board to turn
  // The dart: once the board has gone and the logo moves to the top left, it rises spinning into the right
  // half of the screen and keeps turning slowly there. Held by the camera, so it stays put whatever the board does.
  const dart = s.dart;
  scene.remove(dart);
  dart.visible = !lite;
  dart.rotation.x = Math.PI / 2; // tip up
  dart.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material = o.material.clone();
    if (m.metalness > 0.9 && m.roughness > 0.3) { m.color.set(0x7c5cff); m.roughness = 0.26; m.clearcoat = 0.6; } // anodised violet barrel
    else if (m.side === THREE.DoubleSide) { m.color.set(0x5b21b6); m.emissive = new THREE.Color(0x2e1065); m.emissiveIntensity = 0.35; m.roughness = 0.4; } // flights
  });
  const spinner = new THREE.Group(); spinner.add(dart);
  const holder = new THREE.Group(); holder.add(spinner); holder.rotation.z = -0.38; holder.scale.setScalar(1.9);
  const glow = new THREE.PointLight(0xa78bfa, 6, 6, 2); glow.position.set(-1.2, 1.2, 1.5); holder.add(glow);
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 4); holder.add(key);
  camera.add(holder); scene.add(camera);
  const t0 = performance.now();
  // Soft room light from the viewer's side, so the back of the board reads as moulded plastic, not a black hole.
  const fill = new THREE.DirectionalLight(0xfff3ea, 1.6);
  fill.position.set(4, 5, 12);
  scene.add(fill);
  // Violet rim light from behind: outlines the surround edge against the dark background.
  const rim = new THREE.DirectionalLight(0x8b5cf6, 5);
  rim.position.set(-6, 4, -8);
  scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0x6d28d9, 3);
  rim2.position.set(7, -3, -6);
  scene.add(rim2);

  // Spec callouts pinned to the board while it faces the viewer (regulation sizes; 1 scene unit = 100 mm).
  const hud = q('.ld-hud'), svg = q('.ld-hud-lines');
  const deg = (d) => THREE.MathUtils.degToRad(d);
  const CALL = [
    { r: 0.0, a: 0, dx: 1, dy: 1.6, k: 'Bullseye', v: '12.7 mm' },
    { r: 1.03, a: deg(36), dx: 1, dy: -1.3, k: 'Treble ring', v: '8 mm' },
    { r: 1.66, a: deg(208), dx: -1, dy: 0.5, k: 'Double ring', v: 'Ø 340 mm' },
    { r: 2.255, a: deg(150), dx: -1, dy: -0.6, k: 'Board', v: 'Ø 451 mm' },
  ].map((c) => {
    const el = document.createElement('div'); el.className = 'ld-call';
    el.innerHTML = `<span>${c.k}</span><b>${c.v}</b>`; hud.append(el);
    return { ...c, el, p: new THREE.Vector3(Math.cos(c.a) * c.r, Math.sin(c.a) * c.r, 0.06) };
  });
  const lines = CALL.map(() => { const l = document.createElementNS('http://www.w3.org/2000/svg', 'path'); svg.append(l); return l; });
  const dot = CALL.map(() => { const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', '3'); svg.append(c); return c; });
  const rd = { r: q('#hr'), d: q('#hd'), l: q('#hl') };
  const v3 = new THREE.Vector3();
  function placeHud() {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    const clamp01 = (x) => Math.max(0, Math.min(1, x));
    // Shown once the face has turned towards the viewer, gone as the board backs away.
    const k = clamp01((st.spin - Math.PI * 1.72) / (Math.PI * 0.18)) * clamp01((27 - st.cz) / 7) * (lite ? 0 : 1);
    hud.style.opacity = Math.min(1, 0.35 + k) * st.fade;
    rd.r.textContent = `${((st.spin * 180 / Math.PI) % 360).toFixed(1)}°`;
    rd.d.textContent = `${(Math.hypot(st.cx, st.cy, st.cz) / 10).toFixed(2)} m`;
    rd.l.textContent = String(Math.round(st.light * 20));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    CALL.forEach((c, i) => {
      board.localToWorld(v3.copy(c.p)).project(camera);
      const x = (v3.x + 1) / 2 * W, y = (1 - v3.y) / 2 * H;
      const ex = x + c.dx * Math.min(220, W * 0.13), ey = y + c.dy * 70;
      lines[i].setAttribute('d', `M${x},${y} L${ex},${ey} L${ex + c.dx * 40},${ey}`);
      lines[i].style.strokeDashoffset = String(400 * (1 - k));
      dot[i].setAttribute('cx', x); dot[i].setAttribute('cy', y);
      dot[i].style.opacity = k;
      c.el.style.opacity = clamp01(k * 1.6 - 0.6);
      c.el.style.transform = `translate(${c.dx > 0 ? ex + c.dx * 48 : ex + c.dx * 48 - c.el.offsetWidth}px, ${ey - c.el.offsetHeight / 2}px)`;
    });
  }

  const st = { spin: Math.PI, cx: 7.5, cz: 15.5, cy: 1.2, light: 25, env: 1, fade: 1, logo: 0, up: 0, dart: 0 };
  const placeDart = () => {
    const D = 7, halfH = D * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), halfW = halfH * camera.aspect;
    const e = st.dart;
    holder.visible = e > 0.001;
    holder.position.set(halfW * 0.48, (1 - e) * (-halfH * 2 - 2.5) + 1.25, -D);
    const slow = reduce ? 0 : (performance.now() - t0) / 1000 * 0.55;
    spinner.rotation.y = slow + e * Math.PI * 6;
  };
  const layer = q('.ld-l1');
  const TOP = 72, SMALL = 0.5; // logo's resting place above the menu, and its scale there
  const draw = () => {
    board.rotation.y = st.spin;
    // Portrait screens: pull back so the whole surround and light fit the width.
    const k = Math.max(1, 1.25 / (canvas.clientWidth / Math.max(1, canvas.clientHeight)));
    camera.position.set(st.cx * k, st.cy, st.cz * k);
    camera.lookAt(0, 0.25, 0);
    spot.intensity = st.light;
    s.setRoom(st.env);
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
    board.visible = st.fade > 0;
    placeDart();
    renderer.render(scene, camera);
    canvas.style.opacity = st.fade > 0 ? st.fade : (dart.visible && st.dart > 0 ? 1 : 0);
    placeHud();
    place();
  };
  // Logo layer: centred during the intro, then it rises and shrinks to sit at the top of the menu (one page).
  function place() {
    img.style.opacity = st.logo;
    img.style.transform = `translateY(${(1 - st.logo) * 60}vh)`;
    const u = st.up;
    layer.style.top = `calc(${50 * (1 - u)}% + ${TOP * u}px)`;
    layer.style.transform = `translateY(${-50 * (1 - u)}%) scale(${1 - (1 - SMALL) * u})`;
  }
  // Leave room for the small logo at the top of the menu.
  const menu = document.getElementById('menu');
  const room = () => { if (menu) menu.style.paddingTop = `${TOP + img.offsetHeight * SMALL + 36}px`; };
  img.addEventListener('load', room);

  const hint = q('.ld-hint');
  const skip = document.getElementById('skip');
  let done = false;
  const tl = gsap.timeline({ paused: true, onUpdate: () => {
    done = st.fade <= 0 && !(dart.visible && st.dart > 0);
    canvas.style.visibility = done ? 'hidden' : '';
    hud.style.visibility = st.fade <= 0 ? 'hidden' : '';
    hint.style.opacity = Math.max(0, 1 - tl.progress() * 12);
    if (skip) skip.hidden = tl.progress() > 0.97;
    if (!done) draw(); else place();
  } });
  // Scroll scrubs this: from the back (DartDuel mark) a half turn to the face, then the board backs away
  // into the distance and fades out, and the logo rises in from the bottom of the screen.
  // Steps overlap so the motion never stops: the board starts turning on the first scroll, starts backing away
  // before the turn is over, and the logo starts rising to the menu before it has settled.
  tl.to(st, { spin: Math.PI * 2, duration: 2.2, ease: 'none' }, 0)
    .to(st, { cx: 0, cy: 0.3, duration: 2.2, ease: 'sine.out' }, 0)
    .to(st, { cz: 60, duration: 2.1, ease: 'power2.in' }, 1.5)
    .to(st, { fade: 0, duration: 0.9, ease: 'none' }, 2.9)
    .to(st, { logo: 1, duration: 1.3, ease: 'power1.out' }, 3.0)
    .to(st, { up: 1, duration: 2.2, ease: 'power1.inOut' }, 3.8)
    .to(st, { dart: 1, duration: 2.2, ease: 'power2.out' }, 3.8);
  // Keeps the dart turning once the scroll has stopped.
  const spinLoop = () => { if (!root.isConnected) return; if (dart.visible && st.dart > 0 && st.fade <= 0 && !document.hidden) draw(); requestAnimationFrame(spinLoop); };
  if (!lite) requestAnimationFrame(spinLoop);

  const ro = new ResizeObserver(() => { s.resize(); room(); if (!done) draw(); else place(); });
  ro.observe(canvas);
  s.resize();
  draw();
  canvas.classList.add('ld-ready');
  requestAnimationFrame(() => dispatchEvent(new Event('dd-ready'))); // drop the loading screen
  setTimeout(makeLogo, 60);
  let lenis = null, trig = null;
  const tick = (time) => lenis?.raf(time * 1000);
  const still = location.hostname === 'localhost' && location.search.includes('still'); // dev: frame-by-frame capture
  if (reduce) {
    root.classList.add('ld-static'); // no scrubbing: show the end state, short track
    tl.progress(1);
  } else if (!still) {
    lenis = new Lenis({ lerp: 0.1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    trig = ScrollTrigger.create({ trigger: q('.ld-track'), start: 'top top', end: 'bottom bottom', scrub: 0.6, animation: tl });
  }

  // Skip link: straight to the menu, and finish the intro.
  if (skip) skip.onclick = (e) => {
    e.preventDefault();
    const menu = document.getElementById('menu');
    if (lenis) lenis.scrollTo(menu, { duration: 1.4 }); else menu.scrollIntoView();
    document.getElementById('name')?.focus({ preventScroll: true });
  };

  // The home screen is replaced wholesale when a game starts: free everything as soon as we leave the DOM.
  const mo = new MutationObserver(() => {
    if (root.isConnected) return;
    mo.disconnect(); ro.disconnect(); if (menu) menu.style.paddingTop = '';
    trig?.kill(); tl.kill();
    gsap.ticker.remove(tick); lenis?.destroy();
    s.dispose();
  });
  mo.observe(document.getElementById('app'), { childList: true });
  if (location.hostname === 'localhost') window.__ld = { s, st, tl, draw }; // dev only: inspect the scene from tests
  return s;
}
