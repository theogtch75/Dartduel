// Landing intro, driven by the scroll: a sticky stage inside a tall track. As the page scrolls,
// the lit board turns a full 360° while the camera closes in, then fades out onto the red/black brushed-metal
// background, where the 3D logo stays. Loaded on demand from the home screen only.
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
  const { url } = logoImage(Math.min(1400, Math.max(700, innerWidth * 0.45 * Math.min(2, devicePixelRatio || 1))), { lite });
  img.src = url;

  const s = createScene(canvas, { lite, rig: true });
  const { camera, spot, renderer, scene, board } = s;
  renderer.setClearColor(0x000000, 0);
  scene.background = null; // the canvas is drawn over the metal background
  s.wall.visible = false;  // free space for the board to turn
  s.dart.visible = false;

  const st = { spin: 0, cx: 7.5, cz: 15.5, cy: 1.2, light: 25, env: 1, fade: 1, logo: 0 };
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
    img.style.opacity = st.logo;
    img.style.transform = `translateY(${(1 - st.logo) * 14}px)`;
  };

  const hint = q('.ld-hint');
  let done = false;
  const tl = gsap.timeline({ paused: true, onUpdate: () => {
    done = st.fade <= 0;
    canvas.style.visibility = done ? 'hidden' : '';
    hint.style.opacity = Math.max(0, 1 - tl.progress() * 12);
    if (!done) draw(); else { img.style.opacity = st.logo; img.style.transform = `translateY(${(1 - st.logo) * 14}px)`; }
  } });
  // Scroll scrubs this: 360° with the camera closing in, then the board fades into the background.
  tl.to(st, { spin: Math.PI * 2, duration: 3.2, ease: 'power1.inOut' }, 0.1)
    .to(st, { cz: 3.4, cx: 0, cy: 0.05, duration: 3.2, ease: 'power2.in' }, 0.1)
    .to(st, { fade: 0, duration: 1.0, ease: 'power1.inOut' }, 2.6)
    .to(st, { logo: 1, duration: 0.9, ease: 'power2.out' }, 3.1)
    .to({}, { duration: 0.6 }); // hold on the logo before the menu scrolls in

  const ro = new ResizeObserver(() => { s.resize(); if (!done) draw(); });
  ro.observe(canvas);
  s.resize();
  draw();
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
    trig = ScrollTrigger.create({ trigger: q('.ld-track'), start: 'top top', end: 'bottom bottom', scrub: 0.4, animation: tl });
  }

  // Skip link: straight to the menu, and finish the intro.
  const skip = document.getElementById('skip');
  if (skip) skip.onclick = (e) => {
    e.preventDefault();
    const menu = document.getElementById('menu');
    if (lenis) lenis.scrollTo(menu, { duration: 1.4 }); else menu.scrollIntoView();
    document.getElementById('name')?.focus({ preventScroll: true });
  };
  const io = new IntersectionObserver(([e]) => { if (skip) skip.hidden = e.intersectionRatio < 0.05; }, { threshold: [0, 0.05, 0.2] });
  io.observe(q('.ld-track'));

  // The home screen is replaced wholesale when a game starts: free everything as soon as we leave the DOM.
  const mo = new MutationObserver(() => {
    if (root.isConnected) return;
    mo.disconnect(); ro.disconnect(); io.disconnect();
    trig?.kill(); tl.kill();
    gsap.ticker.remove(tick); lenis?.destroy();
    s.dispose();
  });
  mo.observe(document.getElementById('app'), { childList: true });
  if (location.hostname === 'localhost') window.__ld = { s, st, tl, draw }; // dev only: inspect the scene from tests
  return s;
}
