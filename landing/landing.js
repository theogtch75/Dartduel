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
  s.dart.visible = false;
  // Soft room light from the viewer's side, so the back of the board reads as moulded plastic, not a black hole.
  const fill = new THREE.DirectionalLight(0xfff3ea, 1.6);
  fill.position.set(4, 5, 12);
  scene.add(fill);

  const st = { spin: Math.PI, cx: 7.5, cz: 15.5, cy: 1.2, light: 25, env: 1, fade: 1, logo: 0, up: 0 };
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
    renderer.render(scene, camera);
    canvas.style.opacity = st.fade;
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
    done = st.fade <= 0;
    canvas.style.visibility = done ? 'hidden' : '';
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
    .to(st, { up: 1, duration: 2.2, ease: 'power1.inOut' }, 3.8);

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
