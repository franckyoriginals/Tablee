// Petits outils partagés : hasard reproductible, bruit, textures peintes, lots de géométrie.
import * as THREE from 'three';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

export function RNG(seed) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + r() * (b - a);
  r.int = (a, b) => Math.floor(r.range(a, b + 1));
  r.pick = l => l[Math.floor(r() * l.length)];
  return r;
}

const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export function fbm(x, y, o = 5) { let a = 0.5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; } return s / n; }

export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return c; }
export function tex(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; return t;
}
// Grain qui se raccorde : ajoute du bruit à chaque pixel.
export function grain(g, w, h, amt, seed = 1) {
  const d = g.getImageData(0, 0, w, h), r = RNG(seed);
  for (let i = 0; i < d.data.length; i += 4) { const n = (r() - 0.5) * amt; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
  g.putImageData(d, 0, 0);
}
// Carte de relief raccordable calculée depuis une fonction de hauteur périodique.
export function normalMap(n, strength, hf) {
  const H = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = hf(x / n, y / n);
  return tex(canvas(n, n, g => {
    const d = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (H[y * n + (x + n - 1) % n] - H[y * n + (x + 1) % n]) * strength, dy = (H[((y + n - 1) % n) * n + x] - H[((y + 1) % n) * n + x]) * strength;
      const l = 1 / Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
      d.data[i] = (dx * l * .5 + .5) * 255; d.data[i + 1] = (-dy * l * .5 + .5) * 255; d.data[i + 2] = (l * .5 + .5) * 255; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  }), { srgb: false });
}

// Accumule des faces puis produit un seul maillage par matériau.
export class Batch {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, uv, col = [1, 1, 1]) { // a,b,c,d dans le sens antihoraire vu de face
    const k = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d);
    for (let q = 0; q < 4; q++) { this.n.push(...n); this.c.push(...col); }
    this.u.push(...uv); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // Murs d'une boîte, coordonnées de texture en mètres / (su, sv)
  walls(x0, x1, y0, y1, z0, z1, su, sv, col, ou = 0, ov = 0) {
    const w = (x1 - x0) / su, d = (z1 - z0) / su, v0 = ov, v1 = ov + (y1 - y0) / sv;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [ou, v0, ou + w, v0, ou + w, v1, ou, v1], col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [ou, v0, ou + w, v0, ou + w, v1, ou, v1], col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [ou, v0, ou + d, v0, ou + d, v1, ou, v1], col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [ou, v0, ou + d, v0, ou + d, v1, ou, v1], col);
  }
  top(x0, x1, y, z0, z1, s, col) { this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [x0 / s, -z1 / s, x1 / s, -z1 / s, x1 / s, -z0 / s, x0 / s, -z0 / s], col); }
  box(x0, x1, y0, y1, z0, z1, s, col) { this.walls(x0, x1, y0, y1, z0, z1, s, s, col); this.top(x0, x1, y1, z0, z1, s, col); }
  mesh(mat, { cast = true, receive = true } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = receive; return m;
  }
}

// Volume défini par des anneaux elliptiques [y, rayonX, rayonZ, décalageZ]
export function loft(rings, seg = 12) {
  const p = [], ix = [];
  rings.forEach(([y, rx, rz, oz = 0]) => { for (let s = 0; s < seg; s++) { const a = s / seg * Math.PI * 2; p.push(Math.sin(a) * rx, y, Math.cos(a) * rz + oz); } });
  for (let r = 0; r < rings.length - 1; r++) for (let s = 0; s < seg; s++) { const a = r * seg + s, b = r * seg + (s + 1) % seg, c = a + seg, d = b + seg; ix.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  // orientation vers l'extérieur quel que soit le sens des anneaux
  if (rings[0][0] > rings[rings.length - 1][0]) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); g.computeVertexNormals(); }
  return g;
}
