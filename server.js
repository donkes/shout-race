const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const TICK = 50;                       // мс, шаг симуляции
const MAX_PLAYERS = 40;
const MAX_RACE = 90;                   // сек, предел длины гонки
const LENGTHS = { short: 12, mid: 20, long: 32 };   // сек до финиша при самом громком крике
const SENS = { high: [-48, -14], mid: [-40, -7], low: [-32, -2] }; // тише / громче, dBFS
const BOTS = ['Бот Тулпар', 'Бот Найзағай', 'Бот Ракета', 'Бот Барыс', 'Бот Комета', 'Бот Сұңқар'];

const pub = f => path.join(__dirname, 'public', f);
const FILES = {
  '/': [pub('host.html'), 'text/html'],
  '/play': [pub('play.html'), 'text/html'],
  '/i18n.js': [pub('i18n.js'), 'text/javascript'],
  '/qr.js': [require.resolve('qrcode-generator'), 'text/javascript'],
};

const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (p === '/health') return res.end('ok');
  const f = FILES[p];
  if (!f) { res.writeHead(302, { Location: '/' }); return res.end(); }
  fs.readFile(f[0], (e, buf) => {
    if (e) { res.writeHead(500); return res.end('error'); }
    res.writeHead(200, { 'Content-Type': f[1] + '; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

const rooms = new Map();
const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
const clean = s => String(s || '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);

function newCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let c;
  do c = Array.from({ length: 4 }, () => abc[crypto.randomInt(abc.length)]).join(''); while (rooms.has(c));
  return c;
}
function makeRoom() {
  const r = { code: newCode(), token: crypto.randomUUID(), host: null, hostLeft: 0, players: new Map(),
    phase: 'lobby', lang: 'ru', len: 'mid', sens: 'mid', seq: 0, t: 0, timers: [], endAt: 0, sub: 0 };
  rooms.set(r.code, r);
  return r;
}
const racers = r => [...r.players.values()].filter(p => p.in);
const ranked = r => racers(r).sort((a, b) => (a.fin || 1e9) - (b.fin || 1e9) || b.pos - a.pos);

function hostState(r) {
  send(r.host, { t: 'state', code: r.code, phase: r.phase, lang: r.lang, len: r.len, sens: r.sens,
    players: [...r.players.values()].map(p => ({ id: p.id, n: p.n, name: p.name, in: p.in, on: p.bot || !!p.ws, bot: !!p.bot })) });
}
function playerState(r, p) {
  send(p.ws, { t: 'state', phase: r.phase, lang: r.lang, name: p.name, n: p.n, in: p.in, range: SENS[r.sens], fin: p.fin ? p.place : 0 });
}
// та же гонка для экранов телефонов
const cast = (r, m) => { const s = JSON.stringify(m); for (const p of r.players.values()) if (p.ws && p.ws.readyState === 1) p.ws.send(s); };
const carList = r => ({ t: 'cars', list: racers(r).map(p => ({ id: p.id, n: p.n, name: p.name })) });
const track = r => ({ t: 'track', p: racers(r).map(p => [p.id, +p.pos.toFixed(3), p.place]) });
function sync(r) { hostState(r); for (const p of r.players.values()) playerState(r, p); }

function toLobby(r) {
  r.timers.forEach(clearTimeout); r.timers = [];
  r.phase = 'lobby';
  for (const p of r.players.values()) { p.in = false; p.pos = 0; p.v = 0; p.fin = 0; p.place = 0; }
}
function start(r) {
  if (r.phase === 'count' || r.phase === 'race' || !r.players.size) return;
  toLobby(r);
  for (const p of r.players.values()) { p.in = true; p.db = -100; p.peak = 0; }
  r.phase = 'count'; r.t = 0; r.endAt = 0;
  sync(r); cast(r, carList(r));
  [3, 2, 1].forEach((n, i) => r.timers.push(setTimeout(() => {
    const m = { t: 'count', n };
    send(r.host, m); for (const p of r.players.values()) send(p.ws, m);
  }, i * 1000)));
  r.timers.push(setTimeout(() => { r.phase = 'race'; sync(r); }, 3000));
}
function finish(r) {
  r.phase = 'done';
  const list = ranked(r);
  list.forEach((p, i) => { p.place = i + 1; });
  sync(r);
  send(r.host, { t: 'result', list: list.map(p => ({ id: p.id, n: p.n, name: p.name, time: p.fin, pos: p.pos, peak: p.peak })) });
  cast(r, track(r));
  list.forEach(p => send(p.ws, { t: 'end', place: p.place, of: list.length }));
}

function step(r, dt) {
  const [lo, hi] = SENS[r.sens];
  const racing = r.phase === 'race';
  if (racing) r.t += dt;
  for (const p of r.players.values()) {
    if (p.bot) {
      p.mood += (Math.random() - 0.5) * 0.25; p.mood = Math.max(0.35, Math.min(0.9, p.mood));
      p.lv = racing && !p.fin ? p.mood : 0.05;
    } else p.lv = p.ws && Date.now() - p.seen < 1000 ? Math.max(0, Math.min(1, (p.db - lo) / (hi - lo))) : 0;
    if (!racing || !p.in || p.fin) continue;
    p.peak = Math.max(p.peak, p.lv);
    p.v += (Math.pow(p.lv, 1.5) - p.v) * 0.25;
    const before = p.pos;
    p.pos += p.v * dt / LENGTHS[r.len];
    if (p.pos >= 1) {
      // точное время внутри шага, чтобы не было ложных ничьих
      p.fin = r.t - dt + dt * (1 - before) / (p.pos - before);
      p.pos = 1; p.v = 0;
    }
  }
  if (racing) {
    const list = ranked(r), done = list.filter(p => p.fin);
    for (const p of done) if (!p.place) { p.place = list.indexOf(p) + 1; send(p.ws, { t: 'fin', place: p.place }); }
    if (!r.endAt && done.length >= Math.min(3, list.length)) r.endAt = r.t + 8;
    if (r.sub % 5 === 0) cast(r, track(r));
    if (r.sub % 8 === 0) list.forEach((p, i) => { if (!p.fin) send(p.ws, { t: 'rank', place: i + 1, of: list.length, pos: p.pos }); });
    if (done.length === list.length || (r.endAt && r.t > r.endAt) || r.t > MAX_RACE) finish(r);
  }
  r.sub++;
  if (r.phase !== 'done' && r.sub % 2 === 0)
    send(r.host, { t: 'tick', time: r.t, p: [...r.players.values()].map(p => [p.id, +p.pos.toFixed(4), +(p.lv || 0).toFixed(2), p.place]) });
}

let last = Date.now();
setInterval(() => {
  const now = Date.now(), dt = Math.min(0.25, (now - last) / 1000); last = now;
  for (const r of rooms.values()) {
    if (!r.host && now - r.hostLeft > 10 * 60e3) {
      toLobby(r); for (const p of r.players.values()) { send(p.ws, { t: 'gone' }); p.ws && p.ws.close(); }
      rooms.delete(r.code); continue;
    }
    let dropped = false;
    if (r.phase === 'lobby' || r.phase === 'done') for (const p of r.players.values())
      if (!p.bot && !p.ws && now - p.left > 20e3) { r.players.delete(p.id); dropped = true; }
    if (dropped) hostState(r);
    step(r, dt);
  }
}, TICK);

function addPlayer(r, o) {
  const used = new Set([...r.players.values()].map(p => p.n));
  let n = 1; while (used.has(n)) n++;
  const p = { id: ++r.seq, n, key: crypto.randomUUID(), ws: null, db: -100, seen: 0, lv: 0, v: 0, pos: 0, fin: 0, place: 0, in: false, peak: 0, ...o };
  r.players.set(p.id, p);
  return p;
}

const hostActions = {
  start,
  stop: r => { if (r.phase === 'race') finish(r); else if (r.phase === 'count') { toLobby(r); sync(r); } },
  again: r => { toLobby(r); sync(r); },
  set(r, m) {
    if (['ru', 'kk'].includes(m.lang)) r.lang = m.lang;
    if (Object.hasOwn(LENGTHS, m.len)) r.len = m.len;
    if (Object.hasOwn(SENS, m.sens)) r.sens = m.sens;
    sync(r);
  },
  bot(r) {
    if (r.phase !== 'lobby' || r.players.size >= MAX_PLAYERS) return;
    const k = [...r.players.values()].filter(p => p.bot).length;
    addPlayer(r, { bot: true, mood: 0.6, name: BOTS[k % BOTS.length] }); hostState(r);
  },
  kick(r, m) {
    const p = r.players.get(m.id);
    if (!p || r.phase !== 'lobby') return;
    r.players.delete(p.id); send(p.ws, { t: 'kicked' }); if (p.ws) p.ws.close(); hostState(r);
  },
};

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });
wss.on('connection', ws => {
  let room = null, me = null;
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (!room) {
      if (m.t === 'host') {
        const old = rooms.get(m.code);
        room = old && old.token === m.token ? old : makeRoom();
        if (room.host) room.host.close(4000);
        room.host = ws;
        send(ws, { t: 'room', code: room.code, token: room.token });
        if (m.lang && room !== old) hostActions.set(room, { lang: m.lang }); else hostState(room);
      } else if (m.t === 'join') {
        const r = rooms.get(String(m.code || '').toUpperCase());
        if (!r) return send(ws, { t: 'err', e: 'noroom' });
        let p = [...r.players.values()].find(q => q.key === m.key);
        if (!p) {
          const name = clean(m.name);
          if (!name) return send(ws, { t: 'err', e: 'name' });
          if (r.players.size >= MAX_PLAYERS) return send(ws, { t: 'err', e: 'full' });
          p = addPlayer(r, { name });
        }
        if (p.ws) p.ws.close(4000);
        p.ws = ws; room = r; me = p;
        send(ws, { t: 'you', key: p.key });
        playerState(r, p); hostState(r);
        if (r.phase !== 'lobby') { send(ws, carList(r)); send(ws, track(r)); }
      }
      return;
    }
    if (me) {
      if (m.t === 'v' && Number.isFinite(m.db) && me.ws === ws) { me.db = m.db; me.seen = Date.now(); }
    } else if (room.host === ws && Object.hasOwn(hostActions, m.t)) hostActions[m.t](room, m);
  });
  ws.on('close', () => {
    if (!room) return;
    if (me) { if (me.ws === ws) { me.ws = null; me.left = Date.now(); hostState(room); } }
    else if (room.host === ws) { room.host = null; room.hostLeft = Date.now(); }
  });
});
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 15e3);

server.listen(PORT, '0.0.0.0', () => console.log('http://localhost:' + PORT));
