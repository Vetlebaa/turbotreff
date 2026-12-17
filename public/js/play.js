// Kontroller på spillerens telefon.
import { PlayerNet } from './net.js';
import { VEH, VEH_KEYS, COLORS, ITEMS, ITEM_SVG, SURF, vehStats, buildSprite, drawSprite } from './shared.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = {
  get(k, d) { try { const v = localStorage.getItem('tt-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tt-' + k, JSON.stringify(v)); } catch {} },
};

let pid;
try { pid = sessionStorage.getItem('tt-pid'); if (!pid) { pid = Math.random().toString(36).slice(2, 12); sessionStorage.setItem('tt-pid', pid); } }
catch { pid = Math.random().toString(36).slice(2, 12); }

const profile = Object.assign({ name: '', veh: 'racer', color: COLORS[Math.floor(Math.random() * 8)], stripe: '#f5f5f5', ready: false }, store.get('profile', {}));
profile.ready = false;
let autoGas = store.get('autogas2', true);
document.body.classList.toggle('autogas', autoGas);
let net = null, code = null, state = { phase: 'lobby' }, joined = false;

// ------------------------------------------------------------ bli med
const params = new URLSearchParams(location.search);
$('codeIn').value = (params.get('kode') || store.get('lastcode', '') || '').toUpperCase();
$('nameIn').value = profile.name;
if (params.get('kode')) setTimeout(() => (profile.name ? $('joinBtn') : $('nameIn')).focus(), 50);
$('codeIn').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });

$('joinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const c = $('codeIn').value.trim().toUpperCase();
  const n = $('nameIn').value.trim();
  if (c.length !== 4) { $('joinErr').textContent = 'Koden har fire bokstaver.'; return; }
  if (!n) { $('joinErr').textContent = 'Skriv inn et navn.'; $('nameIn').focus(); return; }
  profile.name = n; store.set('profile', profile); store.set('lastcode', c);
  $('joinErr').textContent = ''; $('joinBtn').disabled = true; $('joinBtn').textContent = 'Kobler til …';
  try { await connect(c); show('garage'); renderGarage(); }
  catch (err) { $('joinErr').textContent = err.message || 'Kunne ikke koble til.'; }
  $('joinBtn').disabled = false; $('joinBtn').textContent = 'Bli med';
});

async function connect(c) {
  code = c;
  net = new PlayerNet();
  net.on('msg', onMsg);
  net.on('close', reconnect);
  net.on('hostgone', () => { $('conn').textContent = 'TV-en mistet forbindelsen – venter …'; $('conn').classList.remove('hidden'); });
  net.on('kicked', () => { joined = false; show('join'); $('joinErr').textContent = 'Du ble fjernet fra spillet av moderatoren.'; });
  await net.join(c, pid);
  joined = true;
  $('conn').classList.add('hidden');
  sendProfile();
  net.send({ t: 'hello' });
}
let reconnecting = false;
async function reconnect() {
  if (reconnecting || !joined) return;
  reconnecting = true;
  $('conn').textContent = 'Mistet forbindelsen – kobler til igjen …';
  $('conn').classList.remove('hidden');
  for (let i = 0; i < 40 && joined; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    try { await net.join(code, pid); $('conn').classList.add('hidden'); sendProfile(); net.send({ t: 'hello' }); break; } catch {}
  }
  reconnecting = false;
}
const sendProfile = () => net && net.send({ t: 'profile', ...profile });

// ------------------------------------------------------------ garasje
const pv = $('preview'), pctx = pv.getContext('2d');
let sprite = null;
function rebuildSprite() { sprite = buildSprite(profile.veh, profile.color, profile.stripe); }

function renderGarage() {
  $('gName').value = profile.name;
  $('vehGrid').innerHTML = VEH_KEYS.map((k) => `<button data-v="${k}" class="${k === profile.veh ? 'on' : ''}"><canvas width="120" height="76"></canvas><span>${esc(VEH[k].name)}</span></button>`).join('');
  $('vehGrid').querySelectorAll('button').forEach((b) => {
    const c = b.querySelector('canvas'), ctx = c.getContext('2d');
    drawSprite(ctx, buildSprite(b.dataset.v, profile.color, profile.stripe), 60, 52, -0.45, 1.5);
  });
  $('colGrid').innerHTML = COLORS.map((c) => `<button data-v="${c}" style="--c:${c}" class="${c === profile.color ? 'on' : ''}" aria-label="Farge ${c}"></button>`).join('');
  $('stripeGrid').innerHTML = COLORS.map((c) => `<button data-v="${c}" style="--c:${c}" class="${c === profile.stripe ? 'on' : ''}" aria-label="Stripe ${c}"></button>`).join('');
  const v = VEH[profile.veh];
  $('vehDesc').innerHTML = `<b>${esc(v.name)}</b> ${esc(v.desc)}`;
  const st = vehStats(profile.veh);
  $('stats').innerHTML = Object.entries(st).map(([k, val]) => `<div class="stat"><span>${k}</span><i><b style="width:${Math.round(Math.max(0.06, Math.min(1, val)) * 100)}%"></b></i></div>`).join('')
    + `<div class="surfs">${Object.keys(SURF).map((s) => `<span title="${SURF[s].name}" class="${v.spd[s] >= 0.9 ? 'good' : v.spd[s] < 0.65 ? 'bad' : ''}">${SURF[s].name}</span>`).join('')}</div>`;
  $('autoGas').checked = autoGas;
  updateReady();
  rebuildSprite();
}
function updateReady() {
  $('readyBtn').textContent = profile.ready ? 'Klar ✓ (trykk for å endre)' : 'Jeg er klar!';
  $('readyBtn').classList.toggle('done', profile.ready);
  $('gStatus').textContent = profile.ready ? 'Venter på at moderatoren starter løpet …' : 'Velg kjøretøy og farge, og trykk Klar.';
}
$('vehGrid').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; profile.veh = b.dataset.v; changed(); });
$('colGrid').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; profile.color = b.dataset.v; changed(); });
$('stripeGrid').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; profile.stripe = b.dataset.v; changed(); });
$('gName').addEventListener('input', (e) => { profile.name = e.target.value.slice(0, 14); store.set('profile', profile); clearTimeout(nameT); nameT = setTimeout(sendProfile, 400); });
let nameT;
$('autoGas').addEventListener('change', (e) => { autoGas = e.target.checked; store.set('autogas2', autoGas); document.body.classList.toggle('autogas', autoGas); });
$('readyBtn').addEventListener('click', () => { profile.ready = !profile.ready; if (!profile.name.trim()) profile.name = 'Fører'; store.set('profile', profile); updateReady(); sendProfile(); wakeLock(); });
function changed() { store.set('profile', profile); renderGarage(); sendProfile(); }

let rot = 0;
function previewLoop(t) {
  requestAnimationFrame(previewLoop);
  if ($('garage').classList.contains('hidden') || !sprite) return;
  const dpr = Math.min(2, devicePixelRatio || 1), w = pv.clientWidth, h = pv.clientHeight;
  if (pv.width !== Math.round(w * dpr)) { pv.width = Math.round(w * dpr); pv.height = Math.round(h * dpr); }
  pctx.setTransform(1, 0, 0, 1, 0, 0);
  pctx.clearRect(0, 0, pv.width, pv.height);
  const cx = pv.width / 2, cy = pv.height * 0.66, zoom = Math.min(pv.width / 52, pv.height / 36);
  pctx.fillStyle = 'rgba(0,0,0,.3)';
  pctx.beginPath(); pctx.ellipse(cx + zoom * 2, cy + zoom * 3, zoom * 22, zoom * 13, 0, 0, 7); pctx.fill();
  rot = t / 1400;
  drawSprite(pctx, sprite, cx, cy, rot, zoom);
}
requestAnimationFrame(previewLoop);

// ------------------------------------------------------------ meldinger fra TV
function onMsg(m) {
  if (m.t === 'state') { state = m; applyState(); }
  else if (m.t === 'hud') applyHud(m);
  else if (m.t === 'fx') {
    if (m.k === 'hit' || m.k === 'oil' || m.k === 'swap') {
      try { navigator.vibrate?.(m.k === 'hit' ? [80, 40, 120] : 60); } catch {}
      const o = $('hitOverlay'); o.textContent = m.k === 'hit' ? 'Truffet!' : m.k === 'oil' ? 'Glatt!' : 'Byttet!';
      o.className = 'show ' + m.k; setTimeout(() => { o.className = ''; }, 900);
    }
  }
}

function applyState() {
  const s = state;
  if (s.profile && !profile.name) profile.name = s.profile.name;
  if (s.phase === 'lobby') {
    if (s.profile && !s.profile.ready && profile.ready) { profile.ready = false; updateReady(); }
    show('garage'); renderGarage();
  } else if (s.phase === 'intro' || s.phase === 'race') {
    if (s.inRace) { show('drive'); resetInput(); }
    else waitMsg(s.out ? '<h2>Du er slått ut</h2><p>Følg med på TV-en og hei på de andre!</p>' : '<h2>Løpet er i gang</h2><p>Du blir med i neste løp. Følg med på TV-en!</p>');
  } else if (s.phase === 'results') {
    let html = '';
    if (s.result) {
      const r = s.result;
      html += `<div class="place">${r.place}<small>. plass av ${r.of}</small></div>`;
      if (r.pts != null && state.mode === 'gp') html += `<p>+${r.pts} poeng · totalt <b>${r.total}</b></p>`;
      if (r.status) html += `<p class="kstat ${r.status === 'Ute' ? 'out' : 'in'}">${r.status === 'Ute' ? 'Du er slått ut' : r.status === 'Videre' ? 'Du går videre! 🎉' : r.status}</p>`;
    } else if (s.out) html += '<h2>Du er slått ut</h2>';
    if (s.final) html += s.final.you ? '<h2 class="champ">🏆 Du vant!</h2>' : `<p>Vinner: <b>${esc(s.final.champion || '')}</b></p>`;
    html += '<p class="sub">Venter på moderatoren …</p>';
    waitMsg(html);
  }
}
function waitMsg(html) { $('waitBox').innerHTML = html; show('wait'); }

function show(which) {
  for (const id of ['join', 'garage', 'drive', 'wait']) $(id).classList.toggle('hidden', id !== which);
  document.body.classList.toggle('driving', which === 'drive');
}

// ------------------------------------------------------------ HUD
let hud = {};
function applyHud(h) {
  hud = h;
  $('dPos').textContent = h.fin ? '🏁' : h.pos;
  $('dOf').textContent = h.fin ? 'I mål!' : '/' + h.n;
  $('dLap').textContent = `Runde ${h.lap}/${h.laps}`;
  $('dSurf').textContent = SURF[h.surf]?.name || '';
  const ib = $('itemBtn');
  if (h.item && !h.roll) { $('itemIco').innerHTML = ITEM_SVG[h.item]; $('itemName').textContent = ITEMS[h.item].name; ib.className = 'round has'; }
  else if (h.roll) { $('itemIco').innerHTML = '<b class="q">?</b>'; $('itemName').textContent = 'Trekker …'; ib.className = 'round rolling'; }
  else { $('itemIco').innerHTML = ''; $('itemName').textContent = 'Ingen våpen'; ib.className = 'round'; }
  $('pips').innerHTML = Array.from({ length: h.max }, (_, i) => `<i class="${i < h.ch ? 'on' : ''}"></i>`).join('');
  $('meter').style.width = Math.round(h.meter * 100) + '%';
  $('boostBtn').classList.toggle('ready', h.ch > 0);
  $('boostBtn').classList.toggle('active', h.boost);
  $('drive').classList.toggle('shield', h.sh);
  $('drive').classList.toggle('stun', h.st);
  const cd = $('cdOverlay');
  if (h.cd > 0) { cd.textContent = h.cd > 3 ? 'Gjør deg klar …' : h.cd; cd.className = 'show'; }
  else if (cd.className === 'show') { cd.textContent = 'KJØR!'; cd.className = 'show go'; setTimeout(() => { if (!hud.cd) cd.className = ''; }, 700); }
}

// ------------------------------------------------------------ kontroller
const held = new Map(); // pointerId -> knapp
const keys = new Set();
let inp = { s: 0, g: 0, b: 0, d: 0 }, lastSent = '';
function resetInput() { held.clear(); keys.clear(); document.querySelectorAll('#drive [data-k]').forEach((b) => b.classList.remove('down')); pushInput(); }

function keyAt(x, y) {
  const el = document.elementFromPoint(x, y);
  return el?.closest?.('#drive [data-k]')?.dataset.k || null;
}
function pressSet() { return new Set([...held.values(), ...keys]); }
function pushInput(force) {
  const p = pressSet();
  document.querySelectorAll('#drive [data-k]').forEach((b) => b.classList.toggle('down', p.has(b.dataset.k)));
  const s = (p.has('right') ? 1 : 0) - (p.has('left') ? 1 : 0);
  const b = p.has('brake') ? 1 : 0;
  const g = (p.has('gas') || (autoGas && !b)) ? 1 : 0;
  inp = { s, g, b, d: p.has('drift') ? 1 : 0 };
  const sig = JSON.stringify(inp);
  if (force || sig !== lastSent) { lastSent = sig; net?.send({ t: 'in', ...inp }); }
}
setInterval(() => { if (!$('drive').classList.contains('hidden')) pushInput(true); }, 250);

function tap(k) {
  if (k === 'boost') net?.send({ t: 'boost' });
  if (k === 'item') net?.send({ t: 'item' });
}
const drive = $('drive');
drive.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const k = keyAt(e.clientX, e.clientY);
  if (!k) return;
  held.set(e.pointerId, k);
  if (k === 'boost' || k === 'item') tap(k);
  pushInput();
});
drive.addEventListener('pointermove', (e) => {
  if (!held.has(e.pointerId)) return;
  const prev = held.get(e.pointerId);
  // kun styring og pedaler kan "skli" mellom knapper
  if (prev === 'boost' || prev === 'item') return;
  const k = keyAt(e.clientX, e.clientY);
  if (k && k !== prev && k !== 'boost' && k !== 'item') { held.set(e.pointerId, k); pushInput(); }
});
const up = (e) => { if (held.delete(e.pointerId)) pushInput(); };
drive.addEventListener('pointerup', up);
drive.addEventListener('pointercancel', up);
drive.addEventListener('lostpointercapture', up);
drive.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (document.body.classList.contains('driving')) e.preventDefault(); }, { passive: false });

const KEYMAP = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'gas', w: 'gas', ArrowDown: 'brake', s: 'brake', Shift: 'drift' };
addEventListener('keydown', (e) => {
  if ($('drive').classList.contains('hidden') || e.repeat) return;
  if (KEYMAP[e.key]) { keys.add(KEYMAP[e.key]); pushInput(); e.preventDefault(); }
  if (e.key === ' ') { tap('item'); e.preventDefault(); }
  if (e.key === 'b' || e.key === 'e') tap('boost');
});
addEventListener('keyup', (e) => { if (KEYMAP[e.key]) { keys.delete(KEYMAP[e.key]); pushInput(); } });
addEventListener('blur', () => { keys.clear(); held.clear(); pushInput(); });

// ------------------------------------------------------------ skjerm våken
let lock = null;
async function wakeLock() { try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch {} }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { wakeLock(); if (joined && net) net.send({ t: 'hello' }); }
});
addEventListener('pointerdown', wakeLock, { once: true });

// automatisk tilkobling på nytt etter omlasting av siden
if (params.get('kode') && profile.name && sessionStorage.getItem?.('tt-joined') === params.get('kode').toUpperCase()) {
  $('joinForm').requestSubmit();
}
window.addEventListener('pagehide', () => { if (joined) try { sessionStorage.setItem('tt-joined', code); } catch {} });
