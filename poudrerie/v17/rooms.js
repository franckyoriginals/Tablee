// Intérieurs où l'on entre à pied : onze commerces, construits à la première visite.
import * as THREE from 'three';
import { RNG } from './util.js';
import { SHOPS } from './facades.js';
import { Forge, Planche } from './forge.js';
import { finir, solide } from './piece.js';
import { rue, givre } from './dehors.js';
import { BOUTIQUES } from './boutiques.js';
export const KIND = ['dep', 'cafe', 'livre', 'cafe', 'dep', 'outil', 'livre', 'dep', 'mode', 'resto', 'livre', 'resto', 'resto', 'mode', 'outil', 'mode'];
// décor propre à chaque enseigne (même numéro que SHOPS) ; à défaut, celui de sa famille
const DECOR = ['dep', 'cafe', 'disque', 'boulange', 'pharma', 'velo', 'livre', 'dep', 'mode', 'nouille', 'livre', 'resto', 'resto', 'mode', 'outil', 'mode'];
const Y = 46, SP = 40, L = (n, w, d, who) => ({ n, w, d, h: 3.5, who });
export const ROOMS = { cafe: L(0, 9, 10, 'claire'), dep: L(1, 9, 11, 'ken'), resto: L(2, 10, 10, 'costaud'), mode: L(3, 10, 10, 'amina'), outil: L(4, 10, 11, 'grandpere'), livre: L(5, 9, 10, 'dame'), disque: L(6, 9, 10, 'ado'), boulange: L(7, 9, 10, 'dame'), pharma: L(8, 10, 10, 'amina'), velo: L(9, 10, 11, 'etudiant'), nouille: L(10, 9, 10, 'ken') };
export const salle = id => ROOMS[DECOR[id]] || ROOMS[KIND[id]];
function batir(k, R) {
  const f = new Forge(90 + R.n), A = R.atlas = new Planche(2048, 1024), s = solide(R); R.fait = 1;
  BOUTIQUES[k](f, A, R, RNG(300 + R.n), s, SHOPS); finir(f, R.group, R); rue(R.group, R.w, R.d);
  givre(R.group, new THREE.PlaneGeometry(R.w, 2.45).rotateY(Math.PI).translate(R.w / 2, 1.72, R.d)).name = 'vitre';
  const { w, d } = R; s(-1, 0, -1, d + 3, 9); s(w, w + 1, -1, d + 3, 9); s(-1, w + 1, -1, 0, 9); s(-1, w + 1, d - .1, d + .5, 1.15); // la vitre arrête Nour, pas la caméra
}
export function buildRooms(scene) {
  for (const k in ROOMS) { const R = ROOMS[k]; R.x = 3100 + R.n * SP; R.z = -300; R.y = Y; R.day = { color: new THREE.Color() }; R.spots = { porte: [R.w / 2, R.d - .7], comptoir: [R.w / 2 - .4, 3.05] }; R.clerk = [R.w / 2 - .4, 1.35];
    const G = R.group = new THREE.Group(); G.position.set(R.x, Y, R.z); let v = false; scene.add(G);
    Object.defineProperty(G, 'visible', { get: () => v, set: o => { if (o && !v) { for (const q in ROOMS) if (q !== k) ROOMS[q].vider?.(); if (!R.fait) batir(k, R); } v = o; } }); }
  return ROOMS;
}
