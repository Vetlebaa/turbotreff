// Felles data: underlag, kjøretøy, farger, våpen og tegning av kjøretøy.

export const SURF = {
  asfalt: { name: 'Asfalt', grip: 1.0, base: '#4d5057', dust: null },
  grus:   { name: 'Grus',   grip: 0.74, base: '#9c8c76', dust: '#b9aa92' },
  sand:   { name: 'Sand',   grip: 0.64, base: '#d6ad66', dust: '#f1dcab' },
  gjorme: { name: 'Gjørme', grip: 0.58, base: '#5f4129', dust: '#4a321f' },
  gress:  { name: 'Gress',  grip: 0.68, base: '#5a9a3a', dust: '#86bb5c' },
  is:     { name: 'Is',     grip: 0.22, base: '#bfe3f4', dust: null },
  sno:    { name: 'Snø',    grip: 0.5,  base: '#c9d5e2', dust: '#ffffff' },
};

// spd = toppfart-faktor på underlaget, grp = grep-faktor på underlaget
export const VEH = {
  racer: {
    name: 'Racerbil', desc: 'Lynrask på asfalt, men sliter i løst terreng.',
    max: 345, acc: 245, turn: 2.55, grip: 1.05, mass: 1.0, r: 13,
    spd: { asfalt: 1, grus: .68, sand: .52, gjorme: .42, gress: .55, is: .82, sno: .55 },
    grp: { asfalt: 1.1, grus: .8, sand: .75, gjorme: .7, gress: .8, is: .85, sno: .8 },
  },
  rally: {
    name: 'Rallybil', desc: 'Allsidig. Elsker grus og is, og sladder pent.',
    max: 310, acc: 260, turn: 2.7, grip: .95, mass: 1.0, r: 13,
    spd: { asfalt: .93, grus: .97, sand: .78, gjorme: .68, gress: .78, is: .92, sno: .85 },
    grp: { asfalt: 1, grus: 1.15, sand: .9, gjorme: .85, gress: .95, is: 1.6, sno: 1.2 },
  },
  buggy: {
    name: 'Buggy', desc: 'Kongen av sanddynene. Lett og spretten.',
    max: 295, acc: 285, turn: 2.8, grip: .95, mass: .85, r: 12,
    spd: { asfalt: .87, grus: .93, sand: 1.0, gjorme: .72, gress: .85, is: .78, sno: .8 },
    grp: { asfalt: 1, grus: 1.05, sand: 1.35, gjorme: .9, gress: 1, is: .9, sno: 1 },
  },
  monster: {
    name: 'Monstertruck', desc: 'Treg på asfalt, men knuser gjørme og gress. Dytter andre unna.',
    max: 265, acc: 215, turn: 2.25, grip: 1.0, mass: 1.9, r: 17,
    spd: { asfalt: .85, grus: .9, sand: .9, gjorme: 1.0, gress: .95, is: .78, sno: .95 },
    grp: { asfalt: 1, grus: 1, sand: 1.05, gjorme: 1.5, gress: 1.2, is: 1, sno: 1.3 },
  },
  mc: {
    name: 'Motorsykkel', desc: 'Rå akselerasjon og superkvikk, men lett å dytte.',
    max: 320, acc: 330, turn: 3.15, grip: .92, mass: .55, r: 9,
    spd: { asfalt: .96, grus: .85, sand: .6, gjorme: .5, gress: .7, is: .7, sno: .6 },
    grp: { asfalt: 1.05, grus: .9, sand: .8, gjorme: .7, gress: .9, is: .7, sno: .8 },
  },
  hover: {
    name: 'Svevebil', desc: 'Svever over alt med samme fart – men glipper i svingene.',
    max: 290, acc: 250, turn: 2.6, grip: .62, mass: .8, r: 13,
    spd: { asfalt: .88, grus: .88, sand: .88, gjorme: .88, gress: .88, is: .88, sno: .88 },
    grp: { asfalt: 1, grus: 1.3, sand: 1.5, gjorme: 1.6, gress: 1.4, is: 4, sno: 1.9 },
  },
};
export const VEH_KEYS = Object.keys(VEH);

// Stats 0..1 for visning
export function vehStats(k) {
  const v = VEH[k], off = ['grus', 'sand', 'gjorme', 'gress', 'sno'];
  const terr = off.reduce((s, o) => s + v.spd[o], 0) / off.length;
  return {
    Toppfart: (v.max - 240) / 115,
    Akselerasjon: (v.acc - 190) / 150,
    Styring: (v.turn - 2.0) / 1.25,
    Terreng: (terr - .55) / .4,
    Tyngde: v.mass / 2,
  };
}

export const COLORS = ['#e63946', '#ff7b25', '#ffd23f', '#7ed957', '#1fab89', '#2ec4f1', '#3a6ff7', '#7b4dff',
  '#e255c9', '#ff8fab', '#f5f5f5', '#2b2d33', '#8d5a3b', '#9aa5b1'];

export const ITEMS = {
  rakett: { name: 'Rakett', desc: 'Treffer bilen foran deg' },
  olje:   { name: 'Oljesøl', desc: 'Gjør veien glatt for de bak' },
  skjold: { name: 'Skjold', desc: 'Beskytter mot alle våpen' },
  turbo:  { name: 'Boost-påfyll', desc: 'Fyller opp boosten' },
  bytte:  { name: 'Bytt plass', desc: 'Bytter plass med førstemann' },
};

// Små SVG-ikoner for våpen (brukes på TV og kontroller)
export const ITEM_SVG = {
  rakett: '<svg viewBox="0 0 48 48"><path d="M24 4c7 6 9 15 8 24l5 6v6l-8-4h-10l-8 4v-6l5-6c-1-9 1-18 8-24z" fill="#e8ecf1"/><path d="M24 4c4 3 6 7 7 12H17c1-5 3-9 7-12z" fill="#e63946"/><circle cx="24" cy="22" r="3.5" fill="#2ec4f1"/><path d="M19 36h10l-5 9z" fill="#ff9f1c"/></svg>',
  olje: '<svg viewBox="0 0 48 48"><path d="M8 34c0-6 7-8 12-7s6-4 12-3 9 5 8 10-7 7-14 6-18 2-18-6z" fill="#14161b"/><path d="M14 31c3-2 7-1 9 0" stroke="#7b4dff" stroke-width="2" fill="none" opacity=".8"/><path d="M27 29c3-1 6 0 8 2" stroke="#1fab89" stroke-width="2" fill="none" opacity=".8"/><path d="M30 6c4 6 7 10 7 13a7 7 0 0 1-14 0c0-3 3-7 7-13z" fill="#2b2d33"/></svg>',
  skjold: '<svg viewBox="0 0 48 48"><path d="M24 4l17 6v12c0 11-7 19-17 23C14 41 7 33 7 22V10z" fill="#2ec4f1"/><path d="M24 9l12 4v9c0 8-5 14-12 17z" fill="#a9ecff"/></svg>',
  turbo: '<svg viewBox="0 0 48 48"><path d="M27 3L9 27h12l-4 18 22-26H26z" fill="#ffd23f" stroke="#ff7b25" stroke-width="2.5" stroke-linejoin="round"/></svg>',
  bytte: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" fill="#7b4dff"/><path d="M13 18h18l-5-5M35 30H17l5 5" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

// ------------------------------------------------------------ fargehjelp
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
  else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}

// ------------------------------------------------------------ kjøretøyform
// Hver boks: [x0, y0, x1, y1, z0, z1, farge, radius]. x = fremover, y = høyre.
// B=lakk, S=stripe, D=mørk, T=dekk, G=glass, L=lys, M=metall
const T = 'T';
export const SHAPES = {
  racer: [
    [7, -10, 14, -5, 0, 3, T, 1.5], [7, 5, 14, 10, 0, 3, T, 1.5], [-15, -10, -7, -5, 0, 3, T, 1.5], [-15, 5, -7, 10, 0, 3, T, 1.5],
    [-17, -9, 18, 9, 1, 5, 'B', 5], [10, -7, 20, 7, 1, 4, 'B', 4],
    [-8, -7, 6, 7, 5, 7, 'G', 4], [-6, -6, 3, 6, 7, 8, 'B', 3],
    [-17, -2, 20, 2, 4, 5, 'S', 0], [-6, -2, 3, 2, 7, 8, 'S', 0],
    [17, -7, 20, -3, 3, 4, 'L', 1], [17, 3, 20, 7, 3, 4, 'L', 1],
    [-19, -10, -15, 10, 6, 8, 'D', 1], [-17, -1, -14, 1, 4, 6, 'D', 0],
  ],
  rally: [
    [7, -10, 13, -6, 0, 4, T, 1.5], [7, 6, 13, 10, 0, 4, T, 1.5], [-13, -10, -7, -6, 0, 4, T, 1.5], [-13, 6, -7, 10, 0, 4, T, 1.5],
    [-16, -9, 16, 9, 2, 8, 'B', 4],
    [-9, -8, 7, 8, 8, 11, 'G', 3], [-7, -7, 4, 7, 11, 12, 'B', 2],
    [-16, -3.5, 16, -1.5, 7, 8, 'S', 0], [-16, 1.5, 16, 3.5, 7, 8, 'S', 0],
    [-7, -3.5, 4, -1.5, 11, 12, 'S', 0], [-7, 1.5, 4, 3.5, 11, 12, 'S', 0],
    [-2, -2, 2, 2, 12, 13, 'D', 1],
    [14, -7, 17, -3, 5, 7, 'L', 1], [14, 3, 17, 7, 5, 7, 'L', 1],
    [15, -6, 18, 6, 8, 9, 'L', 1],
  ],
  buggy: [
    [7, -12, 15, -6, 0, 6, T, 2], [7, 6, 15, 12, 0, 6, T, 2], [-16, -13, -6, -6, 0, 7, T, 2], [-16, 6, -6, 13, 0, 7, T, 2],
    [-12, -6, 12, 6, 3, 5, 'D', 2],
    [3, -6, 15, 6, 4, 7, 'B', 3],
    [-15, -5, -7, 5, 4, 8, 'M', 2],
    [-5, -4, 2, 4, 5, 8, 'D', 2],
    [-7, -7, 4, -5, 7, 13, 'S', 0], [-7, 5, 4, 7, 7, 13, 'S', 0],
    [-7, -7, 4, 7, 13, 14, 'B', 1],
    [-1, -2, 3, 2, 14, 15, 'L', 1],
  ],
  monster: [
    [6, -16, 18, -8, 0, 10, T, 3], [6, 8, 18, 16, 0, 10, T, 3], [-18, -16, -6, -8, 0, 10, T, 3], [-18, 8, -6, 16, 0, 10, T, 3],
    [-14, -7, 14, 7, 5, 9, 'D', 1],
    [-17, -11, 17, 11, 9, 14, 'B', 3],
    [-8, -9, 6, 9, 14, 19, 'G', 3], [-7, -8, 4, 8, 19, 20, 'B', 2],
    [-17, -3, 17, 3, 13, 14, 'S', 0], [-7, -3, 4, 3, 19, 20, 'S', 0],
    [3, -8, 5, 8, 20, 21, 'L', 1],
    [15, -9, 18, -5, 11, 13, 'L', 1], [15, 5, 18, 9, 11, 13, 'L', 1],
  ],
  mc: [
    [7, -2, 15, 2, 0, 6, T, 2], [-14, -2.5, -6, 2.5, 0, 6, T, 2],
    [-9, -3, 10, 3, 3, 7, 'B', 2],
    [-1, -2.5, 7, 2.5, 6, 8, 'S', 2],
    [7, -7, 9, 7, 7, 9, 'M', 1],
    [-12, -2, -7, 2, 5, 8, 'D', 1],
    [-7, -4.5, 1, 4.5, 7, 12, 'D', 3],
    [-4, -3.5, 3, 3.5, 12, 16, 'S', 3.5],
    [1.5, -2.5, 3.5, 2.5, 13, 15, 'G', 1],
    [9, -1.5, 11, 1.5, 6, 8, 'L', 1],
  ],
  hover: [
    [-17, -11, 17, 11, 1, 4, 'D', 9],
    [-15, -9, 16, 9, 4, 7, 'B', 8],
    [-6, -6, 8, 6, 7, 11, 'G', 6],
    [-15, -3, 16, 3, 6, 7, 'S', 0],
    [-19, -7, -13, 7, 5, 12, 'M', 3], [-18, -5, -14, 5, 12, 13, 'S', 2],
    [14, -6, 17, -2, 4, 6, 'L', 1], [14, 2, 17, 6, 4, 6, 'L', 1],
  ],
};

function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// Bygger "sprite stack" – ett lite bilde per høydelag.
export const SPRITE_SCALE = 4;
export function buildSprite(type, color, stripe) {
  const boxes = SHAPES[type];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, zMax = 0;
  for (const b of boxes) { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); zMax = Math.max(zMax, b[5]); }
  const S = SPRITE_SCALE, pad = 1;
  const w = Math.ceil((x1 - x0 + pad * 2) * S), h = Math.ceil((y1 - y0 + pad * 2) * S);
  const pal = {
    B: color, S: stripe, D: '#2a2c33', T: '#1c1d22', G: '#8fd3ff', L: '#fff3b0', M: '#a7adb8',
  };
  const layers = [];
  for (let z = 0; z < zMax; z++) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.translate((pad - x0) * S, (pad - y0) * S);
    ctx.scale(S, S);
    for (const b of boxes) {
      if (z < b[4] || z >= b[5]) continue;
      const top = z === b[5] - 1;
      let col = pal[b[6]];
      const depth = 0.35 + 0.65 * (z / Math.max(1, zMax - 1));
      if (b[6] === 'T') col = top ? '#34363d' : '#15161a';
      else if (b[6] === 'G') col = top ? '#bfe9ff' : '#3c6b8c';
      else col = top ? shade(col, 0.12) : shade(col, -0.55 + depth * 0.35);
      ctx.fillStyle = col;
      rr(ctx, b[0], b[1], b[2] - b[0], b[3] - b[1], b[7] || 0);
      ctx.fill();
      if (top && b[6] === 'B') {
        ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 0.6; ctx.stroke();
      }
    }
    layers.push(c);
  }
  return { layers, ox: (pad - x0) * S, oy: (pad - y0) * S, w, h };
}

// Tegner et kjøretøy i 2,5D på et vilkårlig 2D-lerret (brukes i forhåndsvisning).
export function drawSprite(ctx, sp, x, y, heading, zoom, tilt = 0.7, zk = 0.8) {
  const c = Math.cos(heading), s = Math.sin(heading), k = zoom / SPRITE_SCALE;
  for (let i = 0; i < sp.layers.length; i++) {
    ctx.setTransform(c * k, s * k * tilt, -s * k, c * k * tilt, x, y - i * zoom * zk);
    ctx.drawImage(sp.layers[i], -sp.ox, -sp.oy);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
