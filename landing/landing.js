// Landing entry point. Loaded on demand from the home screen only, so game screens never pay for three.js.
import { createScene, boardPoint, segmentAngle } from './scene.js';

export function mountLanding(root) {
  const canvas = root.querySelector('canvas');
  const lite = matchMedia('(max-width: 767px)').matches;
  const s = createScene(canvas, { lite });

  // Step (a): static, well-lit frame. Dart stuck in the treble 20.
  const hit = boardPoint(1.03, segmentAngle(20), 0.19);
  s.dart.position.copy(hit).add({ x: 0, y: 0, z: -0.12 });
  s.dart.rotation.set(-0.16, 0.05, 0);
  s.camera.position.set(3.6, 1.2, 7.6);
  s.camera.lookAt(-0.9, 0.15, 0);

  const draw = () => { s.resize(); s.render(); };
  const ro = new ResizeObserver(draw);
  ro.observe(canvas);
  draw();

  // The home screen is replaced wholesale when a game starts: free the GPU as soon as we leave the DOM.
  const mo = new MutationObserver(() => {
    if (!root.isConnected) { mo.disconnect(); ro.disconnect(); s.dispose(); }
  });
  mo.observe(document.getElementById('app'), { childList: true });
  if (location.hostname === 'localhost') window.__ld = { s, draw }; // dev only: inspect the scene from tests
  return s;
}
