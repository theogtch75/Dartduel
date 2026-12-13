// Landing 3D scene: procedural steel-tip board, one dart, a dark room lit by a single spot.
// No external models: geometry, textures and number outlines are all generated here.
import * as THREE from '../vendor/three.min.js';
import { RoomEnvironment, Font, TextGeometry, mergeGeometries } from '../vendor/three.min.js';
import { BOARD, boardTextures, knurlTextures, wallNormal } from './textures.js';
import digits from './digits.js';
import { buildRig } from './rig.js';

const SEG = Math.PI / 10;
const FACE_Z = 0.19; // board is 38 mm deep, face sits at +19 mm

// Polar point on the board face: angle measured clockwise from the top (the 20).
export function boardPoint(r, clockwise, z = FACE_Z) {
  return new THREE.Vector3(Math.sin(clockwise) * r, Math.cos(clockwise) * r, z);
}
export const segmentAngle = (n) => BOARD.order.indexOf(n) * SEG;

function buildBoard(lite, aniso) {
  const g = new THREE.Group();
  const { map, normalMap } = boardTextures(lite ? 1024 : 2048, aniso);
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(BOARD.edge, lite ? 96 : 192),
    new THREE.MeshPhysicalMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.92, sheen: 0.4, sheenRoughness: 0.9, sheenColor: new THREE.Color(0x3a3228) }),
  );
  face.position.z = FACE_Z;
  face.receiveShadow = true;
  g.add(face);

  const side = new THREE.Mesh(
    new THREE.CylinderGeometry(BOARD.edge, BOARD.edge * 0.995, FACE_Z * 2, lite ? 96 : 192, 1, true),
    new THREE.MeshPhysicalMaterial({ color: 0x141312, roughness: 0.85 }),
  );
  side.rotation.x = Math.PI / 2;
  side.castShadow = !lite;
  g.add(side);
  // Back of the board (seen when it spins): plain black backing.
  const back = new THREE.Mesh(new THREE.CircleGeometry(BOARD.edge, lite ? 96 : 192), new THREE.MeshPhysicalMaterial({ color: 0x0d0c0b, roughness: 0.7 }));
  back.rotation.y = Math.PI;
  back.position.z = -FACE_Z;
  g.add(back);

  // Spider: round steel wires, rings + 20 radials, merged into one mesh.
  const wire = 0.0055, parts = [];
  for (const r of [BOARD.bullseye, BOARD.bull, BOARD.trebleIn, BOARD.trebleOut, BOARD.doubleIn, BOARD.doubleOut]) {
    const t = new THREE.TorusGeometry(r, wire, 6, lite ? 96 : Math.max(48, Math.round(r * 160)));
    t.translate(0, 0, FACE_Z + wire * 0.6);
    parts.push(t);
  }
  for (let k = 0; k < 20; k++) {
    const a = (k + 0.5) * SEG, len = BOARD.doubleOut - BOARD.bull;
    const c = new THREE.CylinderGeometry(wire, wire, len, 6, 1);
    c.translate(0, BOARD.bull + len / 2, FACE_Z + wire * 0.6);
    c.rotateZ(-a);
    parts.push(c);
  }
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xcfd2d4, metalness: 1, roughness: 0.28 });
  const spider = new THREE.Mesh(mergeGeometries(parts), steel);
  parts.forEach((p) => p.dispose());
  spider.castShadow = !lite;
  g.add(spider);

  // Wire numbers in relief around the doubles, upright on both halves like on a real board.
  const font = new Font(digits), nums = [];
  for (let k = 0; k < 20; k++) {
    const n = BOARD.order[k], a = k * SEG;
    const t = new TextGeometry(String(n), { font, size: 0.2, depth: 0.014, curveSegments: lite ? 3 : 6, bevelEnabled: !lite, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2 });
    t.computeBoundingBox();
    const b = t.boundingBox;
    t.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, 0);
    const bottom = Math.cos(a) < -0.0001;
    t.rotateZ(bottom ? Math.PI - a : -a);
    const p = boardPoint(1.97, a, FACE_Z + 0.002);
    t.translate(p.x, p.y, p.z);
    nums.push(t);
  }
  const numbers = new THREE.Mesh(mergeGeometries(nums), new THREE.MeshPhysicalMaterial({ color: 0xf0f0f0, metalness: 0.7, roughness: 0.25 }));
  nums.forEach((p) => p.dispose());
  numbers.castShadow = !lite;
  g.add(numbers);
  return g;
}

// Dart built along +Y (tip at the origin), then wrapped so the tip points down -Z.
function buildDart(lite, aniso) {
  const seg = lite ? 24 : 48;
  const V = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));
  const grp = new THREE.Group();
  const point = new THREE.Mesh(
    new THREE.LatheGeometry(V([[0, 0], [0.004, 0.006], [0.0095, 0.05], [0.0115, 0.27], [0.0125, 0.32], [0, 0.32]]), seg),
    new THREE.MeshPhysicalMaterial({ color: 0xd4d6d8, metalness: 1, roughness: 0.18 }),
  );
  const { normalMap } = knurlTextures(aniso);
  const barrel = new THREE.Mesh(
    new THREE.LatheGeometry(V([[0, 0.315], [0.016, 0.318], [0.026, 0.335], [0.0335, 0.37], [0.035, 0.42], [0.035, 0.66], [0.032, 0.74], [0.024, 0.795], [0.012, 0.80], [0, 0.80]]), seg),
    new THREE.MeshPhysicalMaterial({ color: 0x8b8f93, metalness: 1, roughness: 0.34, normalMap, normalScale: new THREE.Vector2(0.8, 0.8), clearcoat: 0.2 }),
  );
  const shaft = new THREE.Mesh(
    new THREE.LatheGeometry(V([[0, 0.795], [0.0125, 0.80], [0.0135, 0.84], [0.0115, 0.87], [0.0115, 1.10], [0.016, 1.12], [0.016, 1.16], [0, 1.16]]), seg),
    new THREE.MeshPhysicalMaterial({ color: 0x1b1b1d, metalness: 0.7, roughness: 0.3, clearcoat: 0.6 }),
  );
  // Standard-shape flights: four thin polyester sails in a cross.
  const s = new THREE.Shape();
  s.moveTo(0.012, 1.02); s.lineTo(0.15, 1.2); s.quadraticCurveTo(0.165, 1.26, 0.16, 1.36); s.lineTo(0.15, 1.395); s.lineTo(0.012, 1.40); s.closePath();
  const fGeo = new THREE.ShapeGeometry(s, 8);
  const fMat = new THREE.MeshPhysicalMaterial({ color: 0x4c1d95, roughness: 0.55, clearcoat: 0.5, clearcoatRoughness: 0.4, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(fGeo, fMat);
    f.rotation.y = i * Math.PI / 2;
    grp.add(f);
  }
  grp.add(point, barrel, shaft);
  grp.traverse((o) => { if (o.isMesh) o.castShadow = !lite; });
  grp.rotation.x = Math.PI / 2; // +Y (tail) -> +Z, tip toward the board
  const dart = new THREE.Group();
  dart.add(grp);
  return dart;
}

export function createScene(canvas, { lite = false, rig = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: 'high-performance', alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050404);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envRT = pmrem.fromScene(room, 0.04);
  room.dispose?.();
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.06;

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 24),
    new THREE.MeshPhysicalMaterial({ color: 0x24201d, roughness: 0.95, normalMap: wallNormal(aniso), normalScale: new THREE.Vector2(0.4, 0.4) }),
  );
  wall.position.z = -0.02;
  wall.receiveShadow = true;
  scene.add(wall);

  const board = buildBoard(lite, aniso);
  scene.add(board);
  const rigged = rig ? buildRig(lite) : null;
  if (rigged) board.add(rigged.group);
  const dart = buildDart(lite, aniso);
  scene.add(dart);
  // Metals need something to reflect even in a dark room: give them the room env directly, brighter than the sisal gets.
  const envMats = new Map();
  const shiny = (root, k, metal = true) => root.traverse((o) => { if (o.isMesh && (o.material.metalness > 0.5) === metal) { o.material.envMap = envRT.texture; envMats.set(o.material, k); } });
  shiny(dart, 0.55);
  shiny(dart, 0.3, false);
  shiny(board, 0.25);
  // Room brightness 0..1 scales every reflection together, so the scene can start almost black.
  const setRoom = (k) => { scene.environmentIntensity = 0.06 * k; for (const [m, base] of envMats) m.envMapIntensity = base * k; };
  setRoom(1);

  // One spot above and slightly in front, like a board light in a dark room.
  const spot = new THREE.SpotLight(0xfff1de, 150, 0, 0.3, 0.8, 2);
  spot.position.set(0, 6.2, 5.2);
  spot.target.position.set(0, -0.1, 0);
  spot.castShadow = !lite;
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.bias = -0.0001;
  spot.shadow.normalBias = 0.006;
  spot.shadow.radius = 3;
  spot.shadow.camera.near = 3;
  spot.shadow.camera.far = 14;
  scene.add(spot, spot.target);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const render = () => renderer.render(scene, camera);

  const dispose = () => {
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) {
        for (const v of Object.values(m)) if (v && v.isTexture && v !== envRT.texture) v.dispose();
        m.dispose();
      }
    });
    spot.shadow.map?.dispose();
    rigged?.dispose();
    envRT.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  return { renderer, scene, camera, board, dart, wall, spot, rig: rigged, envRT, setRoom, resize, render, dispose };
}
