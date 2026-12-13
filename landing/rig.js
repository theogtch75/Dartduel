// Tournament setup around the board: thick black surround with red pinstripes and a DartDuel mark,
// plus an LED ring light arched over the top on three arms, switched on (it lights the board).
// Everything is added to the board group so it turns with it.
import * as THREE from '../vendor/three.min.js';

const SURROUND_IN = 2.27, SURROUND_OUT = 3.55, FRONT = 0.24;

function wordmark(lite) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
  const x = c.getContext('2d');
  x.font = '800 150px "Inter Tight", system-ui, sans-serif';
  x.textBaseline = 'middle';
  const w1 = x.measureText('Dart').width, w2 = x.measureText('Duel').width, x0 = (1024 - w1 - w2) / 2;
  x.fillStyle = '#f2f2f2'; x.fillText('Dart', x0, 100);
  x.fillStyle = '#8b5cf6'; x.fillText('Duel', x0 + w1, 100);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = lite ? 2 : 8;
  return t;
}

// Big wordmark for the back of the board, in the logo colours: brushed steel "Dart", red lacquer "Duel".
function backMark(lite) {
  const W = 2048, H = 400;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.font = '800 330px "Inter Tight", system-ui, sans-serif';
  x.textBaseline = 'middle';
  const w1 = x.measureText('Dart').width, w2 = x.measureText('Duel').width, x0 = (W - w1 - w2) / 2;
  const steel = x.createLinearGradient(0, 40, 0, H - 40);
  [[0, '#f4f5f6'], [0.45, '#a9adb2'], [0.55, '#7d8187'], [1, '#d9dcdf']].forEach(([o, col]) => steel.addColorStop(o, col));
  const red = x.createLinearGradient(0, 40, 0, H - 40);
  [[0, '#c4b5fd'], [0.5, '#7c3aed'], [1, '#3b0f8c']].forEach(([o, col]) => red.addColorStop(o, col));
  x.fillStyle = steel; x.fillText('Dart', x0, H / 2 + 10);
  x.fillStyle = red; x.fillText('Duel', x0 + w1, H / 2 + 10);
  // Fine horizontal brushing over the letters only.
  x.globalCompositeOperation = 'source-atop';
  for (let y = 0; y < H; y += 2) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; x.fillRect(0, y, W, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = lite ? 2 : 8;
  return t;
}

function backTexture(lite) {
  const N = lite ? 512 : 1024, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), m = N / 2;
  const base = x.createRadialGradient(m * 0.85, m * 0.7, 0, m, m, m);
  base.addColorStop(0, '#4a4a4e'); base.addColorStop(0.6, '#36363a'); base.addColorStop(1, '#2a2a2d');
  x.fillStyle = base; x.fillRect(0, 0, N, N);
  // Moulding steps: thin light/dark ring pairs.
  for (const r of [0.93, 0.66, 0.34]) {
    x.lineWidth = N * 0.004;
    x.strokeStyle = 'rgba(255,255,255,.10)'; x.beginPath(); x.arc(m, m, m * r, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(m, m, m * r + N * 0.004, 0, Math.PI * 2); x.stroke();
  }
  // Fine grain.
  const img = x.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = lite ? 2 : 8;
  return t;
}

export function buildRig(lite) {
  const g = new THREE.Group();
  const disposeList = [];
  const keep = (o) => { disposeList.push(o); return o; };

  // Surround: lathe profile around Z, rounded outer lip.
  const prof = [[SURROUND_IN, -0.26], [SURROUND_IN, FRONT - 0.02], [SURROUND_IN + 0.04, FRONT], [3.3, FRONT + 0.02], [3.45, FRONT - 0.02], [3.53, FRONT - 0.1], [SURROUND_OUT, 0.0], [SURROUND_OUT - 0.02, -0.2], [3.45, -0.26]]
    .map(([r, z]) => new THREE.Vector2(r, z));
  const sGeo = new THREE.LatheGeometry(prof, lite ? 96 : 192);
  sGeo.rotateX(Math.PI / 2);
  const rubber = new THREE.MeshPhysicalMaterial({ color: 0x0b0a0d, roughness: 0.55, clearcoat: 0.55, clearcoatRoughness: 0.35, sheen: 0.3, sheenColor: new THREE.Color(0x2a1a4a), side: THREE.DoubleSide });
  const surround = new THREE.Mesh(sGeo, rubber);
  surround.castShadow = surround.receiveShadow = !lite;
  g.add(surround);
  // Brushed steel edge band around the outside.
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(SURROUND_OUT + 0.012, SURROUND_OUT + 0.012, 0.16, lite ? 96 : 192, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.3 }));
  rim.rotation.x = Math.PI / 2; rim.position.z = -0.08;
  g.add(rim);
  // Back plate closing the surround, with the DartDuel mark seen during the spin.
  // Moulded anthracite plastic, not pure black: soft centre sheen, moulding steps, fine grain.
  const bpTex = backTexture(lite);
  const backPlate = new THREE.Mesh(new THREE.CircleGeometry(3.47, lite ? 96 : 192), new THREE.MeshPhysicalMaterial({
    map: bpTex, bumpMap: bpTex, bumpScale: 0.6, roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.5,
  }));
  backPlate.rotation.y = Math.PI; backPlate.position.z = -0.262;
  g.add(backPlate);
  disposeList.push(bpTex);
  // Steel hanging bracket at the top and four screws.
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xb9bdc2, metalness: 1, roughness: 0.32 });
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 0.06), steel);
  bracket.position.set(0, 1.75, -0.3);
  g.add(bracket);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.09, 0.02), new THREE.MeshBasicMaterial({ color: 0x050505 }));
  slot.position.set(0, 1.75, -0.335);
  g.add(slot);
  const screwGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.04, 24);
  for (const [x, y] of [[-0.62, 1.75], [0.62, 1.75], [-1.9, -1.9], [1.9, -1.9]]) {
    const sc = new THREE.Mesh(screwGeo, steel);
    sc.rotation.x = Math.PI / 2; sc.position.set(x, y, -0.29);
    g.add(sc);
  }
  const bmTex = backMark(lite);
  const bm = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6 * 400 / 2048), new THREE.MeshPhysicalMaterial({
    map: bmTex, transparent: true, metalness: 0.55, roughness: 0.35, emissive: 0xffffff, emissiveMap: bmTex, emissiveIntensity: 0.55,
  }));
  bm.rotation.y = Math.PI; bm.position.z = -0.27;
  g.add(bm);
  disposeList.push(bmTex);

  // Violet pinstripes, broken at the top (light arms), bottom (mark) and sides.
  const red = new THREE.MeshPhysicalMaterial({ color: 0x7c3aed, emissive: 0x3b1080, emissiveIntensity: 1.4, roughness: 0.35, clearcoat: 0.6 });
  const arcs = [[0.25, 1.2], [1.95, 1.2], [3.39, 1.0], [5.03, 1.01]];
  for (const [r0, r1] of [[2.94, 2.985], [3.05, 3.075]]) for (const [a, len] of arcs) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, lite ? 24 : 64, 1, a, len), red);
    m.position.z = FRONT + 0.025;
    g.add(m);
  }
  // Wordmark at the bottom of the surround.
  const wm = wordmark(lite);
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), new THREE.MeshPhysicalMaterial({ map: wm, transparent: true, roughness: 0.5 }));
  mark.position.set(0, -3.0, FRONT + 0.03);
  g.add(mark);

  // LED ring: a curved band in front of the board, LEDs on its inner face.
  const R = 3.72, Z = 1.55, ARC = THREE.MathUtils.degToRad(160), START = THREE.MathUtils.degToRad(10);
  const band = new THREE.CylinderGeometry(R, R, 0.24, lite ? 48 : 128, 1, true, 0, ARC);
  band.rotateX(Math.PI / 2);
  const bandMesh = new THREE.Mesh(band, new THREE.MeshPhysicalMaterial({ color: 0x2a2b2e, metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide }));
  const ledGeo = new THREE.CylinderGeometry(R - 0.012, R - 0.012, 0.07, lite ? 48 : 128, 1, true, 0, ARC);
  ledGeo.rotateX(Math.PI / 2);
  const leds = new THREE.Mesh(ledGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  // Lit front edge so the ring reads as switched on from any angle.
  const edge = new THREE.Mesh(new THREE.TorusGeometry(R - 0.02, 0.018, 6, lite ? 48 : 128, ARC), leds.material);
  edge.rotation.z = -Math.PI / 2; edge.position.z = 0.12;
  // Glow around the LEDs: additive halo bands (no post-processing, keeps the canvas transparent).
  const halo = (w, k) => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128;
    const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(235,228,255,${k})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 4, 128);
    const tex = new THREE.CanvasTexture(c); disposeList.push(tex);
    const geo = new THREE.CylinderGeometry(R - 0.03, R - 0.03, w, lite ? 48 : 128, 1, true, 0, ARC); geo.rotateX(Math.PI / 2);
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  };
  const glowA = halo(0.5, 0.55), glowB = halo(1.3, 0.18);
  const ring = new THREE.Group();
  ring.add(bandMesh, leds, edge, glowA, glowB);
  // After the tilt, theta 0 sits at the bottom (-90°): turn the arc so it spans 10°..170°, over the top.
  ring.rotation.z = START + Math.PI / 2;
  ring.position.z = Z;
  g.add(ring);

  // Three flat arms from the ring back to the top of the surround.
  const armMat = new THREE.MeshPhysicalMaterial({ color: 0x2a2b2e, metalness: 0.8, roughness: 0.3 });
  for (const deg of [55, 90, 125]) {
    const a = THREE.MathUtils.degToRad(deg);
    const A = new THREE.Vector3(Math.cos(a) * (R - 0.02), Math.sin(a) * (R - 0.02), Z);
    const B = new THREE.Vector3(Math.cos(a) * 3.05, Math.sin(a) * 3.05, FRONT + 0.02);
    const len = A.distanceTo(B);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, len), armMat);
    arm.position.copy(A).add(B).multiplyScalar(0.5);
    arm.up.set(Math.cos(a), Math.sin(a), 0); // flat side faces the centre, width runs along the arc
    arm.lookAt(B);
    arm.castShadow = !lite;
    g.add(arm);
  }

  // The ring actually lights the board: three warm-white spots along the arc, aimed at the bull.
  const lights = [];
  for (const deg of [35, 90, 145]) {
    const a = THREE.MathUtils.degToRad(deg);
    const L = new THREE.SpotLight(0xfff6ea, 30, 0, 0.85, 0.9, 2);
    L.position.set(Math.cos(a) * (R - 0.1), Math.sin(a) * (R - 0.1), Z - 0.05);
    L.target.position.set(0, -0.15, 0.2);
    if (deg === 90 && !lite) {
      L.castShadow = true;
      L.shadow.mapSize.set(1024, 1024);
      L.shadow.bias = -0.0002; L.shadow.normalBias = 0.01; L.shadow.radius = 4;
      L.shadow.camera.near = 0.5; L.shadow.camera.far = 8;
    }
    g.add(L, L.target);
    lights.push(L);
  }
  const setPower = (k) => { lights.forEach((L) => { L.intensity = 30 * k; }); leds.material.color.setScalar(Math.max(0.15, k)); glowA.material.opacity = glowB.material.opacity = Math.min(1, k); };
  return { group: g, lights, setPower, dispose: () => { wm.dispose(); disposeList.forEach((d) => d.dispose?.()); } };
}
