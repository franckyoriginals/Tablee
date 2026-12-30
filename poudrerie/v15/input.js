// Clavier reconfigurable et manette. Les touches sont repérées par leur place : ZQSD et WASD marchent sans réglage.
import { clamp } from './util.js';
export const ACTIONS = [ // identifiant, libellé, touches, bouton de manette
  ['avancer', 'Avancer, accélérer', ['KeyW', 'ArrowUp'], 'RT'], ['reculer', 'Reculer, freiner', ['KeyS', 'ArrowDown'], 'LT'], ['gauche', 'Gauche', ['KeyA', 'ArrowLeft'], 'Stick G'], ['droite', 'Droite', ['KeyD', 'ArrowRight'], 'Stick G'],
  ['utiliser', 'Monter, descendre, atelier', ['KeyF', 'KeyE'], 'Y'], ['courir', 'Courir, nitro, descendre (hélico)', ['ShiftLeft', 'ShiftRight'], 'B'], ['sauter', 'Sauter, frein à main, monter (hélico)', ['Space'], 'A'], ['klaxon', 'Klaxon', ['KeyH'], 'Clic G'], ['arriere', 'Regarder derrière', ['KeyB'], 'Clic D'],
  ['tirer', 'Tirer, frapper (clic gauche)', ['KeyQ'], 'RT à pied'], ['viser', 'Viser (clic droit)', ['KeyI'], 'LT à pied'], ['arme', 'Changer d’arme', ['Tab', 'Digit1'], 'LB à pied'],
  ['camera', 'Changer de caméra', ['KeyC'], 'Vue'], ['cinema', 'Caméra cinéma', ['KeyV'], ''], ['phares', 'Phares, pleins phares', ['KeyL'], 'Croix haut'], ['cligno_g', 'Clignotant gauche', ['KeyZ'], 'LB'], ['cligno_d', 'Clignotant droit', ['KeyX'], 'RB'], ['regulateur', 'Régulateur de vitesse', ['KeyK'], 'Croix bas'],
  ['radio', 'Changer de radio, recharger', ['KeyR'], 'Croix droite'], ['saluer', 'Saluer', ['KeyG'], 'X'], ['garage', 'Mes voitures', ['KeyN'], 'Croix gauche'], ['mavoiture', 'Appeler ma voiture', ['KeyJ'], ''], ['redresser', 'Remettre sur la route', ['Backspace'], ''], ['carte', 'Carte', ['KeyM'], ''], ['abandonner', 'Abandonner la mission', ['Delete'], ''],
  ['meteo', 'Changer la météo', ['KeyT'], ''], ['heure', 'Avancer de 2 h', ['KeyY'], ''], ['photo', 'Mode photo', ['KeyO'], ''], ['pause', 'Pause', ['Escape', 'KeyP'], 'Menu']];
let map = {}, lay = null, wait = null; const st = {}, pst = {};
const defaults = () => { map = {}; for (const [id, , k] of ACTIONS) map[id] = k.slice(); };
defaults(); try { Object.assign(map, JSON.parse(localStorage.getItem('poudrerie-touches')) || {}); } catch { }
navigator.keyboard?.getLayoutMap?.().then(m => { lay = m; }).catch(() => { });
const NAMES = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Espace', ShiftLeft: 'Maj', ShiftRight: 'Maj', Escape: 'Échap', Backspace: 'Retour', Delete: 'Suppr', Enter: 'Entrée', Tab: 'Tab', ControlLeft: 'Ctrl', AltLeft: 'Alt' };
const AZ = /^fr(-(FR|BE))?$/.test(navigator.language) ? { KeyW: 'Z', KeyA: 'Q', KeyZ: 'W', KeyQ: 'A' } : {};
export const keyName = id => { const c = map[id][0]; return NAMES[c] || (lay?.get(c) || AZ[c] || c.replace(/^(Key|Digit|Numpad)/, '')).toUpperCase(); };
export const down = id => Math.max(st[id] || 0, pst[id] || 0);
export const hit = (id, v) => { st[id] = v; };
export const resetKeys = () => { for (const k in st) st[k] = 0; };
export function rebind(id, done) { if (!id) { defaults(); try { localStorage.removeItem('poudrerie-touches'); } catch { } return; } wait = [id, done]; }
export function bindKeys(act, live, look, blur) {
  addEventListener('keydown', e => {
    if (wait) { e.preventDefault(); const [id, done] = wait; wait = null; if (e.code !== 'Escape') { for (const k in map) if (k !== id && map[k].length > 1) map[k] = map[k].filter(c => c !== e.code); const other = Object.keys(map).find(k => k !== id && map[k][0] === e.code); if (other) map[other] = [map[id][0]]; map[id] = [e.code, ...map[id].slice(1).filter(c => c !== e.code)]; try { localStorage.setItem('poudrerie-touches', JSON.stringify(map)); } catch { } } done(); return; }
    if (e.target.closest?.('input,select')) return; const id = Object.keys(map).find(k => map[k].includes(e.code)); if (!id) return; if (live() || id === 'pause') { if (!(e.code === 'Space' && !live())) e.preventDefault(); } if (e.repeat) return; if (live()) st[id] = 1; act(id);
  });
  addEventListener('keyup', e => { for (const k in map) if (map[k].includes(e.code)) st[k] = 0; }); addEventListener('blur', () => { resetKeys(); blur(); });
}
const BT = { 0: 'sauter', 1: 'courir', 2: 'saluer', 3: 'utiliser', 4: 'cligno_g', 5: 'cligno_d', 8: 'camera', 9: 'pause', 10: 'klaxon', 11: 'arriere', 12: 'phares', 13: 'regulateur', 14: 'garage', 15: 'radio' }; let prev = [];
export function gamepad(dt, act, look) {
  let g = null; try { g = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected && p.mapping === 'standard'); } catch { } if (!g) { if (prev.length) { prev = []; for (const k in pst) pst[k] = 0; } return; }
  const z = v => Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86, x = z(g.axes[0]), y = z(g.axes[1]), b = i => g.buttons[i]?.value || 0; pst.gauche = clamp(-x); pst.droite = clamp(x); const he = document.body.classList.contains('inheli'), car = !he && document.body.classList.contains('incar'); pst.avancer = car ? b(7) : clamp(-y); pst.reculer = car ? b(6) : clamp(y);
  for (const i in BT) { const v = b(i) > .5; pst[BT[i]] = v ? 1 : 0; if (v && !prev[i]) act(BT[i]); prev[i] = v; } if (he) { pst.sauter = Math.max(pst.sauter, b(7)); pst.courir = Math.max(pst.courir, b(6)); } pst.tirer = car || he ? 0 : b(7); pst.viser = car || he ? 0 : b(6); look(z(g.axes[2]), z(g.axes[3]));
}
