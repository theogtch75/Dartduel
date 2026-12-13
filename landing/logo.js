// DartDuel 3D logo for the hero: interlaced double D (brushed steel over red lacquer) + "Dart" steel / "Duel" red.
// Geometry and materials follow the validated logo source; rendered into the main canvas over the board.
import * as THREE from '../vendor/three.min.js';
import glyphs from './logo-glyphs.js';

// Studio environment: long softbox above, thin strip on the left, gradient card behind the camera.
function studio() {
  const sc = new THREE.Scene();
  const disposables = [];
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); disposables.push(geo, mat); sc.add(m); return m; };
  add(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshBasicMaterial({ color: 0x050505, side: THREE.BackSide }));
  const panel = (w, h, x, y, z, k) => {
    const m = add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.96, 0.9).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0);
  };
  panel(14, 2.2, 0, 7, 5, 10);
  panel(1.2, 10, -8, 0, 4, 2);
  panel(6, 1, 0, -7, 6, 0.6);
  const gc = document.createElement('canvas'); gc.width = 4; gc.height = 256;
  const g = gc.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgb(255,245,230)'); gr.addColorStop(0.45, 'rgb(60,58,55)'); gr.addColorStop(0.55, 'rgb(25,24,23)'); gr.addColorStop(1, 'rgb(8,8,8)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace; disposables.push(gt);
  const card = add(new THREE.PlaneGeometry(22, 18), new THREE.MeshBasicMaterial({ map: gt, side: THREE.DoubleSide }));
  card.position.set(0, 0, 9.5); card.lookAt(0, 0, 0);
  return { sc, dispose: () => disposables.forEach((d) => d.dispose()) };
}

// Static picture of the logo with a transparent background, rendered once with a throwaway renderer.
export function logoImage(widthPx, { lite = false } = {}) {
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
  r.setClearColor(0x000000, 0);
  const logo = createLogo(r, { lite });
  const w = Math.round(widthPx), h = Math.round(widthPx / logo.aspect);
  r.setPixelRatio(1); r.setSize(w, h, false);
  r.setScissorTest(true);
  r.clear();
  logo.render(new THREE.Vector4(0, 0, w, h), 1);
  const url = canvas.toDataURL('image/png');
  logo.dispose(); r.dispose(); r.forceContextLoss();
  return { url, aspect: logo.aspect };
}

export function createLogo(renderer, { lite = false } = {}) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const st = studio();
  const envRT = pmrem.fromScene(st.sc, 0.02);
  st.dispose(); pmrem.dispose();

  const steel = new THREE.MeshPhysicalMaterial({ color: 0xc4c8cc, metalness: 1, roughness: 0.35, anisotropy: 0.8, anisotropyRotation: Math.PI / 2, envMap: envRT.texture, envMapIntensity: 1.4 });
  const red = new THREE.MeshPhysicalMaterial({ color: 0x6d28d9, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.25, envMap: envRT.texture, envMapIntensity: 0.4 });
  const curveSegments = lite ? 32 : 96, bevelSegments = lite ? 2 : 4;

  // The D: 512-unit logo space, stroke sw around radius R, straight back at xs.
  const u = (v) => v / 128;
  const dShape = (xs, cx, cy, R, sw) => {
    const X = (x) => u(x - 256), Y = (y) => u(256 - y), ro = R + sw / 2, ri = R - sw / 2;
    const s = new THREE.Shape();
    s.moveTo(X(xs - sw / 2), Y(cy - ro)); s.lineTo(X(cx), Y(cy - ro));
    s.absarc(X(cx), Y(cy), u(ro), Math.PI / 2, -Math.PI / 2, true);
    s.lineTo(X(xs - sw / 2), Y(cy + ro)); s.closePath();
    const h = new THREE.Path();
    h.moveTo(X(xs + sw / 2), Y(cy - ri)); h.lineTo(X(xs + sw / 2), Y(cy + ri)); h.lineTo(X(cx), Y(cy + ri));
    h.absarc(X(cx), Y(cy), u(ri), -Math.PI / 2, Math.PI / 2, false);
    h.closePath(); s.holes.push(h);
    return s;
  };
  const ex = (shape, depth) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.022, bevelSegments, curveSegments });
  const group = new THREE.Group();
  const front = new THREE.Mesh(ex(dShape(92, 160, 256, 150, 44), 0.16), steel);
  front.position.set(-4.3, 0, 0.14);
  const back = new THREE.Mesh(ex(dShape(196, 264, 256, 150, 44), 0.12), red);
  back.position.set(-4.3, 0, 0);
  group.add(front, back);

  const word = (cmds, mat) => {
    const S = 2, sp = new THREE.ShapePath();
    for (const [t, ...a] of cmds) {
      const p = a.map((v) => v * S);
      if (t === 'M') sp.moveTo(p[0], p[1]);
      else if (t === 'L') sp.lineTo(p[0], p[1]);
      else if (t === 'Q') sp.quadraticCurveTo(p[0], p[1], p[2], p[3]);
      else if (t === 'C') sp.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
    }
    const g = new THREE.ExtrudeGeometry(sp.toShapes(false), { depth: 0.14, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.012, bevelSegments: lite ? 1 : 3, curveSegments: lite ? 12 : 32 });
    const m = new THREE.Mesh(g, mat); m.position.set(-2.25, -0.73, 0.14);
    group.add(m);
  };
  word(glyphs.dart, steel);
  word(glyphs.duel, red);

  // Centre the lockup on the origin.
  const box = new THREE.Box3().setFromObject(group), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  group.position.sub(c);
  scene.add(group);

  const spot = new THREE.SpotLight(0xfff1de, 80, 0, 1.0, 0.85, 2);
  spot.position.set(0.6, 5, 3.6);
  spot.target.position.set(0, -0.3, 0);
  scene.add(spot, spot.target);

  const camera = new THREE.PerspectiveCamera(12, size.x / size.y, 0.1, 60);
  const fit = (aspect) => {
    camera.aspect = aspect;
    const vh = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(size.y * 1.08 / vh, size.x * 1.04 / (vh * aspect)) + size.z;
    camera.position.set(0, 0, dist); camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  const aspect = size.x / size.y; // the DOM placeholder uses this ratio

  // k in 0..1: light and reflections together, so the lockup can fade into the dark with the hero.
  const render = (rect, k) => {
    if (k <= 0.001 || rect.z < 2 || rect.w < 2) return;
    spot.intensity = 80 * k;
    steel.envMapIntensity = 1.4 * k; red.envMapIntensity = 0.4 * k;
    renderer.setViewport(rect); renderer.setScissor(rect);
    fit(rect.z / rect.w);
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(scene, camera); // composited over the board already in the buffer
    renderer.autoClear = ac;
  };
  const dispose = () => {
    group.traverse((o) => o.geometry?.dispose());
    steel.dispose(); red.dispose(); envRT.dispose();
  };
  return { aspect, render, dispose };
}
