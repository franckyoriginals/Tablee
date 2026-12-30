// Forge des intérieurs : formes arrondies, matières, planche d'images, et lumière cuite dans un petit volume 3D par pièce.
import * as THREE from 'three';
import { RNG } from './util.js';
import { TEX } from './etoffes.js';
const cc = new Map(), kc = new THREE.Color();
export const lin = c => { if (typeof c !== 'string') return c; let v = cc.get(c); if (!v) { kc.set(c); cc.set(c, v = [kc.r, kc.g, kc.b]); } return v; };
// matière : couleur, rugosité, métal, seau (un seau = un maillage), échelle de l'image en mètres
export const mt = (c, r = .7, m = 0, b = 'uni', s = 1) => ({ c: lin(c), r, m, b, s });
export const teinte = (M, c) => ({ ...M, c: lin(c) });
export const ton = (M, k) => ({ ...M, c: M.c.map(v => v * k) });
const F4 = [], IDX = []; // boîte chanfreinée : 24 sommets, 44 triangles
for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 0, 0]; v[a] = s; v[(a + 1) % 3] = p; v[(a + 2) % 3] = q; F4.push({ a, s, v }); }
{ const pos = o => o.v.map((c, i) => i === o.a ? c : c * .8), tri = (i, j, k) => { const [A, B, C] = [i, j, k].map(n => pos(F4[n])), u = B.map((v, n) => v - A[n]), w = C.map((v, n) => v - A[n]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; IDX.push(...(n[0] * (A[0] + B[0] + C[0]) + n[1] * (A[1] + B[1] + C[1]) + n[2] * (A[2] + B[2] + C[2]) > 0 ? [i, j, k] : [i, k, j])); };
  for (let f = 0; f < 6; f++) { tri(f * 4, f * 4 + 1, f * 4 + 2); tri(f * 4, f * 4 + 2, f * 4 + 3); }
  const id = (a, v) => F4.findIndex(o => o.a === a && o.v.every((c, i) => c === v[i]));
  for (let c = 0; c < 3; c++) { const a = (c + 1) % 3, b = (c + 2) % 3; for (const p of [-1, 1]) for (const q of [-1, 1]) { const v = [0, 0, 0], w = [0, 0, 0]; v[a] = w[a] = p; v[b] = w[b] = q; v[c] = -1; w[c] = 1; const A = id(a, v), B = id(a, w), C = id(b, w), D = id(b, v); tri(A, B, C); tri(A, C, D); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(id(0, [x, y, z]), id(1, [x, y, z]), id(2, [x, y, z])); }
class Seau {
  constructor() { this.n = this.k = 0; this.dim(1024, 2048); }
  dim(n, k) { const g = (o, T, l) => { const a = new T(l); if (o) a.set(o); return a; }; this.P = g(this.P, Float32Array, n * 3); this.N = g(this.N, Float32Array, n * 3); this.C = g(this.C, Float32Array, n * 3); this.U = g(this.U, Float32Array, n * 2); this.Q = g(this.Q, Float32Array, n * 2); this.I = g(this.I, Uint32Array, k); this.cn = n; this.ck = k; }
  res(n, k) { if (this.n + n > this.cn || this.k + k > this.ck) this.dim(Math.max(this.cn * 2, this.n + n), Math.max(this.ck * 2, this.k + k)); }
}
export class Forge {
  constructor(seed = 1) { this.S = new Map(); this.M = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; this.s = 1; this.occ = []; this.libre = 0; this.r = RNG(seed); this.o = .1; this.lampes = []; }
  seau(b) { let s = this.S.get(b); if (!s) this.S.set(b, s = new Seau()); return s; }
  // repère local : position, angle autour de y, puis x et z
  at(x, y, z, ry, fn, { s = 1, rx = 0, rz = 0 } = {}) {
    const m = this.M, s0 = this.s, a = Math.cos(ry), b = Math.sin(ry), c = Math.cos(rx), d = Math.sin(rx), e = Math.cos(rz), f = Math.sin(rz);
    const R = [a * e + b * d * f, -a * f + b * d * e, b * c, c * f, c * e, -d, -b * e + a * d * f, b * f + a * d * e, a * c], n = new Array(12);
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) n[i * 3 + j] = (m[i * 3] * R[j] + m[i * 3 + 1] * R[3 + j] + m[i * 3 + 2] * R[6 + j]) * s; n[9 + i] = m[i * 3] * x + m[i * 3 + 1] * y + m[i * 3 + 2] * z + m[9 + i]; }
    this.M = n; this.s = s0 * s; fn(this); this.M = m; this.s = s0; return this;
  }
  sans(fn) { this.libre++; fn(this); this.libre--; }
  v(B, m, x, y, z, a, b, c, u, w) { const M = this.M, i = B.n * 3, j = B.n * 2, k = 1 / this.s; B.P[i] = M[0] * x + M[1] * y + M[2] * z + M[9]; B.P[i + 1] = M[3] * x + M[4] * y + M[5] * z + M[10]; B.P[i + 2] = M[6] * x + M[7] * y + M[8] * z + M[11]; B.N[i] = (M[0] * a + M[1] * b + M[2] * c) * k; B.N[i + 1] = (M[3] * a + M[4] * b + M[5] * c) * k; B.N[i + 2] = (M[6] * a + M[7] * b + M[8] * c) * k; B.C[i] = m.c[0]; B.C[i + 1] = m.c[1]; B.C[i + 2] = m.c[2]; B.U[j] = u; B.U[j + 1] = w; B.Q[j] = m.r; B.Q[j + 1] = m.m; return B.n++; }
  marque(x0, x1, y0, y1, z0, z1, d = 1) { if (this.libre) return; const M = this.M, c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], o = []; for (let i = 0; i < 3; i++) { const q = M[i * 3] * c[0] + M[i * 3 + 1] * c[1] + M[i * 3 + 2] * c[2] + M[9 + i], e = Math.abs(M[i * 3]) * h[0] + Math.abs(M[i * 3 + 1]) * h[1] + Math.abs(M[i * 3 + 2]) * h[2]; o.push(q - e, q + e); } if ((o[1] - o[0]) * (o[3] - o[2]) * (o[5] - o[4]) > 2e-5) this.occ.push([...o, d]); }
  box(x0, x1, y0, y1, z0, z1, m, e = .006) {
    const B = this.seau(m.b), H = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], C = [x0 + H[0], y0 + H[1], z0 + H[2]], n0 = B.n; e = Math.min(e, H[0] * .9, H[1] * .9, H[2] * .9); B.res(24, 132); const s = m.s, o = this.o = (this.o + .381) % 1, p = [0, 0, 0];
    for (let q = 0; q < 24; q++) { const f = F4[q], a = f.a, u = (a + 1) % 3, w = (a + 2) % 3; for (let i = 0; i < 3; i++) p[i] = f.v[i] * (i === a ? H[i] : H[i] - e); const L = H[u] >= H[w]; this.v(B, m, C[0] + p[0], C[1] + p[1], C[2] + p[2], a === 0 ? f.s : 0, a === 1 ? f.s : 0, a === 2 ? f.s : 0, p[L ? u : w] / s + o, p[L ? w : u] / s + o * 3); }
    const K = e > 0 ? 132 : 36; for (let q = 0; q < K; q++) B.I[B.k++] = n0 + IDX[q]; this.marque(x0, x1, y0, y1, z0, z1); return this;
  }
  // rectangle libre : a b c d dans le sens antihoraire vu de face
  quad(a, b, c, d, m, uv = [0, 0, 1, 0, 1, 1, 0, 1]) { const B = this.seau(m.b); B.res(4, 6); const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1, k = B.n; [a, b, c, d].forEach((p, i) => this.v(B, m, p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, uv[i * 2], uv[i * 2 + 1])); B.I.set([k, k + 1, k + 2, k, k + 2, k + 3], B.k); B.k += 6; return this; }
  // image de la planche, centrée, face au +z local
  img(c, x, y, z, w, h, k = 1, r = .6, b = 'atlas') { const W = w / 2, H = h / 2; return this.quad([x - W, y - H, z], [x + W, y - H, z], [x + W, y + H, z], [x - W, y + H, z], { c: [k, k, k], r, m: 0, b }, [c[0], c[1], c[2], c[1], c[2], c[3], c[0], c[3]]); }
  plat(c, x0, x1, y, z0, z1, k = 1, r = .9) { return this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], { c: [k, k, k], r, m: 0, b: 'atlas' }, [c[0], c[1], c[2], c[1], c[2], c[3], c[0], c[3]]); }
  // boîte imprimée : la face avant (+z) montre l'image
  pack(x0, x1, y0, y1, z0, z1, m, c, e = .003) { this.box(x0, x1, y0, y1, z0, z1, m, e); if (c) this.img(c, (x0 + x1) / 2, (y0 + y1) / 2, z1 + .0008, x1 - x0 - e, y1 - y0 - e, 1, m.r); return this; }
  // solide tourné autour de y : profil [rayon, hauteur], arc facultatif, image facultative
  tour(P, m, seg = 14, { a0 = 0, a1 = Math.PI * 2, c = null, x = 0, y = 0, z = 0, d = 1 } = {}) {
    const B = this.seau(m.b), n = P.length, S = []; let R = 0, y0 = 1e9, y1 = -1e9; for (let i = 0; i < n - 1; i++) { const dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], l = Math.hypot(dx, dy) || 1; S.push([dy / l, -dx / l]); }
    B.res((n - 1) * 2 * (seg + 1), (n - 1) * seg * 6); const nor = (i, j) => { const a = S[i], b = S[j]; if (!b || a[0] * b[0] + a[1] * b[1] < .7) return a; const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
    let len = 0; for (let i = 0; i < n - 1; i++) { const p = P[i], q = P[i + 1], k = B.n, na = nor(i, i - 1), nb = nor(i, i + 1), l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (let s = 0; s <= seg; s++) { const t = s / seg, a = a0 + (a1 - a0) * t, S1 = Math.sin(a), C1 = Math.cos(a), u = c ? c[0] + (c[2] - c[0]) * t : t * 3, v0 = c ? c[1] + (c[3] - c[1]) * i / (n - 1) : len / m.s, v1 = c ? c[1] + (c[3] - c[1]) * (i + 1) / (n - 1) : (len + l) / m.s; this.v(B, m, x + p[0] * S1, y + p[1], z + p[0] * C1, na[0] * S1, na[1], na[0] * C1, u, v0); this.v(B, m, x + q[0] * S1, y + q[1], z + q[0] * C1, nb[0] * S1, nb[1], nb[0] * C1, u, v1); }
      for (let s = 0; s < seg; s++) { const a = k + s * 2; if (p[0] > 1e-5) { B.I[B.k++] = a; B.I[B.k++] = a + 2; B.I[B.k++] = a + 1; } if (q[0] > 1e-5) { B.I[B.k++] = a + 1; B.I[B.k++] = a + 2; B.I[B.k++] = a + 3; } } len += l; }
    for (const p of P) { R = Math.max(R, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } if (d) this.marque(x - R * .85, x + R * .85, y + y0, y + y1, z - R * .85, z + R * .85, d); return this;
  }
  cyl(x, y, z, r0, r1, h, m, seg = 14, e = .003) { e = Math.min(e, h * .3, r0 * .5 + .0005, r1 * .5 + .0005); return this.tour([[0, 0], [r0 - e, 0], [r0, e], [r1, h - e], [r1 - e, h], [0, h]], m, seg, { x, y, z }); }
  sph(x, y, z, a, b, c, m, seg = 12, n = 8) { const B = this.seau(m.b), k = B.n; B.res((n + 1) * (seg + 1), n * seg * 6); for (let i = 0; i <= n; i++) { const t = i / n * Math.PI, st = Math.sin(t), ct = -Math.cos(t); for (let s = 0; s <= seg; s++) { const p = s / seg * Math.PI * 2, X = st * Math.sin(p), Z = st * Math.cos(p), l = Math.hypot(X / a, ct / b, Z / c); this.v(B, m, x + X * a, y + ct * b, z + Z * c, X / a / l, ct / b / l, Z / c / l, s / seg * 3 * a / m.s, i / n * 2 * b / m.s); } } for (let i = 0; i < n; i++) for (let s = 0; s < seg; s++) { const p = k + i * (seg + 1) + s, q = p + seg + 1; if (i) { B.I[B.k++] = p; B.I[B.k++] = p + 1; B.I[B.k++] = q + 1; } if (i < n - 1) { B.I[B.k++] = p; B.I[B.k++] = q + 1; B.I[B.k++] = q; } } this.marque(x - a * .8, x + a * .8, y - b * .9, y + b * .9, z - c * .8, z + c * .8); return this; }
  // tuyau le long de points ; rayon constant ou fonction de t ; bouts fermés
  tube(P, r, m, seg = 8, ferme = false, aplat = 1) {
    const B = this.seau(m.b), n = P.length, k = B.n, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nrm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; B.res(n * (seg + 1) + 2 * (seg + 2), (n - 1) * seg * 6 + seg * 6); let N = null, len = 0;
    for (let i = 0; i < n; i++) { const T = nrm(sub(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)])); if (ferme && (i === 0 || i === n - 1)) { const q = nrm(sub(P[1], P[n - 2])); T[0] = q[0]; T[1] = q[1]; T[2] = q[2]; } if (!N) N = nrm(X(Math.abs(T[1]) > .9 ? [1, 0, 0] : [0, 1, 0], T)); const b = nrm(X(T, N)); N = nrm(X(b, T)); const R = typeof r === 'function' ? r(i / (n - 1)) : r; if (i) len += Math.hypot(...sub(P[i], P[i - 1]));
      for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), q = [N[0] * c + b[0] * d, N[1] * c + b[1] * d, N[2] * c + b[2] * d]; this.v(B, m, P[i][0] + (N[0] * c + b[0] * d * aplat) * R, P[i][1] + (N[1] * c + b[1] * d * aplat) * R, P[i][2] + (N[2] * c + b[2] * d * aplat) * R, q[0], q[1], q[2], len / m.s, s / seg * .3); }
      if (i) { const p = P[i - 1], q = P[i]; if (R > .008) this.marque(Math.min(p[0], q[0]) - R, Math.max(p[0], q[0]) + R, Math.min(p[1], q[1]) - R, Math.max(p[1], q[1]) + R, Math.min(p[2], q[2]) - R, Math.max(p[2], q[2]) + R, .8); } }
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) { const p = k + i * (seg + 1) + s, q = p + seg + 1; B.I[B.k++] = p; B.I[B.k++] = p + 1; B.I[B.k++] = q + 1; B.I[B.k++] = p; B.I[B.k++] = q + 1; B.I[B.k++] = q; }
    if (!ferme) for (const [i, g] of [[0, -1], [n - 1, 1]]) { const T = nrm(sub(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)])), c = this.v(B, m, ...P[i], T[0] * g, T[1] * g, T[2] * g, 0, 0); for (let s = 0; s <= seg; s++) { const j = (k + i * (seg + 1) + s) * 3, o = B.n++; for (let q = 0; q < 3; q++) { B.P[o * 3 + q] = B.P[j + q]; B.C[o * 3 + q] = m.c[q]; B.N[o * 3 + q] = B.N[c * 3 + q]; } B.U[o * 2] = B.U[o * 2 + 1] = 0; B.Q[o * 2] = m.r; B.Q[o * 2 + 1] = m.m; if (s) { B.I[B.k++] = c; B.I[B.k++] = g > 0 ? o - 1 : o; B.I[B.k++] = g > 0 ? o : o - 1; } } }
    return this;
  }
  rod(a, b, r, m, seg = 8) { return this.tube([a, b], r, m, seg); }
  // volume mou : boîte arrondie de rayon e, bombée de g
  mou(x0, x1, y0, y1, z0, z1, m, e = .05, g = 0, n = 5) {
    const B = this.seau(m.b), H = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], C = [x0 + H[0], y0 + H[1], z0 + H[2]], E = Math.min(e, ...H), th = H.indexOf(Math.min(...H)), o = this.o = (this.o + .381) % 1; B.res(6 * (n + 1) ** 2, 6 * n * n * 6);
    for (let f = 0; f < 6; f++) { const a = f >> 1, s = f & 1 ? 1 : -1, u = (a + 1) % 3, w = (a + 2) % 3, k = B.n; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const q = [0, 0, 0], cv = t => { const v = t / n * 2 - 1; return Math.sign(v) * (1 - (1 - Math.abs(v)) ** 1.7); }; q[a] = s; q[u] = cv(i); q[w] = cv(j); const p = q.map((v, i) => v * H[i]), c = p.map((v, i) => Math.max(-H[i] + E, Math.min(H[i] - E, v))), d = p.map((v, i) => v - c[i]), l = Math.hypot(...d) || 1; for (let i = 0; i < 3; i++) p[i] = c[i] + d[i] / l * E; const N = d.map(v => v / l); if (g) { let b = 1; for (let i = 0; i < 3; i++) if (i !== th) { const v = p[i] / H[i]; b *= 1 - v * v; N[i] += v * g / H[i] * .8 * Math.abs(N[th]); } p[th] += Math.sign(p[th]) * g * b * Math.abs(p[th]) / H[th]; const L = Math.hypot(...N); N.forEach((v, i) => N[i] = v / L); } this.v(B, m, C[0] + p[0], C[1] + p[1], C[2] + p[2], N[0], N[1], N[2], p[u] / m.s + o, p[w] / m.s + o); }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const p = k + i * (n + 1) + j, q = p + n + 1; if (s > 0) B.I.set([p, q, q + 1, p, q + 1, p + 1], B.k); else B.I.set([p, q + 1, q, p, p + 1, q + 1], B.k); B.k += 6; } }
    this.marque(x0, x1, y0, y1, z0, z1); return this;
  }
  // nappe : fonction (i,j)→[x,y,z] sur une grille, deux faces si demandé
  nappe(n, k, fn, m, dbl = true) { const B = this.seau(m.b), G = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) G.push(fn(i / n, j / k)); const W = k + 1, q = (i, j) => G[Math.max(0, Math.min(n, i)) * W + Math.max(0, Math.min(k, j))]; for (const s of dbl ? [1, -1] : [1]) { const o = B.n; B.res(G.length, n * k * 6); for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) { const a = q(i + 1, j), b = q(i - 1, j), c = q(i, j + 1), d = q(i, j - 1), u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], w = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = (Math.hypot(...N) || 1) * s, p = q(i, j); this.v(B, m, ...p, N[0] / l, N[1] / l, N[2] / l, p[3] ?? i / n / m.s, p[4] ?? j / k / m.s); } for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = o + i * W + j, b = a + W; B.I.set(s > 0 ? [a, b, b + 1, a, b + 1, a + 1] : [a, b + 1, b, a, a + 1, b + 1], B.k); B.k += 6; } } return this; }
  lampe(x, y, z, c, I, o = {}) { const p = this.pt(x, y, z), k = lin(c); if (!o.jour) I *= .62; this.lampes.push({ p, c: k.map(v => (v * .72 + .28 * (k[0] * .4 + k[1] * .5 + k[2] * .1)) * I), s: o.s ?? .15, d: o.d || [0, -1, 0], cos: o.cos ?? -1, jour: o.jour || 0, larg: o.larg || [.1, .1, .1] }); return this; }
  pt(x, y, z) { const M = this.M; return [M[0] * x + M[1] * y + M[2] * z + M[9], M[3] * x + M[4] * y + M[5] * z + M[10], M[6] * x + M[7] * y + M[8] * z + M[11]]; }
}
export const lisse = (P, n = 6) => { const o = [], g = i => P[Math.max(0, Math.min(P.length - 1, i))]; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); o.push([0, 1, 2].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); } o.push(P[P.length - 1]); return o; };
// Planche d'images d'une pièce : on y range affiches, étiquettes, enseignes.
export class Planche {
  constructor(w = 2048, h = 1024) { this.cv = document.createElement('canvas'); this.cv.width = w; this.cv.height = h; this.g = this.cv.getContext('2d'); this.g.fillStyle = '#888'; this.g.fillRect(0, 0, w, h); this.x = this.y = this.l = 0; this.W = w; this.H = h; }
  case(w, h, fn) { if (this.x + w + 4 > this.W) { this.x = 0; this.y += this.l; this.l = 0; } if (this.y + h + 4 > this.H) console.warn('planche pleine', this.W, this.H); const g = this.g, x = this.x + 2, y = this.y + 2; this.x += w + 4; this.l = Math.max(this.l, h + 4); g.save(); g.translate(x, y); g.beginPath(); g.rect(-1, -1, w + 2, h + 2); g.clip(); fn(g, w, h); g.restore(); const e = .5; return [(x + e) / this.W, 1 - (y + h - e) / this.H, (x + w - e) / this.W, 1 - (y + e) / this.H]; }
  tex() { const t = new THREE.CanvasTexture(this.cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
}
/* ---------- Lumière : volume d'ombre et huit lampes par pièce ---------- */
const t3 = (d, w, h, k, f) => { const t = new THREE.Data3DTexture(d, w, h, k); t.format = f; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
function flou(a, W, H, D, r) { const b = new Float32Array(a.length), k = 1 / (2 * r + 1); for (const [n, s, p, sp, q, sq] of [[W, 1, H, W, D, W * H], [H, W, W, 1, D, W * H], [D, W * H, W, 1, H, W]]) { for (let i = 0; i < p; i++) for (let j = 0; j < q; j++) { const o = i * sp + j * sq; let S = 0; for (let t = -r; t <= r; t++) S += a[o + Math.max(0, Math.min(n - 1, t)) * s]; for (let t = 0; t < n; t++) { b[o + t * s] = S * k; S += a[o + Math.min(n - 1, t + r + 1) * s] - a[o + Math.max(0, t - r) * s]; } } a.set(b); } return a; }
export function cuire(f, w, h, d, trous = []) { // trous : baies [x0,x1,y0,y1,z0,z1] qui laissent passer le jour
  const q = .1, m = .3, W = Math.ceil((w + 2 * m) / q), H = Math.ceil((h + 2 * m) / q), D = Math.ceil((d + 2 * m) / q), o = new Float32Array(W * H * D), O = -m;
  const ix = v => Math.max(0, Math.floor((v - O) / q));
  for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = O + (x + .5) * q, Y = O + (y + .5) * q, Z = O + (z + .5) * q; if (X < 0 || X > w || Y < 0 || Y > h || Z < 0 || Z > d) o[x + W * (y + H * z)] = 1; }
  for (const t of trous) for (let z = ix(t[4]); z <= Math.min(D - 1, ix(t[5])); z++) for (let y = ix(t[2]); y <= Math.min(H - 1, ix(t[3])); y++) for (let x = ix(t[0]); x <= Math.min(W - 1, ix(t[1])); x++) o[x + W * (y + H * z)] = 0;
  for (const b of f.occ) { const x0 = ix(b[0]), x1 = Math.min(W - 1, ix(b[1])), y0 = ix(b[2]), y1 = Math.min(H - 1, ix(b[3])), z0 = ix(b[4]), z1 = Math.min(D - 1, ix(b[5])), cv = (i, a, c) => Math.max(0, Math.min(O + (i + 1) * q, c) - Math.max(O + i * q, a)) / q; for (let z = z0; z <= z1; z++) { const cz = cv(z, b[4], b[5]) * b[6]; for (let y = y0; y <= y1; y++) { const cy = cz * cv(y, b[2], b[3]); for (let x = x0; x <= x1; x++) { const i = x + W * (y + H * z), k = cy * cv(x, b[0], b[1]); o[i] = Math.min(1, o[i] + k); } } } }
  const A = flou(Float32Array.from(o), W, H, D, 1), G = flou(Float32Array.from(o), W, H, D, 4), ao = new Uint8Array(W * H * D * 2); for (let i = 0; i < A.length; i++) { ao[i * 2] = A[i] * 255; ao[i * 2 + 1] = G[i] * 255; }
  // visibilité des lampes, grille deux fois plus lâche
  const Q = .25, w2 = Math.ceil(w / Q) + 1, h2 = Math.ceil(h / Q) + 1, d2 = Math.ceil(d / Q) + 1, N = w2 * h2 * d2, V = [new Uint8Array(N * 4), new Uint8Array(N * 4)], L = f.lampes.slice(0, 8), r = RNG(5), T = new Float32Array(N), P = new Float32Array(N);
  if (f.lampes.length > 8) console.warn('trop de lampes', f.lampes.length);
  for (let z = 0, i = 0; z < d2; z++) for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++, i++) P[i] = 1.02 - o[ix(Math.min(w - .01, x * Q)) + W * (ix(Math.min(h - .01, y * Q)) + H * ix(Math.min(d - .01, z * Q)))];
  L.forEach((l, n) => {
    for (let z = 0, i = 0; z < d2; z++) for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++, i++) { if (P[i] < .1) { T[i] = 0; continue; } let S = 0; for (let k = 0; k < 2; k++) { const X = Math.min(w - .05, Math.max(.05, x * Q)), Y = Math.min(h - .05, Math.max(.05, y * Q)), Z = Math.min(d - .05, Math.max(.05, z * Q)), a = l.p[0] + (r() - .5) * 2 * l.larg[0] - X, b = l.p[1] + (r() - .5) * 2 * l.larg[1] - Y, c = l.p[2] + (r() - .5) * 2 * l.larg[2] - Z, D1 = Math.hypot(a, b, c) || 1, st = .17, e = D1 - .3; let t = 1; for (let s = .17; s < e; s += st) { const u = s / D1; t *= 1 - .85 * o[((X + a * u - O) / q | 0) + W * (((Y + b * u - O) / q | 0) + H * ((Z + c * u - O) / q | 0))]; if (t < .03) { t = 0; break; } } S += t; } T[i] = S * .5; }
    const B = P.slice(), K = T.map((v, i) => v * B[i]); flou(K, w2, h2, d2, 1); flou(B, w2, h2, d2, 1); for (let i = 0; i < N; i++) V[n >> 2][i * 4 + (n & 3)] = Math.min(255, K[i] / Math.max(B[i], .004) * 255); });
  const v = value => ({ value }), z4 = () => new THREE.Vector4(), pad = (g) => Array.from({ length: 8 }, (_, i) => g(L[i]));
  const U = { uO: v(t3(ao, W, H, D, THREE.RGFormat)), uV: v(t3(V[0], w2, h2, d2, THREE.RGBAFormat)), uW: v(t3(V[1], w2, h2, d2, THREE.RGBAFormat)), uG: v(new THREE.Vector3(1 / (W * q), 1 / (H * q), 1 / (D * q))), uH: v(new THREE.Vector3(1 / (w2 * Q), 1 / (h2 * Q), 1 / (d2 * Q))), uL: v(pad(l => l ? new THREE.Vector4(...l.p, l.s) : z4())), uD: v(pad(l => l ? new THREE.Vector4(...l.d, l.cos) : z4())), uC: v(pad(l => new THREE.Vector3(...(l && !l.jour ? l.c : [0, 0, 0])))), uA: v(new THREE.Vector3(1, 1, 1)), uFz: v(1e9) };
  return { U, L };
}
// Environnement de la pièce pour les reflets et la lumière ambiante, peint d'après ses couleurs et ses lampes.
export function ambiance(w, h, d, L, { ciel, mur, sol, k = 1 }) {
  const nx = 128, ny = 64, D = new Float32Array(nx * ny * 4), S = 2 * (w * d + w * h + d * h), C = [w / 2, 1.35, d / 2], cs = [ciel, mur, sol].map(lin); let E = [0, 0, 0]; for (const l of L) if (!l.jour) for (let i = 0; i < 3; i++) E[i] += l.c[i] * (l.cos > -.9 ? 6 : 12.5) / S; E = E.map(e => e * .8 * k + .012);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const t = (.5 - (y + .5) / ny) * Math.PI, p = ((x + .5) / nx - .5) * Math.PI * 2, X = Math.cos(t) * Math.cos(p), Y = -Math.sin(t), Z = Math.cos(t) * Math.sin(p), a = Math.min((X > 0 ? w - C[0] : -C[0]) / X, (Z > 0 ? d - C[2] : -C[2]) / Z), b = (Y > 0 ? h - C[1] : -C[1]) / Y, s = b < a ? (Y > 0 ? 0 : 2) : 1, q = Math.min(a, b), i = (x + y * nx) * 4, Py = C[1] + Y * q, g = s === 1 ? .75 + .5 * Py / h : s ? 1 : 1.25; for (let c = 0; c < 3; c++) D[i + c] = E[c] * (cs[s][c] * .8 + .1) * g; for (const l of L) if (!l.jour) { const u = l.p[0] - C[0], v = l.p[1] - C[1], n = l.p[2] - C[2], z = Math.hypot(u, v, n), k = (u * X + v * Y + n * Z) / z; if (k > .97) { const e = Math.min(1, (k - .97) / .02); for (let c = 0; c < 3; c++) D[i + c] += l.c[c] * e * .35; } } D[i + 3] = 1; }
  const t = new THREE.DataTexture(D, nx, ny, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return { env: t, E };
}
const CH = THREE.ShaderChunk, LFB = CH.lights_fragment_begin.replace('( NUM_SPOT_LIGHTS > 0 )', '( 0 > 1 )').replace(/irradiance \+= getHemisphereLightIrradiance\([^;]*;/g, '');
function habille(m, U, cle) {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 mr; varying vec2 vMr; varying vec3 vPi,vNi;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMr=mr; vPi=position; vNi=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision mediump sampler3D; varying vec2 vMr; varying vec3 vPi,vNi; uniform vec4 uL[8],uD[8]; uniform vec3 uC[8],uG,uH,uA; uniform sampler3D uO,uV,uW; uniform float uFz,uOz,uFx,uDz,uWx;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nbool dh=cameraPosition.z>uOz; if(dh?vPi.z>uFz&&vPi.z<uDz&&!(vPi.y<.003&&vNi.y>.5)&&vPi.y<2.98&&vPi.x>uFx&&!(abs(vNi.x)>.9&&(vPi.x<.003||vPi.x>uWx-.003)):vPi.z>uDz) discard;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vMr.x;' + (cle.rug ? cle.rug : '')).replace('#include <metalnessmap_fragment>', 'float metalnessFactor=' + (cle.rug ? '0.;' : 'vMr.y;'))
      .replace('#include <lights_fragment_begin>', LFB + `
        vec3 nI=normalize(vNi)*(gl_FrontFacing?1.:-1.); vec2 oc=vec2(texture(uO,(vPi+nI*.11+.3)*uG).r,texture(uO,(vPi+nI*.42+.3)*uG).g); float aoI=(1.-.82*smoothstep(.16,.85,oc.x))*(1.-.62*smoothstep(.14,.8,oc.y));
        { vec3 pv=(vPi+nI*.17+.125)*uH; vec4 va=texture(uV,pv), vb=texture(uW,pv); for(int i=0;i<8;i++){ if(uC[i].r+uC[i].g+uC[i].b<=0.) continue; vec3 l=uL[i].xyz-vPi; float q=dot(l,l); l/=sqrt(q); float a=1./(q+uL[i].w*uL[i].w+.03); if(uD[i].w>-.9) a*=smoothstep(uD[i].w-.22,uD[i].w+.22,dot(-l,uD[i].xyz)); directLight.color=uC[i]*a*(i<4?va[i]:vb[i-4])*mix(1.,aoI,.45); directLight.direction=normalize((viewMatrix*vec4(l+nI*min(.45,uL[i].w*.3),0.)).xyz); directLight.visible=true; RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); } }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=uA*aoI; reflectedLight.indirectSpecular*=uA*mix(1.,aoI,.8);' + (cle.fin || '')); };
  m.customProgramCacheKey = () => 'dedans' + (cle.k || ''); return m;
}
const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, ...o });
// Assemble les seaux en maillages. R : { w, h, d, env, atlas }
export function assemble(f, G, R) {
  const { U } = R, all = []; U.uOz = { value: R.oz }; U.uWx = { value: R.w }; U.uDz = { value: R.d + .1 }; U.uFx = { value: R.sudPlein ? .9 : -1 }; for (const [b, s] of f.S) { if (!s.n) continue; let m, cast = true;
    const T = b.startsWith('t:') && TEX(b.slice(2)), at = b === 'atlas' || b === 'ecran' ? (R.tatlas ||= R.atlas.tex()) : null;
    if (T) m = habille(std({ map: T.map, bumpMap: T.bump, bumpScale: T.bs ?? 1.5 }), U, { k: 't' });
    else if (b === 'uni') m = habille(std({}), U, {}); else if (b === 'bois') { const t = TEX('bois'); m = habille(std({ map: t.map, bumpMap: t.map, bumpScale: .18 }), U, { k: 't' }); }
    else if (b === 'tissu') { const t = TEX('tissu'); m = habille(std({ map: t.map, bumpMap: t.map, bumpScale: 1.1 }), U, { k: 'f', fin: 'reflectedLight.indirectDiffuse+=diffuseColor.rgb*uA*pow(1.-abs(dot(normalize(vViewPosition),normal)),3.)*.05;' }); }
    else if (b === 'atlas') m = habille(std({ map: at }), U, { k: 'a' }); else if (b === 'ecran') { m = new THREE.MeshBasicMaterial({ map: at, vertexColors: true, fog: false }); cast = false; }
    else if (b === 'feuille') m = habille(std({ side: THREE.DoubleSide }), U, { k: 'v', fin: 'reflectedLight.directDiffuse*=1.15;' }); else if (b === 'lum') { m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); cast = false; }
    else if (b === 'verre') { m = habille(std({ transparent: true, depthWrite: false }), U, { k: 'g', rug: 'diffuseColor.a=vMr.y; roughnessFactor=vMr.x;', fin: 'reflectedLight.directSpecular*=.25; diffuseColor.a=clamp(vMr.y+dot(reflectedLight.directSpecular+reflectedLight.indirectSpecular,vec3(.6)),0.,1.);' }); m.metalness = 0; m.userData.v = 1; cast = false; }
    if (m.isMeshStandardMaterial) { m.envMap = R.env; m.envMapIntensity = 1; m.fog = false; }
    const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a.slice(0, s.n * k), k)); A('position', s.P, 3); A('normal', s.N, 3); A('color', s.C, 3); A('uv', s.U, 2); A('mr', s.Q, 2); g.setIndex(new THREE.BufferAttribute(s.n < 65536 ? Uint16Array.from(s.I.subarray(0, s.k)) : s.I.slice(0, s.k), 1));
    const o = new THREE.Mesh(g, m); o.name = b; o.castShadow = cast; o.receiveShadow = cast; o.frustumCulled = false; if (b === 'verre') o.renderOrder = 3; G.add(o); all.push(o); s.P = s.N = s.C = s.U = s.Q = s.I = null; }
  return all;
}
