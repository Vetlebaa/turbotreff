// Turbotreff – liten server som serverer spillet og videresender meldinger
// mellom TV-en (moderator-telefonen) og kontrollerne.
// Start: npm install && npm start  → åpne adressen som skrives ut.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT) || 3000;
const PUB = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon',
};
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Ikke funnet'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws' });
const rooms = new Map(); // kode -> { host, players: Map(pid -> ws), timer }

function newCode() {
  let c;
  do { c = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''); }
  while (rooms.has(c));
  return c;
}
const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

wss.on('connection', (ws) => {
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'host') {
      let code = typeof m.code === 'string' && /^[A-Z]{4}$/.test(m.code) ? m.code : null;
      let room = code && rooms.get(code);
      if (room && room.host && room.host !== ws && room.host.readyState === 1) { code = newCode(); room = null; }
      if (!code) code = newCode();
      if (!room) { room = { host: null, players: new Map(), timer: null }; rooms.set(code, room); }
      clearTimeout(room.timer);
      room.host = ws; ws.role = 'host'; ws.code = code;
      send(ws, { t: 'hosted', code });
      for (const pid of room.players.keys()) send(ws, { t: 'pjoin', pid });
      return;
    }
    if (m.t === 'join') {
      const code = String(m.code || '').toUpperCase();
      const room = rooms.get(code);
      if (!room) return send(ws, { t: 'error', msg: 'Fant ikke noe spill med koden ' + code });
      const pid = String(m.pid || '').slice(0, 40) || Math.random().toString(36).slice(2);
      const old = room.players.get(pid);
      if (old && old !== ws) { old.replaced = true; old.close(); }
      room.players.set(pid, ws);
      ws.role = 'player'; ws.code = code; ws.pid = pid;
      send(ws, { t: 'joined', code });
      send(room.host, { t: 'pjoin', pid });
      return;
    }
    const room = rooms.get(ws.code);
    if (!room) return;
    if (ws.role === 'player' && m.t === 'm') send(room.host, { t: 'm', pid: ws.pid, d: m.d });
    else if (ws.role === 'host' && room.host === ws) {
      if (m.t === 'to') send(room.players.get(m.pid), { t: 'm', d: m.d });
      else if (m.t === 'all') for (const p of room.players.values()) send(p, { t: 'm', d: m.d });
      else if (m.t === 'kick') {
        const p = room.players.get(m.pid);
        if (p) { send(p, { t: 'kicked' }); room.players.delete(m.pid); p.close(); }
      }
    }
  });
  ws.on('close', () => {
    const room = rooms.get(ws.code);
    if (!room) return;
    if (ws.role === 'player' && room.players.get(ws.pid) === ws) {
      room.players.delete(ws.pid);
      send(room.host, { t: 'pleave', pid: ws.pid });
    } else if (ws.role === 'host' && room.host === ws) {
      room.host = null;
      for (const p of room.players.values()) send(p, { t: 'hostgone' });
      room.timer = setTimeout(() => {
        for (const p of room.players.values()) p.close();
        rooms.delete(ws.code);
      }, 10 * 60 * 1000);
    }
  });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false; ws.ping();
  }
}, 15000);

server.listen(PORT, () => {
  const ips = Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log('\n  🏁 Turbotreff kjører!\n');
  console.log('  Åpne på moderator-telefonen (samme Wi-Fi):');
  for (const ip of ips) console.log(`    http://${ip}:${PORT}`);
  console.log(`    http://localhost:${PORT}  (på denne maskinen)\n`);
});
