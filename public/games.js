// Règles et affichage des jeux. Partagé : la page s'en sert pour dessiner, le serveur pour arbitrer.
// ===== Commun =====
var GAMES = {};
var U = {
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  log(S, msg) { S.log.push(msg); if (S.log.length > 7) S.log.splice(0, S.log.length - 7); },
  // Masque les infos privées des autres joueurs
  redact(v, me) {
    if (!v) return v;
    const o = Object.assign({}, v);
    if (v.hands) { o.hands = {}; for (const k in v.hands) o.hands[k] = k === me ? v.hands[k] : (Array.isArray(v.hands[k]) ? v.hands[k].length : v.hands[k]); }
    if (v.secret) { o.secret = {}; for (const k in v.secret) o.secret[k] = k === me ? v.secret[k] : true; }
    if (v.priv) { o.priv = {}; if (v.priv[me]) o.priv[me] = v.priv[me]; }
    return o;
  },
  // attribut data-* sûr
  da(obj) { return `data-a="${U.esc(JSON.stringify(obj))}"`; },
  du(obj) { return `data-u="${U.esc(JSON.stringify(obj))}"`; },
};

// ===== Tire 7 (classique) & Tire 7 : Vengeance =====
(function () {
  const NUMRE = /^\d+$/;
  const num = c => NUMRE.test(c) ? +c : c === 'Z' ? 0 : c === 'U' ? 7 : c === 'L' ? 13 : null;
  const isNum = c => num(c) !== null;
  const isMod = c => '+x-/'.includes(c[0]);
  const TARGET = 200;
  const ACT = {
    FRZ: ['❄️', 'Gel'], F3: ['🃏', 'Tire 3'], SC: ['💖', '2e chance'],
    J1: ['☝️', 'Encore 1'], SWP: ['🔁', 'Échange'], STL: ['🫳', 'Vol'], DSC: ['🗑️', 'Défausse'], F4: ['🃏', 'Tire 4'],
  };
  const label = c => isNum(c) ? (c === 'Z' ? 'le Zéro' : c === 'U' ? 'le 7 maudit' : c === 'L' ? 'le 13 chanceux' : c) :
    isMod(c) ? (c === 'x2' ? '×2' : c === '/2' ? '÷2' : c) : (ACT[c] ? ACT[c][1] : c);

  function makeDeck(v) {
    const d = [];
    if (v === 'classic') {
      d.push('0');
      for (let n = 1; n <= 12; n++) for (let k = 0; k < n; k++) d.push(String(n));
      ['+2', '+4', '+6', '+8', '+10', 'x2'].forEach(c => d.push(c));
      for (let k = 0; k < 3; k++) d.push('FRZ', 'F3', 'SC');
    } else {
      const cnt = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 6, 8: 8, 9: 9, 10: 10, 11: 11, 12: 12, 13: 12 };
      for (const n in cnt) for (let k = 0; k < cnt[n]; k++) d.push(String(n));
      d.push('Z', 'U', 'L', '-2', '-4', '-6', '-8', '-10', '/2');
      for (let k = 0; k < 2; k++) d.push('J1', 'SWP', 'STL', 'DSC', 'F4');
    }
    return U.shuffle(d);
  }
  const nm = (S, p) => S.names[p] || '?';
  const veng = S => S.v === 'veng';
  function draw(S) {
    if (!S.deck.length) { S.deck = U.shuffle(S.disc); S.disc = []; U.log(S, 'On mélange la défausse.'); }
    return S.deck.pop() || null;
  }
  function canTarget(S, p) { const st = S.pl[p].st; return veng(S) ? st !== 'bust' : st === 'active'; }
  function dupBust(line) {
    const cnt = {};
    for (const c of line) { const n = num(c); if (n === null) continue; cnt[n] = (cnt[n] || 0) + 1; }
    for (const n in cnt) { const lim = (+n === 13 && line.includes('L')) ? 2 : 1; if (cnt[n] > lim) return true; }
    return false;
  }
  const nCount = line => line.filter(isNum).length;

  function score(v, p, pid) {
    if (p.st === 'bust') return 0;
    const f7 = v.f7 === pid;
    let s = 0;
    for (const c of p.line) { const n = num(c); if (n !== null) s += n; }
    if (v.v === 'classic') {
      if (p.mods.includes('x2')) s *= 2;
      for (const m of p.mods) if (m[0] === '+') s += +m.slice(1);
    } else {
      if (p.line.includes('Z') && !f7) return 0;
      if (p.mods.includes('/2')) s = Math.floor(s / 2);
      for (const m of p.mods) if (m[0] === '-') s -= +m.slice(1);
      if (s < 0) s = 0;
    }
    if (f7) s += 15;
    return s;
  }

  function newRound(S) {
    const n = S.order.length;
    for (const pid of S.order) {
      const p = S.pl[pid];
      if (p) { S.disc.push(...p.line, ...p.mods); if (p.sc) S.disc.push('SC'); }
    }
    S.pl = {};
    S.order.forEach(pid => S.pl[pid] = { line: [], mods: [], sc: 0, st: 'active', rs: null });
    S.round++; S.dealer = (S.dealer + 1) % n; S.phase = 'play'; S.f7 = null; S.need = null; S.last = null; S.cur = -1;
    S.q = [{ t: 'deal', i: 0 }];
    U.log(S, `Manche ${S.round} — ${nm(S, S.order[S.dealer])} distribue.`);
    run(S);
  }

  function endRound(S) {
    // remettre en défausse les cartes en attente (actions non résolues)
    for (const t of S.q) { if (t.t === 'act') S.disc.push(t.c); if (t.t === 'flip') S.disc.push(...t.held); }
    if (S.need && S.need.c) S.disc.push(S.need.c);
    S.q = []; S.need = null; S.phase = 'roundEnd';
    for (const pid of S.order) { const p = S.pl[pid]; p.rs = score(S, p, pid); S.scores[pid] += p.rs; }
    const max = Math.max(...S.order.map(p => S.scores[p]));
    if (max >= TARGET) { S.phase = 'gameEnd'; S.win = S.order.filter(p => S.scores[p] === max); }
  }

  function run(S) {
    let guard = 0;
    while (S.phase === 'play' && !S.need && guard++ < 1000) {
      if (!S.q.length) {
        if (!S.order.some(p => S.pl[p].st === 'active')) { endRound(S); return; }
        S.q.push({ t: 'turn', i: S.cur + 1 }); continue;
      }
      exec(S, S.q.shift());
    }
  }

  function addNum(S, pid, c) {
    const p = S.pl[pid];
    if (c === 'U') {
      S.disc.push(...p.line, ...p.mods); p.line = ['U']; p.mods = [];
      U.log(S, `😈 7 maudit ! ${nm(S, pid)} perd toutes ses autres cartes.`); return;
    }
    p.line.push(c);
    if (dupBust(p.line)) {
      if (!veng(S) && p.sc) { p.sc = 0; p.line.pop(); S.disc.push(c, 'SC'); U.log(S, `💖 ${nm(S, pid)} utilise sa 2e chance.`); return; }
      p.st = 'bust'; U.log(S, `💥 ${nm(S, pid)} saute avec un ${num(c)} !`); return;
    }
    checkF7(S, pid);
  }
  function checkF7(S, pid) {
    const p = S.pl[pid];
    if (S.phase === 'play' && p.st !== 'bust' && nCount(p.line) >= 7) {
      S.f7 = pid; U.log(S, `🎉 ${nm(S, pid)} fait TIRE 7 ! (+15)`); endRound(S);
    }
  }
  // carte reçue via Vol / Échange
  function gain(S, pid, c) {
    const p = S.pl[pid];
    if (!isNum(c)) { p.mods.push(c); return; }
    if (c === 'U') { S.disc.push(...p.line, ...p.mods); p.line = ['U']; p.mods = []; return; }
    p.line.push(c);
    if (dupBust(p.line)) { p.st = 'bust'; U.log(S, `💥 ${nm(S, pid)} saute !`); return; }
    checkF7(S, pid);
  }

  function giveSC(S, pid, c) {
    const p = S.pl[pid];
    if (!p.sc && p.st !== 'bust') { p.sc = 1; U.log(S, `💖 ${nm(S, pid)} garde une 2e chance.`); return; }
    const opts = S.order.filter(o => o !== pid && S.pl[o].st === 'active' && !S.pl[o].sc);
    if (!opts.length) { S.disc.push(c); return; }
    if (opts.length === 1) { S.pl[opts[0]].sc = 1; U.log(S, `💖 ${nm(S, pid)} donne sa 2e chance à ${nm(S, opts[0])}.`); return; }
    S.need = { pid, k: 'sc', c, opts };
  }

  function receive(S, pid, c, src) {
    if (isNum(c)) { addNum(S, pid, c); return; }
    if (isMod(c)) {
      if (!veng(S)) { S.pl[pid].mods.push(c); return; }
      S.q.unshift({ t: 'act', pid, c }); return;
    }
    if (c === 'SC') { giveSC(S, pid, c); return; }
    const tasks = [{ t: 'act', pid, c }];
    if (src === 'j1') tasks.push({ t: 'stay', pid });
    S.q.unshift(...tasks);
  }

  function exec(S, t) {
    const n = S.order.length;
    switch (t.t) {
      case 'deal': {
        if (t.i >= n) { S.q.unshift({ t: 'turn', i: S.dealer + 1 }); return; }
        const pid = S.order[(S.dealer + 1 + t.i) % n];
        const tasks = [];
        if (S.pl[pid].st === 'active') tasks.push({ t: 'give', pid, src: 'deal' });
        tasks.push({ t: 'deal', i: t.i + 1 });
        S.q.unshift(...tasks); return;
      }
      case 'turn': {
        for (let k = 0; k < n; k++) {
          const idx = (t.i + k) % n, pid = S.order[idx];
          if (S.pl[pid].st === 'active') { S.cur = idx; S.need = { pid, k: 'hs' }; return; }
        }
        S.q = []; return;
      }
      case 'give': {
        const p = S.pl[t.pid]; if (p.st === 'bust') return;
        const c = draw(S); if (!c) return;
        S.last = { pid: t.pid, c };
        U.log(S, `${nm(S, t.pid)} retourne ${label(c)}.`);
        receive(S, t.pid, c, t.src); return;
      }
      case 'flip': {
        const p = S.pl[t.pid];
        if (p.st === 'bust') { S.disc.push(...t.held); return; }
        if (t.left <= 0) { S.q.unshift(...t.held.map(c => ({ t: 'act', pid: t.pid, c }))); return; }
        const c = draw(S);
        if (!c) { S.q.unshift(...t.held.map(x => ({ t: 'act', pid: t.pid, c: x }))); return; }
        S.last = { pid: t.pid, c };
        U.log(S, `${nm(S, t.pid)} retourne ${label(c)}.`);
        if (isNum(c)) addNum(S, t.pid, c);
        else if (c === 'SC') giveSC(S, t.pid, c);
        else if (isMod(c) && !veng(S)) p.mods.push(c);
        else t.held.push(c);
        if (S.phase !== 'play' || p.st === 'bust') { S.disc.push(...t.held); return; }
        S.q.unshift({ t: 'flip', pid: t.pid, left: t.left - 1, held: t.held });
        return;
      }
      case 'act': resolveAct(S, t.pid, t.c); return;
      case 'stay':
        if (S.pl[t.pid].st === 'active') { S.pl[t.pid].st = 'stayed'; U.log(S, `${nm(S, t.pid)} doit s'arrêter.`); }
        return;
    }
  }

  const hasCards = (S, o) => S.pl[o].line.length + S.pl[o].mods.length > 0;
  function resolveAct(S, pid, c) {
    if (S.phase !== 'play' || S.pl[pid].st === 'bust') { S.disc.push(c); return; }
    const tg = S.order.filter(o => canTarget(S, o));
    if (['FRZ', 'F3', 'F4', 'J1'].includes(c) || isMod(c)) {
      if (!tg.length) { S.disc.push(c); return; }
      if (tg.length === 1) { applyAct(S, pid, c, tg[0]); return; }
      S.need = { pid, k: 'tgt', c, opts: tg }; return;
    }
    let ok = false;
    if (c === 'STL') ok = tg.some(x => x !== pid && hasCards(S, x));
    if (c === 'DSC') ok = tg.some(x => hasCards(S, x));
    if (c === 'SWP') ok = tg.filter(x => hasCards(S, x)).length >= 2;
    if (!ok) { S.disc.push(c); U.log(S, `${label(c)} : aucune cible possible.`); return; }
    S.need = { pid, k: { STL: 'steal', DSC: 'disc', SWP: 'swap' }[c], c };
  }

  function applyAct(S, pid, c, to) {
    const a = nm(S, pid), b = nm(S, to);
    if (isMod(c)) { S.pl[to].mods.push(c); U.log(S, `${a} colle ${label(c)} à ${to === pid ? 'soi-même' : b}.`); return; }
    S.disc.push(c);
    if (c === 'FRZ') { S.pl[to].st = 'stayed'; U.log(S, `❄️ ${a} gèle ${b}.`); }
    else if (c === 'F3' || c === 'F4') { U.log(S, `🃏 ${a} force ${b} à tirer ${c === 'F3' ? 3 : 4} cartes.`); S.q.unshift({ t: 'flip', pid: to, left: c === 'F3' ? 3 : 4, held: [] }); }
    else if (c === 'J1') { U.log(S, `☝️ ${a} force ${b} à tirer une carte.`); S.q.unshift({ t: 'give', pid: to, src: 'j1' }); }
  }

  function validRef(S, r) {
    if (!r || typeof r !== 'object' || !S.pl[r.p] || S.pl[r.p].st === 'bust') return false;
    if (r.z !== 'line' && r.z !== 'mods') return false;
    const arr = S.pl[r.p][r.z];
    return Number.isInteger(r.i) && r.i >= 0 && r.i < arr.length;
  }

  function act(S, pid, a) {
    if (a.k === 'next') { if (S.phase !== 'roundEnd') return 'Pas maintenant'; newRound(S); return null; }
    const nd = S.need;
    if (S.phase !== 'play' || !nd || nd.pid !== pid) return "Ce n'est pas à toi de jouer";
    switch (a.k) {
      case 'hit':
        if (nd.k !== 'hs') return 'Action impossible';
        S.need = null; S.q.unshift({ t: 'give', pid, src: 'hit' }, { t: 'turn', i: S.cur + 1 }); break;
      case 'stay':
        if (nd.k !== 'hs') return 'Action impossible';
        S.pl[pid].st = 'stayed'; U.log(S, `✋ ${nm(S, pid)} s'arrête à ${score(S, S.pl[pid], pid)}.`);
        S.need = null; S.q.unshift({ t: 'turn', i: S.cur + 1 }); break;
      case 'tgt':
        if (nd.k !== 'tgt' || !nd.opts.includes(a.to)) return 'Cible invalide';
        S.need = null; applyAct(S, pid, nd.c, a.to); break;
      case 'sc':
        if (nd.k !== 'sc' || !nd.opts.includes(a.to)) return 'Cible invalide';
        S.need = null; S.pl[a.to].sc = 1; U.log(S, `💖 ${nm(S, pid)} donne sa 2e chance à ${nm(S, a.to)}.`); break;
      case 'steal': {
        if (nd.k !== 'steal' || !validRef(S, a.r) || a.r.p === pid) return 'Carte invalide';
        S.need = null; const c = S.pl[a.r.p][a.r.z].splice(a.r.i, 1)[0];
        S.disc.push('STL'); U.log(S, `🫳 ${nm(S, pid)} vole ${label(c)} à ${nm(S, a.r.p)}.`);
        gain(S, pid, c); break;
      }
      case 'disc': {
        if (nd.k !== 'disc' || !validRef(S, a.r)) return 'Carte invalide';
        S.need = null; const c = S.pl[a.r.p][a.r.z].splice(a.r.i, 1)[0];
        S.disc.push(c, 'DSC'); U.log(S, `🗑️ ${nm(S, pid)} défausse ${label(c)} de ${nm(S, a.r.p)}.`); break;
      }
      case 'swap': {
        if (nd.k !== 'swap' || !validRef(S, a.a) || !validRef(S, a.b) || a.a.p === a.b.p) return 'Choisis 2 cartes chez 2 joueurs différents';
        S.need = null;
        const ca = S.pl[a.a.p][a.a.z].splice(a.a.i, 1)[0];
        const cb = S.pl[a.b.p][a.b.z].splice(a.b.i, 1)[0];
        S.disc.push('SWP'); U.log(S, `🔁 ${nm(S, pid)} échange ${label(ca)} (${nm(S, a.a.p)}) et ${label(cb)} (${nm(S, a.b.p)}).`);
        gain(S, a.a.p, cb);
        if (S.phase === 'play') gain(S, a.b.p, ca); else S.disc.push(ca);
        break;
      }
      default: return 'Action inconnue';
    }
    run(S); return null;
  }

  // ---------- rendu ----------
  function cardHtml(c, cls = '', attrs = '') {
    const n = num(c);
    if (n !== null) {
      const sub = c === 'Z' ? 'zéro' : c === 'U' ? 'maudit' : c === 'L' ? 'chanceux' : '';
      return `<div class="card f7n v${n}${sub ? ' sp' : ''} ${cls}" ${attrs}><b>${n}</b>${sub ? `<i>${sub}</i>` : ''}</div>`;
    }
    if (isMod(c)) return `<div class="card f7m${'-/'.includes(c[0]) ? ' neg' : ''} ${cls}" ${attrs}><b>${label(c)}</b></div>`;
    const A = ACT[c] || ['?', c];
    return `<div class="card f7a a-${c} ${cls}" ${attrs}><span>${A[0]}</span><i>${A[1]}</i></div>`;
  }
  const ST = { active: ['en jeu', 'on'], stayed: ['arrêté·e', 'st'], bust: ['sauté', 'bust'] };

  function render(v, me, ui) {
    const E = U.esc, N = p => E(v.names[p] || '?');
    const nd = v.need, mine = nd && nd.pid === me;
    const picking = mine && ['swap', 'steal', 'disc'].includes(nd.k);
    let h = `<div class="f7 ${v.v}"><div class="infobar"><span>Manche <b>${v.round}</b></span><span>Pioche <b>${v.deckN}</b></span><span>Premier à <b>200</b></span></div>`;
    if (v.last && v.phase === 'play') h += `<div class="lastdraw">${N(v.last.pid)} a retourné ${cardHtml(v.last.c, 'mini')}</div>`;
    h += '<div class="seats">';
    for (const pid of v.order) {
      const p = v.pl[pid], st = ST[p.st];
      const isCur = nd && nd.pid === pid;
      const canPick = picking && p.st !== 'bust' && !(nd.k === 'steal' && pid === me);
      const cards = [...p.line.map((c, i) => ({ c, z: 'line', i })), ...p.mods.map((c, i) => ({ c, z: 'mods', i }))];
      h += `<div class="seat ${st[1]}${isCur ? ' cur' : ''}${pid === me ? ' me' : ''}">
        <div class="seat-h"><span class="nm">${N(pid)}${pid === me ? ' <em>(toi)</em>' : ''}${v.order[v.dealer] === pid ? ' <span title="donneur">🎴</span>' : ''}</span><span class="tot">${v.scores[pid]}</span></div>
        <div class="seat-s"><span class="chip ${st[1]}">${st[0]}</span>${p.sc ? '<span class="chip sc">💖 2e chance</span>' : ''}${v.f7 === pid ? '<span class="chip f7c">TIRE 7 !</span>' : ''}<span class="rs">${p.st === 'bust' ? '0' : '+' + score(v, p, pid)}</span></div>
        <div class="line">${cards.map(x => {
          const ref = { p: pid, z: x.z, i: x.i };
          const sel = ui.sel && ui.sel.p === pid && ui.sel.z === x.z && ui.sel.i === x.i;
          return cardHtml(x.c, (canPick ? 'pick' : '') + (sel ? ' sel' : ''), canPick ? U.du({ pick: ref }) : '');
        }).join('') || '<span class="empty">—</span>'}</div></div>`;
    }
    h += '</div>';
    // barre d'action
    let bar = '';
    if (v.phase === 'play' && nd) {
      if (mine) {
        if (nd.k === 'hs') {
          const p = v.pl[me];
          bar = `<div class="prompt">À toi ! Ta manche vaut <b>${score(v, p, me)}</b> pts.</div>
          <div class="btns"><button class="btn go big" ${U.da({ k: 'hit' })}>Tirer une carte</button><button class="btn stop big" ${U.da({ k: 'stay' })}>Je m'arrête</button></div>`;
        } else if (nd.k === 'tgt' || nd.k === 'sc') {
          bar = `<div class="prompt">${cardHtml(nd.c, 'mini')} ${nd.k === 'sc' ? 'À qui donner ta 2e chance ?' : 'Sur qui ?'}</div><div class="btns">${nd.opts.map(o => `<button class="btn" ${U.da({ k: nd.k, to: o })}>${N(o)}${o === me ? ' (toi)' : ''}</button>`).join('')}</div>`;
        } else if (nd.k === 'swap') {
          bar = `<div class="prompt">${cardHtml(nd.c, 'mini')} ${ui.sel ? 'Choisis maintenant la 2e carte (autre joueur).' : 'Clique 2 cartes chez 2 joueurs différents pour les échanger.'}</div>${ui.sel ? `<div class="btns"><button class="btn ghost" ${U.du({ cancel: 1 })}>Annuler la sélection</button></div>` : ''}`;
        } else if (nd.k === 'steal') bar = `<div class="prompt">${cardHtml(nd.c, 'mini')} Clique la carte que tu veux voler.</div>`;
        else if (nd.k === 'disc') bar = `<div class="prompt">${cardHtml(nd.c, 'mini')} Clique la carte à défausser.</div>`;
      } else {
        const what = { hs: 'réfléchit…', tgt: 'choisit une cible…', sc: 'donne sa 2e chance…', swap: 'prépare un échange…', steal: 'choisit quoi voler…', disc: 'choisit quoi défausser…' }[nd.k];
        bar = `<div class="prompt wait"><b>${N(nd.pid)}</b> ${what}</div>`;
      }
    }
    if (v.phase === 'roundEnd' || v.phase === 'gameEnd') {
      const rows = [...v.order].sort((a, b) => v.scores[b] - v.scores[a]).map(p => `<tr${v.win && v.win.includes(p) ? ' class="win"' : ''}><td>${N(p)}</td><td>+${v.pl[p].rs}</td><td><b>${v.scores[p]}</b></td></tr>`).join('');
      bar = `<div class="summary"><h3>${v.phase === 'gameEnd' ? `🏆 ${v.win.map(N).join(' & ')} gagne !` : `Fin de la manche ${v.round}`}</h3>
        <table><tr><th>Joueur</th><th>Manche</th><th>Total</th></tr>${rows}</table>
        ${v.phase === 'roundEnd' && v.order.includes(me) ? `<button class="btn go big" ${U.da({ k: 'next' })}>Manche suivante</button>` : ''}</div>`;
    }
    h += `<div class="actionbar">${bar}</div>`;
    h += `<div class="log">${v.log.slice().reverse().map(l => `<div>${E(l)}</div>`).join('')}</div></div>`;
    return h;
  }

  function onUi(ui, p, v, me, sendG) {
    if (p.cancel) { ui.sel = null; return; }
    if (!p.pick || !v.need || v.need.pid !== me) return;
    const k = v.need.k;
    if (k === 'steal') sendG({ k: 'steal', r: p.pick });
    else if (k === 'disc') sendG({ k: 'disc', r: p.pick });
    else if (k === 'swap') {
      if (!ui.sel || ui.sel.p === p.pick.p) ui.sel = p.pick;
      else { sendG({ k: 'swap', a: ui.sel, b: p.pick }); ui.sel = null; }
    }
  }

  function make(variant) {
    return {
      id: variant === 'classic' ? 'flip' : 'flipv',
      name: variant === 'classic' ? 'Tire 7' : 'Tire 7 : Vengeance',
      emoji: variant === 'classic' ? '7️⃣' : '😈',
      tag: variant === 'classic' ? 'Stop ou encore — sans tirer deux fois le même nombre.' : 'Tire 7 en version méchante : vols, échanges, malus.',
      min: 2, max: 18,
      init(players) {
        const S = { v: variant, order: players.map(p => p.pid), names: {}, scores: {}, round: 0, dealer: 0, deck: makeDeck(variant), disc: [], pl: {}, phase: 'play', q: [], need: null, f7: null, cur: -1, last: null, log: [], win: null };
        players.forEach(p => { S.names[p.pid] = p.n; S.scores[p.pid] = 0; });
        S.dealer = Math.floor(Math.random() * players.length) - 1;
        if (S.dealer < 0) S.dealer = players.length - 1;
        newRound(S); return S;
      },
      act,
      view(S) {
        return { v: S.v, order: S.order, names: S.names, scores: S.scores, round: S.round, dealer: S.dealer, deckN: S.deck.length, pl: S.pl, phase: S.phase, need: S.need, cur: S.cur, f7: S.f7, last: S.last, log: S.log, win: S.win };
      },
      render, onUi,
      _t: { score, dupBust, num, isMod, makeDeck },
      rules: variant === 'classic' ? `
<p><b>But :</b> être le premier à 200 points.</p>
<p>À ton tour : <b>Tirer</b> une carte ou <b>t'arrêter</b> pour encaisser. Si tu tires un nombre que tu as déjà, tu <b>sautes</b> et ta manche vaut 0.</p>
<p>Le paquet : un 0, un 1, deux 2… douze 12. Plus les cartes bonus <b>+2 à +10</b> et <b>×2</b> (double tes nombres).</p>
<p><b>7 nombres différents = TIRE 7</b> : +15 points et la manche s'arrête net pour tout le monde.</p>
<p><b>Cartes action</b> (tu choisis la cible) :<br>❄️ <b>Gel</b> : la cible encaisse et sort de la manche.<br>🃏 <b>Tire 3</b> : la cible tire 3 cartes d'affilée.<br>💖 <b>2e chance</b> : annule ton prochain doublon. Une seule à la fois ; sinon tu la donnes.</p>` : `
<p><b>But :</b> premier à 200, mais tout le monde peut te pourrir la manche.</p>
<p>Même principe : <b>Tirer</b> ou <b>t'arrêter</b>, un doublon = tu sautes. Le paquet monte jusqu'à 13 (douze 13 !).</p>
<p><b>Nombres spéciaux :</b> <b>Zéro</b> : ta manche vaut 0 sauf si tu fais Tire 7. <b>7 maudit</b> : tu perds toutes tes autres cartes. <b>13 chanceux</b> : tu peux avoir un deuxième 13 sans sauter.</p>
<p><b>Malus</b> (−2 à −10, ÷2) : tu les colles à qui tu veux (même un joueur arrêté). Score minimum 0.</p>
<p><b>Actions :</b> ☝️ <b>Encore 1</b> : la cible tire 1 carte. 🔁 <b>Échange</b> : échange 2 cartes visibles entre 2 joueurs. 🫳 <b>Vol</b> : prends une carte chez un autre. 🗑️ <b>Défausse</b> : fais jeter une carte. 🃏 <b>Tire 4</b> : la cible tire 4 cartes.</p>
<p>Règle maison : une carte reçue par Vol/Échange qui crée un doublon fait sauter.</p>`,
    };
  }
  GAMES.flip = make('classic');
  GAMES.flipv = make('veng');
})();

// ===== Six Bœufs (6 qui prend) =====
(function () {
  const heads = c => c === 55 ? 7 : c % 11 === 0 ? 5 : c % 10 === 0 ? 3 : c % 5 === 0 ? 2 : 1;
  const LIMIT = 66;
  const nm = (S, p) => S.names[p] || '?';
  const last = r => r[r.length - 1];

  function newRound(S) {
    const d = U.shuffle(Array.from({ length: 104 }, (_, i) => i + 1));
    S.rows = [[d.pop()], [d.pop()], [d.pop()], [d.pop()]];
    S.order.forEach(p => { S.hands[p] = d.splice(-10).sort((a, b) => a - b); S.taken[p] = []; });
    S.chosen = {}; S.phase = 'choose'; S.reveal = []; S.ri = 0; S.need = null; S.round++; S.hl = null;
    U.log(S, `Manche ${S.round} : 10 cartes chacun.`);
  }
  function take(S, pid, i) {
    const row = S.rows[i];
    S.taken[pid].push(...row);
    const h = row.reduce((s, c) => s + heads(c), 0);
    U.log(S, `🐮 ${nm(S, pid)} ramasse ${row.length} carte${row.length > 1 ? 's' : ''} (${h} tête${h > 1 ? 's' : ''}).`);
  }
  function endRound(S) {
    for (const p of S.order) S.scores[p] += S.taken[p].reduce((s, c) => s + heads(c), 0);
    S.phase = 'roundEnd';
    const max = Math.max(...S.order.map(p => S.scores[p]));
    if (max >= LIMIT) {
      const min = Math.min(...S.order.map(p => S.scores[p]));
      S.phase = 'gameEnd'; S.win = S.order.filter(p => S.scores[p] === min);
    }
  }
  function step(S, now) {
    if (S.ri >= S.reveal.length) {
      S.reveal = []; S.hl = null;
      if (S.order.every(p => !S.hands[p].length)) endRound(S); else S.phase = 'choose';
      return;
    }
    const { pid, c } = S.reveal[S.ri];
    let best = -1;
    S.rows.forEach((r, i) => { if (last(r) < c && (best < 0 || last(r) > last(S.rows[best]))) best = i; });
    if (best < 0) { S.phase = 'row'; S.need = { pid, c }; U.log(S, `${nm(S, pid)} (${c}) doit choisir une rangée à ramasser.`); return; }
    if (S.rows[best].length >= 5) { take(S, pid, best); S.rows[best] = [c]; }
    else S.rows[best].push(c);
    S.hl = { row: best, c };
    S.ri++; S.nextAt = now + 1100;
  }

  GAMES.bulls = {
    id: 'bulls', name: 'Six Bœufs', emoji: '🐮', tag: 'Tout le monde joue en même temps. Évite de poser la 6e carte !',
    min: 2, max: 10,
    init(players) {
      const S = { order: players.map(p => p.pid), names: {}, scores: {}, rows: [], hands: {}, chosen: {}, taken: {}, phase: 'choose', reveal: [], ri: 0, need: null, nextAt: 0, round: 0, log: [], win: null, hl: null };
      players.forEach(p => { S.names[p.pid] = p.n; S.scores[p.pid] = 0; });
      newRound(S); return S;
    },
    act(S, pid, a, now) {
      now = now || Date.now();
      if (a.k === 'play') {
        if (S.phase !== 'choose') return 'Attends la prochaine carte';
        const c = a.c;
        if (!S.hands[pid] || !S.hands[pid].includes(c)) return 'Carte invalide';
        S.chosen[pid] = c;
        if (S.order.every(p => S.chosen[p] != null)) {
          S.reveal = S.order.map(p => ({ pid: p, c: S.chosen[p] })).sort((x, y) => x.c - y.c);
          S.reveal.forEach(r => { const h = S.hands[r.pid]; h.splice(h.indexOf(r.c), 1); });
          S.chosen = {}; S.phase = 'place'; S.ri = 0; S.nextAt = now + 1500;
        }
        return null;
      }
      if (a.k === 'unplay') { if (S.phase === 'choose') delete S.chosen[pid]; return null; }
      if (a.k === 'row') {
        if (S.phase !== 'row' || !S.need || S.need.pid !== pid) return "Ce n'est pas à toi";
        const i = a.i; if (!Number.isInteger(i) || i < 0 || i > 3) return 'Rangée invalide';
        take(S, pid, i); S.rows[i] = [S.need.c]; S.hl = { row: i, c: S.need.c };
        S.need = null; S.ri++; S.phase = 'place'; S.nextAt = now + 1100;
        return null;
      }
      if (a.k === 'next') { if (S.phase !== 'roundEnd') return 'Pas maintenant'; newRound(S); return null; }
      return 'Action inconnue';
    },
    tick(S, now) { if (S.phase !== 'place' || now < S.nextAt) return false; step(S, now); return true; },
    view(S) {
      const rh = {}; S.order.forEach(p => rh[p] = S.taken[p].reduce((s, c) => s + heads(c), 0));
      return { order: S.order, names: S.names, scores: S.scores, rows: S.rows, hands: S.hands, secret: S.chosen, rh, phase: S.phase, reveal: S.reveal, ri: S.ri, need: S.need, round: S.round, log: S.log, win: S.win, hl: S.hl };
    },
    render(v, me) {
      const E = U.esc, N = p => E(v.names[p] || '?');
      const card = (c, cls = '', attrs = '') => `<div class="card bc h${heads(c)} ${cls}" ${attrs}><b>${c}</b><i>${'🐮'.repeat(Math.min(heads(c), 7))}</i></div>`;
      const inG = v.order.includes(me);
      const myPick = v.secret && typeof v.secret[me] === 'number' ? v.secret[me] : null;
      let h = `<div class="bulls"><div class="infobar"><span>Manche <b>${v.round}</b></span><span>Perdant à <b>${LIMIT}</b> têtes</span><span>Le moins de têtes gagne</span></div>`;
      h += '<div class="players">' + v.order.map(p => {
        const ch = v.phase === 'choose' && v.secret && v.secret[p] != null;
        return `<div class="pchip${p === me ? ' me' : ''}${ch ? ' ok' : ''}"><span class="nm">${N(p)}</span><span>${v.scores[p]} 🐮</span>${v.rh[p] ? `<span class="plus">+${v.rh[p]}</span>` : ''}${v.phase === 'choose' ? `<span class="dot">${ch ? '✓' : '…'}</span>` : ''}</div>`;
      }).join('') + '</div>';
      const pickRow = v.phase === 'row' && v.need && v.need.pid === me;
      h += '<div class="rows">' + v.rows.map((r, i) => {
        const sum = r.reduce((s, c) => s + heads(c), 0);
        return `<div class="row${pickRow ? ' pickrow' : ''}" ${pickRow ? U.da({ k: 'row', i }) : ''}>
          <div class="rowcards">${r.map(c => card(c, v.hl && v.hl.row === i && v.hl.c === c ? 'flash' : '')).join('')}${Array.from({ length: 5 - r.length }, (_, k) => `<div class="slot${r.length + k === 4 ? ' danger' : ''}"></div>`).join('')}</div>
          <div class="rowsum">${sum} 🐮${pickRow ? '<span class="take">Prendre</span>' : ''}</div></div>`;
      }).join('') + '</div>';
      if (v.reveal && v.reveal.length) {
        h += '<div class="reveal">' + v.reveal.map((r, i) => `<div class="rv${i === v.ri ? ' now' : ''}${i < v.ri ? ' done' : ''}">${card(r.c, 'mini')}<span>${N(r.pid)}</span></div>`).join('') + '</div>';
      }
      let bar = '';
      if (v.phase === 'choose') bar = inG ? `<div class="prompt">${myPick != null ? `Tu joues le <b>${myPick}</b>. En attente des autres… (tu peux encore changer)` : 'Choisis une carte à jouer.'}</div>` : '<div class="prompt wait">Les joueurs choisissent…</div>';
      else if (v.phase === 'row') bar = v.need.pid === me ? `<div class="prompt hot">Ton ${v.need.c} est plus petit que toutes les rangées : clique la rangée que tu ramasses.</div>` : `<div class="prompt wait"><b>${N(v.need.pid)}</b> choisit une rangée à ramasser…</div>`;
      else if (v.phase === 'place') bar = '<div class="prompt wait">On pose les cartes…</div>';
      else {
        const rows = [...v.order].sort((a, b) => v.scores[a] - v.scores[b]).map(p => `<tr${v.win && v.win.includes(p) ? ' class="win"' : ''}><td>${N(p)}</td><td>+${v.rh[p]}</td><td><b>${v.scores[p]}</b></td></tr>`).join('');
        bar = `<div class="summary"><h3>${v.phase === 'gameEnd' ? `🏆 ${v.win.map(N).join(' & ')} gagne !` : `Fin de la manche ${v.round}`}</h3><table><tr><th>Joueur</th><th>Manche</th><th>Total</th></tr>${rows}</table>${v.phase === 'roundEnd' && inG ? `<button class="btn go big" ${U.da({ k: 'next' })}>Manche suivante</button>` : ''}</div>`;
      }
      h += `<div class="actionbar">${bar}</div>`;
      if (inG && Array.isArray(v.hands[me])) {
        const can = v.phase === 'choose';
        h += `<div class="hand">${v.hands[me].map(c => card(c, (can ? 'pick' : '') + (c === myPick ? ' sel' : ''), can ? U.da(c === myPick ? { k: 'unplay' } : { k: 'play', c }) : '')).join('')}</div>`;
      }
      h += `<div class="log">${v.log.slice().reverse().map(l => `<div>${E(l)}</div>`).join('')}</div></div>`;
      return h;
    },
    onUi() {},
    _t: { heads },
    rules: `
<p><b>But :</b> ramasser le moins de têtes de bœuf 🐮. La partie s'arrête quand quelqu'un atteint 66 ; le plus petit score gagne.</p>
<p>Cartes de 1 à 104. Chaque carte vaut des têtes : 1 en général, 2 pour les finales en 5, 3 pour les dizaines, 5 pour les doubles (11, 22…), 7 pour le 55.</p>
<p>À chaque tour, <b>tout le monde choisit une carte en secret</b>. On les révèle et on les pose de la plus petite à la plus grande.</p>
<p>Une carte va sur la rangée dont la dernière carte est <b>la plus proche en dessous</b>. Si c'est la <b>6e carte</b> de la rangée, tu ramasses les 5 et ta carte démarre la rangée.</p>
<p>Si ta carte est plus petite que toutes les fins de rangée, tu <b>choisis</b> une rangée à ramasser.</p>`,
  };
})();

// ===== Boum Minou (Exploding Kittens) =====
(function () {
  const WIN = 3500;
  const NAMES = { BOOM: 'Bombe Minou', DEF: 'Antibombe', ATK: 'Attaque', SKIP: 'Passe', FAV: 'Faveur', SHUF: 'Mélange', SEE: 'Voyance', NOPE: 'Non !', C1: 'Chat Poutine', C2: 'Chat Raclette', C3: 'Chat Moustache', C4: 'Chat Licorne', C5: 'Chat Patate' };
  const ICON = { BOOM: '💣', DEF: '🧯', ATK: '⚔️', SKIP: '⏭️', FAV: '🎁', SHUF: '🔀', SEE: '🔮', NOPE: '🚫', C1: '🍟', C2: '🧀', C3: '🥸', C4: '🦄', C5: '🥔' };
  const DESC = { BOOM: 'Explose si tu n\'as pas d\'Antibombe', DEF: 'Sauve-toi d\'une bombe', ATK: 'Finis ton tour sans piocher, le suivant joue 2 tours', SKIP: 'Finis ton tour sans piocher', FAV: 'Un joueur te donne la carte de son choix', SHUF: 'Mélange la pioche', SEE: 'Regarde les 3 cartes du dessus', NOPE: 'Annule une action', C1: 'Joue-les par paires', C2: 'Joue-les par paires', C3: 'Joue-les par paires', C4: 'Joue-les par paires', C5: 'Joue-les par paires' };
  const nm = (S, p) => S.names[p] || '?';

  function comboKind(cs) {
    if (cs.length === 1) return ['ATK', 'SKIP', 'SHUF', 'SEE', 'FAV'].includes(cs[0]) ? cs[0] : null;
    if (cs.includes('BOOM')) return null;
    if (cs.length === 2 && cs[0] === cs[1]) return 'PAIR';
    if (cs.length === 3 && cs.every(c => c === cs[0])) return 'TRIPLE';
    if (cs.length === 5 && new Set(cs).size === 5) return 'FIVE';
    return null;
  }
  const needsTarget = k => k === 'FAV' || k === 'PAIR' || k === 'TRIPLE';

  function clearSee(S) { for (const p in S.priv) delete S.priv[p].see; }
  function advance(S) {
    const n = S.order.length;
    for (let k = 1; k <= n; k++) { const i = (S.cur + k) % n; if (S.alive[S.order[i]]) { S.cur = i; S.turns = 1; return; } }
  }
  function endTurn(S) { S.turns--; if (S.turns <= 0) advance(S); }

  function resolve(S) {
    const p = S.pend; S.pend = null; S.phase = 'play';
    if (p.nopes % 2) { U.log(S, '🚫 Action annulée !'); return; }
    const a = nm(S, p.by), b = p.to ? nm(S, p.to) : '';
    switch (p.kind) {
      case 'ATK': { const rem = S.turns > 1 ? S.turns : 0; advance(S); S.turns = rem + 2; U.log(S, `⚔️ ${nm(S, S.order[S.cur])} doit jouer ${S.turns} tours !`); break; }
      case 'SKIP': U.log(S, `⏭️ ${a} passe.`); endTurn(S); break;
      case 'SHUF': U.shuffle(S.deck); clearSee(S); U.log(S, '🔀 La pioche est mélangée.'); break;
      case 'SEE': S.priv[p.by] = Object.assign({}, S.priv[p.by], { see: S.deck.slice(-3).reverse() }); U.log(S, `🔮 ${a} regarde le dessus de la pioche.`); break;
      case 'FAV':
        if (S.hands[p.to].length) { S.phase = 'favor'; S.need = { pid: p.to, k: 'favor', to: p.by }; }
        else U.log(S, `${b} n'a rien à donner.`);
        break;
      case 'PAIR': {
        const h = S.hands[p.to];
        if (!h.length) { U.log(S, `${b} n'a pas de carte.`); break; }
        const c = h.splice(Math.floor(Math.random() * h.length), 1)[0];
        S.hands[p.by].push(c); S.priv[p.by] = Object.assign({}, S.priv[p.by], { got: c });
        U.log(S, `🐾 ${a} pique une carte au hasard à ${b}.`); break;
      }
      case 'TRIPLE': {
        const h = S.hands[p.to], i = h.indexOf(p.name);
        if (i < 0) { U.log(S, `${b} n'a pas de « ${NAMES[p.name]} ». Raté !`); break; }
        h.splice(i, 1); S.hands[p.by].push(p.name);
        U.log(S, `🎯 ${a} réclame « ${NAMES[p.name]} » à ${b} et l'obtient !`); break;
      }
      case 'FIVE':
        if (S.disc.some(c => c !== 'BOOM')) { S.phase = 'pickdisc'; S.need = { pid: p.by, k: 'pickdisc' }; }
        break;
    }
  }

  GAMES.kittens = {
    id: 'kittens', name: 'Boum Minou', emoji: '💣', tag: 'Pioche sans tomber sur la bombe. Le dernier en vie gagne.',
    min: 2, max: 5,
    init(players) {
      const n = players.length, d = [];
      const add = (c, k) => { for (let i = 0; i < k; i++) d.push(c); };
      add('ATK', 4); add('SKIP', 4); add('FAV', 4); add('SHUF', 4); add('SEE', 5); add('NOPE', 5);
      ['C1', 'C2', 'C3', 'C4', 'C5'].forEach(c => add(c, 4));
      U.shuffle(d);
      const S = { order: players.map(p => p.pid), names: {}, deck: d, disc: [], hands: {}, alive: {}, cur: Math.floor(Math.random() * n), turns: 1, phase: 'play', pend: null, need: null, priv: {}, log: [], win: null };
      players.forEach(p => { S.names[p.pid] = p.n; S.hands[p.pid] = [...d.splice(-7), 'DEF']; S.alive[p.pid] = true; S.priv[p.pid] = {}; });
      add('DEF', Math.min(2, 6 - n)); add('BOOM', n - 1);
      U.shuffle(d);
      U.log(S, `${n - 1} bombe${n > 2 ? 's' : ''} dans la pioche. ${nm(S, S.order[S.cur])} commence.`);
      return S;
    },
    act(S, pid, a, now) {
      now = now || Date.now();
      if (S.phase === 'gameEnd') return 'Partie terminée';
      if (!S.alive[pid]) return 'Tu as explosé 💥';
      const h = S.hands[pid];
      const isCur = S.order[S.cur] === pid;
      switch (a.k) {
        case 'nope': {
          if (S.phase !== 'pending') return 'Rien à contrer';
          const i = h.indexOf('NOPE'); if (i < 0) return "Tu n'as pas de Non !";
          h.splice(i, 1); S.disc.push('NOPE'); S.pend.nopes++; S.pend.until = now + WIN;
          U.log(S, `🚫 ${nm(S, pid)} dit NON !${S.pend.nopes % 2 ? '' : ' (Non au Non : l\'action repart)'}`);
          return null;
        }
        case 'play': {
          if (S.phase !== 'play' || !isCur) return "Ce n'est pas ton tour";
          const cs = a.cards; if (!Array.isArray(cs) || !cs.length) return 'Aucune carte';
          const copy = h.slice();
          for (const c of cs) { const i = copy.indexOf(c); if (i < 0) return "Tu n'as pas ces cartes"; copy.splice(i, 1); }
          const kind = comboKind(cs); if (!kind) return 'Combinaison invalide';
          if (needsTarget(kind) && (!S.alive[a.to] || a.to === pid || !S.hands[a.to])) return 'Choisis un joueur en vie';
          if (kind === 'TRIPLE' && !NAMES[a.name]) return 'Nomme une carte';
          S.hands[pid] = copy; S.disc.push(...cs);
          S.pend = { by: pid, kind, to: needsTarget(kind) ? a.to : null, name: kind === 'TRIPLE' ? a.name : null, cards: cs, nopes: 0, until: now + WIN };
          S.phase = 'pending';
          if (S.priv[pid]) { delete S.priv[pid].drew; delete S.priv[pid].got; }
          return null;
        }
        case 'draw': {
          if (S.phase !== 'play' || !isCur) return "Ce n'est pas ton tour";
          const c = S.deck.pop(); clearSee(S);
          if (S.priv[pid]) delete S.priv[pid].got;
          if (c === 'BOOM') {
            const i = h.indexOf('DEF');
            if (i >= 0) { h.splice(i, 1); S.disc.push('DEF'); S.phase = 'defuse'; S.need = { pid, k: 'defuse' }; U.log(S, `💣 ${nm(S, pid)} pioche une Bombe… et la désamorce ! 🧯`); return null; }
            S.alive[pid] = false; S.disc.push(...h); S.hands[pid] = [];
            U.log(S, `💥 BOUM ! ${nm(S, pid)} explose !`);
            const al = S.order.filter(p => S.alive[p]);
            if (al.length <= 1) { S.phase = 'gameEnd'; S.win = al; return null; }
            S.turns = 1; advance(S); return null;
          }
          h.push(c); S.priv[pid] = Object.assign({}, S.priv[pid], { drew: c });
          U.log(S, `${nm(S, pid)} pioche une carte.`);
          endTurn(S); return null;
        }
        case 'defuse': {
          if (S.phase !== 'defuse' || S.need.pid !== pid) return "Ce n'est pas à toi";
          let pos = a.pos;
          if (pos === -1) pos = Math.floor(Math.random() * (S.deck.length + 1));
          if (!Number.isInteger(pos) || pos < 0 || pos > S.deck.length) return 'Position invalide';
          S.deck.splice(S.deck.length - pos, 0, 'BOOM'); clearSee(S);
          S.need = null; S.phase = 'play'; U.log(S, `${nm(S, pid)} replace la bombe en secret… 🤫`);
          endTurn(S); return null;
        }
        case 'give': {
          if (S.phase !== 'favor' || S.need.pid !== pid) return "Ce n'est pas à toi";
          const i = h.indexOf(a.c); if (i < 0) return 'Carte invalide';
          h.splice(i, 1); S.hands[S.need.to].push(a.c);
          S.priv[S.need.to] = Object.assign({}, S.priv[S.need.to], { got: a.c });
          U.log(S, `🎁 ${nm(S, pid)} donne une carte à ${nm(S, S.need.to)}.`);
          S.need = null; S.phase = 'play'; return null;
        }
        case 'pickdisc': {
          if (S.phase !== 'pickdisc' || S.need.pid !== pid) return "Ce n'est pas à toi";
          const i = a.i; if (!Number.isInteger(i) || i < 0 || i >= S.disc.length || S.disc[i] === 'BOOM') return 'Carte invalide';
          const c = S.disc.splice(i, 1)[0]; h.push(c);
          U.log(S, `♻️ ${nm(S, pid)} récupère « ${NAMES[c]} » dans la défausse.`);
          S.need = null; S.phase = 'play'; return null;
        }
      }
      return 'Action inconnue';
    },
    tick(S, now) { if (S.phase !== 'pending' || now < S.pend.until) return false; resolve(S); return true; },
    view(S, now) {
      now = now || Date.now();
      const disc = S.disc.slice(-24);
      return { order: S.order, names: S.names, deckN: S.deck.length, disc, discOff: S.disc.length - disc.length, hands: S.hands, alive: S.alive, cur: S.cur, turns: S.turns, phase: S.phase, pend: S.pend ? Object.assign({}, S.pend, { left: Math.max(0, S.pend.until - now), until: undefined }) : null, need: S.need, priv: S.priv, log: S.log, win: S.win };
    },
    render(v, me, ui) {
      const E = U.esc, N = p => E(v.names[p] || '?');
      const card = (c, cls = '', attrs = '') => `<div class="card kc k-${c} ${cls}" ${attrs} title="${E(DESC[c] || '')}"><span>${ICON[c]}</span><i>${NAMES[c]}</i></div>`;
      const inG = v.order.includes(me), alive = inG && v.alive[me];
      const myHand = Array.isArray(v.hands[me]) ? v.hands[me] : [];
      const curPid = v.order[v.cur];
      const myTurn = alive && curPid === me && v.phase === 'play';
      if (!ui.sel) ui.sel = [];
      ui.sel = ui.sel.filter(i => i < myHand.length);
      let h = `<div class="kit">`;
      h += '<div class="players">' + v.order.map(p => {
        const n = typeof v.hands[p] === 'number' ? v.hands[p] : (v.hands[p] || []).length;
        return `<div class="pchip${p === me ? ' me' : ''}${p === curPid && v.phase !== 'gameEnd' ? ' turn' : ''}${v.alive[p] ? '' : ' dead'}"><span class="nm">${v.alive[p] ? '' : '💀 '}${N(p)}</span><span>🂠 ${n}</span>${p === curPid && v.turns > 1 ? `<span class="plus">×${v.turns}</span>` : ''}</div>`;
      }).join('') + '</div>';
      // centre
      const top = v.disc[v.disc.length - 1];
      h += `<div class="center"><div class="pile deck"><div class="back">🐱</div><span>${v.deckN} cartes</span></div>
        <div class="pile">${top ? card(top) : '<div class="slot"></div>'}<span>Défausse</span></div></div>`;
      if (v.pend) {
        const p = v.pend;
        const what = { ATK: 'Attaque', SKIP: 'Passe', SHUF: 'Mélange', SEE: 'Voyance', FAV: `Faveur sur ${p.to ? N(p.to) : ''}`, PAIR: `Paire → vole ${p.to ? N(p.to) : ''}`, TRIPLE: `Brelan → réclame « ${NAMES[p.name] || ''} » à ${p.to ? N(p.to) : ''}`, FIVE: '5 différentes → fouille la défausse' }[p.kind];
        const canNope = alive && myHand.includes('NOPE');
        h += `<div class="pend${p.nopes % 2 ? ' noped' : ''}"><div><b>${N(p.by)}</b> joue <b>${what}</b>${p.nopes ? ` — ${p.nopes % 2 ? '🚫 contré' : '✅ contre-contré'} (${p.nopes})` : ''}</div>
          <div class="cdwrap"><div class="cd" data-left="${p.left}" data-total="${WIN}"></div></div>
          ${canNope ? `<button class="btn nope big" ${U.da({ k: 'nope' })}>🚫 NON !</button>` : ''}</div>`;
      }
      const pv = v.priv && v.priv[me];
      if (pv && pv.see) h += `<div class="see"><b>🔮 Dessus de la pioche</b> (1 = prochaine carte)<div class="seecards">${pv.see.map((c, i) => `<div class="seei"><em>${i + 1}</em>${card(c, 'mini')}</div>`).join('')}</div></div>`;
      if (pv && pv.got) h += `<div class="info">Tu as reçu ${card(pv.got, 'mini')}</div>`;
      else if (pv && pv.drew) h += `<div class="info">Tu as pioché ${card(pv.drew, 'mini')}</div>`;
      // barre d'action
      let bar = '';
      const sel = ui.sel.map(i => myHand[i]);
      if (v.phase === 'gameEnd') bar = `<div class="summary"><h3>🏆 ${v.win.map(N).join(' & ')} survit et gagne !</h3></div>`;
      else if (!inG) bar = '<div class="prompt wait">Tu regardes la partie.</div>';
      else if (!alive) bar = '<div class="prompt wait">💀 Tu as explosé. Regarde les autres souffrir.</div>';
      else if (v.phase === 'defuse' && v.need.pid === me) {
        const opts = [[0, 'Tout en haut'], [1, '2e'], [2, '3e'], [3, '4e'], [4, '5e']].filter(o => o[0] <= v.deckN);
        bar = `<div class="prompt hot">🧯 Où remettre la bombe dans la pioche (${v.deckN} cartes) ?</div><div class="btns">${opts.map(o => `<button class="btn" ${U.da({ k: 'defuse', pos: o[0] })}>${o[1]}</button>`).join('')}<button class="btn" ${U.da({ k: 'defuse', pos: v.deckN })}>Tout en bas</button><button class="btn go" ${U.da({ k: 'defuse', pos: -1 })}>Au hasard</button></div>`;
      } else if (v.phase === 'favor' && v.need.pid === me) {
        bar = `<div class="prompt hot">🎁 Clique la carte que tu donnes à ${N(v.need.to)}.</div>`;
      } else if (v.phase === 'pickdisc' && v.need.pid === me) {
        bar = `<div class="prompt hot">♻️ Choisis une carte dans la défausse :</div><div class="hand small">${v.disc.map((c, i) => c === 'BOOM' ? '' : card(c, 'pick', U.da({ k: 'pickdisc', i: i + v.discOff }))).join('')}</div>`;
      } else if (myTurn) {
        const kind = sel.length ? comboKind(sel) : null;
        let play = '';
        if (sel.length && !kind) play = '<div class="hint">Combinaison invalide : 1 carte action, une paire, un brelan ou 5 différentes.</div>';
        else if (kind) {
          const others = v.order.filter(p => p !== me && v.alive[p]);
          if (kind === 'TRIPLE' && !ui.tname) play = `<div class="hint">Brelan : quelle carte réclames-tu ?</div><div class="btns">${Object.keys(NAMES).filter(k => k !== 'BOOM').map(k => `<button class="btn sm" ${U.du({ tname: k })}>${ICON[k]} ${NAMES[k]}</button>`).join('')}</div>`;
          else if (needsTarget(kind)) play = `<div class="hint">${kind === 'TRIPLE' ? `Réclamer ${ICON[ui.tname]} ${NAMES[ui.tname]} à :` : 'Cible :'}</div><div class="btns">${others.map(p => `<button class="btn go" ${U.du({ play: 1, to: p })}>${N(p)}</button>`).join('')}</div>`;
          else play = `<div class="btns"><button class="btn go" ${U.du({ play: 1 })}>Jouer ${sel.length > 1 ? 'la combinaison' : NAMES[sel[0]]}</button></div>`;
        }
        bar = `<div class="prompt">À toi${v.turns > 1 ? ` (encore ${v.turns} tours)` : ''} ! Joue des cartes si tu veux, puis pioche.</div>${play}<div class="btns"><button class="btn stop big" ${U.da({ k: 'draw' })}>Piocher et finir le tour</button></div>`;
      } else {
        const w = v.need ? v.need.pid : curPid;
        const what = v.phase === 'defuse' ? 'replace la bombe…' : v.phase === 'favor' ? 'choisit une carte à donner…' : v.phase === 'pickdisc' ? 'fouille la défausse…' : v.phase === 'pending' ? '' : 'joue…';
        bar = what ? `<div class="prompt wait"><b>${N(w)}</b> ${what}</div>` : '';
      }
      h += `<div class="actionbar">${bar}</div>`;
      if (inG && alive) {
        const giving = v.phase === 'favor' && v.need.pid === me;
        h += `<div class="hand">${myHand.map((c, i) => {
          if (giving) return card(c, 'pick', U.da({ k: 'give', c }));
          const selectable = myTurn && c !== 'DEF' && c !== 'NOPE';
          return card(c, (selectable ? 'pick' : '') + (ui.sel.includes(i) ? ' sel' : ''), selectable ? U.du({ tog: i }) : '');
        }).join('')}</div>`;
      }
      h += `<div class="log">${v.log.slice().reverse().map(l => `<div>${E(l)}</div>`).join('')}</div></div>`;
      return h;
    },
    onUi(ui, p, v, me, sendG) {
      if (!ui.sel) ui.sel = [];
      if (p.tog !== undefined) {
        const i = ui.sel.indexOf(p.tog);
        if (i >= 0) ui.sel.splice(i, 1); else ui.sel.push(p.tog);
        ui.tname = null; return;
      }
      if (p.tname) { ui.tname = p.tname; return; }
      if (p.play) {
        const hand = v.hands[me] || [];
        sendG({ k: 'play', cards: ui.sel.map(i => hand[i]), to: p.to, name: ui.tname });
        ui.sel = []; ui.tname = null;
      }
    },
    _t: { comboKind },
    rules: `
<p><b>But :</b> ne pas exploser. Le dernier joueur en vie gagne.</p>
<p>La pioche contient des <b>Bombes Minou 💣</b> (une de moins que de joueurs). Chacun commence avec 8 cartes dont un <b>Antibombe 🧯</b>.</p>
<p>À ton tour : joue autant de cartes que tu veux (ou aucune), puis <b>pioche</b> pour finir ton tour. Pioche une bombe sans Antibombe = 💥 éliminé. Avec une Antibombe, tu la remets où tu veux dans la pioche, en secret.</p>
<p>⚔️ <b>Attaque</b> : fin de tour sans piocher, le suivant joue 2 tours (ça se cumule). ⏭️ <b>Passe</b> : fin de tour sans piocher. 🎁 <b>Faveur</b> : un joueur te donne la carte de son choix. 🔀 <b>Mélange</b>. 🔮 <b>Voyance</b> : regarde les 3 cartes du dessus.</p>
<p>🚫 <b>Non !</b> : annule n'importe quelle action (sauf bombe/Antibombe), à tout moment pendant le compte à rebours, même pas à ton tour. On peut dire Non à un Non.</p>
<p><b>Combos :</b> une <b>paire</b> de cartes identiques = vole une carte au hasard. Un <b>brelan</b> = réclame une carte précise. <b>5 cartes différentes</b> = prends une carte dans la défausse.</p>`,
  };
})();

// ===== Piment (Pili Pili) =====
(function () {
  const LIMIT = 7;
  const nm = (S, p) => S.names[p] || '?';
  const DIRN = d => d > 0 ? 'gauche' : 'droite';
  const MISSIONS = {
    PASSX: { n: 'Passe-passe', ex: 0, d: m => `Après les paris, chacun donne ${m.x} carte${m.x > 1 ? 's' : ''} à son voisin de ${DIRN(m.dir)}.` },
    PASSALL: { n: 'Grand échange', ex: 0, d: m => `Après les paris, chacun donne toute sa main à son voisin de ${DIRN(m.dir)}.` },
    NOBET: { n: 'Pari interdit', ex: 0, d: m => `Interdit de parier ${m.v}.` },
    FRONT: { n: 'Sur le front', ex: 0, d: () => 'Tu paries sans voir ta main… mais tu vois celle des autres. Tu découvres la tienne après les paris.' },
    DRAW1: { n: 'Carte bonus', ex: 0, d: () => 'Après les paris, chacun pioche une carte de plus au hasard.' },
    OPEN: { n: 'Cartes sur table', ex: 0, d: () => 'Après les paris, toutes les mains sont visibles.' },
    BLIND: { n: 'Pari à l\'aveugle', ex: 0, d: () => 'Tout le monde parie avant de voir ses cartes.' },
    REFUND: { n: 'Rafraîchissement', ex: 0, d: () => 'Pari réussi : tu enlèves autant de piments que ton pari.' },
    SIMUL: { n: 'Tous ensemble', ex: 0, d: () => 'À chaque pli, tout le monde choisit sa carte en même temps.' },
    REVERSE: { n: 'Monde à l\'envers', ex: 1, d: () => 'Valeurs inversées : la plus PETITE carte gagne le pli.' },
    FLASH: { n: 'Coup d\'œil', ex: 1, d: () => '3 secondes pour regarder ta main avant de parier. Tu la revois après les paris.' },
    FIRSTLAST: { n: 'Premier et dernier', ex: 1, d: () => 'Gagner le premier ou le dernier pli coûte 1 piment.' },
    ALLBLIND: { n: 'Mémoire de poisson', ex: 1, d: () => '3 secondes pour mémoriser ta main, puis tu paries ET tu joues à l\'aveugle.' },
    NOCOPY: { n: 'Pas de copieur', ex: 1, d: () => 'Interdit de parier la même chose que le joueur précédent.' },
    LINK: { n: 'Lié pour le pire', ex: 1, d: () => 'Après les paris, choisis un joueur : tu prendras aussi ses piments.' },
    EXTREME: { n: 'Tout ou rien', ex: 1, d: () => 'Tu dois toujours jouer ta plus haute ou ta plus basse carte (le Joker reste libre).' },
    CURSED: { n: 'Numéros maudits', ex: 1, d: m => `Gagner un pli contenant le ${m.nums.join(', le ')} coûte 1 piment.` },
    SWAP: { n: 'Troc', ex: 1, d: () => 'Quand tu gagnes un pli, tu échanges une carte avec le joueur de ton choix (chacun choisit la carte qu\'il donne).' },
  };
  const STD = Object.keys(MISSIONS).filter(k => !MISSIONS[k].ex), EXP = Object.keys(MISSIONS).filter(k => MISSIONS[k].ex);
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  function buildMdeck(opt) { return U.shuffle(opt === 'std' ? [...STD, ...STD] : [...STD, ...STD, ...EXP]); }
  function genMission(id) {
    const m = { id, cards: ri(3, 7) };
    if (id === 'PASSX') { m.x = ri(1, 2); m.dir = Math.random() < .5 ? 1 : -1; }
    if (id === 'PASSALL') m.dir = Math.random() < .5 ? 1 : -1;
    if (id === 'NOBET') m.v = ri(0, 1);
    if (id === 'CURSED') { const s = new Set(); while (s.size < 3) s.add(ri(1, 55)); m.nums = [...s].sort((a, b) => a - b); }
    return m;
  }
  const mid = S => S.mission ? S.mission.id : null;
  const sortHand = h => h.sort((a, b) => (a === 'J' ? 99 : a) - (b === 'J' ? 99 : b));
  const np = S => S.order.length;
  const bidder = S => S.order[(S.dealer + S.bidK) % np(S)];
  const player = S => S.order[(S.lead + S.turnK) % np(S)];

  function newRound(S, now) {
    const n = np(S);
    S.round++; S.dealer = (S.dealer + 1) % n;
    S.mission = null;
    if (S.opt !== 'none') { if (!S.mdeck.length) S.mdeck = buildMdeck(S.opt); S.mission = genMission(S.mdeck.pop()); }
    const cap = Math.floor(56 / n) - (mid(S) === 'DRAW1' ? 1 : 0);
    S.nc = Math.max(1, Math.min(S.mission ? S.mission.cards : 5, cap));
    const deck = U.shuffle([...Array.from({ length: 55 }, (_, i) => i + 1), 'J']);
    S.order.forEach(p => { S.hands[p] = deck.splice(-S.nc); if (mid(S) !== 'ALLBLIND') sortHand(S.hands[p]); S.won[p] = 0; });
    S.rest = deck;
    S.bids = {}; S.bidK = 0; S.phase = 'bid'; S.trick = []; S.tn = 0; S.extra = {}; S.links = {}; S.passSel = {}; S.simul = {};
    S.need = null; S.lastPen = null; S.lastWin = null;
    S.flashUntil = (mid(S) === 'FLASH' || mid(S) === 'ALLBLIND') ? now + 3000 : 0; S.flashDone = !S.flashUntil;
    U.log(S, `Manche ${S.round} : ${S.nc} carte${S.nc > 1 ? 's' : ''} chacun${S.mission ? ` — mission « ${MISSIONS[mid(S)].n} »` : ''}.`);
  }
  function forbidden(S) {
    const f = new Set();
    if (mid(S) === 'NOBET') f.add(S.mission.v);
    if (mid(S) === 'NOCOPY' && S.bidK > 0) f.add(S.bids[S.order[(S.dealer + S.bidK - 1) % np(S)]]);
    if (S.bidK === np(S) - 1) { const sum = Object.values(S.bids).reduce((a, b) => a + b, 0); f.add(S.nc - sum); }
    return [...f].filter(x => x >= 0 && x <= S.nc);
  }
  function startPlay(S) { S.phase = 'play'; S.lead = S.dealer; S.turnK = 0; S.trick = []; S.simul = {}; }
  function afterBids(S) {
    const m = S.mission, n = np(S);
    if (mid(S) === 'PASSX') { S.phase = 'pass'; return; }
    if (mid(S) === 'LINK') { S.phase = 'link'; return; }
    if (mid(S) === 'PASSALL') {
      const nh = {}; S.order.forEach((p, i) => { nh[S.order[(i + m.dir + n) % n]] = S.hands[p]; });
      S.order.forEach(p => S.hands[p] = sortHand(nh[p])); U.log(S, '🔄 Tout le monde passe sa main !');
    }
    if (mid(S) === 'DRAW1') { S.order.forEach(p => { S.hands[p].push(S.rest.pop()); sortHand(S.hands[p]); }); U.log(S, '➕ Chacun pioche une carte.'); }
    startPlay(S);
  }
  function cardVal(S, c, jv) { return c === 'J' ? jv : c; }
  function checkCard(S, pid, i, jv) {
    const h = S.hands[pid];
    if (!Number.isInteger(i) || i < 0 || i >= h.length) return 'Carte invalide';
    const c = h[i];
    if (c === 'J' && (!Number.isInteger(jv) || jv < 0 || jv > 56)) return 'Choisis la valeur du Joker (0 à 56)';
    if (mid(S) === 'EXTREME' && c !== 'J') {
      const nums = h.filter(x => x !== 'J');
      if (c !== Math.min(...nums) && c !== Math.max(...nums)) return 'Mission : joue ta plus haute ou ta plus basse carte';
    }
    return null;
  }
  function resolveTrick(S, now) {
    const rev = mid(S) === 'REVERSE';
    let w = 0;
    S.trick.forEach((t, k) => { if (rev ? t.v < S.trick[w].v : t.v > S.trick[w].v) w = k; });
    const wp = S.trick[w].pid; S.won[wp]++; S.tn++; S.lastWin = wp;
    U.log(S, `${nm(S, wp)} remporte le pli avec ${S.trick[w].c === 'J' ? `le Joker (${S.trick[w].v})` : S.trick[w].v}.`);
    if (mid(S) === 'CURSED' && S.trick.some(t => S.mission.nums.includes(t.c))) { S.extra[wp] = (S.extra[wp] || 0) + 1; U.log(S, `☠️ Numéro maudit : +1 piment pour ${nm(S, wp)}.`); }
    const lastT = S.order.every(p => !S.hands[p].length);
    if (mid(S) === 'FIRSTLAST' && (S.tn === 1 || lastT)) { S.extra[wp] = (S.extra[wp] || 0) + 1; U.log(S, `🌶️ ${S.tn === 1 ? 'Premier' : 'Dernier'} pli : +1 piment pour ${nm(S, wp)}.`); }
    S.phase = 'trickEnd'; S.nextAt = now + 1900;
  }
  function afterTrick(S) {
    const wp = S.lastWin;
    S.trick = []; S.simul = {}; S.lead = S.order.indexOf(wp); S.turnK = 0;
    if (S.order.every(p => !S.hands[p].length)) { endRound(S); return; }
    if (mid(S) === 'SWAP' && S.hands[wp].length && S.order.some(p => p !== wp && S.hands[p].length)) { S.phase = 'swap'; S.need = { pid: wp, k: 'swapA' }; return; }
    S.phase = 'play';
  }
  function endRound(S) {
    const base = {}, pen = {};
    S.order.forEach(p => { base[p] = Math.abs(S.bids[p] - S.won[p]); pen[p] = base[p] + (S.extra[p] || 0); });
    if (mid(S) === 'LINK') S.order.forEach(p => { if (S.links[p]) pen[p] += base[S.links[p]] + (S.extra[S.links[p]] || 0); });
    S.lastPen = {};
    S.order.forEach(p => {
      let d = pen[p];
      if (mid(S) === 'REFUND' && base[p] === 0) d = -Math.min(S.bids[p], S.pilis[p]) + (S.extra[p] || 0);
      S.pilis[p] = Math.max(0, S.pilis[p] + d); S.lastPen[p] = d;
    });
    S.phase = 'roundEnd'; S.need = null;
    if (Math.max(...S.order.map(p => S.pilis[p])) >= LIMIT) {
      const min = Math.min(...S.order.map(p => S.pilis[p]));
      S.phase = 'gameEnd'; S.win = S.order.filter(p => S.pilis[p] === min);
    }
  }

  GAMES.piment = {
    id: 'piment', name: 'Piment', emoji: '🌶️', tag: 'Parie sur tes plis… et survis aux missions qui changent les règles.',
    min: 2, max: 8,
    opts: [{ k: 'missions', label: 'Missions', ch: [['all', 'Toutes'], ['std', 'Classiques'], ['none', 'Aucune (5 cartes)']], def: 'all' }],
    init(players, opts, now) {
      now = now || Date.now();
      const S = { order: players.map(p => p.pid), names: {}, pilis: {}, round: 0, dealer: Math.floor(Math.random() * players.length) - 1, opt: (opts && opts.missions) || 'all', mdeck: [], hands: {}, won: {}, log: [], win: null };
      players.forEach(p => { S.names[p.pid] = p.n; S.pilis[p.pid] = 0; });
      newRound(S, now); return S;
    },
    act(S, pid, a, now) {
      now = now || Date.now();
      if (!S.order.includes(pid)) return 'Tu ne joues pas';
      switch (a.k) {
        case 'bid': {
          if (S.phase !== 'bid' || bidder(S) !== pid) return "Ce n'est pas à toi de parier";
          if (!S.flashDone) return 'Mémorise d\'abord ta main !';
          const b = a.b;
          if (!Number.isInteger(b) || b < 0 || b > S.nc) return 'Pari invalide';
          if (forbidden(S).includes(b)) return `Interdit de parier ${b}`;
          S.bids[pid] = b; S.bidK++; U.log(S, `${nm(S, pid)} parie ${b}.`);
          if (S.bidK === np(S)) afterBids(S);
          return null;
        }
        case 'pass': {
          if (S.phase !== 'pass') return 'Pas maintenant';
          const is = a.is, h = S.hands[pid], x = S.mission.x;
          if (!Array.isArray(is) || is.length !== x || new Set(is).size !== x || is.some(i => !Number.isInteger(i) || i < 0 || i >= h.length)) return `Choisis ${x} carte${x > 1 ? 's' : ''}`;
          S.passSel[pid] = is.map(i => h[i]);
          if (S.order.every(p => S.passSel[p])) {
            const n = np(S);
            S.order.forEach(p => { S.passSel[p].forEach(c => S.hands[p].splice(S.hands[p].indexOf(c), 1)); });
            S.order.forEach((p, i) => { const to = S.order[(i + S.mission.dir + n) % n]; S.hands[to].push(...S.passSel[p]); });
            S.order.forEach(p => sortHand(S.hands[p])); S.passSel = {};
            U.log(S, '🔁 Les cartes ont été passées.'); startPlay(S);
          }
          return null;
        }
        case 'link': {
          if (S.phase !== 'link') return 'Pas maintenant';
          if (a.to === pid || !S.order.includes(a.to)) return 'Choisis un autre joueur';
          S.links[pid] = a.to;
          if (S.order.every(p => S.links[p])) { U.log(S, '🔗 Liens : ' + S.order.map(p => `${nm(S, p)}→${nm(S, S.links[p])}`).join(', ')); startPlay(S); }
          return null;
        }
        case 'play': {
          if (S.phase !== 'play') return 'Pas maintenant';
          const err = checkCard(S, pid, a.i, a.jv); if (err) return err;
          if (mid(S) === 'SIMUL') {
            S.simul[pid] = { i: a.i, jv: a.jv };
            if (S.order.every(p => S.simul[p])) {
              const n = np(S);
              const picks = S.order.map(p => ({ p, c: S.hands[p][S.simul[p].i], jv: S.simul[p].jv }));
              picks.forEach(x => S.hands[x.p].splice(S.hands[x.p].indexOf(x.c), 1));
              S.trick = [];
              for (let k = 0; k < n; k++) { const p = S.order[(S.lead + k) % n]; const x = picks.find(y => y.p === p); S.trick.push({ pid: p, c: x.c, v: cardVal(S, x.c, x.jv) }); }
              resolveTrick(S, now);
            }
            return null;
          }
          if (player(S) !== pid) return "Ce n'est pas ton tour";
          const c = S.hands[pid].splice(a.i, 1)[0];
          S.trick.push({ pid, c, v: cardVal(S, c, a.jv) }); S.turnK++;
          if (S.turnK === np(S)) resolveTrick(S, now);
          return null;
        }
        case 'swapA': {
          if (S.phase !== 'swap' || !S.need || S.need.k !== 'swapA' || S.need.pid !== pid) return "Ce n'est pas à toi";
          if (a.to === pid || !S.order.includes(a.to) || !S.hands[a.to].length) return 'Choisis un joueur qui a des cartes';
          if (!Number.isInteger(a.i) || a.i < 0 || a.i >= S.hands[pid].length) return 'Choisis ta carte';
          S.need = { pid: a.to, k: 'swapB', from: pid, i: a.i }; return null;
        }
        case 'swapB': {
          if (S.phase !== 'swap' || !S.need || S.need.k !== 'swapB' || S.need.pid !== pid) return "Ce n'est pas à toi";
          if (!Number.isInteger(a.i) || a.i < 0 || a.i >= S.hands[pid].length) return 'Choisis ta carte';
          const f = S.need.from, ca = S.hands[f][S.need.i], cb = S.hands[pid][a.i];
          S.hands[f][S.need.i] = cb; S.hands[pid][a.i] = ca; sortHand(S.hands[f]); sortHand(S.hands[pid]);
          U.log(S, `🤝 ${nm(S, f)} et ${nm(S, pid)} échangent une carte.`);
          S.need = null; S.phase = 'play'; return null;
        }
        case 'next': if (S.phase !== 'roundEnd') return 'Pas maintenant'; newRound(S, now); return null;
      }
      return 'Action inconnue';
    },
    tick(S, now) {
      if (!S.flashDone && now >= S.flashUntil) { S.flashDone = true; return true; }
      if (S.phase === 'trickEnd' && now >= S.nextAt) { afterTrick(S); return true; }
      return false;
    },
    view(S, now) {
      now = now || Date.now();
      const m = mid(S), bidPh = S.phase === 'bid';
      const hideOwn = (bidPh && (m === 'BLIND' || m === 'FRONT' || ((m === 'FLASH' || m === 'ALLBLIND') && S.flashDone)))
        || (m === 'ALLBLIND' && S.flashDone && S.phase !== 'roundEnd' && S.phase !== 'gameEnd');
      const shown = ((m === 'FRONT' && bidPh) || (m === 'OPEN' && !bidPh)) ? S.hands : null;
      const ready = {};
      if (S.phase === 'pass') S.order.forEach(p => ready[p] = !!S.passSel[p]);
      if (S.phase === 'link') S.order.forEach(p => ready[p] = !!S.links[p]);
      if (S.phase === 'play' && m === 'SIMUL') S.order.forEach(p => ready[p] = !!S.simul[p]);
      return {
        order: S.order, names: S.names, pilis: S.pilis, round: S.round, dealer: S.dealer, mission: S.mission, nc: S.nc, hands: S.hands,
        bids: S.bids, won: S.won, phase: S.phase, bidder: bidPh ? bidder(S) : null, forb: bidPh ? forbidden(S) : [],
        player: S.phase === 'play' && m !== 'SIMUL' ? player(S) : null, trick: S.trick, lastWin: S.lastWin, need: S.need,
        hideOwn, shown, ready, links: S.phase === 'link' ? {} : S.links, flashLeft: S.flashDone ? 0 : Math.max(0, S.flashUntil - now),
        secret: m === 'SIMUL' ? Object.fromEntries(Object.entries(S.simul).map(([p, x]) => [p, x.i])) : null,
        lastPen: S.lastPen, extra: S.extra, log: S.log, win: S.win,
      };
    },
    render(v, me, ui) {
      const E = U.esc, N = p => E(v.names[p] || '?');
      const m = v.mission, M = m && MISSIONS[m.id];
      const inG = v.order.includes(me);
      const myHand = Array.isArray(v.hands[me]) ? v.hands[me] : [];
      const card = (c, cls = '', attrs = '', jv) => c === 'J'
        ? `<div class="card pc pj ${cls}" ${attrs}><span>🃏</span><i>${jv != null ? 'vaut ' + jv : 'Joker'}</i></div>`
        : `<div class="card pc ${c > 40 ? 'hot' : c > 20 ? 'warm' : ''}${m && m.id === 'CURSED' && m.nums.includes(c) ? ' cursed' : ''} ${cls}" ${attrs}><b>${c}</b></div>`;
      const back = (cls = '', attrs = '') => `<div class="card pback ${cls}" ${attrs}>🌶️</div>`;
      if (ui.sel == null) ui.sel = [];
      let h = `<div class="pim"><div class="infobar"><span>Manche <b>${v.round}</b></span><span><b>${v.nc}</b> cartes</span><span>Perdu à <b>${LIMIT}</b> 🌶️</span><span>${v.mission && v.mission.id === 'REVERSE' ? '<b>La plus petite gagne</b>' : 'La plus haute gagne'}</span></div>`;
      h += M ? `<div class="mission${M.ex ? ' ex' : ''}"><div class="mt">${M.ex ? '🌶️🌶️ Mission experte' : '🌶️ Mission'} : <b>${M.n}</b></div><div>${E(M.d(m))}</div></div>` : '';
      // joueurs
      h += '<div class="ptable">' + v.order.map(p => {
        const turn = v.bidder === p || v.player === p || (v.need && v.need.pid === p);
        const bid = v.bids[p];
        const sh = v.shown && v.shown[p] && p !== me ? `<div class="shown">${v.shown[p].map(c => card(c, 'mini')).join('')}</div>` : '';
        const rd = v.ready && v.ready[p] !== undefined ? `<span class="dot">${v.ready[p] ? '✓' : '…'}</span>` : '';
        return `<div class="pseat${p === me ? ' me' : ''}${turn ? ' turn' : ''}${v.lastWin === p && v.phase === 'trickEnd' ? ' won' : ''}">
          <div class="ps-h"><span class="nm">${N(p)}${v.order[v.dealer] === p ? ' 🎴' : ''}</span><span class="pil">${'🌶️'.repeat(Math.min(v.pilis[p], 7)) || '<em>0 🌶️</em>'}</span></div>
          <div class="ps-s">${bid != null ? `Pari <b>${bid}</b> · Plis <b>${v.won[p]}</b>` : '<span class="mute">pas encore parié</span>'}${v.links[p] ? ` · 🔗 ${N(v.links[p])}` : ''}${rd}</div>${sh}</div>`;
      }).join('') + '</div>';
      // pli en cours
      if (v.trick.length || v.phase === 'play' || v.phase === 'trickEnd') {
        h += `<div class="trick">${v.trick.length ? v.trick.map(t => `<div class="tc${v.phase === 'trickEnd' && t.pid === v.lastWin ? ' win' : ''}">${card(t.c, '', '', t.c === 'J' ? t.v : null)}<span>${N(t.pid)}</span></div>`).join('') : '<span class="mute">Le pli est vide</span>'}</div>`;
      }
      // barre d'action
      let bar = '';
      const ph = v.phase;
      if (ph === 'bid') {
        if (v.flashLeft > 0) bar = `<div class="prompt hot">👀 Mémorise ta main !</div><div class="cdwrap"><div class="cd" data-left="${v.flashLeft}" data-total="3000"></div></div>`;
        else if (v.bidder === me) {
          const sum = Object.values(v.bids).reduce((a, b) => a + b, 0);
          bar = `<div class="prompt">Combien de plis vas-tu faire ? <span class="mute">(déjà parié : ${sum} sur ${v.nc})</span></div><div class="btns">${Array.from({ length: v.nc + 1 }, (_, b) => `<button class="btn bidb" ${U.da({ k: 'bid', b })} ${v.forb.includes(b) ? 'disabled' : ''}>${b}</button>`).join('')}</div>`;
        } else bar = `<div class="prompt wait"><b>${N(v.bidder)}</b> parie…</div>`;
      } else if (ph === 'pass') {
        if (v.ready[me]) bar = '<div class="prompt wait">En attente des autres…</div>';
        else { const x = m.x; bar = `<div class="prompt">Choisis ${x} carte${x > 1 ? 's' : ''} à donner à ton voisin de ${DIRN(m.dir)}.</div><div class="btns"><button class="btn go" ${U.du({ pass: 1 })} ${ui.sel.length !== x ? 'disabled' : ''}>Donner (${ui.sel.length}/${x})</button></div>`; }
      } else if (ph === 'link') {
        bar = v.ready[me] ? '<div class="prompt wait">En attente des autres…</div>' : `<div class="prompt">Avec qui te lies-tu ? Tu prendras aussi ses piments.</div><div class="btns">${v.order.filter(p => p !== me).map(p => `<button class="btn" ${U.da({ k: 'link', to: p })}>${N(p)}</button>`).join('')}</div>`;
      } else if (ph === 'play') {
        const simul = m && m.id === 'SIMUL';
        const myTurn = inG && (simul ? !v.ready[me] : v.player === me);
        if (myTurn) {
          if (ui.joker != null && myHand[ui.joker] === 'J') bar = `<div class="prompt">🃏 Le Joker vaut combien ?</div><div class="btns"><button class="btn" ${U.du({ jv: 0 })}>0 (perdre)</button><button class="btn go" ${U.du({ jv: 56 })}>56 (gagner)</button><input id="jv" type="number" min="0" max="56" placeholder="0–56" class="jvin"><button class="btn" ${U.du({ jv: 'in' })}>OK</button><button class="btn ghost" ${U.du({ jcancel: 1 })}>Annuler</button></div>`;
          else bar = `<div class="prompt">${simul ? 'Choisis ta carte (tout le monde joue en même temps).' : 'À toi de jouer une carte.'}${v.hideOwn ? ' Tu joues à l\'aveugle !' : ''}</div>`;
        } else bar = simul ? '<div class="prompt wait">En attente des autres…</div>' : `<div class="prompt wait"><b>${N(v.player)}</b> joue…</div>`;
      } else if (ph === 'trickEnd') bar = `<div class="prompt">🏆 <b>${N(v.lastWin)}</b> remporte le pli</div>`;
      else if (ph === 'swap') {
        if (v.need.k === 'swapA' && v.need.pid === me) {
          bar = ui.swapTo ? `<div class="prompt">Clique la carte que tu donnes à ${N(ui.swapTo)}.</div>` : `<div class="prompt">🤝 Troc : avec qui échanges-tu une carte ?</div><div class="btns">${v.order.filter(p => p !== me && (typeof v.hands[p] === 'number' ? v.hands[p] : v.hands[p].length)).map(p => `<button class="btn" ${U.du({ swapTo: p })}>${N(p)}</button>`).join('')}</div>`;
        } else if (v.need.k === 'swapB' && v.need.pid === me) bar = '<div class="prompt hot">🤝 Troc : clique la carte que tu donnes en échange.</div>';
        else bar = `<div class="prompt wait"><b>${N(v.need.pid)}</b> fait un troc…</div>`;
      } else {
        const rows = [...v.order].sort((a, b) => v.pilis[a] - v.pilis[b]).map(p => { const d = v.lastPen ? v.lastPen[p] : 0; return `<tr${v.win && v.win.includes(p) ? ' class="win"' : ''}><td>${N(p)}</td><td>${v.bids[p]} / ${v.won[p]}</td><td>${d > 0 ? '+' + d : d}</td><td><b>${v.pilis[p]}</b> 🌶️</td></tr>`; }).join('');
        bar = `<div class="summary"><h3>${ph === 'gameEnd' ? `🏆 ${v.win.map(N).join(' & ')} gagne !` : `Fin de la manche ${v.round}`}</h3><table><tr><th>Joueur</th><th>Pari / Plis</th><th>Manche</th><th>Total</th></tr>${rows}</table>${ph === 'roundEnd' && inG ? `<button class="btn go big" ${U.da({ k: 'next' })}>Manche suivante</button>` : ''}</div>`;
      }
      h += `<div class="actionbar">${bar}</div>`;
      // ma main
      if (inG && myHand.length) {
        const simul = m && m.id === 'SIMUL';
        const canPlay = ph === 'play' && (simul ? !v.ready[me] : v.player === me) && ui.joker == null;
        const passing = ph === 'pass' && !v.ready[me];
        const swapping = ph === 'swap' && v.need && v.need.pid === me && (v.need.k === 'swapB' || ui.swapTo);
        const nums = myHand.filter(c => c !== 'J');
        const legal = c => !(m && m.id === 'EXTREME') || c === 'J' || c === Math.min(...nums) || c === Math.max(...nums);
        const myPick = v.secret && typeof v.secret[me] === 'number' ? v.secret[me] : null;
        h += `<div class="hand">${myHand.map((c, i) => {
          let cls = '', at = '';
          if (canPlay && legal(c)) { cls = 'pick'; at = U.du({ play: i }); }
          else if (canPlay) cls = 'dim';
          if (passing) { cls = 'pick' + (ui.sel.includes(i) ? ' sel' : ''); at = U.du({ tog: i }); }
          if (swapping) { cls = 'pick'; at = U.du({ swapCard: i }); }
          if (myPick === i) cls += ' sel';
          return v.hideOwn ? back(cls, at) : card(c, cls, at);
        }).join('')}</div>`;
      }
      h += `<div class="log">${v.log.slice().reverse().map(l => `<div>${E(l)}</div>`).join('')}</div></div>`;
      return h;
    },
    onUi(ui, p, v, me, sendG) {
      if (!ui.sel) ui.sel = [];
      const hand = Array.isArray(v.hands[me]) ? v.hands[me] : [];
      if (p.tog !== undefined) { const i = ui.sel.indexOf(p.tog); if (i >= 0) ui.sel.splice(i, 1); else if (ui.sel.length < v.mission.x) ui.sel.push(p.tog); return; }
      if (p.pass) { sendG({ k: 'pass', is: ui.sel }); ui.sel = []; return; }
      if (p.play !== undefined) {
        if (hand[p.play] === 'J' && !v.hideOwn) { ui.joker = p.play; return; }
        // à l'aveugle, le Joker vaut 56 par défaut
        sendG({ k: 'play', i: p.play, jv: hand[p.play] === 'J' ? 56 : undefined }); return;
      }
      if (p.jcancel) { ui.joker = null; return; }
      if (p.jv !== undefined) {
        let jv = p.jv;
        if (jv === 'in') { const el = document.getElementById('jv'); jv = parseInt(el && el.value, 10); if (!(jv >= 0 && jv <= 56)) return; }
        sendG({ k: 'play', i: ui.joker, jv }); ui.joker = null; return;
      }
      if (p.swapTo) { ui.swapTo = p.swapTo; return; }
      if (p.swapCard !== undefined) {
        if (v.need.k === 'swapA') { sendG({ k: 'swapA', to: ui.swapTo, i: p.swapCard }); ui.swapTo = null; }
        else sendG({ k: 'swapB', i: p.swapCard });
      }
    },
    _t: { MISSIONS, forbidden },
    rules: `
<p><b>But :</b> ramasser le moins de piments 🌶️. Dès que quelqu'un en a 7, la partie s'arrête et le plus petit total gagne.</p>
<p><b>Les cartes :</b> 1 à 55 + un <b>Joker</b> (tu choisis sa valeur de 0 à 56 en le jouant). Pas de couleurs : seule la valeur compte.</p>
<p><b>Chaque manche :</b> une carte Mission indique combien de cartes on reçoit et change une règle. En commençant par le donneur, chacun <b>parie</b> combien de plis il va remporter. Le total des paris ne peut pas être égal au nombre de cartes : le dernier à parier est bloqué sur un chiffre.</p>
<p><b>Les plis :</b> le donneur commence, chacun pose une carte, la plus haute gagne et le gagnant entame le pli suivant.</p>
<p><b>Fin de manche :</b> 1 piment par pli d'écart entre ton pari et ce que tu as fait. Pari exact = 0 piment.</p>
<p><b>Missions</b> (option du salon) : 18 effets, dont 9 « experts » 🌶️🌶️. Sans missions, on joue à 5 cartes.</p>`,
  };
})();

// ===== Poisson Menteur (Fish & Cheat) =====
(function () {
  // Faits insolites (question / vraie réponse)
  const QS = [
    ['Combien de cœurs a une pieuvre ?', '3'],
    ['De quelle forme sont les crottes de wombat ?', 'Cubiques'],
    ['Quel animal a des empreintes digitales presque impossibles à distinguer de celles des humains ?', 'Le koala'],
    ['Pourquoi les loutres de mer se tiennent-elles par la patte en dormant ?', 'Pour ne pas dériver chacune de son côté'],
    ['Combien d\'yeux a une abeille ?', '5'],
    ['Quel aliment peut se conserver pratiquement indéfiniment sans se gâter ?', 'Le miel'],
    ['Pourquoi les flamants roses sont-ils roses ?', 'À cause des pigments de ce qu\'ils mangent (petites crevettes, algues)'],
    ['De combien la tour Eiffel peut-elle grandir en été ?', 'D\'environ 15 cm, à cause de la dilatation du métal'],
    ['Que veut dire « Lego » en danois ?', '« Joue bien »'],
    ['Quel est l\'animal national de l\'Écosse ?', 'La licorne'],
    ['De quelle couleur étaient les carottes avant le XVIIe siècle ?', 'Violettes (ou jaunes)'],
    ['Quel mammifère pond des œufs et a un bec de canard ?', 'L\'ornithorynque'],
    ['D\'où vient le mot « salaire » ?', 'Du sel : les soldats romains recevaient une ration de sel'],
    ['Sur quelle planète un jour dure-t-il plus longtemps qu\'une année ?', 'Vénus'],
    ['Combien de temps met la lumière du Soleil pour arriver sur Terre ?', 'Environ 8 minutes'],
    ['Que fait un paresseux environ une fois par semaine ?', 'Il descend de son arbre pour faire ses besoins'],
    ['Quel fruit est légèrement radioactif ?', 'La banane (à cause du potassium)'],
    ['Qui a vécu plus près dans le temps du premier pas sur la Lune que de la construction de la grande pyramide ?', 'Cléopâtre'],
    ['Quelle célèbre université est plus ancienne que l\'Empire aztèque ?', 'Oxford'],
    ['Où se trouve le cœur d\'une crevette ?', 'Dans sa tête'],
    ['Quel mammifère terrestre adulte est incapable de sauter ?', 'L\'éléphant'],
    ['Quel goût les chats sont-ils incapables de percevoir ?', 'Le sucré'],
    ['Combien d\'os a un requin ?', 'Aucun : son squelette est en cartilage'],
    ['Comment la grenouille des bois survit-elle à l\'hiver au Canada ?', 'Elle gèle presque entièrement puis dégèle au printemps'],
    ['Quel minuscule animal a survécu à une exposition directe au vide spatial ?', 'Le tardigrade'],
    ['Que sécrète l\'hippopotame qui lui sert de crème solaire ?', 'Un liquide rougeâtre, surnommé « sueur de sang »'],
    ['Quel pays possède le plus de lacs au monde ?', 'Le Canada'],
    ['Comment s\'appelle l\'embout en plastique au bout d\'un lacet ?', 'Un ferret (ou aiguillette)'],
    ['Comment appelle-t-on la peur des mots trop longs ?', 'L\'hippopotomonstrosesquippedaliophobie'],
    ['Que se passe-t-il pour la taille des astronautes dans l\'espace ?', 'Ils grandissent de quelques centimètres (la colonne s\'étire)'],
    ['Quel oiseau a des yeux plus gros que son cerveau ?', 'L\'autruche'],
    ['De quelle couleur est la peau d\'un ours polaire ?', 'Noire'],
    ['Combien d\'heures par jour un koala dort-il environ ?', 'Environ 20 heures'],
    ['Quelle longueur peut atteindre la langue d\'une girafe ?', 'Environ 50 cm'],
    ['Combien de dents peut avoir un escargot ?', 'Des milliers, rangées sur une sorte de langue râpeuse'],
    ['Combien de langues parle-t-on en Papouasie-Nouvelle-Guinée ?', 'Plus de 800'],
    ['Quel pays a le plus de fuseaux horaires, territoires d\'outre-mer compris ?', 'La France (12)'],
    ['Avec quel pays la France partage-t-elle sa plus longue frontière terrestre ?', 'Le Brésil (par la Guyane)'],
    ['Quel est le seul pays dont le drapeau n\'est pas rectangulaire ?', 'Le Népal'],
    ['Quel organe humain peut repousser en partie après une ablation ?', 'Le foie'],
    ['Quel ingrédient contenait la recette originale du Coca-Cola ?', 'De l\'extrait de feuille de coca (donc de la cocaïne)'],
    ['Comment était vendu le ketchup aux États-Unis dans les années 1830 ?', 'Comme un médicament'],
    ['Quelle armée a perdu une « guerre » contre des émeus en 1932 ?', 'L\'armée australienne'],
    ['Qui a été le « maire » honoraire de la ville de Talkeetna, en Alaska, pendant environ 20 ans ?', 'Un chat nommé Stubbs'],
    ['Quel animal a été fait chevalier par la garde royale norvégienne ?', 'Un manchot, Sir Nils Olav'],
    ['Quel insecte peut survivre environ une semaine sans tête ?', 'La blatte (cafard)'],
    ['Combien pèse un nuage cumulus moyen ?', 'Environ 500 tonnes'],
    ['Qu\'y a-t-il de plus sur Terre que d\'étoiles dans la Voie lactée ?', 'Des arbres'],
    ['Combien de temps dure une journée sur Mars ?', 'Environ 24 h 37 min'],
    ['Quel animal d\'élevage est l\'un des plus proches parents vivants du T. rex ?', 'Le poulet'],
    ['De quelle couleur est la « boîte noire » d\'un avion ?', 'Orange'],
    ['Que les astronautes d\'Apollo ont-ils laissé en grande quantité sur la Lune ?', 'Des sacs d\'excréments'],
    ['Quel aliment évite-t-on à bord des stations spatiales à cause des miettes ?', 'Le pain (remplacé par des tortillas)'],
    ['Quel sport a été pratiqué sur la Lune en 1971 ?', 'Le golf'],
    ['Qu\'est-ce qu\'Albert Einstein a refusé en 1952 ?', 'La présidence d\'Israël'],
    ['Combien de temps a duré le plus long hoquet connu ?', 'Environ 68 ans'],
    ['Combien de temps a duré la guerre la plus courte de l\'histoire (Zanzibar, 1896) ?', 'Environ 38 minutes'],
    ['De quelle couleur est le sang des homards ?', 'Bleu'],
    ['Comment le cheval arrive-t-il à dormir debout ?', 'Il verrouille les articulations de ses pattes'],
    ['Combien de compartiments a l\'estomac d\'une vache ?', '4'],
    ['Lequel est une vraie baie pour les botanistes : la fraise, la framboise ou la banane ?', 'La banane'],
    ['Comment s\'appelle l\'espace entre les deux sourcils ?', 'La glabelle'],
    ['Quel animal peut tourner la tête de près de 270 degrés ?', 'Le hibou (la chouette)'],
    ['Quelle partie de leur corps les étoiles de mer peuvent-elles faire sortir pour digérer ?', 'Leur estomac'],
    ['À poids égal, le fil d\'araignée est plus résistant que quel métal ?', 'L\'acier'],
  ];

  const nm = (S, p) => S.names[p] || '?';
  const others = S => S.order.filter((p, i) => i !== S.gi);
  const guesser = S => S.order[S.gi];

  function newTurn(S) {
    if (!S.qdeck.length) S.qdeck = U.shuffle(QS.map((_, i) => i));
    S.qi = S.qdeck.pop();
    const ot = others(S);
    const blue = ot[Math.floor(Math.random() * ot.length)];
    S.roles = {}; ot.forEach(p => S.roles[p] = p === blue ? 'blue' : 'red');
    S.ans = {}; S.flipped = []; S.gain = null; S.phase = 'write'; S.busted = false;
    U.log(S, `Tour ${S.turnN + 1}/${S.total} : ${nm(S, guesser(S))} devine.`);
  }
  function endTurn(S, busted) {
    const ot = others(S);
    const reds = ot.filter(p => S.roles[p] === 'red');
    const redsFlipped = reds.filter(p => S.flipped.includes(p)).length;
    const unflipped = reds.length - redsFlipped;
    const g = {}; ot.forEach(p => g[p] = 0);
    g[guesser(S)] = busted ? 0 : redsFlipped + (redsFlipped === reds.length ? 1 : 0);
    reds.forEach(p => { if (!S.flipped.includes(p)) g[p] = 1; });
    const blue = ot.find(p => S.roles[p] === 'blue');
    g[blue] = unflipped;
    for (const p in g) S.scores[p] += g[p];
    S.gain = g; S.busted = busted; S.phase = 'reveal';
  }

  GAMES.fish = {
    id: 'fish', name: 'Poisson Menteur', emoji: '🐟', tag: 'Une question insolite, une seule vraie réponse. Démasque les menteurs !',
    min: 3, max: 10,
    opts: [{ k: 'tours', label: 'Tours', ch: [['1', '1 fois chacun'], ['2', '2 fois chacun']], def: '1' }],
    init(players, opts) {
      const S = { order: players.map(p => p.pid), names: {}, scores: {}, gi: Math.floor(Math.random() * players.length), turnN: 0, total: players.length * (+((opts && opts.tours) || 1)), qdeck: [], log: [], win: null };
      players.forEach(p => { S.names[p.pid] = p.n; S.scores[p.pid] = 0; });
      newTurn(S); return S;
    },
    act(S, pid, a) {
      const g = guesser(S);
      switch (a.k) {
        case 'answer': {
          if (S.phase !== 'write' || pid === g || !S.roles[pid]) return 'Pas maintenant';
          const t = String(a.t || '').replace(/\s+/g, ' ').trim().slice(0, 90);
          if (!t) return 'Écris une réponse';
          S.ans[pid] = t;
          if (others(S).every(p => S.ans[p])) { S.phase = 'guess'; S.shuf = U.shuffle(others(S).slice()); U.log(S, 'Toutes les réponses sont là !'); }
          return null;
        }
        case 'flip': {
          if (S.phase !== 'guess' || pid !== g) return "C'est au devineur de jouer";
          if (!S.roles[a.to] || S.flipped.includes(a.to)) return 'Joueur invalide';
          S.flipped.push(a.to);
          if (S.roles[a.to] === 'blue') {
            const redsLeft = others(S).some(p => S.roles[p] === 'red' && !S.flipped.includes(p));
            U.log(S, `🔵 ${nm(S, a.to)} était le poisson bleu !${redsLeft ? ' Le devineur perd ses points du tour.' : ''}`);
            endTurn(S, redsLeft); return null;
          }
          U.log(S, `🔴 ${nm(S, a.to)} mentait !`);
          if (others(S).filter(p => S.roles[p] === 'red').every(p => S.flipped.includes(p))) { U.log(S, '🎯 Tous les menteurs démasqués : +1 bonus !'); endTurn(S, false); }
          return null;
        }
        case 'stop':
          if (S.phase !== 'guess' || pid !== g) return "C'est au devineur de jouer";
          U.log(S, `${nm(S, g)} s'arrête et encaisse.`); endTurn(S, false); return null;
        case 'next':
          if (S.phase !== 'reveal') return 'Pas maintenant';
          S.turnN++;
          if (S.turnN >= S.total) {
            const max = Math.max(...S.order.map(p => S.scores[p]));
            S.phase = 'gameEnd'; S.win = S.order.filter(p => S.scores[p] === max); return null;
          }
          S.gi = (S.gi + 1) % S.order.length; newTurn(S); return null;
      }
      return 'Action inconnue';
    },
    view(S) {
      const g = guesser(S), pub = S.phase === 'reveal' || S.phase === 'gameEnd';
      const priv = {};
      if (!pub) others(S).forEach(p => priv[p] = { a: QS[S.qi][1], role: S.roles[p] });
      const ready = {}; others(S).forEach(p => ready[p] = !!S.ans[p]);
      return {
        order: S.order, names: S.names, scores: S.scores, guesser: g, turnN: S.turnN, total: S.total, phase: S.phase,
        q: QS[S.qi][0], answer: pub ? QS[S.qi][1] : null, roles: pub ? S.roles : null, priv,
        ans: S.phase === 'write' ? null : S.shuf.map(p => ({ p, t: S.ans[p] })), ready, flipped: S.flipped,
        flipRoles: Object.fromEntries(S.flipped.map(p => [p, S.roles[p]])), gain: S.gain, busted: S.busted, log: S.log, win: S.win,
      };
    },
    render(v, me, ui) {
      const E = U.esc, N = p => E(v.names[p] || '?');
      const isG = v.guesser === me, inG = v.order.includes(me);
      const pv = v.priv && v.priv[me];
      let h = `<div class="fishg"><div class="infobar"><span>Tour <b>${v.turnN + 1}</b>/${v.total}</span><span>Devineur : <b>${N(v.guesser)}</b></span></div>`;
      h += '<div class="players">' + [...v.order].sort((a, b) => v.scores[b] - v.scores[a]).map(p => `<div class="pchip${p === me ? ' me' : ''}${p === v.guesser ? ' turn' : ''}"><span class="nm">${p === v.guesser ? '🎣 ' : ''}${N(p)}</span><span>${v.scores[p]} pt${v.scores[p] > 1 ? 's' : ''}</span>${v.phase === 'write' && p !== v.guesser ? `<span class="dot">${v.ready[p] ? '✓' : '…'}</span>` : ''}</div>`).join('') + '</div>';
      h += `<div class="qcard"><div class="qlab">Question</div><div class="qtxt">${E(v.q)}</div>${pv ? `<div class="qans">Vraie réponse : <b>${E(pv.a)}</b></div>` : ''}${v.answer ? `<div class="qans">Vraie réponse : <b>${E(v.answer)}</b></div>` : ''}</div>`;
      if (pv && v.phase !== 'reveal') h += `<div class="myfish ${pv.role}">${pv.role === 'blue' ? '🔵 Tu es le <b>poisson bleu</b> : donne la VRAIE réponse (avec tes mots) et fais croire que tu mens !' : '🔴 Tu es un <b>poisson rouge</b> : invente une fausse réponse crédible.'}</div>`;
      let bar = '';
      if (v.phase === 'write') {
        if (isG) bar = '<div class="prompt wait">Les autres préparent leurs réponses… Lis la question à voix haute si vous êtes en appel !</div>';
        else if (pv && !v.ready[me]) bar = `<div class="prompt">Ta réponse :</div><div class="ansrow"><input id="fans" maxlength="90" autocomplete="off" placeholder="${pv.role === 'blue' ? 'La vraie réponse, à ta façon' : 'Ton mensonge le plus crédible'}" data-enter="fsend"><button id="fsend" class="btn go" ${U.du({ send: 1 })}>Envoyer</button></div>`;
        else bar = '<div class="prompt wait">Réponse envoyée ✓ En attente des autres…</div>';
      }
      if (v.ans) {
        h += '<div class="answers">' + v.ans.map(x => {
          const f = v.flipRoles[x.p] || (v.roles && v.roles[x.p]);
          const canFlip = isG && v.phase === 'guess' && !v.flipped.includes(x.p);
          return `<div class="ans${f ? ' ' + f : ''}${canFlip ? ' pick' : ''}${v.flipped.includes(x.p) ? ' flipped' : ''}" ${canFlip ? U.da({ k: 'flip', to: x.p }) : ''}>
            <div class="aw">${N(x.p)}${f ? (f === 'blue' ? ' 🔵' : ' 🔴') : ''}${v.gain && v.gain[x.p] ? ` <span class="plus">+${v.gain[x.p]}</span>` : ''}</div><div class="at">« ${E(x.t)} »</div>${canFlip ? '<div class="fl">Démasquer</div>' : ''}</div>`;
        }).join('') + '</div>';
      }
      if (v.phase === 'guess') {
        const nRed = v.flipped.filter(p => v.flipRoles[p] === 'red').length;
        bar = isG ? `<div class="prompt">Touche un joueur que tu crois menteur. ${nRed ? `Tu as déjà <b>${nRed}</b> point${nRed > 1 ? 's' : ''}.` : ''}</div><div class="btns"><button class="btn stop" ${U.da({ k: 'stop' })}>Je m'arrête (${nRed} pt${nRed > 1 ? 's' : ''})</button></div>`
          : `<div class="prompt wait"><b>${N(v.guesser)}</b> cherche les menteurs…</div>`;
      }
      if (v.phase === 'reveal') bar = `<div class="summary"><h3>${v.busted ? `🔵 Raté ! ${N(v.guesser)} a retourné le poisson bleu` : `${N(v.guesser)} marque ${v.gain[v.guesser]} point${v.gain[v.guesser] > 1 ? 's' : ''}`}</h3>${inG ? `<button class="btn go big" ${U.da({ k: 'next' })}>${v.turnN + 1 >= v.total ? 'Voir le résultat' : 'Tour suivant'}</button>` : ''}</div>`;
      if (v.phase === 'gameEnd') bar = `<div class="summary"><h3>🏆 ${v.win.map(N).join(' & ')} gagne !</h3></div>`;
      h += `<div class="actionbar">${bar}</div>`;
      h += `<div class="log">${v.log.slice().reverse().map(l => `<div>${E(l)}</div>`).join('')}</div></div>`;
      return h;
    },
    onUi(ui, p, v, me, sendG) {
      if (p.send) { const el = document.getElementById('fans'); const t = el && el.value.trim(); if (!t) return; sendG({ k: 'answer', t }); el.value = ''; }
    },
    _t: { QS },
    rules: `
<p><b>But :</b> marquer le plus de points en démasquant les menteurs… ou en mentant bien.</p>
<p>À chaque tour, un joueur est le <b>devineur</b> 🎣. Les autres voient la question <b>et sa vraie réponse</b>, et reçoivent un poisson secret : un seul <b>poisson bleu</b> 🔵, tous les autres <b>rouges</b> 🔴.</p>
<p>Les poissons rouges inventent une <b>fausse réponse crédible</b>. Le poisson bleu donne <b>la vraie</b> (avec ses mots).</p>
<p>Le devineur démasque les joueurs un par un : chaque poisson rouge trouvé = <b>+1</b>. Il peut s'arrêter quand il veut. S'il trouve tous les rouges : <b>+1 bonus</b>. S'il tombe sur le bleu avant la fin : <b>0 point</b> pour son tour.</p>
<p>Chaque poisson rouge pas démasqué gagne <b>+1</b>. Le poisson bleu gagne <b>+1 par rouge</b> pas démasqué.</p>
<p>Idéal avec un appel vocal : chacun peut défendre sa réponse à l'oral !</p>`,
  };
})();

// ===== Mots Secrets (Codenames) : classique & Duo =====
(function () {
  const WORDS = ('AFRIQUE AIGLE AIGUILLE AILE AIR ALPES AMOUR ANCRE ANGE ANNEAU ARAIGNÉE ARBRE ARC ARGENT ASTRONAUTE AVION AVOCAT BAGUE BALEINE BALLE BALLON BANANE BANQUE BARBE BARRE BATEAU BATTERIE BÉBÉ BERCEAU BIBERON BIÈRE BILLET BLÉ BOIS BOMBE BOTTE BOUCHE BOUCHON BOUGIE BOULE BOUTEILLE BOUTON BRAS BRIQUE BROSSE BUREAU CABINE CADRE CAFÉ CAMION CANARD CANNE CANON CAPITAINE CARTE CASINO CASQUE CELLULE CENTAURE CERCLE CHAÎNE CHAMBRE CHAMP CHAMPAGNE CHAPEAU CHARGE CHÂTEAU CHAT CHEF CHEMISE CHÈVRE CHEVAL CHIEN CHINE CHOCOLAT CIEL CINÉMA CIRQUE CLÉ CLOCHE CLOU CLUB CODE COEUR COL COLLE COMÈTE CONCERT COQ CORDE CORNE COSTUME COUPE COURANT COURONNE COUTEAU CRABE CRAYON CRÈME CRISTAL CROIX CUISINE DAME DÉ DENT DÉSERT DIAMANT DINOSAURE DOCTEUR DRAGON DRAPEAU ÉCHELLE ÉCOLE ÉCRAN ÉGLISE ÉLÉPHANT ÉPÉE ÉPICE ÉTOILE FANTÔME FER FERME FEU FEUILLE FIL FILET FLÈCHE FLEUR FORÊT FORT FOUR FRANCE FROMAGE FUSÉE GANT GARDE GÂTEAU GÉANT GLACE GOLF GRÂCE GUERRE GUITARE HÉLICE HERBE HIBOU HÔPITAL HÔTEL HUILE ÎLE INDIEN JARDIN JEU JOUR JUMELLES JUPITER LAIT LAMPE LANCE LAPIN LASER LETTRE LICORNE LIEN LIGNE LION LIT LIVRE LOUP LUNE LUNETTES MACHINE MAGIE MAIN MAISON MARCHE MARIN MARQUE MASQUE MÉDECIN MER MÈTRE MIEL MINE MINEUR MIROIR MODE MOINE MONTAGNE MONTRE MORT MOTEUR MOUCHE MOULE MUSIQUE NEIGE NEZ NID NINJA NOTE NUIT OEIL OEUF OISEAU OMBRE OPÉRA OR ORANGE OREILLE ORGUE OURS PAGE PAILLE PALAIS PALME PANDA PAPIER PARACHUTE PARC PARIS PASSE PÂTE PATRON PÊCHE PEINTRE PERLE PIANO PIED PIERRE PILE PILOTE PINCE PIRATE PISTE PLAGE PLANCHE PLANTE PLAT PLUME POÊLE POINT POISON POISSON POLICE POMME PONT PORTE POSTE POUCE POUDRE POULE PRINCESSE PRISON PYRAMIDE QUARTIER RACINE RADIO RAYON REINE REQUIN RÊVE RIZ ROBE ROBOT ROCHE ROI ROME ROSE ROUE RUBAN SABLE SAC SAPIN SATELLITE SAUT SCIE SÉRIE SERPENT SIRÈNE SKI SOLDAT SOLEIL SOUPE SOURIS SPHINX STADE STATION STYLO SUCRE TABLE TACHE TAMBOUR TÉLÉPHONE TEMPLE TENNIS TERRE TÊTE THÉ TIGRE TIMBRE TOMATE TORTUE TOUR TRAIN TRÉSOR TROMPE TUBE TUNNEL VAGUE VAMPIRE VASE VENT VERRE VIN VIRUS VOITURE VOL VOLCAN ZÈBRE POUTINE ÉRABLE HOCKEY CASTOR CANOT CABANE').split(' ');
  const nm = (S, p) => S.names[p] || '?';
  const pick25 = () => U.shuffle(WORDS.slice()).slice(0, 25);
  const TN = { r: 'Rouges', b: 'Bleus' };
  const other = t => t === 'r' ? 'b' : 'r';
  const card = (w, cls, attrs) => `<div class="cw ${cls}${w.length > 8 ? ' long' : ''}" ${attrs || ''}><span>${U.esc(w)}</span></div>`;
  const clueForm = () => `<div class="ansrow"><input id="cw" maxlength="30" autocomplete="off" placeholder="Indice (un mot)" data-enter="csend"><select id="cn" class="cnum">${Array.from({ length: 10 }, (_, i) => `<option value="${i}"${i === 1 ? ' selected' : ''}>${i}</option>`).join('')}</select><button id="csend" class="btn go" ${U.du({ clue: 1 })}>Donner</button></div>`;
  function sendClue(sendG) {
    const w = document.getElementById('cw'), n = document.getElementById('cn');
    const t = w && w.value.trim(); if (!t) return;
    sendG({ k: 'clue', w: t, n: +n.value }); w.value = '';
  }

  // ---------- classique ----------
  function teamOf(S, p) { return S.team[p]; }
  function deal(S) {
    S.words = pick25(); S.start = Math.random() < .5 ? 'r' : 'b';
    S.key = U.shuffle([...Array(9).fill(S.start), ...Array(8).fill(other(S.start)), ...Array(7).fill('n'), 'x']);
    S.rev = Array(25).fill(false); S.turn = S.start; S.phase = 'clue'; S.clue = null; S.left = 0;
    U.log(S, `Les ${TN[S.start]} commencent (9 agents à trouver contre 8).`);
  }
  function remaining(S, t) { return S.key.filter((k, i) => k === t && !S.rev[i]).length; }
  function switchTurn(S) { S.turn = other(S.turn); S.phase = 'clue'; S.clue = null; S.left = 0; }

  GAMES.codes = {
    id: 'codes', name: 'Mots Secrets', emoji: '🕵️', tag: 'Deux équipes, deux maîtres-espions, un mot d\'indice pour tout relier.',
    min: 4, max: 16,
    init(players) {
      const S = { order: players.map(p => p.pid), names: {}, team: {}, spy: { r: null, b: null }, phase: 'teams', log: [], win: null };
      players.forEach((p, i) => { S.names[p.pid] = p.n; S.team[p.pid] = i % 2 ? 'b' : 'r'; });
      U.log(S, 'Choisissez vos équipes et vos maîtres-espions.');
      return S;
    },
    act(S, pid, a) {
      if (!S.order.includes(pid)) return 'Tu ne joues pas';
      switch (a.k) {
        case 'join': {
          if (S.phase !== 'teams') return 'La partie a commencé';
          if (a.team !== 'r' && a.team !== 'b') return 'Équipe invalide';
          for (const t of ['r', 'b']) if (S.spy[t] === pid) S.spy[t] = null;
          S.team[pid] = a.team;
          if (a.spy) { if (S.spy[a.team]) return 'Il y a déjà un maître-espion dans cette équipe'; S.spy[a.team] = pid; }
          return null;
        }
        case 'go': {
          if (S.phase !== 'teams') return 'Déjà lancé';
          for (const t of ['r', 'b']) {
            if (!S.spy[t]) return `Il manque un maître-espion chez les ${TN[t]}`;
            if (!S.order.some(p => S.team[p] === t && p !== S.spy[t])) return `Il faut au moins un agent chez les ${TN[t]}`;
          }
          deal(S); return null;
        }
        case 'clue': {
          if (S.phase !== 'clue' || S.spy[S.turn] !== pid) return "Ce n'est pas à toi de donner l'indice";
          const w = String(a.w || '').trim().slice(0, 30); if (!w) return 'Écris un indice';
          const n = a.n; if (!Number.isInteger(n) || n < 0 || n > 9) return 'Nombre invalide';
          S.clue = { w, n }; S.left = n === 0 ? 99 : n + 1; S.phase = 'guess';
          U.log(S, `${nm(S, pid)} (${TN[S.turn]}) : « ${w} » ${n}`); return null;
        }
        case 'guess': {
          if (S.phase !== 'guess' || teamOf(S, pid) !== S.turn || S.spy[S.turn] === pid) return "Ce n'est pas ton tour de deviner";
          const i = a.i; if (!Number.isInteger(i) || i < 0 || i > 24 || S.rev[i]) return 'Mot invalide';
          S.rev[i] = true; const k = S.key[i];
          const w = S.words[i];
          if (k === 'x') { U.log(S, `💀 « ${w} » était l'ASSASSIN ! Les ${TN[other(S.turn)]} gagnent.`); S.phase = 'gameEnd'; S.win = other(S.turn); return null; }
          if (k === S.turn) {
            U.log(S, `✅ « ${w} » : bien joué !`);
            if (!remaining(S, S.turn)) { S.phase = 'gameEnd'; S.win = S.turn; U.log(S, `🏆 Les ${TN[S.turn]} ont trouvé tous leurs agents !`); return null; }
            S.left--; if (S.left <= 0) switchTurn(S); return null;
          }
          if (k === 'n') U.log(S, `😐 « ${w} » : simple passant.`);
          else {
            U.log(S, `❌ « ${w} » était aux ${TN[k]} !`);
            if (!remaining(S, k)) { S.phase = 'gameEnd'; S.win = k; U.log(S, `🏆 Les ${TN[k]} ont tous leurs agents !`); return null; }
          }
          switchTurn(S); return null;
        }
        case 'pass':
          if (S.phase !== 'guess' || teamOf(S, pid) !== S.turn || S.spy[S.turn] === pid) return 'Pas maintenant';
          U.log(S, `${nm(S, pid)} passe.`); switchTurn(S); return null;
      }
      return 'Action inconnue';
    },
    view(S) {
      const v = { order: S.order, names: S.names, team: S.team, spy: S.spy, phase: S.phase, log: S.log, win: S.win };
      if (S.phase === 'teams') return v;
      Object.assign(v, { words: S.words, rk: S.key.map((k, i) => S.rev[i] || S.phase === 'gameEnd' ? k : null), rev: S.rev, turn: S.turn, clue: S.clue, left: S.left, start: S.start, rem: { r: remaining(S, 'r'), b: remaining(S, 'b') } });
      v.priv = {}; if (S.phase !== 'gameEnd') for (const t of ['r', 'b']) v.priv[S.spy[t]] = { key: S.key };
      return v;
    },
    render(v, me, ui) {
      const E = U.esc, N = p => E(v.names[p] || '?');
      const myT = v.team[me], amSpy = v.spy.r === me || v.spy.b === me;
      let h = '<div class="codes">';
      if (v.phase === 'teams') {
        const col = t => `<div class="teamcol t${t}"><h3>${TN[t]}</h3>
          <div class="tmb">🕶️ Maître-espion : ${v.spy[t] ? `<b>${N(v.spy[t])}</b>` : '<em>personne</em>'}</div>
          <div class="tmb">Agents : ${v.order.filter(p => v.team[p] === t && v.spy[t] !== p).map(N).join(', ') || '<em>personne</em>'}</div>
          <div class="btns"><button class="btn sm" ${U.da({ k: 'join', team: t })}>Rejoindre</button><button class="btn sm ghost" ${U.da({ k: 'join', team: t, spy: true })}>Être l'espion</button></div></div>`;
        h += `<div class="teams">${col('r')}${col('b')}</div><div class="actionbar"><div class="prompt">Chaque équipe : 1 maître-espion (voit la grille secrète) + au moins 1 agent.</div><button class="btn go big" ${U.da({ k: 'go' })}>C'est parti !</button></div>`;
        return h + `<div class="log">${v.log.slice().reverse().map(l => `<div>${E(l)}</div>`).join('')}</div></div>`;
      }
      const key = v.priv && v.priv[me] ? v.priv[me].key : null;
      const canGuess = v.phase === 'guess' && myT === v.turn && !amSpy;
      h += `<div class="cscore"><span class="sr">🔴 ${v.rem.r} restants</span><span class="turnlab t${v.turn}">${v.phase === 'gameEnd' ? `🏆 Les ${TN[v.win]} gagnent !` : `Tour des ${TN[v.turn]}`}</span><span class="sb">🔵 ${v.rem.b} restants</span></div>`;
      h += `<div class="cteams"><span class="tr">🔴 ${v.order.filter(p => v.team[p] === 'r').map(p => (v.spy.r === p ? '🕶️' : '') + N(p)).join(', ')}</span><span class="tb">🔵 ${v.order.filter(p => v.team[p] === 'b').map(p => (v.spy.b === p ? '🕶️' : '') + N(p)).join(', ')}</span></div>`;
      if (v.clue) h += `<div class="clue t${v.turn}">Indice : <b>${E(v.clue.w)}</b> <span class="cn">${v.clue.n}</span>${v.phase === 'guess' && v.left < 50 ? ` <em>(encore ${v.left} essai${v.left > 1 ? 's' : ''})</em>` : ''}</div>`;
      h += '<div class="grid25">' + v.words.map((w, i) => {
        const r = v.rk[i]; let cls = r ? 'rv k' + r : (key ? 'kk k' + key[i] : '');
        if (r && v.phase === 'gameEnd' && !v.rev[i]) cls = 'kk k' + r;
        if (canGuess && !v.rev[i]) cls += ' pick' + (ui.sel === i ? ' sel' : '');
        return card(w, cls, canGuess && !v.rev[i] ? U.du({ sel: i }) : '');
      }).join('') + '</div>';
      let bar = '';
      if (v.phase === 'clue') bar = v.spy[v.turn] === me ? `<div class="prompt">Donne un indice d'un mot + le nombre de mots qu'il relie.</div>${clueForm()}` : `<div class="prompt wait"><b>${N(v.spy[v.turn])}</b> réfléchit à un indice…</div>`;
      else if (v.phase === 'guess') bar = canGuess ? `<div class="prompt">${ui.sel != null ? `Valider <b>${E(v.words[ui.sel])}</b> ?` : 'Touche un mot, puis valide.'}</div><div class="btns">${ui.sel != null ? `<button class="btn go" ${U.du({ ok: 1 })}>Valider</button>` : ''}<button class="btn ghost" ${U.da({ k: 'pass' })}>Finir le tour</button></div>` : `<div class="prompt wait">Les ${TN[v.turn]} devinent…</div>`;
      h += `<div class="actionbar">${bar}</div>`;
      h += `<div class="log">${v.log.slice().reverse().map(l => `<div>${E(l)}</div>`).join('')}</div></div>`;
      return h;
    },
    onUi(ui, p, v, me, sendG) {
      if (p.sel !== undefined) { ui.sel = ui.sel === p.sel ? null : p.sel; return; }
      if (p.ok && ui.sel != null) { sendG({ k: 'guess', i: ui.sel }); ui.sel = null; return; }
      if (p.clue) sendClue(sendG);
    },
    _t: { WORDS },
    rules: `
<p><b>But :</b> trouver tous les mots de ton équipe avant l'autre.</p>
<p>25 mots. Chaque équipe a un <b>maître-espion</b> 🕶️ qui voit la grille secrète : les mots rouges, bleus, les passants (neutres) et <b>l'assassin</b> 💀.</p>
<p>À son tour, le maître-espion donne <b>un seul mot + un nombre</b> (ex. « Océan 3 »). Ses agents touchent les mots qu'ils pensent liés. Ils ont droit au nombre + 1 essai. 0 = essais illimités.</p>
<p>Bon mot : on continue. Passant ou mot adverse : fin du tour. <b>Assassin : défaite immédiate.</b></p>
<p>L'équipe qui commence a 9 mots à trouver, l'autre 8.</p>`,
  };

  // ---------- Duo ----------
  function duoKeys() {
    const cats = U.shuffle([...Array(3).fill('gg'), ...Array(5).fill('gn'), ...Array(5).fill('ng'), 'gx', 'xg', 'xx', 'xn', 'nx', ...Array(7).fill('nn')]);
    return [cats.map(c => c[0]), cats.map(c => c[1])];
  }
  const greenCount = S => S.keys[0].filter((k, i) => k === 'g' || S.keys[1][i] === 'g').length;
  const foundN = S => S.found.filter(Boolean).length;
  const sideOf = (S, p) => S.order.indexOf(p);
  function leftOnSide(S, s) { return S.keys[s].filter((k, i) => k === 'g' && !S.found[i]).length; }
  function nextGiver(S) {
    const cand = 1 - S.giver;
    S.giver = leftOnSide(S, cand) ? cand : (leftOnSide(S, S.giver) ? S.giver : cand);
  }
  function endDuoTurn(S) {
    S.tokens--; S.guessed = 0; S.clue = null;
    if (S.tokens <= 0) { S.phase = 'sudden'; U.log(S, '⏳ Plus de tours ! Mort subite : chacun peut toucher un mot vert de son partenaire, sans indice. Une erreur = défaite.'); return; }
    nextGiver(S); S.phase = 'clue';
  }

  GAMES.duo = {
    id: 'duo', name: 'Mots Secrets Duo', emoji: '🤝', tag: 'À deux, en coopération : trouvez les 15 agents en 9 tours.',
    min: 2, max: 2,
    init(players) {
      const S = { order: players.map(p => p.pid), names: {}, words: pick25(), keys: duoKeys(), found: Array(25).fill(false), neu: [Array(25).fill(false), Array(25).fill(false)], tokens: 9, giver: Math.floor(Math.random() * 2), phase: 'clue', clue: null, guessed: 0, log: [], win: null };
      players.forEach(p => S.names[p.pid] = p.n);
      U.log(S, `Trouvez les 15 agents en 9 tours. ${nm(S, S.order[S.giver])} donne le premier indice.`);
      return S;
    },
    act(S, pid, a) {
      const s = sideOf(S, pid); if (s < 0) return 'Tu ne joues pas';
      switch (a.k) {
        case 'clue': {
          if (S.phase !== 'clue' || s !== S.giver) return "Ce n'est pas à toi de donner l'indice";
          const w = String(a.w || '').trim().slice(0, 30); if (!w) return 'Écris un indice';
          const n = a.n; if (!Number.isInteger(n) || n < 0 || n > 9) return 'Nombre invalide';
          S.clue = { w, n }; S.phase = 'guess'; S.guessed = 0;
          U.log(S, `${nm(S, pid)} : « ${w} » ${n}`); return null;
        }
        case 'guess': {
          const i = a.i; if (!Number.isInteger(i) || i < 0 || i > 24) return 'Mot invalide';
          if (S.phase === 'sudden') {
            const ks = 1 - s; // la clé du partenaire
            if (S.found[i] || S.neu[ks][i]) return 'Mot déjà joué';
            if (S.keys[ks][i] === 'g') { S.found[i] = true; U.log(S, `✅ « ${S.words[i]} » !`); if (foundN(S) >= greenCount(S)) { S.phase = 'gameEnd'; S.win = true; U.log(S, '🏆 Les 15 agents sont trouvés !'); } return null; }
            S.phase = 'gameEnd'; S.win = false; U.log(S, `💀 « ${S.words[i]} » n'était pas un agent. Défaite !`); return null;
          }
          if (S.phase !== 'guess' || s === S.giver) return "Ce n'est pas à toi de deviner";
          const g = S.giver;
          if (S.found[i] || S.neu[g][i]) return 'Mot déjà joué';
          const k = S.keys[g][i];
          if (k === 'x') { S.phase = 'gameEnd'; S.win = false; U.log(S, `💀 « ${S.words[i]} » était un ASSASSIN. Défaite !`); return null; }
          if (k === 'g') {
            S.found[i] = true; S.guessed++; U.log(S, `✅ « ${S.words[i]} » !`);
            if (foundN(S) >= greenCount(S)) { S.phase = 'gameEnd'; S.win = true; U.log(S, '🏆 Les 15 agents sont trouvés !'); return null; }
            if (!leftOnSide(S, g)) endDuoTurn(S);
            return null;
          }
          S.neu[g][i] = true; U.log(S, `😐 « ${S.words[i]} » : passant.`); endDuoTurn(S); return null;
        }
        case 'stop':
          if (S.phase !== 'guess' || s === S.giver) return 'Pas maintenant';
          if (!S.guessed) return 'Devine au moins un mot avant de t\'arrêter';
          endDuoTurn(S); return null;
      }
      return 'Action inconnue';
    },
    view(S) {
      const priv = {}; if (S.phase !== 'gameEnd') S.order.forEach((p, s) => priv[p] = { key: S.keys[s] });
      return { order: S.order, names: S.names, words: S.words, found: S.found, neu: S.neu, tokens: S.tokens, giver: S.giver, phase: S.phase, clue: S.clue, guessed: S.guessed, priv, keys: S.phase === 'gameEnd' ? S.keys : null, total: greenCount(S), nf: foundN(S), log: S.log, win: S.win };
    },
    render(v, me, ui) {
      const E = U.esc, N = p => E(v.names[p] || '?');
      const s = v.order.indexOf(me), inG = s >= 0;
      const key = inG ? (v.priv && v.priv[me] ? v.priv[me].key : v.keys && v.keys[s]) : null;
      const giverP = v.order[v.giver];
      const guessKeySide = v.phase === 'sudden' && inG ? 1 - s : v.giver;
      const canGuess = inG && ((v.phase === 'guess' && s !== v.giver) || v.phase === 'sudden');
      let h = `<div class="codes duo"><div class="cscore"><span>🕰️ <b>${v.tokens}</b> tour${v.tokens > 1 ? 's' : ''}</span><span class="turnlab">${v.phase === 'gameEnd' ? (v.win ? '🏆 Victoire !' : '💀 Défaite') : v.phase === 'sudden' ? '⚡ Mort subite' : `Indice : ${N(giverP)}`}</span><span>🟢 <b>${v.nf}</b>/${v.total}</span></div>`;
      if (v.clue) h += `<div class="clue">Indice de ${N(giverP)} : <b>${E(v.clue.w)}</b> <span class="cn">${v.clue.n}</span></div>`;
      h += `<div class="hint">Ta grille secrète : <span class="kg">vert</span> = tes agents à faire deviner, <span class="kx">noir</span> = assassins. Les marques ⚪ sont les passants déjà trouvés.</div>`;
      h += '<div class="grid25">' + v.words.map((w, i) => {
        let cls = '';
        if (v.found[i]) cls = 'rv kg';
        else if (key) cls = 'kk k' + key[i];
        if (v.keys && !v.found[i]) cls = 'kk k' + v.keys[0][i] + ' k2' + v.keys[1][i];
        const nm0 = v.neu[0][i], nm1 = v.neu[1][i];
        const blocked = v.found[i] || v.neu[guessKeySide][i];
        if (canGuess && !blocked) cls += ' pick' + (ui.sel === i ? ' sel' : '');
        const marks = (nm0 ? `<i class="nm${v.order[0] === me ? ' mine' : ''}" title="passant (clé de ${N(v.order[0])})">⚪</i>` : '') + (nm1 ? `<i class="nm${v.order[1] === me ? ' mine' : ''}" title="passant (clé de ${N(v.order[1])})">⚪</i>` : '');
        return `<div class="cw ${cls}${w.length > 8 ? ' long' : ''}" ${canGuess && !blocked ? U.du({ sel: i }) : ''}><span>${E(w)}</span>${marks}</div>`;
      }).join('') + '</div>';
      let bar = '';
      if (!inG) bar = '<div class="prompt wait">Tu regardes la partie.</div>';
      else if (v.phase === 'clue') bar = v.giver === s ? `<div class="prompt">Fais deviner tes mots <span class="kg">verts</span> : un mot + un nombre.</div>${clueForm()}` : `<div class="prompt wait"><b>${N(giverP)}</b> prépare un indice…</div>`;
      else if (v.phase === 'guess') bar = canGuess ? `<div class="prompt">${ui.sel != null ? `Valider <b>${E(v.words[ui.sel])}</b> ?` : 'Touche un mot, puis valide. Tu peux continuer tant que tu tombes juste.'}</div><div class="btns">${ui.sel != null ? `<button class="btn go" ${U.du({ ok: 1 })}>Valider</button>` : ''}<button class="btn ghost" ${U.da({ k: 'stop' })} ${v.guessed ? '' : 'disabled'}>Arrêter</button></div>` : `<div class="prompt wait"><b>${N(v.order[1 - v.giver])}</b> devine…</div>`;
      else if (v.phase === 'sudden') bar = `<div class="prompt hot">Touche un mot que tu crois vert chez ${N(v.order[1 - s])}. Une erreur = défaite.</div>${ui.sel != null ? `<div class="btns"><button class="btn go" ${U.du({ ok: 1 })}>Valider ${E(v.words[ui.sel])}</button></div>` : ''}`;
      else bar = `<div class="summary"><h3>${v.win ? '🏆 Mission accomplie !' : '💀 Mission ratée…'}</h3><div class="hint">Les deux grilles sont dévoilées (couleur de fond = ${N(v.order[0])}, bordure = ${N(v.order[1])}).</div></div>`;
      h += `<div class="actionbar">${bar}</div>`;
      h += `<div class="log">${v.log.slice().reverse().map(l => `<div>${E(l)}</div>`).join('')}</div></div>`;
      return h;
    },
    onUi(ui, p, v, me, sendG) {
      if (p.sel !== undefined) { ui.sel = ui.sel === p.sel ? null : p.sel; return; }
      if (p.ok && ui.sel != null) { sendG({ k: 'guess', i: ui.sel }); ui.sel = null; return; }
      if (p.clue) sendClue(sendG);
    },
    _t: { duoKeys },
    rules: `
<p><b>Jeu coopératif à 2.</b> Gagnez ensemble en trouvant les <b>15 agents</b> en <b>9 tours</b>.</p>
<p>Chacun a sa propre grille secrète : 9 mots <b>verts</b> (ses agents) et 3 <b>assassins</b>. Les deux grilles se recoupent en partie.</p>
<p>À tour de rôle, un joueur donne un indice (un mot + un nombre) pour faire deviner <b>ses</b> mots verts. L'autre touche des mots : vert = continue (autant que tu veux), <b>passant</b> = fin du tour, <b>assassin = défaite</b>.</p>
<p>Chaque indice coûte un tour. Si un joueur a trouvé tous ses verts, c'est l'autre qui donne tous les indices.</p>
<p>Plus de tours ? <b>Mort subite</b> : chacun touche des mots qu'il croit verts chez son partenaire, sans indice. La moindre erreur fait perdre.</p>`,
  };
})();

// ===== Bataille navale =====
(function () {
  const SZ = 10, FLEET = [5, 4, 3, 3, 2];
  const SHIPN = { 5: 'Porte-avions', 4: 'Croiseur', 3: 'Sous-marin', 2: 'Torpilleur' };
  const nm = (S, p) => S.names[p] || '?';
  const coord = i => 'ABCDEFGHIJ'[i % SZ] + (Math.floor(i / SZ) + 1);

  function randomFleet() {
    for (let tries = 0; tries < 200; tries++) {
      const used = new Set(), ships = [];
      let ok = true;
      for (const len of FLEET) {
        let placed = false;
        for (let k = 0; k < 300 && !placed; k++) {
          const hz = Math.random() < .5;
          const x = Math.floor(Math.random() * (hz ? SZ - len + 1 : SZ)), y = Math.floor(Math.random() * (hz ? SZ : SZ - len + 1));
          const cells = Array.from({ length: len }, (_, j) => hz ? y * SZ + x + j : (y + j) * SZ + x);
          // pas de bateaux collés (même en diagonale)
          const touch = cells.some(c => { const cx = c % SZ, cy = Math.floor(c / SZ); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const nx = cx + dx, ny = cy + dy; if (nx >= 0 && ny >= 0 && nx < SZ && ny < SZ && used.has(ny * SZ + nx)) return true; } return false; });
          if (!touch) { cells.forEach(c => used.add(c)); ships.push({ len, cells }); placed = true; }
        }
        if (!placed) { ok = false; break; }
      }
      if (ok) return ships;
    }
    throw new Error('placement impossible');
  }
  const opp = (S, p) => S.order[1 - S.order.indexOf(p)];
  const sunk = (ship, shots) => ship.cells.every(c => shots[c] === 'h');

  GAMES.navale = {
    id: 'navale', name: 'Bataille navale', emoji: '🚢', tag: 'Le classique à deux : trouve et coule la flotte adverse.',
    min: 2, max: 2,
    opts: [{ k: 'rejoue', label: 'Quand on touche', ch: [['non', 'On alterne'], ['oui', 'On rejoue']], def: 'non' }],
    init(players, opts) {
      const S = { order: players.map(p => p.pid), names: {}, ships: {}, ready: {}, shots: {}, turn: Math.floor(Math.random() * 2), phase: 'place', last: null, log: [], win: null, rejoue: (opts && opts.rejoue) === 'oui' };
      players.forEach(p => { S.names[p.pid] = p.n; S.ships[p.pid] = randomFleet(); S.shots[p.pid] = {}; S.ready[p.pid] = false; });
      U.log(S, 'Placez vos flottes (mélangez jusqu\'à ce qu\'elle vous plaise), puis « Prêt ».');
      return S;
    },
    act(S, pid, a) {
      if (!S.order.includes(pid)) return 'Tu ne joues pas';
      switch (a.k) {
        case 'reroll': if (S.phase !== 'place' || S.ready[pid]) return 'Trop tard'; S.ships[pid] = randomFleet(); return null;
        case 'ready':
          if (S.phase !== 'place') return 'Déjà commencé';
          S.ready[pid] = true;
          if (S.order.every(p => S.ready[p])) { S.phase = 'play'; U.log(S, `⚓ Feu ! ${nm(S, S.order[S.turn])} tire en premier.`); }
          return null;
        case 'fire': {
          if (S.phase !== 'play' || S.order[S.turn] !== pid) return "Ce n'est pas ton tour";
          const i = a.i; if (!Number.isInteger(i) || i < 0 || i >= SZ * SZ || S.shots[pid][i]) return 'Case invalide';
          const o = opp(S, pid), ship = S.ships[o].find(sh => sh.cells.includes(i));
          S.shots[pid][i] = ship ? 'h' : 'm';
          let msg = `${nm(S, pid)} tire en ${coord(i)} : ${ship ? '💥 touché' : '💧 à l\'eau'}`;
          if (ship && sunk(ship, S.shots[pid])) msg += ` — ${SHIPN[ship.len]} coulé !`;
          U.log(S, msg); S.last = { pid, i, hit: !!ship };
          if (S.ships[o].every(sh => sunk(sh, S.shots[pid]))) { S.phase = 'gameEnd'; S.win = [pid]; U.log(S, `🏆 ${nm(S, pid)} a coulé toute la flotte !`); return null; }
          if (!(ship && S.rejoue)) S.turn = 1 - S.turn;
          return null;
        }
      }
      return 'Action inconnue';
    },
    view(S) {
      const sunkCells = {};
      S.order.forEach(p => { const o = opp(S, p); sunkCells[o] = S.ships[o].filter(sh => sunk(sh, S.shots[p])).flatMap(sh => sh.cells); });
      return { order: S.order, names: S.names, hands: S.phase === 'gameEnd' ? null : S.ships, all: S.phase === 'gameEnd' ? S.ships : null, ready: S.ready, shots: S.shots, turn: S.turn, phase: S.phase, last: S.last, sunkCells, log: S.log, win: S.win };
    },
    render(v, me) {
      const E = U.esc, N = p => E(v.names[p] || '?');
      const inG = v.order.includes(me);
      const meP = inG ? me : v.order[0], o = v.order[1 - v.order.indexOf(meP)];
      const myShips = v.all ? v.all[meP] : (Array.isArray(v.hands[meP]) ? v.hands[meP] : []);
      const oppShips = v.all ? v.all[o] : [];
      const shipAt = (ships, i) => ships.some(sh => sh.cells.includes(i));
      const grid = (title, owner, ships, shotsOnIt, clickable) => {
        const sk = new Set(v.sunkCells[owner] || []);
        let g = `<div class="bwrap"><div class="btitle">${title}</div><div class="bgrid">`;
        g += '<div class="bh"></div>' + 'ABCDEFGHIJ'.split('').map(c => `<div class="bh">${c}</div>`).join('');
        for (let y = 0; y < SZ; y++) {
          g += `<div class="bh">${y + 1}</div>`;
          for (let x = 0; x < SZ; x++) {
            const i = y * SZ + x, s = shotsOnIt[i];
            let cls = 'bc';
            if (shipAt(ships, i)) cls += ' ship';
            if (s === 'h') cls += sk.has(i) ? ' sunk' : ' hit';
            if (s === 'm') cls += ' miss';
            if (v.last && v.last.i === i && v.last.pid !== owner) cls += ' last';
            const can = clickable && !s;
            g += `<div class="${cls}${can ? ' pick' : ''}" ${can ? U.da({ k: 'fire', i }) : ''}>${s === 'h' ? '✕' : s === 'm' ? '•' : ''}</div>`;
          }
        }
        return g + '</div></div>';
      };
      let h = '<div class="navale">';
      const myTurn = v.phase === 'play' && v.order[v.turn] === me;
      let bar = '';
      if (v.phase === 'place') {
        bar = !inG ? '<div class="prompt wait">Les amiraux placent leurs flottes…</div>' : v.ready[me] ? `<div class="prompt wait">Prêt ✓ En attente de ${N(o)}…</div>` :
          `<div class="prompt">Ta flotte : porte-avions (5), croiseur (4), 2 sous-marins (3), torpilleur (2).</div><div class="btns"><button class="btn" ${U.da({ k: 'reroll' })}>🔀 Mélanger</button><button class="btn go" ${U.da({ k: 'ready' })}>Prêt !</button></div>`;
      } else if (v.phase === 'play') bar = myTurn ? '<div class="prompt hot">🎯 À toi de tirer : touche une case de la grille ennemie.</div>' : `<div class="prompt wait"><b>${N(v.order[v.turn])}</b> vise…</div>`;
      else bar = `<div class="summary"><h3>🏆 ${v.win.map(N).join(' & ')} gagne !</h3></div>`;
      h += `<div class="actionbar">${bar}</div>`;
      h += '<div class="boards">';
      if (v.phase !== 'place') h += grid(inG ? `Flotte de ${N(o)} (ta cible)` : `Tirs de ${N(meP)}`, o, oppShips, v.shots[meP], myTurn && inG);
      h += grid(inG ? 'Ta flotte' : `Flotte de ${N(meP)}`, meP, myShips, v.shots[o], false);
      h += '</div>';
      h += `<div class="log">${v.log.slice().reverse().map(l => `<div>${E(l)}</div>`).join('')}</div></div>`;
      return h;
    },
    onUi() {},
    _t: { randomFleet },
    rules: `
<p><b>But :</b> couler toute la flotte adverse avant qu'il coule la tienne.</p>
<p>Chacun a une grille de 10 × 10 avec 5 bateaux : porte-avions (5 cases), croiseur (4), deux sous-marins (3) et un torpilleur (2). Les bateaux ne se touchent pas.</p>
<p>Placement : mélange ta flotte jusqu'à ce que la disposition te plaise, puis « Prêt ».</p>
<p>Chacun son tour, tire sur une case de la grille ennemie : 💧 à l'eau, 💥 touché, ou coulé quand toutes les cases du bateau sont touchées.</p>
<p>Option du salon : rejouer quand on touche, ou alterner à chaque tir.</p>`,
  };
})();


// ===== Course de pickups =====
// Ici : le salon de départ, l'ordre d'arrivée et la fin. La course elle-même est dans course.html, et le serveur arbitre les objets (worker.js).
(function () {
  const BOTS = ['Lola', 'Marco', 'Inès'], COUL = 8, PLACES = 4;
  function depart(S, now) {
    const pris = Object.values(S.teinte), libres = U.shuffle([...Array(COUL).keys()].filter(c => !pris.includes(c)));
    const cars = S.order.map(p => ({ id: p, n: S.names[p], c: S.teinte[p] }));
    if (S.bots) for (let i = 0; cars.length < PLACES; i++) cars.push({ id: 'bot' + i, n: BOTS[i], c: libres[i], bot: 1 });
    S.cars = U.shuffle(cars); S.phase = 'course'; S.t0 = now + 5000; S.dueAt = S.t0 + 480e3;
  }
  function finir(S) {
    S.phase = 'gameEnd'; S.dueAt = null;
    const a = Object.keys(S.fini).sort((x, y) => S.fini[x] - S.fini[y]); S.win = a.slice(0, 1);
  }
  GAMES.course = {
    id: 'course', name: 'Virage Soleil', emoji: '🛻', tag: 'Course de pickups en 3D : drifte, casse les caisses mystères et vide ta benne sur tes potes.',
    min: 1, max: PLACES,
    opts: [
      { k: 'circuit', label: 'Circuit', ch: [['baie', 'Baie du Soleil'], ['canyon', 'Canyon Rouge'], ['neige', 'Col Blanc'], ['port', 'Port de Nuit'], ['hasard', '🎲 Au hasard']], def: 'baie' },
      { k: 'tours', label: 'Tours', ch: [['2', '2'], ['3', '3'], ['5', '5']], def: '3' },
      { k: 'rivaux', label: 'Places vides', ch: [['oui', 'Rivaux automatiques'], ['non', 'Juste nous']], def: 'oui' },
    ],
    init(players, opts, now) {
      const S = { order: players.map(p => p.pid), names: {}, teinte: {}, ready: {}, cars: [], circuit: opts.circuit === 'hasard' ? U.shuffle(['baie', 'canyon', 'neige', 'port'])[0] : opts.circuit, tours: +opts.tours, bots: opts.rivaux === 'oui', phase: 'garage', t0: 0, fini: {}, win: null, dueAt: now + 60e3 };
      players.forEach((p, i) => { S.names[p.pid] = p.n; S.teinte[p.pid] = i; });
      return S;
    },
    act(S, pid, a, now) {
      if (S.phase !== 'garage') return null;
      if (a.k === 'teinte') {
        if (!Number.isInteger(a.c) || a.c < 0 || a.c >= COUL) return 'Couleur inconnue';
        if (S.order.some(p => p !== pid && S.teinte[p] === a.c)) return a.doux ? null : 'Couleur déjà prise';
        S.teinte[pid] = a.c;
      } else if (a.k === 'pret') {
        S.ready[pid] = true; S.dueAt = S.dueAt || now + 30e3;
        if (S.order.every(p => S.ready[p])) depart(S, now);
      } else return 'Action inconnue';
      return null;
    },
    // au bout du délai, on part sans attendre ceux qui ne sont pas prêts
    tick(S, now) {
      if (!S.dueAt || now < S.dueAt) return false;
      if (S.phase === 'garage') { if (S.order.some(p => S.ready[p])) depart(S, now); else S.dueAt = null; }
      else if (S.phase === 'course') finir(S);
      return true;
    },
    arrivee(S, id, t, now) {
      const reel = (now - S.t0) / 1000;
      if (S.phase !== 'course' || S.fini[id] || !S.cars.some(c => c.id === id) || !(t >= 10 * S.tours) || Math.abs(t - reel) > 3) return false;
      S.fini[id] = t;
      if (S.cars.every(c => c.bot || S.fini[c.id])) finir(S); else S.dueAt = Math.min(S.dueAt, now + 60e3);
      return true;
    },
    view(S) { return S; },
    // ce qu'on voit derrière la course, ou quand on regarde sans jouer
    render(v, me) {
      const E = U.esc, l = v.phase === 'garage' ? v.order.map(p => [v.names[p], v.ready[p] ? 'prêt' : 'choisit son pickup'])
        : v.cars.slice().sort((a, b) => (v.fini[a.id] || 1e9) - (v.fini[b.id] || 1e9)).map(c => [c.n, v.fini[c.id] ? v.fini[c.id].toFixed(2).replace('.', ',') + ' s' : 'en course']);
      return `<div class="actionbar"><div class="summary"><h3>${v.phase === 'gameEnd' ? 'Arrivée' : v.phase === 'garage' ? 'Au garage' : 'Course en cours'}</h3><table>${l.map(x => `<tr><td>${E(x[0])}</td><td>${E(x[1])}</td></tr>`).join('')}</table>${v.order.includes(me) ? '' : '<div class="hint">Tu regardes : la course se joue à 4 maximum. Tu pourras courir à la prochaine si une place se libère.</div>'}</div></div>`;
    },
    onUi() { },
    rules: `
<p><b>But :</b> finir premier. Jusqu'à 4 pickups, et des rivaux automatiques prennent les places vides.</p>
<p><b>Au téléphone :</b> dirige à gauche, gaz et frein à droite. Le drift remplit le turbo. Tu peux passer l'accélérateur en automatique au garage ou dans le menu.</p>
<p><b>Au clavier :</b> flèches pour conduire, Espace pour drifter, Maj pour le turbo, E pour l'objet, R pour te remettre en piste.</p>
<p><b>Caisses mystères :</b> l'objet gagné se pose dans ta benne. 🛞 Pneu fou, 🛢️ baril d'huile, cônes, 🚀 réacteur, 🛡️ champ de force ou 📯 klaxon géant.</p>
<p><b>Quatre circuits :</b> Baie du Soleil, Canyon Rouge, Col Blanc (ça glisse !) et Port de Nuit.</p>
<p>Si tu perds la connexion, un pilote automatique prend le volant jusqu'à ton retour.</p>`,
  };
})();

if (typeof module !== 'undefined') module.exports = { GAMES, U };
