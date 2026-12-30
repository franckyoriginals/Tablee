// Une pièce : coque (sol, murs, plafond, devanture), cuisson de la lumière et mise à jour jour / nuit.
import * as THREE from 'three';
import { Batch } from './util.js';
import { addBox } from './world.js';
import { cuire, ambiance, assemble, mt, ton, lin } from './forge.js';
import { m } from './objets.js';
import { ciel } from './dehors.js';
const kc = new THREE.Color();
export const t = (nom, c, s, r = .85, me = 0) => mt(c, r, me, 't:' + nom, s);
// pan de mur vertical de a vers b (vu de l'intérieur, a est à droite) ; image en mètres
export function pan(f, a, b, y0, y1, M) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), s = M.s, o = (a[0] + a[1]) / s; return f.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], M, [o, y0 / s, o + L / s, y0 / s, o + L / s, y1 / s, o, y1 / s]); }
export const dalle = (f, x0, x1, z0, z1, y, M, bas = 0) => { const s = M.s, q = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]; if (bas) q.reverse(); return f.quad(...q.map(([x, z]) => [x, y, z]), M, q.flatMap(([x, z]) => [x / s, -z / s])); };
export function coque(f, { w, h, d, sol, ciel: pl, nord, sud, est, ouest, bas, hb = 1.1, plinthe = m.blanc, corn = m.blanc, saufs = [] }) {
  dalle(f, 0, w, 0, d, 0, sol); dalle(f, 0, w, 0, d, h, pl, 1);
  // prolongement visible seulement quand la caméra recule derrière la façade
  dalle(f, -.3, w + .3, d, d + 4, 0, sol); dalle(f, 0, w, d, d + 4, h, pl, 1); pan(f, [0, d + 4], [0, d], 0, h, ouest || nord); pan(f, [w, d], [w, d + 4], 0, h, est || nord);
  for (const [k, a, b, M] of [['n', [0, 0], [w, 0], nord], ['e', [w, 0], [w, d], est || nord], ['s', [w, d], [0, d], sud || nord], ['o', [0, d], [0, 0], ouest || nord]]) { if (saufs.includes(k)) continue; const B = bas && !(M.nu); if (B) pan(f, a, b, 0, hb, bas); pan(f, a, b, B ? hb : 0, h, M); const dx = Math.sign(b[0] - a[0]), dz = Math.sign(b[1] - a[1]), nx = -dz, nz = dx, L = (y0, y1, e, M) => f.box(Math.min(a[0], b[0], a[0] + nx * e, b[0] + nx * e), Math.max(a[0], b[0], a[0] + nx * e, b[0] + nx * e), y0, y1, Math.min(a[1], b[1], a[1] + nz * e, b[1] + nz * e), Math.max(a[1], b[1], a[1] + nz * e, b[1] + nz * e), M, .006); f.sans(() => { if (plinthe) { L(0, .13, .018, plinthe); L(.13, .15, .01, plinthe); } if (B) { L(hb, hb + .035, .035, plinthe); L(hb - .07, hb, .014, plinthe); } if (corn) { L(h - .06, h, .1, corn); L(h - .12, h - .06, .05, corn); L(h - .15, h - .12, .02, corn); } }); }
}
// devanture vitrée côté z=d : allège, meneaux, imposte, porte au centre
export function devanture(f, R, { M = m.ebene, all = .5, lt = 2.95 } = {}) {
  const { w, d, h } = R, c = w / 2, z0 = d - .06, z1 = d + .06, p = .55; f.box(0, w, lt, h, z0, z1, M, .01); f.box(0, w, lt - .02, lt + .05, z0 - .05, z1, M, .01); for (const [a, b] of [[0, c - p - .1], [c + p + .1, w]]) { f.box(a, b, 0, all, z0, z1, M, .006); f.box(a, b, all, all + .045, z0 - .3, z1, M, .012); const n = Math.max(1, Math.round((b - a) / 1.5)); for (let k = 0; k <= n; k++) { const x = a + k * (b - a) / n; f.box(x - .035, x + .035, all, lt, z0, z1, M, .008); } f.box(a, b, 2.42, 2.48, z0 + .01, z1 - .01, M, .006); for (let k = 0; k < n; k++) { const e = (b - a) / n, x = a + k * e; f.box(x + .1, x + e - .1, .08, all - .08, z0 - .014, z0, ton(M, .8), .008); } }
  for (const s of [-1, 1]) f.box(c + s * (p + .05) - .05, c + s * (p + .05) + .05, 0, lt, z0 - .02, z1, M, .01); f.box(c - p, c + p, 2.22, 2.32, z0 - .02, z1, M, .008); const D = ton(M, 1.25); for (const s of [-1, 1]) f.box(c + s * (p - .06) - .055, c + s * (p - .06) + .055, 0, 2.22, z0 + .02, z1 - .02, D, .008); f.box(c - p + .1, c + p - .1, 0, .3, z0 + .02, z1 - .02, D, .008); f.box(c - p + .1, c + p - .1, 2.1, 2.22, z0 + .02, z1 - .02, D, .008); f.rod([c - p + .06, 1.02, z0 - .05], [c + p - .06, 1.02, z0 - .05], .014, m.laiton, 10); for (const s of [-1, 1]) f.rod([c + s * (p - .06), 1.02, z0 - .05], [c + s * (p - .06), 1.02, z0 + .02], .01, m.laiton, 7);
  f.sans(() => { f.box(c - .62, c + .62, .002, .016, d - 1.05, d - .12, mt('#2a2624', 1, 0, 'tissu', .1), .005); }); R.trous = [[.05, c - p - .1, all + .05, lt, d - .2, d + .35], [c + p + .1, w - .05, all + .05, lt, d - .2, d + .35], [c - p + .1, c + p - .1, .3, 2.1, d - .2, d + .35]];
  for (const x of [w * .22, w * .78]) f.lampe(x, 1.75, d + .12, [1, 1, 1], 15, { jour: 1, s: 1.6, larg: [w * .18, .8, .02] });
}
export function finir(f, G, R, { ombre = true } = {}) {
  const { w, h, d } = R, k = cuire(f, w, h, d, R.trous || []), a = ambiance(w, h, d, k.L, R.amb); k.U.uFz.value = d - (R.sudPlein ? .62 : .42); R.U = k.U; R.env = a.env; R.oz = R.z + d - .06; const L = assemble(f, G, R);
  if (ombre) { const B = new Batch(), e = .4, b = (...q) => B.box(...q, 1, [1, 1, 1]); b(-e, w + e, h - .14, h + e, -e, d + e); b(-e, w + e, -e, -.02, -e, d + e); b(-e, w + e, -e, h + e, -e, -.02); b(w + .02, w + e, -e, h + e, -e, d + e); if (R.sudPlein) b(-e, w + e, -e, h + e, d + .02, d + e); else b(-e, .06, -e, h + e, -e, d + e); const o = B.mesh(new THREE.MeshBasicMaterial({ shadowSide: THREE.DoubleSide, colorWrite: false, depthWrite: false }), { receive: false }); o.frustumCulled = false; G.add(o); }
  let hemi; L[0].onBeforeRender = (_, sc) => { hemi ||= sc.children.find(o => o.isHemisphereLight); const j = hemi ? Math.min(1, Math.max(0, (.95 - hemi.intensity) / .77)) : 1; if (sc.fog) ciel.hor.value.copy(sc.fog.color); ciel.nuit.value = 1 - j * .97; ciel.t.value = performance.now() / 1000; const H = ciel.hor.value, g = (H.r + H.g + H.b) / 3; let n = 0; k.L.forEach((l, i) => { if (!l.jour) return; n += l.c[0]; k.U.uC.value[i].set(l.c[0] * (H.r * .7 + g * .3), l.c[1] * (H.g * .7 + g * .3), l.c[2] * (H.b * .7 + g * .3)); }); const q = n * .009; k.U.uA.value.set(1 + H.r * q / a.E[0], 1 + H.g * q / a.E[1], 1 + H.b * q / a.E[2]); R.vie?.(ciel); };
  R.vider = () => { for (const o of L) { o.geometry.dispose(); o.material.dispose(); } R.tatlas?.dispose(); a.env.dispose(); for (const u of [k.U.uO, k.U.uV, k.U.uW]) u.value.dispose(); }; return L;
}
export const solide = R => (x0, x1, z0, z1, top = 1) => addBox(R.x + x0, R.x + x1, R.z + z0, R.z + z1, R.y + top);
