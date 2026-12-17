// 2,5D-tegning av banen: skrånende ovenfra-kamera, "sprite stacking" for biler og ting.
import { SURF, buildSprite, SPRITE_SCALE, shade } from './shared.js';
import { rng } from './game.js';

export const TILT = 0.72; // hvor mye bakken klemmes sammen vertikalt
const ZK = 0.8;           // hvor mye høyde løfter ting oppover på skjermen

const GROUND_TINT = { city: '#62a842', forest: '#3d7a2c', mixed: '#5a9a3a', beach: '#f2e0b0', desert: '#ecd39c', mountain: '#f5f8fc' };

function makeTex(key, base) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), r = rng(key.length * 977 + base.charCodeAt(1) * 31 + base.charCodeAt(3));
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  const dot = (x, y, w, h, col) => {
    g.fillStyle = col;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) g.fillRect(x + ox, y + oy, w, h);
  };
  const blob = (x, y, rad, col) => {
    g.fillStyle = col;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.arc(x + ox, y + oy, rad, 0, 7); g.fill(); }
  };
  if (key === 'asfalt') {
    for (let i = 0; i < 2600; i++) dot(r() * S, r() * S, 2, 2, shade(base, (r() - 0.5) * 0.35));
  } else if (key === 'grus') {
    for (let i = 0; i < 900; i++) dot(r() * S, r() * S, 2, 2, shade(base, (r() - 0.5) * 0.5));
    for (let i = 0; i < 160; i++) blob(r() * S, r() * S, 1.5 + r() * 2.5, shade(base, (r() - 0.4) * 0.6));
  } else if (key === 'sand' || key === 'strand') {
    g.lineWidth = 3;
    for (let row = 0; row < 12; row++) {
      g.strokeStyle = shade(base, row % 2 ? 0.1 : -0.07);
      g.beginPath();
      for (let x = 0; x <= S; x += 8) g.lineTo(x, row * 21 + Math.sin((x / S) * Math.PI * 4 + row) * 5);
      g.stroke();
    }
    for (let i = 0; i < 700; i++) dot(r() * S, r() * S, 2, 2, shade(base, (r() - 0.5) * 0.25));
  } else if (key === 'gjorme') {
    for (let i = 0; i < 70; i++) blob(r() * S, r() * S, 6 + r() * 16, shade(base, (r() - 0.5) * 0.35));
    for (let i = 0; i < 18; i++) blob(r() * S, r() * S, 3 + r() * 6, 'rgba(160,190,210,.18)');
  } else if (key === 'gress') {
    for (let i = 0; i < 1800; i++) dot(r() * S, r() * S, 2, 4, shade(base, (r() - 0.5) * 0.3));
    for (let i = 0; i < 30; i++) blob(r() * S, r() * S, 8 + r() * 14, shade(base, (r() - 0.5) * 0.12) + '');
    for (let i = 0; i < 900; i++) dot(r() * S, r() * S, 2, 3, shade(base, (r() - 0.5) * 0.3));
  } else if (key === 'is') {
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2;
    for (let i = 0; i < 26; i++) { const x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + r() * 40, y + (r() - .5) * 20); g.stroke(); }
    g.strokeStyle = 'rgba(80,140,180,.35)'; g.lineWidth = 1.2;
    for (let i = 0; i < 10; i++) { let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - .5) * 40; y += (r() - .5) * 40; g.lineTo(x, y); } g.stroke(); }
  } else if (key === 'sno') {
    for (let i = 0; i < 60; i++) blob(r() * S, r() * S, 8 + r() * 18, shade('#dfe8f2', (r() - 0.5) * 0.08));
    for (let i = 0; i < 500; i++) dot(r() * S, r() * S, 2, 2, '#ffffff');
  } else if (key === 'vann') {
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 40; i++) { const x = r() * S, y = r() * S; g.beginPath(); g.arc(x, y, 10 + r() * 10, 3.6, 5.8); g.stroke(); }
  }
  return c;
}

export class Renderer {
  constructor(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.cam = { x: 1000, y: 700, z: 0.5 }; this.sprites = new Map(); this.pats = new Map(); this.t = 0;
    this.resize();
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.cv.clientWidth || innerWidth, h = this.cv.clientHeight || innerHeight;
    this.dpr = dpr; this.W = w; this.H = h;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
  }
  pat(key, base) {
    const k = key + base;
    if (!this.pats.has(k)) {
      const p = this.ctx.createPattern(makeTex(key, base), 'repeat');
      try { p.setTransform(new DOMMatrix().scale(0.5)); } catch {}
      this.pats.set(k, p);
    }
    return this.pats.get(k);
  }
  sprite(c) {
    const k = c.veh + c.color + c.stripe;
    if (!this.sprites.has(k)) this.sprites.set(k, buildSprite(c.veh, c.color, c.stripe));
    return this.sprites.get(k);
  }

  setTrack(T) {
    this.T = T;
    const { N, xs, ys, tx, ty, W } = T;
    const center = new Path2D();
    center.moveTo(xs[0], ys[0]);
    for (let i = 1; i < N; i++) center.lineTo(xs[i], ys[i]);
    center.closePath();
    this.center = center;
    // sammenhengende strekk med samme underlag
    let start = 0;
    while (start < N && T.surf[start] === T.surf[(start - 1 + N) % N]) start++;
    if (start >= N) start = 0;
    const runs = [];
    let a = start;
    for (let k = 1; k <= N; k++) {
      const i = (start + k) % N;
      if (k === N || T.surf[i] !== T.surf[a]) { runs.push({ a, len: (i - a + N) % N || N, s: T.surf[a] }); a = i; }
    }
    this.runs = runs.map((r) => {
      const poly = new Path2D(), le = new Path2D(), ri = new Path2D(), h = W / 2;
      const idx = [];
      for (let k = 0; k <= r.len; k++) idx.push((r.a + k) % N);
      idx.forEach((i, k) => { const x = xs[i] + ty[i] * h, y = ys[i] - tx[i] * h; k ? (poly.lineTo(x, y), le.lineTo(x, y)) : (poly.moveTo(x, y), le.moveTo(x, y)); });
      for (let k = idx.length - 1; k >= 0; k--) { const i = idx[k]; poly.lineTo(xs[i] - ty[i] * h, ys[i] + tx[i] * h); }
      poly.closePath();
      idx.forEach((i, k) => { const x = xs[i] - ty[i] * h, y = ys[i] + tx[i] * h; k ? ri.lineTo(x, y) : ri.moveTo(x, y); });
      const mid = new Path2D();
      idx.forEach((i, k) => (k ? mid.lineTo(xs[i], ys[i]) : mid.moveTo(xs[i], ys[i])));
      return { poly, le, ri, mid, s: r.s };
    });
    const g = T.def.ground;
    this.groundBase = GROUND_TINT[T.def.theme] || SURF[g].base;
    // minikart
    this.mini = [];
    for (let i = 0; i < N; i += 4) this.mini.push([xs[i], ys[i]]);
    this.fitZ = null;
  }

  // ------------------------------------------------------------ kamera
  fitZoom() {
    const b = this.T.bbox;
    return Math.min(this.W / (b.x1 - b.x0), this.H / ((b.y1 - b.y0 + 60) * TILT)) * 0.97;
  }
  updateCamera(cars, dt, mode = 'race') {
    const b = this.T.bbox, fit = this.fitZoom();
    let tx = (b.x0 + b.x1) / 2, ty = (b.y0 + b.y1) / 2 + 20, tz = fit;
    if (mode === 'race' && cars.length) {
      const act = cars.filter((c) => !c.finished);
      const list = act.length ? act : cars;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const c of list) {
        const px = c.x + c.vx * 0.45, py = c.y + c.vy * 0.45;
        x0 = Math.min(x0, c.x, px); x1 = Math.max(x1, c.x, px); y0 = Math.min(y0, c.y, py); y1 = Math.max(y1, c.y, py);
      }
      const pad = 300;
      x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
      const maxZ = Math.min(this.W / 1050, this.H / (700 * TILT));
      tz = Math.min(this.W / (x1 - x0), this.H / ((y1 - y0) * TILT));
      tz = Math.max(fit, Math.min(tz, Math.max(maxZ, fit)));
      tx = (x0 + x1) / 2; ty = (y0 + y1) / 2;
      const hw = this.W / 2 / tz, hh = this.H / 2 / (tz * TILT);
      const cx0 = b.x0 + hw, cx1 = b.x1 - hw, cy0 = b.y0 + hh - 40, cy1 = b.y1 - hh + 40;
      tx = cx0 > cx1 ? (b.x0 + b.x1) / 2 : Math.max(cx0, Math.min(cx1, tx));
      ty = cy0 > cy1 ? (b.y0 + b.y1) / 2 : Math.max(cy0, Math.min(cy1, ty));
    }
    const cam = this.cam, k = dt < 0 ? 1 : Math.min(1, dt * 2.2);
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
    cam.z = Math.exp(Math.log(cam.z) + (Math.log(tz) - Math.log(cam.z)) * Math.min(1, dt < 0 ? 1 : dt * 1.4));
    this.zoomedIn = cam.z > fit * 1.3;
  }

  // ------------------------------------------------------------ tegning
  draw(race, dt, opts = {}) {
    this.t += dt;
    const T = this.T, ctx = this.ctx, cam = this.cam, dpr = this.dpr;
    const z = cam.z * dpr, Wd = this.cv.width, Hd = this.cv.height;
    const E = Wd / 2 - cam.x * z, F = Hd / 2 - cam.y * z * TILT;
    const sx = (x) => x * z + E, sy = (y) => y * z * TILT + F;
    const vx0 = cam.x - this.W / 2 / cam.z - 40, vx1 = cam.x + this.W / 2 / cam.z + 40;
    const vy0 = cam.y - this.H / 2 / (cam.z * TILT) - 80, vy1 = cam.y + this.H / 2 / (cam.z * TILT) + 120;
    const vis = (x, y, m = 60) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;

    ctx.setTransform(z, 0, 0, z * TILT, E, F);
    ctx.lineJoin = 'round';
    // bakke
    ctx.fillStyle = this.pat(T.def.ground, this.groundBase);
    ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);
    // vann
    for (const [cx, cy, rx, ry] of T.water) {
      ctx.beginPath(); ctx.ellipse(cx, cy, rx + 14, ry + 14, 0, 0, 7);
      ctx.fillStyle = T.def.ground === 'sno' ? '#dfeaf3' : '#e8d9a8'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7);
      ctx.fillStyle = T.def.theme === 'mountain' ? '#bfe3f4' : '#2f8fc9'; ctx.fill();
      ctx.fillStyle = this.pat('vann', '#2f8fc9'); ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 4; ctx.stroke();
    }
    // vegg (dekkbarriere)
    const L = T.limit;
    ctx.lineWidth = 2 * L + 22; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.stroke(this.center);
    ctx.lineWidth = 2 * L + 16; ctx.strokeStyle = '#d23a3a'; ctx.stroke(this.center);
    ctx.setLineDash([18, 18]); ctx.strokeStyle = '#f4f4f4'; ctx.stroke(this.center); ctx.setLineDash([]);
    // skulder (kjørbar, men tregere)
    ctx.lineWidth = 2 * L; ctx.strokeStyle = this.pat(T.def.ground, shade(this.groundBase, 0.05)); ctx.stroke(this.center);
    ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 2 * L - 4; ctx.globalAlpha = 0.4; ctx.stroke(this.center); ctx.globalAlpha = 1;
    ctx.strokeStyle = this.pat(T.def.ground, shade(this.groundBase, 0.05)); ctx.lineWidth = 2 * L - 10; ctx.stroke(this.center);
    // kjørebane
    for (const r of this.runs) { ctx.fillStyle = this.pat(r.s, SURF[r.s].base); ctx.fill(r.poly); }
    for (const r of this.runs) {
      if (r.s === 'asfalt') {
        ctx.lineWidth = 7; ctx.strokeStyle = '#f2f2f2'; ctx.stroke(r.le); ctx.stroke(r.ri);
        ctx.setLineDash([14, 14]); ctx.strokeStyle = '#d23a3a'; ctx.stroke(r.le); ctx.stroke(r.ri); ctx.setLineDash([]);
      } else {
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.stroke(r.le); ctx.stroke(r.ri);
      }
    }
    // midtlinje på asfalt
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([26, 30]);
    for (const r of this.runs) if (r.s === 'asfalt') ctx.stroke(r.mid);
    ctx.setLineDash([]);
    // flekker
    for (const p of T.patches) {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7);
      ctx.fillStyle = this.pat(p.s, SURF[p.s].base); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.15)'; ctx.stroke();
    }
    // start/mål
    {
      const i = 0, h = T.W / 2, nx = -T.ty[i], ny = T.tx[i], fx = T.tx[i], fy = T.ty[i], sq = T.W / 10;
      for (let a = 0; a < 10; a++) for (let b = 0; b < 2; b++) {
        const o = -h + a * sq, f = (b - 1) * sq;
        ctx.fillStyle = (a + b) % 2 ? '#111' : '#fff';
        ctx.beginPath();
        const px = T.xs[i] + nx * o + fx * f, py = T.ys[i] + ny * o + fy * f;
        ctx.moveTo(px, py); ctx.lineTo(px + nx * sq, py + ny * sq); ctx.lineTo(px + nx * sq + fx * sq, py + ny * sq + fy * sq); ctx.lineTo(px + fx * sq, py + fy * sq);
        ctx.fill();
      }
    }
    // sladdemerker
    if (race) {
      ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      const byCol = new Map();
      for (const s of race.skids) { if (!byCol.has(s.c)) byCol.set(s.c, []); byCol.get(s.c).push(s); }
      for (const [col, list] of byCol) {
        ctx.strokeStyle = col; ctx.beginPath();
        for (const s of list) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); }
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      // oljesøl
      for (const o of race.oils) {
        const a = Math.min(1, o.life / 2);
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.ellipse(o.x, o.y, o.r * 1.1, o.r * 0.9, o.rot, 0, 7); ctx.fillStyle = '#121318'; ctx.fill();
        ctx.beginPath(); ctx.ellipse(o.x - 6, o.y - 4, o.r * 0.55, o.r * 0.3, o.rot, 0, 7);
        const gr = ctx.createLinearGradient(o.x - 20, o.y, o.x + 20, o.y);
        gr.addColorStop(0, 'rgba(123,77,255,.6)'); gr.addColorStop(0.5, 'rgba(46,196,241,.5)'); gr.addColorStop(1, 'rgba(126,217,87,.5)');
        ctx.fillStyle = gr; ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    // skygger
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath();
    const shadow = (x, y, rx, ry) => { ctx.moveTo(x + rx, y); ctx.ellipse(x, y, rx, ry, 0, 0, 7); };
    for (const p of T.props) if (vis(p.x, p.y)) {
      const s = p.s, R = { gran: 16, snogran: 16, lauv: 20, busk: 11, stein: 10, kaktus: 8, palme: 14, dekk: 10, kjegle: 5, snomann: 10, parasoll: 15 }[p.type];
      if (R) shadow(p.x + 7, p.y + 6, R * s, R * s * 0.8);
    }
    if (race) for (const c of race.cars) { const r = c.V.r; shadow(c.x + 5, c.y + 7, r * 1.35, r * 0.95); }
    ctx.fill();

    // --------------------------------------------------- objekter (sortert)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const objs = [];
    for (const p of T.props) if (vis(p.x, p.y, 150)) objs.push({ y: p.y, k: 'p', o: p });
    if (race) {
      for (const c of race.cars) objs.push({ y: c.y, k: 'c', o: c });
      if (race.opts.items) for (const b of T.boxes) if (b.alive && vis(b.x, b.y)) objs.push({ y: b.y, k: 'b', o: b });
      for (const r of race.rockets) objs.push({ y: r.y, k: 'r', o: r });
    } else if (opts.preview) for (const c of opts.preview) objs.push({ y: c.y, k: 'c', o: c });
    objs.push({ y: T.ys[0] + T.W * 0.3, k: 'g' });
    objs.sort((a, b) => a.y - b.y);
    for (const ob of objs) {
      if (ob.k === 'p') this.prop(ob.o, sx(ob.o.x), sy(ob.o.y), z);
      else if (ob.k === 'c') this.car(ob.o, sx(ob.o.x), sy(ob.o.y), z);
      else if (ob.k === 'b') this.box(ob.o, sx(ob.o.x), sy(ob.o.y), z);
      else if (ob.k === 'r') this.rocket(ob.o, sx(ob.o.x), sy(ob.o.y), z);
      else if (ob.k === 'g') this.gate(sx, sy, z);
    }
    // partikler
    if (race) {
      for (const p of race.particles) {
        if (!vis(p.x, p.y)) continue;
        const a = Math.max(0, p.life / p.max), X = sx(p.x), Y = sy(p.y) - p.z * z * ZK;
        let size = p.size * z;
        if (p.k === 'fire') { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.fillStyle = p.col; size *= 0.6 + a * 0.6; }
        else if (p.k === 'smoke' || p.k === 'dust') { ctx.globalAlpha = a * 0.5; ctx.fillStyle = p.col; size *= 1.6 - a * 0.8; }
        else if (p.k === 'splat') { ctx.globalAlpha = a * 0.8; ctx.fillStyle = p.col; }
        else { ctx.globalAlpha = Math.min(1, a * 2); ctx.fillStyle = p.col; }
        ctx.beginPath(); ctx.arc(X, Y, Math.max(0.5, size), 0, 7); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
      // navnelapper
      const fs = Math.round(Math.max(11, Math.min(20, this.H / 42)) * dpr);
      ctx.font = `700 ${fs}px Rubik, system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const c of race.cars) {
        const sp = this.sprite(c), X = sx(c.x), Y = sy(c.y) - (sp.layers.length + 10) * z * ZK - fs * 0.9;
        const label = (race.phase !== 'countdown' && !c.finished ? (c.rank + 1) + '. ' : c.finished ? '🏁 ' : '') + c.name;
        const w = ctx.measureText(label).width + fs * 0.8;
        ctx.fillStyle = 'rgba(15,16,20,.72)';
        rrect(ctx, X - w / 2, Y - fs * 0.65, w, fs * 1.3, fs * 0.35); ctx.fill();
        ctx.fillStyle = c.color; rrect(ctx, X - w / 2, Y + fs * 0.45, w, fs * 0.2, 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(label, X, Y);
      }
      if (this.zoomedIn) this.minimap(race);
    }
    // vignett
    const vg = ctx.createRadialGradient(Wd / 2, Hd / 2, Math.min(Wd, Hd) * 0.45, Wd / 2, Hd / 2, Math.max(Wd, Hd) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, Wd, Hd);
  }

  car(c, X, Y, z) {
    const ctx = this.ctx, sp = this.sprite(c);
    const lift = c.V && c.veh === 'hover' ? (3 + Math.sin(this.t * 6 + X) * 1) * z * ZK : 0;
    const bob = c.speed > 30 && c.surf && c.surf !== 'asfalt' && c.veh !== 'hover' ? Math.sin(this.t * 40 + X) * 0.6 * z : 0;
    const cs = Math.cos(c.h), sn = Math.sin(c.h), k = z / SPRITE_SCALE;
    if (c.boostT > 0) {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(X, Y, 0, X, Y, 34 * z);
      g.addColorStop(0, 'rgba(255,190,60,.5)'); g.addColorStop(1, 'rgba(255,120,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(X, Y, 34 * z, 34 * z * TILT, 0, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    for (let i = 0; i < sp.layers.length; i++) {
      ctx.setTransform(cs * k, sn * k * TILT, -sn * k, cs * k * TILT, X, Y - i * z * ZK - lift + bob);
      ctx.drawImage(sp.layers[i], -sp.ox, -sp.oy);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (c.shieldT > 0) {
      const r = (c.V.r + 12) * z, pulse = 1 + Math.sin(this.t * 8) * 0.05, fade = c.shieldT < 1.5 ? (Math.sin(this.t * 25) > 0 ? 1 : 0.3) : 1;
      ctx.globalAlpha = fade;
      ctx.beginPath(); ctx.ellipse(X, Y - sp.layers.length * z * ZK * 0.45, r * pulse, r * pulse * 0.82, 0, 0, 7);
      ctx.fillStyle = 'rgba(46,196,241,.18)'; ctx.fill();
      ctx.lineWidth = 2.5 * z; ctx.strokeStyle = 'rgba(160,235,255,.9)'; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (c.stunT > 0) {
      const top = Y - (sp.layers.length + 6) * z * ZK;
      for (let i = 0; i < 3; i++) {
        const a = this.t * 6 + i * 2.1;
        star(ctx, X + Math.cos(a) * 12 * z, top + Math.sin(a) * 4 * z, 4 * z, '#ffd23f');
      }
    }
    if (c.oilT > 0) {
      ctx.fillStyle = 'rgba(30,30,40,.6)';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(X + Math.cos(this.t * 9 + i * 2) * 10 * z, Y - 8 * z + Math.sin(this.t * 9 + i * 2) * 4 * z, 2.5 * z, 0, 7); ctx.fill(); }
    }
  }

  box(b, X, Y, z) {
    const ctx = this.ctx, t = this.t, bob = (6 + Math.sin(t * 3 + b.x) * 2.5) * z * ZK, rot = t * 1.6 + b.x * 0.01;
    const cs = Math.cos(rot), sn = Math.sin(rot), s = 9;
    const hue = (t * 80 + b.x) % 360;
    for (let i = 0; i < 9; i++) {
      ctx.setTransform(cs * z, sn * z * TILT, -sn * z, cs * z * TILT, X, Y - bob - i * z * ZK * 2);
      ctx.fillStyle = i === 8 ? `hsl(${hue},90%,70%)` : `hsl(${hue},80%,${35 + i * 3}%)`;
      ctx.fillRect(-s, -s, s * 2, s * 2);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(13 * z)}px Rubik, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', X, Y - bob - 16 * z * ZK);
  }

  rocket(r, X, Y, z) {
    const ctx = this.ctx, cs = Math.cos(r.h), sn = Math.sin(r.h);
    for (let i = 0; i < 4; i++) {
      ctx.setTransform(cs * z, sn * z * TILT, -sn * z, cs * z * TILT, X, Y - (8 + i) * z * ZK);
      ctx.fillStyle = i === 3 ? '#ffffff' : '#c9ced6'; ctx.fillRect(-9, -3, 14, 6);
      ctx.fillStyle = '#e63946'; ctx.fillRect(5, -3, 5, 6);
      if (i < 2) { ctx.fillStyle = '#e63946'; ctx.fillRect(-9, -6, 4, 12); }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  gate(sx, sy, z) {
    const T = this.T, ctx = this.ctx, i = 0, h = T.W / 2 + 14;
    const ax = T.xs[i] + T.ty[i] * h, ay = T.ys[i] - T.tx[i] * h, bx = T.xs[i] - T.ty[i] * h, by = T.ys[i] + T.tx[i] * h;
    const H = 62 * z * ZK, A = [sx(ax), sy(ay)], B = [sx(bx), sy(by)];
    ctx.fillStyle = '#2b2d33';
    ctx.fillRect(A[0] - 3 * z, A[1] - H, 6 * z, H); ctx.fillRect(B[0] - 3 * z, B[1] - H, 6 * z, H);
    const bh = 15 * z;
    ctx.beginPath(); ctx.moveTo(A[0], A[1] - H); ctx.lineTo(B[0], B[1] - H); ctx.lineTo(B[0], B[1] - H + bh); ctx.lineTo(A[0], A[1] - H + bh); ctx.closePath();
    ctx.fillStyle = '#16171c'; ctx.fill();
    const n = 16;
    for (let k = 0; k < n; k++) for (let r = 0; r < 2; r++) {
      if ((k + r) % 2) continue;
      const f0 = k / n, f1 = (k + 1) / n;
      const p = (f, rr) => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f - H + rr * bh / 2];
      const q0 = p(f0, r), q1 = p(f1, r), q2 = p(f1, r + 1), q3 = p(f0, r + 1);
      ctx.beginPath(); ctx.moveTo(...q0); ctx.lineTo(...q1); ctx.lineTo(...q2); ctx.lineTo(...q3); ctx.fillStyle = '#f4f4f4'; ctx.fill();
    }
  }

  prop(p, X, Y, z) {
    const ctx = this.ctx, s = p.s * z, zk = ZK;
    const ell = (y, rx, col, rim) => {
      ctx.beginPath(); ctx.ellipse(X, Y - y * s * zk, rx * s, rx * s * TILT, 0, 0, 7);
      ctx.fillStyle = col; ctx.fill();
      if (rim) { ctx.lineWidth = Math.max(1, s * 1.2); ctx.strokeStyle = rim; ctx.stroke(); }
    };
    const trunk = (h, w, col) => { ctx.fillStyle = col; ctx.fillRect(X - w * s / 2, Y - h * s * zk, w * s, h * s * zk); };
    switch (p.type) {
      case 'gran': case 'snogran': {
        trunk(10, 5, '#5b3a22');
        const greens = ['#1f4d2b', '#28603a', '#317248', '#3c8556'];
        for (let k = 0; k < 4; k++) {
          ell(8 + k * 9, 17 - k * 3.8, greens[k], 'rgba(0,0,0,.25)');
          if (p.type === 'snogran') ell(10 + k * 9, (17 - k * 3.8) * 0.65, '#f4f8fb');
        }
        ell(44, 3, p.type === 'snogran' ? '#ffffff' : '#4b9a63');
        break;
      }
      case 'lauv': {
        trunk(16, 6, '#6b4428');
        const col = ['#3f8a3a', '#4f9c3f', '#2f7a3a'][Math.floor(p.v * 3)];
        ctx.fillStyle = shade(col, -0.25);
        for (const [dx, dy, r] of [[-7, 20, 12], [8, 22, 12], [0, 30, 13]]) { ctx.beginPath(); ctx.arc(X + dx * s, Y - dy * s * zk, r * s, 0, 7); ctx.fill(); }
        ctx.fillStyle = col;
        for (const [dx, dy, r] of [[-6, 23, 10], [7, 25, 10], [0, 33, 11]]) { ctx.beginPath(); ctx.arc(X + dx * s, Y - dy * s * zk, r * s, 0, 7); ctx.fill(); }
        ctx.fillStyle = shade(col, 0.25); ctx.beginPath(); ctx.arc(X - 3 * s, Y - 37 * s * zk, 5 * s, 0, 7); ctx.fill();
        break;
      }
      case 'busk': {
        const col = this.T.def.theme === 'desert' ? '#8a8f4a' : '#3f8a3a';
        for (const [dx, dy, r, f] of [[-5, 4, 8, -0.2], [5, 5, 8, -0.1], [0, 8, 8, 0.1]]) { ctx.fillStyle = shade(col, f); ctx.beginPath(); ctx.arc(X + dx * s, Y - dy * s * zk, r * s, 0, 7); ctx.fill(); }
        break;
      }
      case 'stein': {
        const col = this.T.def.theme === 'desert' ? '#b07a52' : '#8a8f99';
        ell(2, 11, shade(col, -0.3)); ell(5, 10, col); ell(8, 7, shade(col, 0.18));
        if (this.T.def.theme === 'mountain') ell(9, 5, '#ffffff');
        break;
      }
      case 'kaktus': {
        const g = '#3e8a4a', h = 30 + p.v * 14;
        ctx.fillStyle = g; rrect(ctx, X - 4 * s, Y - h * s * zk, 8 * s, h * s * zk, 4 * s); ctx.fill();
        ctx.fillStyle = shade(g, 0.15); rrect(ctx, X - 1.5 * s, Y - h * s * zk + 2 * s, 2.5 * s, h * s * zk - 6 * s, 2 * s); ctx.fill();
        ctx.fillStyle = g;
        rrect(ctx, X - 13 * s, Y - (h * 0.75) * s * zk, 6 * s, 14 * s * zk, 3 * s); ctx.fill();
        ctx.fillRect(X - 10 * s, Y - (h * 0.45) * s * zk, 7 * s, 4 * s);
        rrect(ctx, X + 7 * s, Y - (h * 0.9) * s * zk, 6 * s, 16 * s * zk, 3 * s); ctx.fill();
        ctx.fillRect(X + 3 * s, Y - (h * 0.55) * s * zk, 7 * s, 4 * s);
        break;
      }
      case 'palme': {
        ctx.strokeStyle = '#8a6239'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
        const tx = X + 8 * s, ty = Y - 46 * s * zk;
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.quadraticCurveTo(X - 2 * s, Y - 25 * s * zk, tx, ty); ctx.stroke(); ctx.lineCap = 'butt';
        for (let k = 0; k < 7; k++) {
          const a = k / 7 * Math.PI * 2 + p.rot;
          ctx.beginPath(); ctx.ellipse(tx + Math.cos(a) * 11 * s, ty + Math.sin(a) * 6 * s, 13 * s, 4 * s, a, 0, 7);
          ctx.fillStyle = k % 2 ? '#2f8a3f' : '#3ea24e'; ctx.fill();
        }
        ctx.fillStyle = '#6b4a2a'; ctx.beginPath(); ctx.arc(tx, ty, 3.5 * s, 0, 7); ctx.fill();
        break;
      }
      case 'parasoll': {
        ctx.fillStyle = '#ddd'; ctx.fillRect(X - 1 * s, Y - 26 * s * zk, 2 * s, 26 * s * zk);
        const cols = [['#e63946', '#fff'], ['#2ec4f1', '#fff'], ['#ffd23f', '#ff7b25']][Math.floor(p.v * 3)];
        for (let k = 0; k < 8; k++) {
          ctx.beginPath(); ctx.moveTo(X, Y - 30 * s * zk);
          ctx.ellipse(X, Y - 26 * s * zk, 16 * s, 16 * s * TILT, 0, k / 8 * Math.PI * 2, (k + 1) / 8 * Math.PI * 2);
          ctx.closePath(); ctx.fillStyle = cols[k % 2]; ctx.fill();
        }
        break;
      }
      case 'dekk': {
        for (let k = 0; k < 3; k++) { ell(k * 4 + 2, 9, '#1c1d22', '#3a3c44'); }
        ell(12.2, 4, '#0d0d10');
        break;
      }
      case 'kjegle': {
        ctx.fillStyle = '#ff7b25';
        ctx.beginPath(); ctx.moveTo(X - 5 * s, Y); ctx.lineTo(X + 5 * s, Y); ctx.lineTo(X, Y - 16 * s * zk); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(X - 3 * s, Y - 8 * s * zk, 6 * s, 2.5 * s);
        break;
      }
      case 'snomann': {
        ell(5, 10, '#f4f8fb', '#cdd8e3'); ell(16, 7.5, '#ffffff', '#cdd8e3'); ell(25, 5.5, '#ffffff', '#cdd8e3');
        ctx.fillStyle = '#ff7b25'; ctx.fillRect(X, Y - 26 * s * zk, 6 * s, 2 * s);
        ctx.fillStyle = '#e63946'; ctx.fillRect(X - 6 * s, Y - 21 * s * zk, 12 * s, 2.5 * s);
        break;
      }
      case 'hus': case 'tribune': {
        const big = p.type === 'tribune', w = (big ? 190 : 60) * s, d = (big ? 50 : 44) * s * TILT, h = (big ? 34 : 40) * s * zk;
        const roof = big ? '#3a6ff7' : ['#c0533a', '#4a6fa5', '#7a7f8c', '#d1a33a'][Math.floor(p.v * 4)];
        const wall = big ? '#9aa5b1' : ['#f1e4c8', '#e8eef2', '#f5d6c6', '#dfe7d3'][Math.floor(p.v * 4)];
        ctx.fillStyle = shade(wall, -0.12); ctx.fillRect(X - w / 2, Y - h, w, h);
        if (big) {
          const cols = ['#e63946', '#ffd23f', '#2ec4f1', '#7ed957', '#fff', '#ff8fab'];
          for (let r = 0; r < 3; r++) for (let k = 0; k < 18; k++) {
            ctx.fillStyle = cols[(k * 7 + r * 3) % cols.length];
            ctx.beginPath(); ctx.arc(X - w / 2 + (k + 0.5) * w / 18, Y - h + (r + 0.6) * h / 3.4 + Math.sin(this.t * 6 + k + r) * 1.2 * s, 2.6 * s, 0, 7); ctx.fill();
          }
        } else {
          ctx.fillStyle = '#5b8fb9';
          for (let k = 0; k < 3; k++) ctx.fillRect(X - w / 2 + (8 + k * 17) * s, Y - h + 10 * s, 9 * s, 9 * s);
        }
        ctx.fillStyle = roof; ctx.fillRect(X - w / 2 - 3 * s, Y - h - d, w + 6 * s, d);
        ctx.fillStyle = shade(roof, 0.15); ctx.fillRect(X - w / 2 - 3 * s, Y - h - d, w + 6 * s, d * 0.45);
        break;
      }
    }
  }

  minimap(race) {
    const ctx = this.ctx, T = this.T, dpr = this.dpr, b = T.bbox;
    const mw = Math.min(this.W * 0.2, 240) * dpr, mh = mw * ((b.y1 - b.y0) * TILT) / (b.x1 - b.x0);
    const ox = this.cv.width - mw - 14 * dpr, oy = this.cv.height - mh - 14 * dpr;
    const sc = mw / (b.x1 - b.x0);
    const mx = (x) => ox + (x - b.x0) * sc, my = (y) => oy + (y - b.y0) * sc * TILT;
    ctx.fillStyle = 'rgba(15,16,20,.6)'; rrect(ctx, ox - 8 * dpr, oy - 8 * dpr, mw + 16 * dpr, mh + 16 * dpr, 10 * dpr); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3 * dpr; ctx.lineJoin = 'round';
    ctx.beginPath(); this.mini.forEach(([x, y], i) => (i ? ctx.lineTo(mx(x), my(y)) : ctx.moveTo(mx(x), my(y)))); ctx.closePath(); ctx.stroke();
    for (const c of [...race.cars].reverse()) {
      ctx.fillStyle = c.color; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5 * dpr;
      ctx.beginPath(); ctx.arc(mx(c.x), my(c.y), 4.5 * dpr, 0, 7); ctx.fill(); ctx.stroke();
    }
  }
}

function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function star(ctx, x, y, r, col) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fillStyle = col; ctx.fill();
}
