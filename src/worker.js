import { DurableObject } from 'cloudflare:workers';
import { GAMES, U } from '../public/games.js';
import { newVapid, vapidAuth, encrypt, cleanSub, waiting } from './push.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const AWAY = 25e3;          // hôte absent plus longtemps : un autre joueur prend la main
const IDLE = 24 * 3600e3;   // partie en pause : effacée après 24 h
const EMPTY = 3 * 3600e3;   // table vide sans partie en cours : effacée après 3 h
const MAXP = 24;

const newCode = () => [...crypto.getRandomValues(new Uint8Array(4))].map(b => LETTERS[b % 24]).join('');

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/push-key') return Response.json({ key: await env.HALL.getByName('hall').pushKey() });
    if (url.pathname === '/api/tables') return Response.json(await env.HALL.getByName('hall').list(), { headers: { 'cache-control': 'no-store' } });
    if (url.pathname === '/api/new' && req.method === 'POST') {
      const b = await req.json().catch(() => ({}));
      const pin = String((b && b.pin) || ''), n = String((b && b.n) || '').trim().slice(0, 16);
      const nick = String((b && b.name) || '').replace(/\s+/g, ' ').trim().replace(/^table /i, '').slice(0, 24);
      if (!/^\d{4}$/.test(pin)) return new Response('PIN invalide', { status: 400 });
      for (let i = 0; i < 12; i++) { const code = newCode(); if (await env.TABLES.getByName(code).create(code, pin, n, nick)) return Response.json({ code }); }
      return new Response('Réessaie', { status: 503 });
    }
    const m = url.pathname.match(/^\/ws\/([A-Z]{4})$/);
    if (m) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket attendu', { status: 426 });
      const o = req.headers.get('Origin');
      if (o && new URL(o).host !== url.host) return new Response('Interdit', { status: 403 });
      return env.TABLES.getByName(m[1]).fetch(req);
    }
    return env.ASSETS.fetch(req);
  },
};

// Le hall : la liste des tables ouvertes, affichée à l'accueil (jamais les PIN).
export class Hall extends DurableObject {
  async set(code, info) { await this.ctx.storage.put('t:' + code, { ...info, code, t: Date.now() }); }
  // clé d'envoi des notifications : créée ici une seule fois, elle ne sort jamais du serveur
  async vapid() { return this.v ||= await this.ctx.blockConcurrencyWhile(async () => { let v = await this.ctx.storage.get('vapid'); if (!v) await this.ctx.storage.put('vapid', v = await newVapid()); return v; }); }
  async pushKey() { return (await this.vapid()).pub; }
  async pushAuth(aud, site) { return vapidAuth(await this.vapid(), aud, site); }
  async drop(code) { await this.ctx.storage.delete('t:' + code); }
  async list() {
    const out = [], now = Date.now();
    for (const [k, x] of await this.ctx.storage.list({ prefix: 't:' })) {
      if (now - x.t > IDLE + 3600e3) await this.ctx.storage.delete(k); else out.push(x);
    }
    return out.sort((a, b) => (b.on > 0) - (a.on > 0) || b.t - a.t).slice(0, 60).map(({ t, ...x }) => x);
  }
}

// Une table = un objet : il garde la partie, applique les règles et n'envoie à chacun que ce qu'il a le droit de voir.
export class Table extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.H = (await ctx.storage.get('H')) || null; });
  }

  async create(code, pin, n, nick) {
    if (this.H) return false;
    this.H = { code, pin, by: n, name: 'Table ' + (nick || (n ? 'de ' + n : code)), bad: {}, phase: 'lobby', gid: 'flip', host: null, players: [], seats: [], S: null, opts: {}, t: Date.now() };
    await this.save(); return true;
  }

  async fetch(req) {
    const ip = req.headers.get('CF-Connecting-IP') || '';
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ ip });
    if (this.H) this.H.site = new URL(req.url).origin;
    if (!this.H) { server.send(JSON.stringify({ t: 'gone', msg: 'Table introuvable. Vérifie le code.' })); server.close(1000); }
    else if (this.ctx.getWebSockets().length > MAXP * 3) { server.send(JSON.stringify({ t: 'gone', msg: 'La table est pleine.' })); server.close(1000); }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    const H = this.H; if (!H || typeof raw !== 'string' || raw.length > 4000) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.k === 'hi') return this.hello(ws, m);
    const at = ws.deserializeAttachment() || {}, { pid } = at; if (!pid) return;
    if (m.k === 'r') return this.race(ws, pid, m);
    if (m.k === 'vis') { ws.serializeAttachment({ ...at, vis: !!m.v, t: Date.now() }); return; }
    if (m.k === 'sub' || m.k === 'unsub') return this.subscribe(ws, pid, m);
    if (m.k === 'bye') { ws.serializeAttachment(null); ws.close(1000); return this.left(pid, true); }
    const err = this.act(pid, m);
    if (err) { ws.send(JSON.stringify({ t: 'err', msg: String(err) })); return; }
    await this.commit();
  }

  async hello(ws, m) {
    const H = this.H;
    if (typeof m.key !== 'string' || !/^[0-9a-f]{32}$/.test(m.key)) return;
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(H.code + m.key)));
    const own = 'p' + [...d.slice(0, 6)].map(b => b.toString(16).padStart(2, '0')).join('');
    H.alias = H.alias || {};
    let pid = H.alias[own] || own, n = String(m.n || '').trim().slice(0, 16) || 'Joueur';
    let p = H.players.find(x => x.pid === pid);
    // appareil inconnu : il faut le PIN (5 erreurs = 10 minutes d'attente)
    if (!p && H.pin) {
      const at = ws.deserializeAttachment() || {}, id = at.ip || 'x', now = Date.now();
      H.bad = Object.fromEntries(Object.entries(H.bad || {}).filter(([, b]) => now - b.t < 600e3));
      const b = H.bad[id], ask = (msg) => ws.send(JSON.stringify({ t: 'pin', name: H.name, msg }));
      if (b && b.n >= 5) return ask('Trop d\'essais. Réessaie dans 10 minutes.');
      if (m.pin !== H.pin) {
        if (m.pin == null) return ask('');
        H.bad[id] = { n: (b ? b.n : 0) + 1, t: now }; await this.save();
        return ask('Mauvais PIN');
      }
    }
    // appareil inconnu : on propose de reprendre la place d'un joueur déjà inscrit
    if (!p || (H.phase === 'game' && !H.seats.includes(pid))) {
      const list = H.players.filter(x => x.pid !== own && (H.phase === 'game' ? H.seats.includes(x.pid) : !x.on));
      const c = list.find(x => x.pid === m.as);
      if (c) {
        H.players = H.players.filter(x => x.pid !== own || H.seats.includes(own));
        if (H.host === own) H.host = c.pid;
        H.alias[own] = pid = c.pid; p = c; n = c.n;
      } else if (m.as !== 'new' && list.length) {
        ws.send(JSON.stringify({ t: 'who', players: list.map(x => ({ pid: x.pid, n: x.n, on: !!x.on })) })); return;
      }
    }
    if (!p) {
      if (H.players.length >= MAXP) H.players = H.players.filter(x => x.on || H.seats.includes(x.pid));
      if (H.players.length >= MAXP) { ws.send(JSON.stringify({ t: 'gone', msg: 'La table est pleine.' })); ws.close(1000); return; }
      p = { pid }; H.players.push(p);
    }
    Object.assign(p, { n, on: true, off: 0 });
    if (H.S && H.S.names && H.S.names[pid]) H.S.names[pid] = n;
    ws.serializeAttachment({ pid, vis: m.vis !== false, t: Date.now() });
    if (!H.host) H.host = pid;
    await this.commit();
  }

  // ---------- course : positions relayées en direct, sans rien écrire en mémoire durable ----------
  relay(m, but) { const s = JSON.stringify({ t: 'r', ...m }); for (const { ws } of this.sockets()) if (ws !== but) try { ws.send(s); } catch { } }

  // qui conduit les rivaux et les absents : le premier joueur dont l'appareil répond
  roles(R, S, now, to) {
    const H = this.H, la = p => { const x = H.players.find(y => y.pid === p); return x && x.on && now - (R.vu[p] || S.t0 + 1500) < 2500; };
    const abs = S.order.filter(p => !la(p)), pil = S.order.includes(R.pil) && !abs.includes(R.pil) ? R.pil : S.order.find(la) || null;
    const key = pil + '|' + abs; if (key === R.key && !to) return;
    R.key = key; R.pil = pil; R.abs = abs;
    if (to) to.send(JSON.stringify({ t: 'r', pil, abs })); else this.relay({ pil, abs });
  }

  async race(ws, pid, m) {
    const H = this.H, S = H.S, now = Date.now(), num = x => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 1e5;
    if (num(m.p) || typeof m.p === 'number') { ws.send(JSON.stringify({ t: 'r', p: m.p, s: now })); return; }
    if (H.phase !== 'game' || H.gid !== 'course' || !S.t0 || !S.order.includes(pid)) return;
    if (!this.R || this.R.t0 !== S.t0) this.R = { t0: S.t0, vu: {}, pos: {}, le: {}, box: {}, obj: {}, pret: {}, champ: {}, tou: {}, viv: new Map(), n: 0, pil: null, abs: [], key: '' };
    const R = this.R, mien = s => s === pid || (R.pil === pid && S.cars.some(c => c.id === s && (c.bot || R.abs.includes(s))));
    R.vu[pid] = now; this.roles(R, S, now);
    for (const [id, a] of R.viv) if (now > a.fin) R.viv.delete(id);
    if (m.q) {
      this.roles(R, S, now, ws);
      const viv = [...R.viv].map(([id, a]) => ({ ...a.u, id, d: now - a.t, pris: a.pris }));
      const mes = R.le[pid] || now;
      ws.send(JSON.stringify({ t: 'r', snap: { pos: R.pos, d: Math.min(300, now - mes), obj: R.obj, box: Object.entries(R.box).filter(([, t]) => t > now).map(([i, t]) => [+i, t - now]), viv } })); return;
    }
    if (Array.isArray(m.c)) {
      const c = m.c.slice(0, 4).filter(x => Array.isArray(x) && x.length === 11 && x.slice(1).every(num) && mien(x[0]));
      for (const x of c) { R.pos[x[0]] = x; R.le[x[0]] = now; }
      if (c.length) this.relay({ c }, ws); return;
    }
    if (S.phase !== 'course' || now < S.t0 || typeof m.s !== 'string' || !mien(m.s) || S.fini[m.s]) return;
    const s = m.s, me = R.pos[s];
    if (num(m.f)) { if (me && me[6] >= S.tours * 720 - 40 && GAMES.course.arrivee(S, s, m.f, now)) await this.commit(); return; }
    if (Number.isInteger(m.b)) { // caisse : au premier arrivé, et c'est le serveur qui tire l'objet
      if (m.b < 0 || m.b > 23 || R.box[m.b] > now) return;
      R.box[m.b] = now + 4000; let o = null;
      if (!R.obj[s]) {
        const rg = S.cars.map(c => c.id).sort((a, b) => (R.pos[b] || [])[6] - (R.pos[a] || [])[6]).indexOf(s);
        const l = rg === 0 ? ['huile', 'cones', 'champ', 'huile', 'klaxon'] : rg === S.cars.length - 1 ? ['fusee', 'fusee', 'pneu', 'klaxon', 'champ'] : ['pneu', 'pneu', 'fusee', 'huile', 'cones', 'champ', 'klaxon'];
        o = R.obj[s] = l[Math.floor(Math.random() * l.length)]; R.pret[s] = now + 700;
      }
      this.relay({ b: m.b, s, o }); return;
    }
    if (m.u) {
      if (!R.obj[s] || R.obj[s] !== m.u || now < R.pret[s] || ![m.x, m.z, m.cap, m.tot, m.lat, m.v].every(num)) return;
      delete R.obj[s];
      const id = ++R.n, u = { u: m.u, s, x: m.x, z: m.z, cap: m.cap, tot: m.tot, lat: m.lat, v: Math.min(m.v, 95) };
      if (m.u === 'champ') R.champ[s] = now + 8000;
      if (['huile', 'cones', 'pneu'].includes(m.u)) R.viv.set(id, { u, t: now, fin: now + (m.u === 'pneu' ? 5500 : 26500), pris: [] });
      this.relay({ ...u, id });
      if (m.u === 'klaxon') for (const c of S.cars) { const p = R.pos[c.id]; if (c.id !== s && p && Math.hypot(p[1] - m.x, p[2] - m.z) < 26) this.touche(R, S, c.id, s, id, 0, now); }
      return;
    }
    if (Number.isInteger(m.h)) { // la victime voit l'objet la toucher ; le serveur vérifie qu'il existe encore
      const a = R.viv.get(m.h), i = m.i === 1 || m.i === 2 ? m.i : 0; if (!a || a.pris.includes(i)) return;
      if (!this.touche(R, S, s, a.u.s, m.h, i, now)) return;
      if (a.u.u === 'huile') a.fin = Math.min(a.fin, now + 6000); else if (a.u.u === 'pneu') R.viv.delete(m.h); else a.pris.push(i);
    }
  }
  touche(R, S, s, par, h, i, now) {
    if (S.fini[s] || R.tou[s] > now) return false;
    const bl = R.champ[s] > now; R.champ[s] = 0; R.tou[s] = now + (bl ? 600 : 1300);
    this.relay({ h, i, s, par, bl }); return true;
  }

  webSocketClose(ws) { return this.dropped(ws); }
  webSocketError(ws) { return this.dropped(ws); }
  dropped(ws) { const { pid } = ws.deserializeAttachment() || {}; if (pid) { ws.serializeAttachment(null); return this.left(pid, false); } }

  async left(pid, bye) {
    const H = this.H; if (!H) return;
    if (this.sockets().some(s => s.pid === pid)) return; // encore là dans un autre onglet
    const p = H.players.find(x => x.pid === pid); if (!p) return;
    p.on = false; p.off = Date.now();
    if (bye) this.passHost(true);
    await this.commit();
  }

  sockets() { return this.ctx.getWebSockets().filter(w => w.readyState === 1).map(ws => ({ ws, pid: (ws.deserializeAttachment() || {}).pid })).filter(s => s.pid); }

  passHost(now) {
    const H = this.H, h = H.players.find(p => p.pid === H.host);
    if (h && h.on) return false;
    if (h && !now && Date.now() - h.off < AWAY) return false;
    const next = H.players.find(p => p.on && H.seats.includes(p.pid)) || H.players.find(p => p.on);
    if (!next) return false;
    H.host = next.pid; return true;
  }

  act(pid, a) {
    const H = this.H, now = Date.now();
    if (a.k === 'g') {
      if (H.phase !== 'game' || !H.seats.includes(pid) || !a.g || typeof a.g !== 'object') return 'Tu regardes cette partie';
      const before = JSON.stringify(H.S);
      try { return GAMES[H.gid].act(H.S, pid, a.g, now); } catch (e) { console.error(H.gid, e); H.S = JSON.parse(before); return 'Action impossible'; }
    }
    if (pid !== H.host) return "Réservé à l'hôte 👑";
    if (a.k === 'pick') { if (H.phase === 'lobby' && Object.hasOwn(GAMES, a.gid)) H.gid = a.gid; }
    else if (a.k === 'opt') {
      const d = (GAMES[H.gid].opts || []).find(o => o.k === a.key);
      if (d && d.ch.some(c => c[0] === a.val)) H.opts[H.gid] = { ...H.opts[H.gid], [d.k]: a.val };
    } else if (a.k === 'start' || a.k === 'again') {
      const g = GAMES[H.gid], ps = H.players.filter(p => p.on).slice(0, g.max);
      if (ps.length < g.min) return `${g.name} : il faut au moins ${g.min} joueurs`;
      const o = {}; for (const d of g.opts || []) o[d.k] = (H.opts[H.gid] || {})[d.k] || d.def;
      H.S = g.init(ps.map(p => ({ pid: p.pid, n: p.n })), o, now);
      H.seats = ps.map(p => p.pid); H.phase = 'game';
    } else if (a.k === 'lobby') { H.phase = 'lobby'; H.S = null; H.seats = []; H.players = H.players.filter(p => p.on); }
  }

  async commit() { this.H.t = Date.now(); const send = this.nudge(); await this.save(); this.broadcast(); if (send.length) this.ctx.waitUntil(this.push(send, 'C\'est à toi de jouer !', `${this.H.name} · ${GAMES[this.H.gid].name}`)); await this.announce(); }

  async subscribe(ws, pid, m) {
    const H = this.H, s = cleanSub(m.sub || {}, this.env.PUSH_TEST); H.subs = H.subs || {};
    if (!s) { ws.send(JSON.stringify({ t: 'err', msg: 'Notifications impossibles sur ce navigateur' })); return; }
    const l = (H.subs[pid] || []).filter(x => x.endpoint !== s.endpoint);
    H.subs[pid] = m.k === 'sub' ? [...l, s].slice(-3) : l;
    await this.save();
    if (m.k === 'sub' && m.test) this.ctx.waitUntil(this.push([pid], 'Notifications activées 🔔', 'Tablée te préviendra quand ce sera à toi.', s));
  }

  // joueurs dont le tour vient de commencer et qui ne regardent pas l'appli (une seule notif par tour)
  nudge() {
    const H = this.H, w = H.phase === 'game' && H.S ? waiting(H.gid, GAMES[H.gid].view(H.S, Date.now())) : [];
    const old = H.told || []; H.told = w;
    return w.filter(p => !old.includes(p) && ((H.subs || {})[p] || []).length && !this.watching(p));
  }
  watching(pid) {
    const now = Date.now();
    return this.ctx.getWebSockets().some(ws => {
      const a = ws.deserializeAttachment() || {}; if (ws.readyState !== 1 || a.pid !== pid || !a.vis) return false;
      const ping = this.ctx.getWebSocketAutoResponseTimestamp(ws);
      return now - Math.max(a.t || 0, ping ? ping.getTime() : 0) < 50e3; // l'appli fait signe toutes les 20 s
    });
  }
  async push(pids, title, body, only) {
    const H = this.H, hall = this.env.HALL.getByName('hall'), text = JSON.stringify({ title, body, code: H.code, tag: 'table-' + H.code });
    const dead = [];
    await Promise.all(pids.flatMap(p => (only ? [only] : H.subs[p] || []).map(async s => {
      try {
        const r = await fetch(s.endpoint, { method: 'POST', headers: { Authorization: await hall.pushAuth(new URL(s.endpoint).origin, H.site), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '10800', Urgency: 'high', Topic: 'table-' + H.code }, body: await encrypt(s, text) });
        if (r.status === 404 || r.status === 410) dead.push(s.endpoint);
        else if (!r.ok) console.error('push', r.status, (await r.text()).slice(0, 200));
      } catch (e) { console.error('push', e.message); }
    })));
    if (dead.length && this.H) { for (const p in H.subs) H.subs[p] = H.subs[p].filter(s => !dead.includes(s.endpoint)); await this.save(); }
  }

  // met à jour la ligne de cette table dans le hall, seulement si elle a changé
  async announce() {
    const H = this.H, on = H.players.filter(p => p.on).length;
    const info = { name: H.name, by: H.by || '', gid: H.phase === 'game' ? H.gid : null, on };
    const s = JSON.stringify(info); if (s === H.info) return;
    const hall = this.env.HALL.getByName('hall');
    try { await hall.set(H.code, info); H.info = s; await this.save(); } catch (e) { console.error('hall', e); }
  }

  broadcast() {
    const H = this.H;
    const view = JSON.stringify({ code: H.code, pin: H.pin, name: H.name, phase: H.phase, gid: H.gid, host: H.host, players: H.players.map(({ pid, n, on }) => ({ pid, n, on })), seats: H.seats, opts: H.opts, g: H.S ? GAMES[H.gid].view(H.S, Date.now()) : null });
    for (const { ws, pid } of this.sockets()) {
      const v = JSON.parse(view); v.g = U.redact(v.g, pid);
      try { ws.send(JSON.stringify({ t: 'st', me: pid, v })); } catch { }
    }
  }

  life() { const H = this.H; return H.phase === 'game' && H.S && H.S.phase !== 'gameEnd' ? IDLE : EMPTY; }

  // prochaine échéance : animation du jeu, relève de l'hôte, ou ménage
  due() {
    const H = this.H, S = H.S, c = [H.t + this.life()];
    if (H.phase === 'game' && S && GAMES[H.gid].tick) {
      if (S.phase === 'place' || S.phase === 'trickEnd') c.push(S.nextAt);
      if (S.phase === 'pending') c.push(S.pend.until);
      if (S.dueAt) c.push(S.dueAt);
      if (S.flashUntil && !S.flashDone) c.push(S.flashUntil);
    }
    const h = H.players.find(p => p.pid === H.host);
    if (h && !h.on && H.players.some(p => p.on)) c.push(h.off + AWAY);
    return Math.min(...c);
  }
  async save() { this.ctx.storage.put('H', this.H); await this.ctx.storage.setAlarm(Math.max(Date.now() + 20, this.due())); }

  async alarm() {
    const H = this.H; if (!H) return;
    const now = Date.now();
    if (now >= H.t + this.life()) {
      if (!this.sockets().length) { await this.env.HALL.getByName('hall').drop(H.code); this.H = null; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); return; }
      H.t = now;
    }
    let ch = this.passHost(false);
    const g = GAMES[H.gid];
    if (H.phase === 'game' && H.S && g.tick) { try { ch = g.tick(H.S, now) || ch; } catch (e) { console.error(H.gid, e); } }
    if (ch) await this.commit(); else await this.save();
  }
}
