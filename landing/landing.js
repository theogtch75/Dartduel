// Landing entry point. Loaded on demand from the home screen only, so game screens never pay for three.js.
// One sticky stage (canvas + text layers) inside a tall track; a single GSAP timeline, scrubbed by the
// scroll position, drives camera, light, darts and text. Rendering happens only when something changed.
import * as THREE from '../vendor/three.min.js';
import { gsap, ScrollTrigger } from '../vendor/gsap.min.js';
import Lenis from '../vendor/lenis.min.js';
import { createScene, boardPoint, segmentAngle } from './scene.js';

gsap.registerPlugin(ScrollTrigger);

const TXT = {
  title: 'DartDuel',
  line: 'Online 1v1 darts. Each player streams their own board from an iPhone.',
  t20: 'T20 · 60',
};

// Dart flight: quadratic Bézier ending on the board with the dart slightly nose-down, as a real throw lands.
function flight(dart, hit, from) {
  const end = hit.clone().add(new THREE.Vector3(0, 0, -0.12)); // tip sinks ~12 mm into the sisal
  const back = new THREE.Vector3(-0.03, 0.16, 1).normalize();
  const p1 = end.clone().addScaledVector(back, 2.6);
  const p0 = p1.clone().add(from);
  const pos = new THREE.Vector3(), tan = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
  return (t) => {
    dart.visible = t > 0;
    if (!dart.visible) return;
    const u = 1 - t;
    pos.set(0, 0, 0).addScaledVector(p0, u * u).addScaledVector(p1, 2 * u * t).addScaledVector(end, t * t);
    tan.copy(p1).sub(p0).multiplyScalar(2 * u).addScaledVector(tmp.copy(end).sub(p1), 2 * t).normalize();
    dart.position.copy(pos);
    dart.lookAt(look.copy(pos).sub(tan)); // the tail (+Z) trails behind the direction of travel
    dart.userData.rest = dart.quaternion.clone();
  };
}

export function mountLanding(root) {
  root.innerHTML = `<div class="ld-track">
    <div class="ld-stage">
      <canvas class="ld-canvas" aria-hidden="true"></canvas>
      <div class="ld-layer ld-l1"><h1 class="ld-title">${TXT.title}</h1><p class="ld-line">${TXT.line}</p></div>
      <div class="ld-layer ld-l2"><p class="ld-tag">${TXT.t20}</p></div>
    </div>
  </div>`;
  root.classList.add('ld-on');
  const canvas = root.querySelector('canvas');
  const lite = matchMedia('(max-width: 767px)').matches;
  const s = createScene(canvas, { lite });
  const { camera, spot } = s;

  // Animated state: everything the timeline touches lives here.
  const st = { cx: 1.9, cy: -0.2, cz: 2.3, lx: -0.25, ly: 0.55, lz: 0, light: 0.6, env: 0.05, fov: 30, d1: 0, wob: 0 };
  const fly1 = flight(s.dart, boardPoint(1.03, segmentAngle(20)), new THREE.Vector3(2.2, 0.9, 6));

  let dirty = true;
  const look = new THREE.Vector3();
  const apply = () => {
    camera.position.set(st.cx, st.cy, st.cz);
    camera.lookAt(look.set(st.lx, st.ly, st.lz));
    if (camera.fov !== st.fov) { camera.fov = st.fov; camera.updateProjectionMatrix(); }
    spot.intensity = st.light;
    s.setRoom(st.env);
    fly1(st.d1);
    // Barrel shiver after impact: a damped wobble around the tip, on top of the resting pose.
    if (st.wob > 0 && s.dart.visible) {
      const now = performance.now() / 1000;
      s.dart.rotateX(Math.sin(now * 55) * 0.035 * st.wob);
      s.dart.rotateY(Math.cos(now * 47) * 0.02 * st.wob);
    }
  };
  const draw = () => { apply(); s.render(); dirty = false; };

  const tl = gsap.timeline({ defaults: { ease: 'none' }, onUpdate: () => { dirty = true; } });
  const q = (sel) => root.querySelector(sel);
  // 1. Close-up in the dark, the light comes up.
  tl.to(st, { light: 150, env: 1, duration: 1.2, ease: 'power2.in' }, 0)
    .to(st, { cx: 1.5, cz: 2.9, duration: 1.2 }, 0)
    .to(q('.ld-l1'), { autoAlpha: 0, y: -30, duration: 0.4 }, 1.1)
  // 2. Camera pulls back and swings ~30°, a dart flies in and sticks in the treble 20.
    .to(st, { cx: 3.3, cy: 1.1, cz: 6.9, lx: -0.8, ly: 0.2, fov: 30, duration: 1.6, ease: 'power2.inOut' }, 1.2)
    .to(st, { d1: 1, duration: 0.55, ease: 'power1.in' }, 2.1)
    .call(() => { if (tl.scrollTrigger?.direction !== -1) gsap.fromTo(st, { wob: 1 }, { wob: 0, duration: 0.7, ease: 'power2.out' }); }, null, 2.66)
    .fromTo(q('.ld-l2'), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.25 }, 2.7)
    .to({}, { duration: 0.5 });

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lenis = null;
  if (!reduce) {
    lenis = new Lenis({ lerp: 0.12 });
    lenis.on('scroll', ScrollTrigger.update);
  }
  const raf = (time) => { lenis?.raf(time * 1000); if (dirty || st.wob > 0) draw(); };
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(0);
  ScrollTrigger.create({ trigger: q('.ld-track'), start: 'top top', end: 'bottom bottom', scrub: reduce ? false : true, animation: tl });

  const ro = new ResizeObserver(() => { s.resize(); dirty = true; });
  ro.observe(canvas);
  s.resize();
  draw();

  // Skip link: jump straight to the menu (Lenis-aware so it does not fight the smooth scroll).
  const skip = document.getElementById('skip');
  if (skip) skip.onclick = (e) => {
    e.preventDefault();
    const menu = document.getElementById('menu');
    if (lenis) lenis.scrollTo(menu, { immediate: true }); else menu.scrollIntoView();
    document.getElementById('name')?.focus({ preventScroll: true });
  };

  // The home screen is replaced wholesale when a game starts: free everything as soon as we leave the DOM.
  const mo = new MutationObserver(() => {
    if (root.isConnected) return;
    mo.disconnect(); ro.disconnect();
    gsap.ticker.remove(raf);
    ScrollTrigger.getAll().forEach((t) => t.kill());
    tl.kill(); gsap.killTweensOf(st);
    lenis?.destroy();
    s.dispose();
  });
  mo.observe(document.getElementById('app'), { childList: true });
  if (location.hostname === 'localhost') window.__ld = { s, st, tl, draw }; // dev only: inspect the scene from tests
  return s;
}
