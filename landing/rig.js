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
  x.fillStyle = '#d42a22'; x.fillText('Duel', x0 + w1, 100);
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
  const rubber = new THREE.MeshPhysicalMaterial({ color: 0x0c0c0d, roughness: 0.7, clearcoat: 0.1, clearcoatRoughness: 0.8, side: THREE.DoubleSide });
  const surround = new THREE.Mesh(sGeo, rubber);
  surround.castShadow = surround.receiveShadow = !lite;
  g.add(surround);
  // Brushed steel edge band around the outside.
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(SURROUND_OUT + 0.012, SURROUND_OUT + 0.012, 0.16, lite ? 96 : 192, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.3 }));
  rim.rotation.x = Math.PI / 2; rim.position.z = -0.08;
  g.add(rim);

  // Red pinstripes, broken at the top (light arms), bottom (mark) and sides.
  const red = new THREE.MeshPhysicalMaterial({ color: 0xd0221d, emissive: 0x5a0606, roughness: 0.45, clearcoat: 0.4 });
  const arcs = [[0.25, 1.2], [1.95, 1.2], [3.39, 1.2], [5.09, 0.95]];
  for (const [r0, r1] of [[2.94, 2.985], [3.05, 3.075]]) for (const [a, len] of arcs) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, lite ? 24 : 64, 1, a, len), red);
    m.position.z = FRONT + 0.025;
    g.add(m);
  }
  // Wordmark at the bottom of the surround.
  const wm = wordmark(lite);
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.43), new THREE.MeshPhysicalMaterial({ map: wm, transparent: true, roughness: 0.5 }));
  mark.position.set(0, -2.95, FRONT + 0.03);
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
  const ring = new THREE.Group();
  ring.add(bandMesh, leds, edge);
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
  const setPower = (k) => { lights.forEach((L) => { L.intensity = 30 * k; }); leds.material.color.setScalar(Math.max(0.15, k)); };
  return { group: g, lights, setPower, dispose: () => { wm.dispose(); disposeList.forEach((d) => d.dispose?.()); } };
}
