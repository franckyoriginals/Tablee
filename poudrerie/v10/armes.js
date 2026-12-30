// Armes : données, silhouettes tenues en main, réticule. Aucun modèle réel n'est copié.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const ARMES = {
  poings: { n: 'Poings', dmg: 34, cad: .46, r: 1.9 },
  pistolet: { n: 'Pistolet', dmg: 27, cad: .24, mag: 12, r: 90, sp: .01, rec: .012, prix: 350, lot: 48, k: 1 },
  pompe: { n: 'Fusil à pompe', dmg: 15, cad: .82, mag: 6, r: 42, sp: .055, rec: .05, prix: 1200, lot: 24, k: 2.2, pl: 8, long: 1 },
  rafale: { n: 'Pistolet-mitrailleur', dmg: 16, cad: .082, mag: 32, r: 80, sp: .024, rec: .008, prix: 2400, lot: 128, k: .8, auto: 1, long: 1 } };
export const ORDRE = Object.keys(ARMES), LOT = 60, GILET = 250;
const mat = new THREE.MeshStandardMaterial({ color: '#17191c', roughness: .38, metalness: .7 }), bois = new THREE.MeshStandardMaterial({ color: '#4a2f1c', roughness: .6 }), B = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z), C = (r, l, x, y, z) => new THREE.CylinderGeometry(r, r, l, 10).rotateX(Math.PI / 2).translate(x, y, z);
let geo; const build = () => geo ||= { // canon vers +z, poignée à l'origine
  pistolet: [[B(.028, .03, .19, 0, .065, .06), B(.024, .02, .17, 0, .042, .055), B(.026, .1, .036, 0, 0, -.012), C(.008, .02, 0, .066, .16)], []],
  pompe: [[C(.013, .52, 0, .075, .36), C(.012, .4, 0, .045, .32), B(.034, .06, .2, 0, .06, .05), B(.026, .09, .035, 0, 0, -.02)], [B(.04, .045, .17, 0, .042, .33), B(.032, .075, .26, 0, .03, -.17)]],
  rafale: [[B(.036, .07, .27, 0, .07, .09), C(.011, .14, 0, .075, .28), B(.026, .19, .036, 0, -.05, .12), B(.026, .09, .034, 0, 0, -.02), B(.012, .012, .2, 0, .075, -.13), B(.02, .1, .014, 0, .04, -.23)], []] };
export function tenir(k) { const g = new THREE.Group(), [a, b] = build()[k]; g.add(new THREE.Mesh(mergeGeometries(a), mat)); if (b.length) g.add(new THREE.Mesh(mergeGeometries(b), bois)); for (const m of g.children) m.castShadow = true; return g; }
