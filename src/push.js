// Notifications Web Push : chiffrement (RFC 8291) et signature VAPID (RFC 8292), sans dépendance.
const enc = new TextEncoder();
export const b64u = u => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const EC = { name: 'ECDSA', namedCurve: 'P-256' }, DH = { name: 'ECDH', namedCurve: 'P-256' };

export async function newVapid() {
  const k = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
  return { jwk: await crypto.subtle.exportKey('jwk', k.privateKey), pub: b64u(await crypto.subtle.exportKey('raw', k.publicKey)) };
}
export async function vapidAuth(v, aud, sub) {
  const key = await crypto.subtle.importKey('jwk', v.jwk, EC, false, ['sign']);
  const part = o => b64u(enc.encode(JSON.stringify(o)));
  const t = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(t));
  return `vapid t=${t}.${b64u(sig)}, k=${v.pub}`;
}
const hkdf = async (salt, ikm, info, len) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));

export async function encrypt(sub, text) {
  const ua = unb64u(sub.p256dh), auth = unb64u(sub.auth);
  const me = await crypto.subtle.generateKey(DH, true, ['deriveBits']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey));
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, DH, false, []) }, me.privateKey, 256));
  const ikm = await hkdf(auth, secret, cat(enc.encode('WebPush: info\0'), ua, pub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, cat(enc.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, pub.length]), pub, body);
}

// on n'envoie qu'aux vrais services de notification des navigateurs
const HOSTS = [/^fcm\.googleapis\.com$/, /^jmt17\.google\.com$/, /\.push\.apple\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
export function cleanSub(s, extra) {
  try {
    const u = new URL(s.endpoint);
    if (s.endpoint.length > 1200 || !(u.origin === extra || (u.protocol === 'https:' && HOSTS.some(h => h.test(u.hostname))))) return null;
    if (unb64u(s.p256dh).length !== 65 || unb64u(s.auth).length !== 16) return null;
    return { endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth };
  } catch { return null; }
}

// Qui la table attend-elle ? (v = vue complète du jeu)
export function waiting(gid, v) {
  if (!v || v.phase === 'gameEnd' || v.phase === 'roundEnd') return [];
  if (v.need && v.need.pid) return [v.need.pid];
  const o = v.order, notReady = l => l.filter(p => !v.ready[p]), ph = v.phase;
  switch (gid) {
    case 'bulls': return ph === 'choose' ? o.filter(p => v.secret[p] == null) : [];
    case 'kittens': return ph === 'play' ? [o[v.cur]] : [];
    case 'piment': return ph === 'bid' ? [v.bidder] : ph === 'pass' || ph === 'link' ? notReady(o) : ph === 'play' ? (v.player ? [v.player] : notReady(o)) : [];
    case 'fish': return ph === 'write' ? notReady(o.filter(p => p !== v.guesser)) : ph === 'guess' ? [v.guesser] : [];
    case 'codes': return ph === 'clue' ? [v.spy[v.turn]] : ph === 'guess' ? o.filter(p => v.team[p] === v.turn && p !== v.spy[v.turn]) : [];
    case 'duo': return ph === 'clue' ? [o[v.giver]] : ph === 'guess' ? [o[1 - v.giver]] : ph === 'sudden' ? o.slice() : [];
    case 'navale': return ph === 'place' ? notReady(o) : ph === 'play' ? [o[v.turn]] : [];
  }
  return [];
}
