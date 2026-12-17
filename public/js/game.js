// Spillmotor: bane-geometri, fysikk, våpen, AI og løpslogikk. Kjører kun på TV-en.
import { SURF, VEH } from './shared.js';

const SAMPLE = 8;
export const MAX_CHARGES = 3;
const BOOST_TIME = 1.6;
const STUN_TIME = 2.4;
const SHIELD_TIME = 8;

// ------------------------------------------------------------------ RNG
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------ banebygging
function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
}

function resample(pts, spacing) {
  const cum = [0], n = pts.length;
  for (let i = 1; i <= n; i++) { const a = pts[i - 1], b = pts[i % n]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = cum[n], N = Math.max(8, Math.round(L / spacing)), step = L / N, out = [];
  let j = 0;
  for (let i = 0; i < N; i++) {
    const d = i * step;
    while (cum[j + 1] < d) j++;
    const a = pts[j], b = pts[(j + 1) % n], f = (d - cum[j]) / (cum[j + 1] - cum[j] || 1);
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}

export function buildTrack(def) {
  const P = def.pts, n = P.length, dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    for (let k = 0; k < 60; k++) dense.push(cr(p0, p1, p2, p3, k / 60));
  }
  let pts = resample(dense, SAMPLE);
  for (let pass = 0; pass < (def.smooth ?? 4); pass++) {
    const m = pts.length, k = 5, out = [];
    for (let i = 0; i < m; i++) {
      let sx = 0, sy = 0;
      for (let o = -k; o <= k; o++) { const q = pts[(i + o + m) % m]; sx += q[0]; sy += q[1]; }
      out.push([sx / (2 * k + 1), sy / (2 * k + 1)]);
    }
    pts = resample(out, SAMPLE);
  }
  const N = pts.length;
  let L0 = 0;
  for (let i = 0; i < N; i++) { const a = pts[i], b = pts[(i + 1) % N]; L0 += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const step = L0 / N;
  const xs = new Float32Array(N), ys = new Float32Array(N);
  for (let i = 0; i < N; i++) { xs[i] = pts[i][0]; ys[i] = pts[i][1]; }
  const tx = new Float32Array(N), ty = new Float32Array(N), hd = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N;
    const dx = xs[b] - xs[a], dy = ys[b] - ys[a], l = Math.hypot(dx, dy) || 1;
    tx[i] = dx / l; ty[i] = dy / l; hd[i] = Math.atan2(dy, dx);
  }
  // krumning fremover (for AI)
  const curv = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let m = 0;
    for (let k = 4; k <= 40; k += 4) m = Math.max(m, Math.abs(angDiff(hd[(i + k) % N], hd[i])) * (1 - k / 60));
    curv[i] = m;
  }
  const W = def.width, limit = W / 2 + def.shoulder;
  // underlag per punkt
  const surf = new Array(N);
  const segs = [...def.surf].sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < N; i++) {
    const t = i / N; let s = segs[0][1];
    for (const sg of segs) if (t >= sg[0]) s = sg[1];
    surf[i] = s;
  }
  const at = (t, off) => { const i = Math.floor(((t % 1) + 1) % 1 * N); return [xs[i] - ty[i] * off, ys[i] + tx[i] * off, i]; };
  // normal (høyre side) = (-ty, tx)
  const patches = (def.patches || []).map(([t, off, r, s]) => { const [x, y] = at(t, off); return { x, y, r, s }; });
  const boxes = [];
  for (const t of def.boxes) for (const o of [-0.3, -0.1, 0.1, 0.3]) { const [x, y] = at(t, o * W); boxes.push({ x, y, t: 0, alive: true }); }

  let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
  for (let i = 0; i < N; i++) { bx0 = Math.min(bx0, xs[i]); by0 = Math.min(by0, ys[i]); bx1 = Math.max(bx1, xs[i]); by1 = Math.max(by1, ys[i]); }
  const bbox = { x0: bx0 - limit - 40, y0: by0 - limit - 40, x1: bx1 + limit + 40, y1: by1 + limit + 40 };

  const track = { def, N, L: L0, step, xs, ys, tx, ty, hd, curv, surf, W, limit, patches, boxes, bbox, water: def.water || [] };
  track.props = makeProps(track);
  return track;
}

export function nearestGlobal(T, x, y) {
  let best = 0, bd = 1e18;
  for (let i = 0; i < T.N; i++) { const dx = T.xs[i] - x, dy = T.ys[i] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
  return best;
}
export function nearestLocal(T, x, y, hint, win = 24) {
  let best = hint, bd = 1e18;
  for (let k = -win; k <= win; k++) {
    const i = (hint + k + T.N) % T.N, dx = T.xs[i] - x, dy = T.ys[i] - y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
// sideavstand (positiv = høyre)
export const lateral = (T, i, x, y) => (x - T.xs[i]) * -T.ty[i] + (y - T.ys[i]) * T.tx[i];

function inWater(T, x, y, pad = 0) {
  for (const [cx, cy, rx, ry] of T.water) {
    const dx = (x - cx) / (rx + pad), dy = (y - cy) / (ry + pad);
    if (dx * dx + dy * dy < 1) return true;
  }
  return false;
}

const THEME_PROPS = {
  city: [['lauv', 5], ['busk', 3], ['hus', 2], ['dekk', 1], ['kjegle', 1]],
  beach: [['palme', 5], ['busk', 2], ['stein', 1], ['parasoll', 2]],
  desert: [['kaktus', 5], ['stein', 4], ['busk', 1], ['dekk', 1]],
  forest: [['gran', 7], ['lauv', 2], ['stein', 2], ['busk', 2]],
  mountain: [['snogran', 6], ['stein', 3], ['snomann', 1]],
  mixed: [['gran', 3], ['lauv', 3], ['busk', 2], ['stein', 2], ['hus', 1], ['dekk', 1]],
};

function makeProps(T) {
  const r = rng(T.def.seed * 7919 + 13), list = THEME_PROPS[T.def.theme] || THEME_PROPS.mixed;
  const total = list.reduce((s, p) => s + p[1], 0);
  const pick = () => { let v = r() * total; for (const p of list) { if ((v -= p[1]) <= 0) return p[0]; } return list[0][0]; };
  const props = [], { x0, y0, x1, y1 } = T.bbox;
  const area = (x1 - x0) * (y1 - y0);
  const want = Math.round(area / 26000);
  for (let a = 0; a < want * 8 && props.length < want; a++) {
    const x = x0 - 150 + r() * (x1 - x0 + 300), y = y0 - 150 + r() * (y1 - y0 + 300);
    const i = nearestGlobal(T, x, y), d = Math.hypot(T.xs[i] - x, T.ys[i] - y);
    if (d < T.limit + 28) continue;
    if (d > T.limit + 260 && r() < 0.55) continue;
    if (inWater(T, x, y, 25)) continue;
    let ok = true;
    for (const p of props) if (Math.abs(p.x - x) < 34 && Math.abs(p.y - y) < 34) { ok = false; break; }
    if (!ok) continue;
    const type = pick();
    props.push({ x, y, type, s: 0.8 + r() * 0.5, rot: r() * Math.PI * 2, v: r() });
  }
  // tribune ved start
  const i0 = 6, side = T.limit + 55;
  const gx = T.xs[i0] - T.ty[i0] * -side, gy = T.ys[i0] + T.tx[i0] * -side;
  props.push({ x: gx, y: gy, type: 'tribune', s: 1, rot: T.hd[i0], v: 0 });
  return props.filter((p) => p.type !== 'tribune' ? Math.hypot(p.x - gx, p.y - gy) > 130 : true);
}

export function surfaceAt(T, i, d, x, y) {
  for (const p of T.patches) { const dx = x - p.x, dy = y - p.y; if (dx * dx + dy * dy < p.r * p.r) return p.s; }
  return Math.abs(d) <= T.W / 2 ? T.surf[i] : T.def.ground;
}

// -------------------------------------------------------------------- Løp
const BOT_NAMES = ['Turbo-Tor', 'Rask-Rita', 'Grus-Gunnar', 'Sladd-Siri', 'Diesel-Dag', 'Vrom-Vera', 'Kjapp-Kari', 'Motor-Mons', 'Fart-Frida', 'Bremse-Bjørn'];
export function makeBots(n, taken, seed = Math.random() * 1e9) {
  const r = rng(seed | 0), vk = Object.keys(VEH);
  const cols = ['#e63946', '#ff7b25', '#ffd23f', '#7ed957', '#1fab89', '#2ec4f1', '#3a6ff7', '#7b4dff', '#e255c9', '#ff8fab'];
  const names = BOT_NAMES.filter((b) => !taken.includes(b));
  return Array.from({ length: n }, (_, i) => ({
    id: 'bot' + i, bot: true, name: names[i % names.length],
    veh: vk[Math.floor(r() * vk.length)], color: cols[Math.floor(r() * cols.length)], stripe: r() < 0.5 ? '#f5f5f5' : '#2b2d33',
  }));
}

export class Race {
  constructor(track, entrants, opts) {
    this.T = track; this.opts = opts; // {laps, items, level}
    this.laps = opts.laps;
    this.phase = 'countdown'; this.count = 3.6; this.time = 0;
    this.events = []; this.particles = []; this.skids = []; this.skidI = 0;
    this.oils = []; this.rockets = []; this.swapUsed = false; this.firstFinish = null; this.ended = false;
    for (const b of track.boxes) { b.alive = true; b.t = 0; }
    this.rand = rng((Math.random() * 1e9) | 0);
    const T = track;
    this.cars = entrants.map((e, k) => {
      const row = Math.floor(k / 2), col = k % 2;
      const idx = (T.N - 3 - row * 6 + T.N * 4) % T.N;
      const off = (col ? 1 : -1) * T.W * 0.22;
      const V = VEH[e.veh] || VEH.racer;
      return {
        ...e, V, idx, x: T.xs[idx] - T.ty[idx] * off, y: T.ys[idx] + T.tx[idx] * off, h: T.hd[idx], vx: 0, vy: 0,
        lap: 0, prog: 0, rank: k, place: 0, inp: { s: 0, g: 0, b: 0, d: 0 }, wantBoost: false, wantItem: false,
        charges: 1, meter: 0, boostT: 0, item: null, rollT: 0, shieldT: 0, stunT: 0, safeT: 0, oilT: 0, oilCd: 0, spinV: 0,
        finished: false, finishTime: 0, lapStart: 0, bestLap: 0, surf: 'asfalt', drifting: false, speed: 0, lastSkid: null,
        ai: { lane: (this.rand() - 0.5) * 0.5, laneT: 0, stuck: 0, rev: 0, itemT: 1 + this.rand() * 3, boostT: 2, skill: e.bot ? opts.level : 2 },
      };
    });
    this.rankCars();
  }

  ev(type, data = {}) { this.events.push({ type, ...data }); }

  step(dt) {
    if (this.phase === 'countdown') {
      const before = Math.ceil(this.count);
      this.count -= dt;
      const after = Math.ceil(this.count);
      if (after !== before && after > 0 && after <= 3) this.ev('count', { n: after });
      if (this.count <= 0) { this.phase = 'race'; this.ev('go'); for (const c of this.cars) c.lapStart = 0; }
      for (const c of this.cars) c.inp.g && (this.revParticles(c));
      this.updateParticles(dt);
      return;
    }
    if (this.phase !== 'race') { this.updateParticles(dt); return; }
    this.time += dt;
    for (const c of this.cars) if (c.bot || c.finished) this.ai(c, dt);
    for (const c of this.cars) this.physics(c, dt);
    this.collide();
    for (const c of this.cars) this.progress(c);
    this.rankCars();
    this.itemsStep(dt);
    this.updateParticles(dt);
    this.checkEnd();
  }

  // ---------------------------------------------------------------- fysikk
  physics(c, dt) {
    const T = this.T, V = c.V;
    const inp = c.stunT > 0 ? { s: 0, g: 0, b: 0, d: 0 } : c.inp;
    c.boostT = Math.max(0, c.boostT - dt); c.shieldT = Math.max(0, c.shieldT - dt);
    c.stunT = Math.max(0, c.stunT - dt); c.safeT = Math.max(0, c.safeT - dt);
    c.oilT = Math.max(0, c.oilT - dt); c.oilCd = Math.max(0, c.oilCd - dt);
    if (c.rollT > 0) { c.rollT -= dt; if (c.rollT <= 0) this.ev('itemready', { car: c }); }

    if (c.wantBoost) {
      c.wantBoost = false;
      if (c.charges > 0 && c.boostT <= 0.2 && c.stunT <= 0) { c.charges--; c.boostT = BOOST_TIME; this.ev('boost', { car: c }); }
    }
    if (c.wantItem) { c.wantItem = false; if (c.item && c.rollT <= 0 && c.stunT <= 0) this.useItem(c); }

    const surf = c.surf, SG = SURF[surf].grip * (V.grp[surf] || 1) * V.grip;
    const boosting = c.boostT > 0;
    const aiMul = c.bot ? [0.84, 0.93, 1.0][c.ai.skill] : 1;
    let maxS = V.max * (V.spd[surf] || 1) * aiMul;
    if (boosting) maxS = Math.max(maxS * 1.42, V.max * 1.15);
    const acc = V.acc * (0.45 + 0.55 * (V.spd[surf] || 1)) * (boosting ? 2.2 : 1);

    let fx = Math.cos(c.h), fy = Math.sin(c.h);
    let vf = c.vx * fx + c.vy * fy;
    // styring
    const spdK = clamp(Math.abs(vf) / 110, 0, 1) * Math.sign(vf || 1);
    const drifting = inp.d && Math.abs(inp.s) > 0.1 && vf > 110;
    c.drifting = drifting;
    let turn = V.turn * (drifting ? 1.5 : 1) * (1 - 0.22 * clamp(Math.abs(vf) / 380, 0, 1));
    c.h += inp.s * turn * spdK * dt + c.spinV * dt;
    c.spinV *= Math.exp(-2.2 * dt);
    if (c.stunT > 0) c.h += 11 * dt * Math.min(1, c.stunT / 1.2) * (c.spinDir || 1);

    fx = Math.cos(c.h); fy = Math.sin(c.h);
    const rx = -fy, ry = fx;
    vf = c.vx * fx + c.vy * fy;
    let vl = c.vx * rx + c.vy * ry;

    if (c.stunT > 0) vf -= vf * 2.6 * dt;
    else if (inp.g && !inp.b) {
      if (vf < maxS) vf = Math.min(maxS, vf + acc * dt * (vf < 0 ? 2 : 1));
      else vf -= (vf - maxS) * 1.8 * dt;
    } else if (inp.b) {
      if (vf > 5) vf = Math.max(0, vf - 560 * dt);
      else vf = Math.max(-maxS * 0.38, vf - 220 * dt);
    } else {
      vf -= Math.sign(vf) * Math.min(Math.abs(vf), 95 * dt);
      if (vf > maxS) vf -= (vf - maxS) * 1.8 * dt;
    }
    let gripRate = 8.5 * SG * (drifting ? 0.3 : 1);
    if (c.oilT > 0) gripRate *= 0.06;
    if (c.stunT > 0) gripRate *= 0.5;
    vl *= Math.exp(-gripRate * dt);
    // sladd gir boost
    if (drifting) c.meter += 0.3 * dt; else c.meter += 0.028 * dt;
    if (Math.abs(vl) > 90 && !drifting) c.meter += 0.06 * dt;
    if (c.meter >= 1) { if (c.charges < MAX_CHARGES) { c.charges++; this.ev('charge', { car: c }); } c.meter = c.charges >= MAX_CHARGES ? 0.999 : 0; }

    c.vx = fx * vf + rx * vl; c.vy = fy * vf + ry * vl;
    c.x += c.vx * dt; c.y += c.vy * dt;
    c.speed = Math.hypot(c.vx, c.vy);

    // banekant / vegger
    c.idx = nearestLocal(T, c.x, c.y, c.idx);
    let d = lateral(T, c.idx, c.x, c.y);
    if (Math.abs(d) > T.limit - c.V.r) {
      const sg = Math.sign(d), over = Math.abs(d) - (T.limit - c.V.r);
      const nx = -T.ty[c.idx] * sg, ny = T.tx[c.idx] * sg;
      c.x -= nx * over; c.y -= ny * over;
      const vn = c.vx * nx + c.vy * ny;
      if (vn > 0) {
        c.vx -= nx * vn * 1.45; c.vy -= ny * vn * 1.45;
        c.vx *= 0.9; c.vy *= 0.9;
        if (vn > 120) { this.sparks(c.x + nx * c.V.r, c.y + ny * c.V.r, 8); this.ev('wall', { car: c, v: vn }); }
      }
      d = sg * (T.limit - c.V.r);
    }
    c.lat = d;
    c.surf = surfaceAt(T, c.idx, d, c.x, c.y);

    // partikler og sladdemerker
    const sp = c.speed;
    const dust = SURF[c.surf].dust;
    if (dust && sp > 70 && this.rand() < sp / 500) this.puff(c.x - fx * 14, c.y - fy * 14, dust, 0.6 + sp / 600, c.surf === 'gjorme' ? 'splat' : 'dust');
    if (boosting && this.rand() < 0.9) this.flame(c, fx, fy);
    const skid = (drifting || c.oilT > 0 || (Math.abs(vl) > 70) || (inp.b && vf > 150)) && sp > 60 && c.V !== VEH.hover;
    if (skid) {
      const bx = c.x - fx * 10, by = c.y - fy * 10;
      if (c.lastSkid) this.addSkid(c.lastSkid[0], c.lastSkid[1], bx, by, c.surf);
      c.lastSkid = [bx, by];
      if (drifting && this.rand() < 0.5) this.puff(bx, by, c.surf === 'asfalt' ? '#d9d9de' : (dust || '#ddd'), 0.8, 'smoke');
    } else c.lastSkid = null;
  }

  addSkid(x1, y1, x2, y2, surf) {
    const s = { x1, y1, x2, y2, c: surf === 'sno' || surf === 'sand' ? 'rgba(120,100,70,.35)' : surf === 'is' ? 'rgba(255,255,255,.5)' : 'rgba(20,20,24,.4)' };
    if (this.skids.length < 1400) this.skids.push(s); else { this.skids[this.skidI] = s; this.skidI = (this.skidI + 1) % 1400; }
  }

  collide() {
    const cs = this.cars;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      const dx = b.x - a.x, dy = b.y - a.y, rr = a.V.r + b.V.r, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = rr - d;
      const ma = a.V.mass, mb = b.V.mass, im = 1 / ma + 1 / mb;
      a.x -= nx * ov * (1 / ma) / im; a.y -= ny * ov * (1 / ma) / im;
      b.x += nx * ov * (1 / mb) / im; b.y += ny * ov * (1 / mb) / im;
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv < 0) {
        const jj = -(1.35) * rv / im;
        a.vx -= nx * jj / ma; a.vy -= ny * jj / ma; b.vx += nx * jj / mb; b.vy += ny * jj / mb;
        if (-rv > 140) { this.sparks((a.x + b.x) / 2, (a.y + b.y) / 2, 5); this.ev('bump', { a, b, v: -rv }); }
      }
    }
  }

  progress(c) {
    const T = this.T;
    const prev = c.prevIdx ?? c.idx;
    if (prev > T.N * 0.75 && c.idx < T.N * 0.25) {
      c.lap++;
      if (c.lap >= 2 && !c.finished) {
        const lt = this.time - c.lapStart;
        if (!c.bestLap || lt < c.bestLap) c.bestLap = lt;
        if (c.lap <= this.laps) this.ev('lap', { car: c, lap: c.lap });
      }
      c.lapStart = this.time;
      if (c.lap > this.laps && !c.finished) {
        c.finished = true; c.finishTime = this.time;
        if (this.firstFinish === null) this.firstFinish = this.time;
        this.ev('finish', { car: c });
      }
    } else if (prev < T.N * 0.25 && c.idx > T.N * 0.75) c.lap--;
    c.prevIdx = c.idx;
    c.prog = c.lap * T.L + c.idx * T.step;
  }

  rankCars() {
    const s = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.prog - a.prog;
    });
    s.forEach((c, i) => { c.rank = i; });
    this.order = s;
  }

  checkEnd() {
    const humans = this.cars.filter((c) => !c.bot);
    const all = this.cars.every((c) => c.finished);
    const humansDone = humans.length > 0 && humans.every((c) => c.finished);
    const timeout = this.firstFinish !== null && this.time - this.firstFinish > 25;
    if (all || humansDone || timeout) {
      this.phase = 'done'; this.ended = true;
      this.results = this.order.map((c, i) => ({
        id: c.id, name: c.name, veh: c.veh, color: c.color, stripe: c.stripe, bot: c.bot, place: i + 1,
        time: c.finished ? c.finishTime : null, best: c.bestLap || null, laps: Math.max(0, Math.min(this.laps, c.lap - 1)),
      }));
      this.ev('end');
    }
  }

  // ---------------------------------------------------------------- våpen
  rollItem(c) {
    const n = this.cars.length, f = n > 1 ? c.rank / (n - 1) : 0;
    const w = {
      rakett: c.rank === 0 ? 0 : 14 + 38 * f,
      olje: 34 - 18 * f,
      skjold: 26 - 10 * f,
      turbo: 18 + 12 * f,
      bytte: !this.swapUsed && c.rank > 0 && n > 2 && f >= 0.4 ? 26 * f : (!this.swapUsed && n === 2 && c.rank === 1 ? 8 : 0),
    };
    let tot = 0; for (const k in w) tot += w[k];
    let v = this.rand() * tot;
    for (const k in w) { if ((v -= w[k]) <= 0) { if (k === 'bytte') this.swapUsed = true; return k; } }
    return 'olje';
  }

  itemsStep(dt) {
    const T = this.T;
    if (this.opts.items) for (const b of T.boxes) {
      if (!b.alive) { b.t -= dt; if (b.t <= 0) b.alive = true; continue; }
      for (const c of this.cars) {
        const dx = c.x - b.x, dy = c.y - b.y;
        if (dx * dx + dy * dy < (c.V.r + 13) ** 2) {
          b.alive = false; b.t = 3.5;
          this.burst(b.x, b.y, 14);
          if (!c.item && !c.finished) { c.item = this.rollItem(c); c.rollT = 1.0; this.ev('pickup', { car: c }); }
          break;
        }
      }
    }
    // olje
    for (const o of this.oils) {
      o.life -= dt; o.grace -= dt;
      for (const c of this.cars) {
        if (c.oilCd > 0 || (c === o.owner && o.grace > 0)) continue;
        const dx = c.x - o.x, dy = c.y - o.y;
        if (dx * dx + dy * dy < (o.r + c.V.r * 0.5) ** 2) {
          if (c.shieldT > 0) { c.oilCd = 1; continue; }
          c.oilT = 1.3; c.oilCd = 1.8; c.spinV = (this.rand() < 0.5 ? -1 : 1) * (3 + c.speed / 80);
          this.ev('oil', { car: c, by: o.owner });
        }
      }
    }
    this.oils = this.oils.filter((o) => o.life > 0);
    // raketter
    for (const r of this.rockets) {
      r.life -= dt; r.age += dt;
      r.idx = nearestLocal(T, r.x, r.y, r.idx, 20);
      let ax, ay;
      const tg = r.target;
      if (tg && !tg.finished) {
        const dx = tg.x - r.x, dy = tg.y - r.y, dist = Math.hypot(dx, dy);
        const ahead = (dx * Math.cos(r.h) + dy * Math.sin(r.h)) > 0;
        if (dist < 420 && ahead) { ax = tg.x; ay = tg.y; }
      }
      if (ax === undefined) {
        const k = (r.idx + 14) % T.N;
        ax = T.xs[k] - T.ty[k] * r.lat * 0.5; ay = T.ys[k] + T.tx[k] * r.lat * 0.5;
      }
      const want = Math.atan2(ay - r.y, ax - r.x);
      r.h += clamp(angDiff(want, r.h), -6.5 * dt, 6.5 * dt);
      r.x += Math.cos(r.h) * r.v * dt; r.y += Math.sin(r.h) * r.v * dt;
      r.lat = lateral(T, r.idx, r.x, r.y);
      if (this.rand() < 0.8) this.particles.push({ x: r.x - Math.cos(r.h) * 10, y: r.y - Math.sin(r.h) * 10, z: 6, vx: 0, vy: 0, vz: 10, life: 0.5, max: 0.5, size: 6, col: '#d7d7dc', k: 'smoke' });
      if (Math.abs(r.lat) > T.limit || r.life <= 0) { r.dead = true; this.explode(r.x, r.y); continue; }
      for (const c of this.cars) {
        if (c === r.owner && r.age < 0.5) continue;
        if (c.finished) continue;
        const dx = c.x - r.x, dy = c.y - r.y;
        if (dx * dx + dy * dy < (c.V.r + 9) ** 2) {
          r.dead = true; this.explode(r.x, r.y);
          if (c.shieldT > 0) this.ev('blocked', { car: c, by: r.owner, what: 'rakett' });
          else if (c.safeT <= 0) this.stun(c, r.owner);
          break;
        }
      }
    }
    this.rockets = this.rockets.filter((r) => !r.dead);
  }

  stun(c, by) {
    c.stunT = STUN_TIME; c.safeT = STUN_TIME + 1; c.vx *= 0.35; c.vy *= 0.35; c.spinDir = this.rand() < 0.5 ? -1 : 1;
    c.boostT = 0;
    this.ev('hit', { car: c, by });
  }

  useItem(c) {
    const it = c.item; c.item = null;
    const fx = Math.cos(c.h), fy = Math.sin(c.h);
    if (it === 'rakett') {
      const target = this.order[c.rank - 1] || null;
      this.rockets.push({ x: c.x + fx * 22, y: c.y + fy * 22, h: c.h, v: Math.max(560, c.speed + 260), owner: c, target, idx: c.idx, lat: c.lat || 0, life: 4.5, age: 0 });
      this.ev('rocket', { car: c, target });
    } else if (it === 'olje') {
      this.oils.push({ x: c.x - fx * 30, y: c.y - fy * 30, r: 30, life: 22, grace: 1.2, owner: c, rot: this.rand() * 6 });
      this.ev('oildrop', { car: c });
    } else if (it === 'skjold') {
      c.shieldT = SHIELD_TIME; this.ev('shield', { car: c });
    } else if (it === 'turbo') {
      c.charges = MAX_CHARGES; c.meter = 0; this.ev('refill', { car: c });
    } else if (it === 'bytte') {
      const lead = this.order.find((o) => !o.finished && o !== c);
      if (!lead || lead.rank > c.rank) { this.ev('swapfail', { car: c }); return; }
      if (lead.shieldT > 0) { this.ev('blocked', { car: lead, by: c, what: 'bytte' }); return; }
      const keys = ['x', 'y', 'h', 'vx', 'vy', 'idx', 'prevIdx', 'lap', 'prog', 'lat', 'lapStart'];
      for (const k of keys) { const t = c[k]; c[k] = lead[k]; lead[k] = t; }
      c.lastSkid = lead.lastSkid = null;
      this.burst(c.x, c.y, 24, '#b49bff'); this.burst(lead.x, lead.y, 24, '#b49bff');
      this.rankCars();
      this.ev('swap', { car: c, other: lead });
    }
  }

  // ---------------------------------------------------------------- AI
  ai(c, dt) {
    const T = this.T, a = c.ai;
    const fx = Math.cos(c.h), fy = Math.sin(c.h);
    const vf = c.vx * fx + c.vy * fy;
    a.laneT -= dt;
    if (a.laneT <= 0) { a.lane = (this.rand() - 0.5) * 0.55; a.laneT = 2 + this.rand() * 4; }
    const la = Math.round(5 + Math.abs(vf) * 0.075);
    const k = (c.idx + la) % T.N;
    const off = a.lane * T.W;
    const tx = T.xs[k] - T.ty[k] * off, ty = T.ys[k] + T.tx[k] * off;
    const ang = angDiff(Math.atan2(ty - c.y, tx - c.x), c.h);
    const cv = T.curv[c.idx];
    const maxS = c.V.max * (c.V.spd[c.surf] || 1);
    const desired = maxS * (1 - Math.min(0.5, cv * (c.ai.skill === 2 ? 0.42 : 0.55)));
    const inp = c.inp;
    if (c.finished) {
      inp.s = clamp(ang * 2.5, -1, 1); inp.g = vf < 140 ? 1 : 0; inp.b = 0; inp.d = 0; return;
    }
    if (a.rev > 0) { a.rev -= dt; inp.g = 0; inp.b = 1; inp.s = -Math.sign(ang); inp.d = 0; return; }
    if (c.speed < 25 && this.phase === 'race') { a.stuck += dt; if (a.stuck > 1.2) { a.stuck = 0; a.rev = 0.9; } } else a.stuck = 0;
    inp.s = clamp(ang * 3, -1, 1);
    inp.g = vf < desired + 10 ? 1 : 0;
    inp.b = vf > desired + 70 ? 1 : 0;
    inp.d = c.ai.skill >= 1 && Math.abs(ang) > 0.32 && vf > 170 ? 1 : 0;
    // boost
    a.boostT -= dt;
    if (c.charges > 0 && a.boostT <= 0 && cv < 0.25 && c.boostT <= 0) {
      a.boostT = 2 + this.rand() * 4;
      if (this.rand() < [0.35, 0.6, 0.85][c.ai.skill]) c.wantBoost = true;
    }
    // våpen
    if (c.item && c.rollT <= 0) {
      a.itemT -= dt;
      const ahead = this.order[c.rank - 1];
      let use = a.itemT <= 0;
      if (c.item === 'rakett' && ahead) {
        const dx = ahead.x - c.x, dy = ahead.y - c.y;
        if (Math.hypot(dx, dy) < 500 && Math.abs(angDiff(Math.atan2(dy, dx), c.h)) < 0.5) use = true;
      }
      if (c.item === 'olje') { const behind = this.order[c.rank + 1]; if (behind && Math.hypot(behind.x - c.x, behind.y - c.y) < 200) use = true; }
      if (c.item === 'turbo' || c.item === 'bytte') use = true;
      if (c.item === 'skjold' && this.rockets.some((r) => r.target === c)) use = true;
      if (use) { c.wantItem = true; a.itemT = 2 + this.rand() * 5; }
    }
  }

  // ---------------------------------------------------------- partikler
  puff(x, y, col, size, k = 'dust') {
    if (this.particles.length > 700) return;
    const r = this.rand;
    this.particles.push({ x: x + (r() - .5) * 8, y: y + (r() - .5) * 8, z: 2, vx: (r() - .5) * 30, vy: (r() - .5) * 30, vz: 12 + r() * 14, life: 0.7 + r() * 0.5, max: 1.2, size: 6 * size + r() * 5, col, k });
  }
  flame(c, fx, fy) {
    const r = this.rand;
    this.particles.push({ x: c.x - fx * (c.V.r + 6), y: c.y - fy * (c.V.r + 6), z: 5, vx: -fx * 80 + (r() - .5) * 30, vy: -fy * 80 + (r() - .5) * 30, vz: 5, life: 0.3, max: 0.3, size: 7, col: r() < 0.5 ? '#ffd23f' : '#ff7b25', k: 'fire' });
  }
  revParticles(c) { if (this.rand() < 0.2) this.puff(c.x - Math.cos(c.h) * 16, c.y - Math.sin(c.h) * 16, '#cfcfd4', 0.6, 'smoke'); }
  sparks(x, y, n) {
    const r = this.rand;
    for (let i = 0; i < n; i++) this.particles.push({ x, y, z: 6, vx: (r() - .5) * 260, vy: (r() - .5) * 260, vz: 40 + r() * 80, life: 0.35, max: 0.35, size: 2.5, col: '#ffe066', k: 'spark' });
  }
  burst(x, y, n, col) {
    const r = this.rand, cols = ['#ff4d6d', '#ffd23f', '#2ec4f1', '#7ed957', '#b49bff'];
    for (let i = 0; i < n; i++) this.particles.push({ x, y, z: 10, vx: (r() - .5) * 200, vy: (r() - .5) * 200, vz: 60 + r() * 90, life: 0.7, max: 0.7, size: 4, col: col || cols[i % cols.length], k: 'confetti' });
  }
  explode(x, y) {
    const r = this.rand;
    for (let i = 0; i < 26; i++) this.particles.push({ x, y, z: 8, vx: (r() - .5) * 240, vy: (r() - .5) * 240, vz: 30 + r() * 90, life: 0.6 + r() * 0.4, max: 1, size: 9 + r() * 10, col: i % 3 ? '#ff7b25' : '#ffd23f', k: 'fire' });
    for (let i = 0; i < 12; i++) this.particles.push({ x, y, z: 10, vx: (r() - .5) * 120, vy: (r() - .5) * 120, vz: 30 + r() * 30, life: 1.2, max: 1.2, size: 14 + r() * 8, col: '#5b5d66', k: 'smoke' });
    this.ev('boom', { x, y });
  }
  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.k === 'spark' || p.k === 'confetti') { p.vz -= 300 * dt; if (p.z < 0) { p.z = 0; p.vz *= -0.3; } }
      p.vx *= 1 - 2 * dt; p.vy *= 1 - 2 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }
}
