// Nettverk: bruker WebSocket når spillet kjøres fra den medfølgende serveren,
// og faller tilbake til PeerJS (WebRTC, ingen egen server) når siden ligger på
// en vanlig statisk webhotell som GitHub Pages / Netlify.
const PEER_PREFIX = 'turbotreff-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const randomCode = () =>
  Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

const wsUrl = () => (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/ws';

let wsWorks = null; // husker om WebSocket-serveren fantes
function openWS(timeout = 2500) {
  return new Promise((res, rej) => {
    if (wsWorks === false || location.protocol === 'file:') return rej(new Error('no ws'));
    let ws;
    try { ws = new WebSocket(wsUrl()); } catch (e) { wsWorks = false; return rej(e); }
    const t = setTimeout(() => { try { ws.close(); } catch {} if (wsWorks === null) wsWorks = false; rej(new Error('timeout')); }, timeout);
    ws.onopen = () => { clearTimeout(t); wsWorks = true; res(ws); };
    ws.onerror = () => { clearTimeout(t); if (wsWorks === null) wsWorks = false; rej(new Error('ws error')); };
  });
}

let peerLib;
function loadPeer() {
  return peerLib ||= new Promise((res, rej) => {
    if (window.Peer) return res();
    const s = document.createElement('script');
    s.src = 'vendor/peerjs.min.js';
    s.onload = res; s.onerror = () => { peerLib = null; rej(new Error('Kunne ikke laste PeerJS')); };
    document.head.append(s);
  });
}

// ---------------------------------------------------------------- Vert (TV)
export class HostNet {
  constructor() { this.h = {}; this.conns = new Map(); this.code = null; }
  on(ev, fn) { this.h[ev] = fn; return this; }
  emit(ev, ...a) { this.h[ev]?.(...a); }

  async start() {
    let saved = null;
    try { saved = sessionStorage.getItem('tt-host-code'); } catch {}
    try {
      const ws = await openWS();
      this.mode = 'ws';
      const code = await this.bindWS(ws, saved);
      return code;
    } catch {
      return this.startPeer(saved);
    }
  }
  remember() { try { sessionStorage.setItem('tt-host-code', this.code); } catch {} }

  bindWS(ws, code) {
    this.ws = ws;
    return new Promise((res) => {
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.t === 'hosted') { this.code = m.code; this.remember(); this.emit('status', 'ok'); res(m.code); }
        else if (m.t === 'pjoin') this.emit('join', m.pid);
        else if (m.t === 'pleave') this.emit('leave', m.pid);
        else if (m.t === 'm') this.emit('msg', m.pid, m.d);
      };
      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.emit('status', 'lost');
        setTimeout(() => this.reconnectWS(), 1200);
      };
      ws.send(JSON.stringify({ t: 'host', code }));
    });
  }
  async reconnectWS() {
    try { const ws = await openWS(); await this.bindWS(ws, this.code); }
    catch { setTimeout(() => this.reconnectWS(), 2000); }
  }

  async startPeer(saved) {
    await loadPeer();
    this.mode = 'peer';
    for (let i = 0; i < 6 && !this.peer; i++) {
      const code = i === 0 && saved ? saved : randomCode();
      try {
        await new Promise((res, rej) => {
          const p = new window.Peer(PEER_PREFIX + code, { debug: 0 });
          const t = setTimeout(() => { p.destroy(); rej(new Error('timeout')); }, 12000);
          p.on('open', () => { clearTimeout(t); this.peer = p; this.code = code; res(); });
          p.on('error', (err) => {
            if (!this.peer) { clearTimeout(t); p.destroy(); rej(err); }
            else console.warn('peer', err.type);
          });
        });
      } catch (e) {
        if (e.type !== 'unavailable-id' && i > 1) throw new Error('Fikk ikke kontakt med tilkoblingstjenesten. Sjekk internett.');
      }
    }
    if (!this.peer) throw new Error('Fikk ikke laget et spillrom');
    this.remember();
    this.peer.on('connection', (conn) => {
      const pid = String(conn.metadata?.pid || conn.peer);
      conn.on('open', () => {
        const old = this.conns.get(pid);
        this.conns.set(pid, conn);
        if (old && old !== conn) old.close();
        this.emit('join', pid);
      });
      conn.on('data', (d) => { try { this.emit('msg', pid, typeof d === 'string' ? JSON.parse(d) : d); } catch {} });
      conn.on('close', () => { if (this.conns.get(pid) === conn) { this.conns.delete(pid); this.emit('leave', pid); } });
    });
    this.peer.on('disconnected', () => { this.emit('status', 'lost'); setTimeout(() => { try { this.peer.reconnect(); } catch {} }, 1000); });
    this.peer.on('open', () => this.emit('status', 'ok'));
    this.emit('status', 'ok');
    return this.code;
  }

  send(pid, d) {
    if (this.mode === 'ws') { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'to', pid, d })); }
    else { const c = this.conns.get(pid); if (c?.open) c.send(JSON.stringify(d)); }
  }
  broadcast(d) {
    if (this.mode === 'ws') { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'all', d })); }
    else { const s = JSON.stringify(d); for (const c of this.conns.values()) if (c.open) c.send(s); }
  }
  kick(pid) {
    if (this.mode === 'ws') { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'kick', pid })); }
    else { const c = this.conns.get(pid); if (c) { try { c.send(JSON.stringify({ t: 'kicked' })); } catch {} setTimeout(() => c.close(), 200); } }
  }
}

// ---------------------------------------------------------- Spiller (mobil)
export class PlayerNet {
  constructor() { this.h = {}; }
  on(ev, fn) { this.h[ev] = fn; return this; }
  emit(ev, ...a) { this.h[ev]?.(...a); }

  async join(code, pid) {
    this.code = code; this.pid = pid; this.closed = false;
    let ws = null;
    try { ws = await openWS(); } catch {}
    if (ws) return this.joinWS(ws);
    return this.joinPeer();
  }

  joinWS(ws) {
    this.mode = 'ws'; this.ws = ws;
    return new Promise((res, rej) => {
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.t === 'joined') res();
        else if (m.t === 'error') { rej(new Error(m.msg)); ws.onclose = null; ws.close(); }
        else if (m.t === 'm') this.emit('msg', m.d);
        else if (m.t === 'hostgone') this.emit('hostgone');
        else if (m.t === 'kicked') { this.closed = true; this.emit('kicked'); }
      };
      ws.onclose = () => { if (this.ws === ws && !this.closed) this.emit('close'); };
      ws.send(JSON.stringify({ t: 'join', code: this.code, pid: this.pid }));
    });
  }

  async joinPeer() {
    await loadPeer();
    this.mode = 'peer';
    if (!this.peer || this.peer.destroyed) {
      this.peer = await new Promise((res, rej) => {
        const p = new window.Peer({ debug: 0 });
        const t = setTimeout(() => rej(new Error('Fikk ikke kontakt med tilkoblingstjenesten')), 12000);
        p.on('open', () => { clearTimeout(t); res(p); });
        p.on('error', (e) => { clearTimeout(t); rej(e); });
      });
    }
    return new Promise((res, rej) => {
      const conn = this.peer.connect(PEER_PREFIX + this.code, { metadata: { pid: this.pid }, reliable: true });
      const t = setTimeout(() => rej(new Error('Fant ikke noe spill med koden ' + this.code)), 10000);
      const onErr = (e) => { if (e.type === 'peer-unavailable') { clearTimeout(t); rej(new Error('Fant ikke noe spill med koden ' + this.code)); } };
      this.peer.on('error', onErr);
      conn.on('open', () => { clearTimeout(t); this.peer.off('error', onErr); this.conn = conn; res(); });
      conn.on('data', (d) => {
        let m; try { m = typeof d === 'string' ? JSON.parse(d) : d; } catch { return; }
        if (m.t === 'kicked') { this.closed = true; this.emit('kicked'); } else this.emit('msg', m);
      });
      conn.on('close', () => { if (this.conn === conn && !this.closed) this.emit('close'); });
    });
  }

  send(d) {
    if (this.mode === 'ws') { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'm', d })); }
    else if (this.conn?.open) this.conn.send(JSON.stringify(d));
  }
}
