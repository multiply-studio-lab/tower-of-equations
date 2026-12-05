// 수식의 탑 — 실시간 서버 (Express + Socket.IO)
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { Room } from './room.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map((x) => x.trim().replace(/\/$/, '')).filter(Boolean);

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  // 화면을 다른 곳(Netlify)에 올렸으면 ALLOWED_ORIGINS에 그 주소를 쉼표로 넣는다. 비어 있으면 모두 허용.
  cors: { origin: ORIGINS.length ? ORIGINS : true },
});

const rooms = new Map();
// 헷갈리는 글자(0/O, 1/I/L) 빼고 6자리
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newCode() {
  for (;;) {
    let c = '';
    for (let i = 0; i < 6; i++) c += ALPHA[Math.floor(Math.random() * ALPHA.length)];
    if (!rooms.has(c)) return c;
  }
}

app.get('/healthz', (_req, res) => {
  res.set('Access-Control-Allow-Origin', '*'); // 깨우기 요청용 (정보 없음)
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true });
});
app.get('/', (_req, res, next) => (fs.existsSync(dist) ? next() : res.type('text').send('수식의 탑 게임 서버가 켜져 있어요.')));
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get(/^(?!\/socket\.io).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// 소켓당 간단한 속도 제한 (초당 20개, 순간 40개)
function limiter() {
  let tokens = 40, last = Date.now();
  return () => {
    const now = Date.now();
    tokens = Math.min(40, tokens + ((now - last) / 1000) * 20);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

io.on('connection', (socket) => {
  const allow = limiter();
  const ctx = () => {
    const room = rooms.get(socket.data.room);
    const pid = socket.data.pid;
    return room && pid && room.players.has(pid) ? { room, pid } : null;
  };
  const reply = (ack, err, extra) => typeof ack === 'function' && ack(err ? { error: err } : { ok: true, ...extra });
  const on = (ev, fn) => socket.on(ev, (...args) => {
    const ack = typeof args[args.length - 1] === 'function' ? args.pop() : null;
    if (!allow()) return reply(ack, 'rate_limited');
    try { fn(args[0], ack); } catch (e) { console.error(ev, e); reply(ack, 'server_error'); }
  });

  const leaveCurrent = () => {
    const c = ctx();
    if (!c) return;
    const p = c.room.players.get(c.pid);
    if (p.socketId === socket.id) c.room.detach(p);
    socket.leave(c.room.code);
    socket.data.room = null; socket.data.pid = null;
  };

  on('create', (d, ack) => {
    leaveCurrent();
    const room = new Room(newCode(), io, { solo: !!d?.solo });
    rooms.set(room.code, room);
    const p = room.addPlayer(d?.nick);
    room.attach(p, socket);
    reply(ack, null, { code: room.code, token: p.token, pid: p.id });
  });

  on('join', (d, ack) => {
    const code = String(d?.code || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return reply(ack, 'no_room');
    if (room.solo) return reply(ack, 'solo_room');
    leaveCurrent();
    const p = room.addPlayer(d?.nick);
    room.attach(p, socket);
    reply(ack, null, { code: room.code, token: p.token, pid: p.id });
  });

  on('resume', (d, ack) => {
    const room = rooms.get(String(d?.code || '').toUpperCase());
    if (!room) return reply(ack, 'no_room');
    const p = [...room.players.values()].find((x) => x.token === d?.token);
    if (!p) return reply(ack, 'no_player');
    if (socket.data.pid !== p.id) leaveCurrent();
    room.attach(p, socket);
    reply(ack, null, { code: room.code, token: p.token, pid: p.id });
  });

  on('leave', (_d, ack) => {
    const c = ctx();
    if (c) {
      const p = c.room.players.get(c.pid);
      leaveCurrent();
      if (c.room.phase === 'lobby' || c.room.phase === 'end' || p.spectator) c.room.removePlayer(p.id);
    }
    reply(ack);
  });

  const roomAction = (ev, fn) => on(ev, (d, ack) => {
    const c = ctx();
    if (!c) return reply(ack, 'not_in_room');
    reply(ack, fn(c.room, c.pid, d) || null);
  });
  roomAction('settings', (r, pid, d) => r.updateSettings(pid, d || {}));
  roomAction('start', (r, pid) => r.start(pid));
  roomAction('buzz', (r, pid) => r.doBuzz(pid));
  roomAction('declare', (r, pid, d) => r.doDeclare(pid, d?.n));
  roomAction('bid', (r, pid, d) => r.doBid(pid, d?.n));
  roomAction('pass', (r, pid) => r.doBid(pid, 'pass'));
  roomAction('move', (r, pid, d) => r.doMove(pid, d));
  roomAction('giveUp', (r, pid) => r.giveUp(pid));
  roomAction('restart', (r, pid) => r.restart(pid));
  roomAction('undo', (r, pid) => r.undo(pid));
  roomAction('plus', (r, pid) => r.plusOne(pid));
  roomAction('rematch', (r, pid) => r.rematch(pid));
  roomAction('confirm', (r, pid) => r.confirm(pid));
  roomAction('lobby', (r, pid) => r.backToLobby(pid));
  socket.on('preview', (d) => { const c = ctx(); if (c && allow()) c.room.doPreview(c.pid, d ?? null); });
  socket.on('ping2', (t, ack) => typeof ack === 'function' && ack({ t, serverNow: Date.now() }));

  socket.on('disconnect', () => {
    const c = ctx();
    if (!c) return;
    const p = c.room.players.get(c.pid);
    if (p.socketId === socket.id) c.room.detach(p);
  });
});

// 아무도 없는 방은 10분 뒤 정리
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const empty = ![...room.players.values()].some((p) => p.connected);
    if (empty && room.emptySince && now - room.emptySince > 10 * 60_000) { room.dispose(); rooms.delete(code); }
    if (room.players.size === 0) { room.dispose(); rooms.delete(code); }
  }
}, 30_000).unref();

server.listen(PORT, () => console.log(`수식의 탑 서버: http://localhost:${PORT}`));
