// Procedural textures for the landing scene: sisal board face, knurled tungsten barrel.
// Everything is drawn on canvases at runtime, no image files.
import * as THREE from '../vendor/three.min.js';

// Board layout in scene units (1 unit = 100 mm), from the standard steel-tip board.
export const BOARD = {
  order: [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5],
  bullseye: 0.0635, bull: 0.159,
  trebleIn: 0.99, trebleOut: 1.07,
  doubleIn: 1.62, doubleOut: 1.70,
  edge: 2.255,
};

const COL = {
  black: [24, 22, 21], cream: [226, 212, 182],
  red: [176, 30, 24], green: [22, 104, 58],
  surround: [16, 15, 14],
};

// Small deterministic PRNG so the board looks the same on every load.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Box blur (one axis at a time), wraps or clamps at the edges.
function blur(src, w, h, r, wrap) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length), n = 2 * r + 1;
  const ix = (x, m) => wrap ? ((x % m) + m) % m : Math.min(m - 1, Math.max(0, x));
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += src[y * w + ix(k, w)];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / n;
      acc += src[y * w + ix(x + r + 1, w)] - src[y * w + ix(x - r, w)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += tmp[ix(k, h) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / n;
      acc += tmp[ix(y + r + 1, h) * w + x] - tmp[ix(y - r, h) * w + x];
    }
  }
  return out;
}

// Height field -> tangent-space normal map canvas.
function normalCanvas(hgt, w, h, strength, wrap) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  const at = (x, y) => {
    if (wrap) { x = (x + w) % w; y = (y + h) % h; } else { x = Math.min(w - 1, Math.max(0, x)); y = Math.min(h - 1, Math.max(0, y)); }
    return hgt[y * w + x];
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255;
    d[i + 1] = (dy / l * 0.5 + 0.5) * 255; // canvas y points down, texture v points up
    d[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// Board face: segment colours + sisal fibre speckle, with a matching normal map.
export function boardTextures(size, maxAniso) {
  const N = size, half = N / 2, ppu = half / BOARD.edge, rand = rng(1907);
  // Sisal: end-grain fibre bundles = fine white noise, clumped by a small blur, plus slow tonal drift.
  const white = new Float32Array(N * N);
  for (let i = 0; i < white.length; i++) white[i] = rand();
  const clump = blur(white, N, N, 1, false);
  const coarse = new Float32Array((N >> 4) * (N >> 4));
  for (let i = 0; i < coarse.length; i++) coarse[i] = rand();
  const drift = blur(coarse, N >> 4, N >> 4, 2, false);
  const hgt = new Float32Array(N * N);

  const c = document.createElement('canvas'); c.width = c.height = N;
  const ctx = c.getContext('2d'), img = ctx.createImageData(N, N), d = img.data;
  const seg = Math.PI / 10;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (x + 0.5 - half) / ppu, dy = (half - y - 0.5) / ppu, r = Math.hypot(dx, dy);
    let a = Math.PI / 2 - Math.atan2(dy, dx); // clockwise from the top
    a = ((a + seg / 2) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    const k = Math.floor(a / seg), dark = k % 2 === 0;
    let col;
    if (r > BOARD.doubleOut) col = COL.surround;
    else if (r < BOARD.bullseye) col = COL.red;
    else if (r < BOARD.bull) col = COL.green;
    else if ((r > BOARD.trebleIn && r < BOARD.trebleOut) || r > BOARD.doubleIn) col = dark ? COL.red : COL.green;
    else col = dark ? COL.black : COL.cream;
    const fib = clump[i] * 0.65 + white[i] * 0.35;
    const dr = drift[(y >> 4) * (N >> 4) + (x >> 4)];
    hgt[i] = fib;
    const f = 0.78 + 0.36 * fib + 0.12 * (dr - 0.5);
    d[i * 4] = Math.min(255, col[0] * f);
    d[i * 4 + 1] = Math.min(255, col[1] * f);
    d[i * 4 + 2] = Math.min(255, col[2] * f);
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  const normalMap = new THREE.CanvasTexture(normalCanvas(hgt, N, N, 1.4, false));
  normalMap.anisotropy = maxAniso;
  return { map, normalMap };
}

// Barrel knurl: diamond cross-hatch with smooth grip rings, tiles around the lathe.
export function knurlTextures(maxAniso) {
  const W = 256, H = 512, hgt = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W * Math.PI * 2 * 24, v = y / H * Math.PI * 2 * 48;
    const k = Math.max(Math.abs(Math.sin((u + v) / 2)), Math.abs(Math.sin((u - v) / 2)));
    const band = Math.floor(y / H * 8) % 2 === 0; // alternate knurled and ringed bands
    hgt[y * W + x] = band ? 1 - k : 0.5 + 0.5 * Math.cos(v * 0.5);
  }
  const normalMap = new THREE.CanvasTexture(normalCanvas(hgt, W, H, 3.5, true));
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = maxAniso;
  return { normalMap };
}

// Painted plaster wall behind the board: soft low-frequency unevenness only.
export function wallNormal(maxAniso) {
  const N = 256, rand = rng(42), n = new Float32Array(N * N);
  for (let i = 0; i < n.length; i++) n[i] = rand();
  const h = blur(blur(n, N, N, 2, true), N, N, 2, true);
  const t = new THREE.CanvasTexture(normalCanvas(h, N, N, 6, true));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  t.anisotropy = maxAniso;
  return t;
}
