// TV / moderator: lobby, innstillinger, løpsflyt og HUD.
import { HostNet } from './net.js';
import { VEH, COLORS, ITEM_SVG, ITEMS, buildSprite, drawSprite } from './shared.js';
import { TRACKS, TRACK_BY_ID } from './tracks.js';
import { buildTrack, Race, makeBots, MAX_CHARGES } from './game.js';
import { Renderer, TILT } from './render.js';
import { sfx, unlockAudio, engineHum, setMuted, muted } from './sfx.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtTime = (t) => t == null ? '–' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

// ------------------------------------------------------------ tilstand
const DEFAULTS = { mode: 'single', track: 'by', laps: 3, bots: 2, level: 1, items: 1, gpRaces: 4, koDrop: 1 };
let settings = { ...DEFAULTS };
try { Object.assign(settings, JSON.parse(localStorage.getItem('tt-settings') || '{}')); } catch {}
const LIMITS = { laps: [1, 9], bots: [0, 7], gpRaces: [2, 6], koDrop: [1, 3] };

const players = new Map(); // pid -> profil
let phase = 'lobby';       // lobby | intro | race | results
let session = null, race = null, track = null, paused = false, introT = 0, resultTimer = 0;
const net = new HostNet();
const cv = $('cv');
const R = new Renderer(cv);

// lobbybane
let lobbyTrack = buildTrack(TRACK_BY_ID[settings.track] || TRACKS[0]);
R.setTrack(lobbyTrack);
R.updateCamera([], -1, 'overview');

// ------------------------------------------------------------ nettverk
net.on('status', (s) => {
  $('netStatus').textContent = s === 'ok' ? (net.mode === 'ws' ? 'Lokal server ✓' : 'Direkte tilkobling (PeerJS) ✓') : 'Mistet forbindelsen – prøver igjen …';
  $('netStatus').className = 'net ' + (s === 'ok' ? 'ok' : 'bad');
});
net.on('join', (pid) => {
  let p = players.get(pid);
  if (!p) {
    const used = new Set([...players.values()].map((q) => q.color));
    p = { pid, name: 'Fører ' + (players.size + 1), veh: 'racer', color: COLORS.find((c) => !used.has(c)) || COLORS[0], stripe: '#f5f5f5', ready: false };
    players.set(pid, p);
    sfx.join();
  }
  p.online = true; p.leftAt = 0;
  sendState(pid);
  refreshLobby();
});
net.on('leave', (pid) => {
  const p = players.get(pid);
  if (!p) return;
  p.online = false; p.leftAt = performance.now();
  refreshLobby();
});
net.on('msg', (pid, m) => {
  const p = players.get(pid);
  if (!p || !m) return;
  const car = race && race.cars.find((c) => c.id === pid);
  switch (m.t) {
    case 'profile': {
      p.name = String(m.name || p.name).slice(0, 14).trim() || p.name;
      if (VEH[m.veh]) p.veh = m.veh;
      if (/^#[0-9a-f]{6}$/i.test(m.color)) p.color = m.color;
      if (/^#[0-9a-f]{6}$/i.test(m.stripe)) p.stripe = m.stripe;
      p.ready = !!m.ready;
      refreshLobby();
      break;
    }
    case 'in':
      if (car) { car.inp.s = Math.max(-1, Math.min(1, +m.s || 0)); car.inp.g = m.g ? 1 : 0; car.inp.b = m.b ? 1 : 0; car.inp.d = m.d ? 1 : 0; }
      break;
    case 'boost': if (car && race.phase === 'race') car.wantBoost = true; break;
    case 'item': if (car && race.phase === 'race') car.wantItem = true; break;
    case 'hello': sendState(pid); break;
  }
});

net.start().then((code) => {
  $('code').textContent = code;
  const url = new URL('play.html', location.href);
  $('joinUrl').textContent = url.host + url.pathname.replace(/\/play\.html$/, '/') ;
  url.searchParams.set('kode', code);
  try {
    const qr = window.qrcode(0, 'M'); qr.addData(url.toString()); qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  } catch { $('qr').textContent = ''; }
}).catch((e) => {
  $('netStatus').textContent = 'Kunne ikke starte: ' + e.message;
  $('netStatus').className = 'net bad';
});

function playerState(pid) {
  const p = players.get(pid);
  const st = { t: 'state', phase, code: net.code, mode: settings.mode };
  if (!p) return st;
  st.profile = { name: p.name, veh: p.veh, color: p.color, stripe: p.stripe, ready: p.ready };
  if (session) {
    st.inSession = session.entrants.some((e) => e.id === pid);
    st.out = session.mode === 'ko' && st.inSession && !session.alive.has(pid);
  }
  if (race) {
    st.inRace = race.cars.some((c) => c.id === pid);
    st.track = race.T.def.name;
  }
  if (phase === 'results' && session?.last) {
    const r = session.last.find((x) => x.id === pid);
    if (r) {
      st.result = { place: r.place, of: session.last.length, time: r.time, pts: r.pts, total: r.total, status: r.status };
    }
    st.final = session.final ? { champion: session.champion?.name, you: session.champion?.id === pid } : null;
    st.raceInfo = session.raceLabel;
  }
  return st;
}
function sendState(pid) { net.send(pid, playerState(pid)); }
function sendAllStates() { for (const pid of players.keys()) if (players.get(pid).online) sendState(pid); }

// ------------------------------------------------------------ lobby-UI
function saveSettings() { try { localStorage.setItem('tt-settings', JSON.stringify(settings)); } catch {} }

const TRACK_LEN = Object.fromEntries(TRACKS.map((t) => [t.id, buildTrack(t).L]));
function lenLabel(L) { return L < 5000 ? 'Kort' : L < 7500 ? 'Middels' : 'Lang'; }

function buildTrackChips() {
  const el = $('trackChips');
  el.innerHTML = TRACKS.map((t) => `<button data-v="${t.id}">${esc(t.name)}<small>${lenLabel(TRACK_LEN[t.id])}</small></button>`).join('')
    + `<button data-v="random">Tilfeldig<small>Overraskelse</small></button>`;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    settings.track = b.dataset.v; saveSettings(); refreshSettings();
    if (b.dataset.v !== 'random') { lobbyTrack = buildTrack(TRACK_BY_ID[b.dataset.v]); R.setTrack(lobbyTrack); }
  });
}
buildTrackChips();

document.querySelectorAll('.seg').forEach((seg) => seg.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const k = seg.dataset.set, v = b.dataset.v;
  settings[k] = k === 'mode' ? v : Number(v);
  saveSettings(); refreshSettings();
}));
document.querySelectorAll('.step').forEach((st) => st.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const k = st.dataset.set, [lo, hi] = LIMITS[k];
  settings[k] = Math.max(lo, Math.min(hi, settings[k] + Number(b.dataset.d)));
  saveSettings(); refreshSettings(); refreshLobby();
}));

const MODE_INFO = {
  single: 'Ett løp. Først over mål vinner.',
  gp: 'Flere løp på ulike baner. Poeng: 10-8-6-5-4-3-2-1. Flest poeng vinner.',
  ko: 'Utslagsløp: de siste i hvert løp ryker ut. De beste går videre til neste runde.',
};
function refreshSettings() {
  document.querySelectorAll('.seg').forEach((seg) => {
    seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', String(settings[seg.dataset.set]) === b.dataset.v));
  });
  document.querySelectorAll('.step').forEach((st) => { st.querySelector('b').textContent = settings[st.dataset.set]; });
  $('trackChips').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === settings.track));
  document.querySelectorAll('[data-only]').forEach((r) => r.classList.toggle('hidden', r.dataset.only !== settings.mode));
  $('modeInfo').textContent = MODE_INFO[settings.mode];
  const t = TRACK_BY_ID[settings.track];
  $('trackInfo').textContent = t ? t.desc : 'En tilfeldig bane velges for hvert løp.';
}
refreshSettings();

function previewCanvas(p) {
  const c = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1);
  c.width = 84 * dpr; c.height = 56 * dpr;
  const ctx = c.getContext('2d');
  drawSprite(ctx, buildSprite(p.veh, p.color, p.stripe), 42 * dpr, 40 * dpr, -0.5, 1.45 * dpr);
  return c;
}

function refreshLobby() {
  // fjern spillere som har vært borte lenge
  for (const [pid, p] of players) if (!p.online && phase === 'lobby' && performance.now() - p.leftAt > 45000) players.delete(pid);
  const list = $('plist');
  list.innerHTML = '';
  const humans = [...players.values()];
  for (const p of humans) {
    const d = document.createElement('div');
    d.className = 'pcard' + (p.online ? '' : ' off') + (p.ready ? ' ready' : '');
    d.style.setProperty('--c', p.color);
    d.append(previewCanvas(p));
    const info = document.createElement('div');
    info.className = 'pinfo';
    info.innerHTML = `<b>${esc(p.name)}</b><small>${esc(VEH[p.veh].name)}${p.online ? '' : ' · frakoblet'}</small>`;
    d.append(info);
    const st = document.createElement('span'); st.className = 'pstat'; st.textContent = p.ready ? 'Klar' : 'Velger …';
    d.append(st);
    const k = document.createElement('button'); k.className = 'kick'; k.textContent = '×'; k.setAttribute('aria-label', 'Fjern ' + p.name);
    k.onclick = () => { net.kick(p.pid); players.delete(p.pid); refreshLobby(); };
    d.append(k);
    list.append(d);
  }
  const bots = makeBots(settings.bots, humans.map((h) => h.name), 42);
  for (const b of bots) {
    const d = document.createElement('div');
    d.className = 'pcard bot'; d.style.setProperty('--c', b.color);
    d.append(previewCanvas(b));
    const info = document.createElement('div'); info.className = 'pinfo';
    info.innerHTML = `<b>${esc(b.name)}</b><small>Datastyrt · ${esc(VEH[b.veh].name)}</small>`;
    d.append(info); list.append(d);
  }
  $('pcount').textContent = humans.filter((p) => p.online).length;
  $('emptyHint').classList.toggle('hidden', humans.length > 0);
  const total = humans.filter((p) => p.online).length + settings.bots;
  $('startBtn').disabled = total < 1;
  $('startBtn').textContent = total < 1 ? 'Venter på førere …' : settings.mode === 'single' ? 'Start løpet' : settings.mode === 'gp' ? 'Start Grand Prix' : 'Start utslagsløp';
  lobbyCars = [...humans.filter((p) => p.online), ...bots];
}
let lobbyCars = [];
refreshLobby();
setInterval(() => phase === 'lobby' && refreshLobby(), 5000);

// ------------------------------------------------------------ økter og løp
$('startBtn').onclick = () => { unlockAudio(); wakeLock(); startSession(); };

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function startSession() {
  const humans = [...players.values()].filter((p) => p.online)
    .map((p) => ({ id: p.pid, name: p.name, veh: p.veh, color: p.color, stripe: p.stripe, bot: false }));
  const bots = makeBots(settings.bots, humans.map((h) => h.name), 42);
  const entrants = [...humans, ...bots];
  if (!entrants.length) return;
  if (settings.mode === 'ko' && entrants.length < 2) { flashMsg('Utslag krever minst 2 førere – legg til datastyrte.'); return; }
  let order;
  if (settings.track === 'random') order = shuffle(TRACKS.map((t) => t.id));
  else { const i = TRACKS.findIndex((t) => t.id === settings.track); order = [...TRACKS.slice(i), ...TRACKS.slice(0, i)].map((t) => t.id); if (settings.mode !== 'single') order = [order[0], ...shuffle(order.slice(1))]; }
  session = {
    mode: settings.mode, entrants, raceNo: 0, order, points: {}, alive: new Set(entrants.map((e) => e.id)),
    total: settings.mode === 'gp' ? settings.gpRaces : settings.mode === 'ko' ? null : 1, final: false,
  };
  nextRace();
}

function nextRace() {
  const s = session;
  const parts = s.entrants.filter((e) => s.alive.has(e.id)).filter((e) => e.bot || players.get(e.id)?.online)
    .map((e) => {
      if (e.bot) return e;
      const p = players.get(e.id);
      return { ...e, name: p.name, veh: p.veh, color: p.color, stripe: p.stripe };
    });
  if (!parts.length) { toLobby(); return; }
  // utslag: tilfeldig startrekkefølge første gang, ellers sist forrige løp starter fremst
  if (s.last) parts.sort((a, b) => (s.last.find((r) => r.id === b.id)?.place || 0) - (s.last.find((r) => r.id === a.id)?.place || 0));
  else shuffle(parts);
  const tid = s.order[s.raceNo % s.order.length];
  track = buildTrack(TRACK_BY_ID[tid]);
  race = new Race(track, parts, { laps: settings.laps, items: !!settings.items, level: settings.level });
  R.setTrack(track);
  R.updateCamera([], -1, 'overview');
  phase = 'intro'; introT = 3.2; paused = false;
  s.raceLabel = s.mode === 'gp' ? `Løp ${s.raceNo + 1} av ${s.total}` : s.mode === 'ko' ? `Utslagsrunde ${s.raceNo + 1}` : '';
  showScreen('race');
  banner(`<div class="intro"><small>${esc(s.raceLabel || 'Vanlig løp')}</small><b>${esc(track.def.name)}</b><span>${esc(track.def.desc)}</span><em>${settings.laps} ${settings.laps === 1 ? 'runde' : 'runder'} · ${parts.length} førere</em></div>`, 3.2);
  feedEl.innerHTML = '';
  sendAllStates();
}

function finishRace() {
  const s = session, res = race.results;
  const n = res.length;
  for (const r of res) {
    r.pts = s.mode === 'gp' ? (POINTS[r.place - 1] || 0) : 0;
    s.points[r.id] = (s.points[r.id] || 0) + r.pts;
    r.total = s.points[r.id];
  }
  if (s.mode === 'ko') {
    let drop = Math.min(settings.koDrop, n - 1);
    const out = res.slice(n - drop);
    for (const r of res) r.status = out.includes(r) ? 'Ute' : 'Videre';
    for (const r of out) s.alive.delete(r.id);
    // frakoblede spillere ryker også ut
    for (const r of res) if (!r.bot && !players.get(r.id)?.online) s.alive.delete(r.id);
    if (s.alive.size <= 1) {
      s.final = true;
      const wid = [...s.alive][0] || res[0].id;
      s.champion = s.entrants.find((e) => e.id === wid);
      for (const r of res) if (r.id === wid) r.status = 'Vinner!';
    }
  } else if (s.mode === 'gp') {
    if (s.raceNo + 1 >= s.total) {
      s.final = true;
      const best = [...s.entrants].sort((a, b) => (s.points[b.id] || 0) - (s.points[a.id] || 0))[0];
      s.champion = best;
    }
  } else { s.final = true; s.champion = s.entrants.find((e) => e.id === res[0].id); }
  s.last = res;
  s.raceNo++;
  phase = 'results';
  showResults();
  sendAllStates();
  sfx.fanfare();
}

function showResults() {
  const s = session, res = s.last, el = $('results');
  const medal = (p) => p <= 3 ? `<span class="medal m${p}">${p}</span>` : `<span class="medal">${p}</span>`;
  let head = `<div class="rhead"><small>${esc(s.raceLabel || 'Resultat')}</small><h1>${esc(race.T.def.name)}</h1></div>`;
  let cols = '<th></th><th>Fører</th><th>Kjøretøy</th><th>Tid</th><th>Beste runde</th>';
  if (s.mode === 'gp') cols += '<th>Poeng</th><th>Totalt</th>';
  if (s.mode === 'ko') cols += '<th>Status</th>';
  const rows = res.map((r) => {
    let tds = `<td>${medal(r.place)}</td><td><i class="sw" style="background:${r.color}"></i>${esc(r.name)}${r.bot ? ' <small>CPU</small>' : ''}</td><td>${esc(VEH[r.veh].name)}</td><td>${r.time != null ? fmtTime(r.time) : `<small>${r.laps}/${race.laps} runder</small>`}</td><td>${fmtTime(r.best)}</td>`;
    if (s.mode === 'gp') tds += `<td>+${r.pts}</td><td><b>${r.total}</b></td>`;
    if (s.mode === 'ko') tds += `<td class="st ${r.status === 'Ute' ? 'out' : 'in'}">${r.status}</td>`;
    return `<tr>${tds}</tr>`;
  }).join('');
  let extra = '';
  if (s.mode === 'gp') {
    const tab = [...s.entrants].sort((a, b) => (s.points[b.id] || 0) - (s.points[a.id] || 0));
    extra = `<div class="standing"><h3>${s.final ? 'Sluttstilling' : 'Stillingen etter ' + s.raceNo + ' av ' + s.total + ' løp'}</h3>${tab.map((e, i) => `<div><span>${i + 1}.</span><i class="sw" style="background:${e.color}"></i>${esc(e.name)}<b>${s.points[e.id] || 0}</b></div>`).join('')}</div>`;
  }
  let champ = '';
  if (s.final && s.champion && s.mode !== 'single') champ = `<div class="champ"><small>${s.mode === 'gp' ? 'Grand Prix-mester' : 'Utslagsvinner'}</small><b>🏆 ${esc(s.champion.name)}</b></div>`;
  else if (s.final && s.mode === 'single') champ = `<div class="champ"><small>Vinner</small><b>🏆 ${esc(res[0].name)}</b></div>`;
  const btns = s.final
    ? `<button class="big go" id="againBtn">${s.mode === 'single' ? 'Kjør igjen' : 'Ny turnering'}</button><button class="big alt" id="lobbyBtn">Til lobbyen</button>`
    : `<button class="big go" id="nextBtn">Neste løp ▶</button><button class="big alt" id="lobbyBtn">Avslutt</button>`;
  el.innerHTML = `<div class="rbox">${head}${champ}<div class="rgrid"><div class="scroll"><table>${`<thead><tr>${cols}</tr></thead>`}<tbody>${rows}</tbody></table></div>${extra}</div><div class="btns">${btns}</div></div>`;
  showScreen('results');
  $('lobbyBtn').onclick = toLobby;
  if ($('nextBtn')) $('nextBtn').onclick = nextRace;
  if ($('againBtn')) $('againBtn').onclick = () => startSession();
}

function toLobby() {
  phase = 'lobby'; race = null; session = null; paused = false;
  lobbyTrack = buildTrack(TRACK_BY_ID[settings.track] || TRACKS[0]);
  R.setTrack(lobbyTrack);
  for (const p of players.values()) p.ready = false;
  showScreen('lobby'); refreshLobby(); sendAllStates();
  engineHum(0);
}

function showScreen(which) {
  $('lobby').classList.toggle('hidden', which !== 'lobby');
  $('hud').classList.toggle('hidden', which !== 'race');
  $('results').classList.toggle('hidden', which !== 'results');
  $('pause').classList.add('hidden');
}

// ------------------------------------------------------------ pause
$('pauseBtn').onclick = () => { paused = true; $('pause').classList.remove('hidden'); };
$('resumeBtn').onclick = () => { paused = false; $('pause').classList.add('hidden'); };
$('restartBtn').onclick = () => { session.raceNo = Math.max(0, session.raceNo); nextRace(); };
$('quitBtn').onclick = toLobby;
$('muteBtn').onclick = () => { setMuted(!muted); $('muteBtn').textContent = 'Lyd: ' + (muted ? 'av' : 'på'); };

// ------------------------------------------------------------ HUD
const feedEl = $('feed');
let bannerT = 0;
function banner(html, t = 1.2, cls = '') { const b = $('banner'); b.innerHTML = html; b.className = 'show ' + cls; bannerT = t; }
function flashMsg(text) { banner(`<div class="msg">${esc(text)}</div>`, 2.5); if (phase === 'lobby') { $('hud').classList.remove('hidden'); setTimeout(() => phase === 'lobby' && $('hud').classList.add('hidden'), 2600); } }
function feed(html) {
  const d = document.createElement('div'); d.innerHTML = html; feedEl.prepend(d);
  while (feedEl.children.length > 4) feedEl.lastChild.remove();
  setTimeout(() => d.classList.add('fade'), 4500); setTimeout(() => d.remove(), 5200);
}
const nm = (c) => `<b style="--c:${c.color}">${esc(c.name)}</b>`;

function handleEvents() {
  for (const e of race.events) {
    const c = e.car;
    switch (e.type) {
      case 'count': sfx.count(); banner(`<div class="count">${e.n}</div>`, 0.9); break;
      case 'go': sfx.go(); banner('<div class="count go">KJØR!</div>', 1); break;
      case 'pickup': sfx.pickup(); break;
      case 'boost': sfx.boost(); break;
      case 'charge': if (!c.bot) sfx.charge(); break;
      case 'rocket': sfx.rocket(); feed(`${nm(c)} fyrte av en rakett${e.target ? ' mot ' + nm(e.target) : ''}`); break;
      case 'boom': sfx.boom(); break;
      case 'hit': feed(`${e.by ? nm(e.by) : 'Noen'} traff ${nm(c)}! 💥`); haptic(c, 'hit'); break;
      case 'oil': sfx.oil(); feed(`${nm(c)} skled i oljesølet${e.by && e.by !== c ? ' til ' + nm(e.by) : ''}`); haptic(c, 'oil'); break;
      case 'oildrop': feed(`${nm(c)} la igjen oljesøl`); break;
      case 'shield': sfx.shield(); feed(`${nm(c)} slo på skjoldet`); break;
      case 'blocked': sfx.blocked(); feed(`Skjoldet til ${nm(c)} stoppet ${e.what === 'bytte' ? 'plassbyttet' : 'raketten'} fra ${nm(e.by)}!`); break;
      case 'refill': sfx.refill(); feed(`${nm(c)} fylte opp boosten`); break;
      case 'swap': sfx.swap(); banner(`<div class="msg swap">${esc(c.name)} byttet plass med ${esc(e.other.name)}!</div>`, 2.2); haptic(e.other, 'swap'); break;
      case 'swapfail': feed(`${nm(c)} ligger allerede først – byttet gikk i vasken`); break;
      case 'bump': if (e.v > 220) sfx.bump(); break;
      case 'wall': if (e.v > 200) sfx.wall(); break;
      case 'lap': {
        if (c.rank === 0 && e.lap === race.laps) { banner('<div class="msg">Siste runde!</div>', 1.6); sfx.lap(); }
        break;
      }
      case 'finish': {
        sfx.finish();
        const pl = race.cars.filter((x) => x.finished).length;
        feed(`🏁 ${nm(c)} kom i mål som nr. ${pl}`);
        if (pl === 1) banner(`<div class="msg win">${esc(c.name)} vinner!</div>`, 2.4);
        break;
      }
      case 'end': resultTimer = 2.2; break;
    }
  }
  race.events.length = 0;
}
function haptic(c, k) { if (!c.bot) net.send(c.id, { t: 'fx', k }); }

let standingsT = 0;
function updateHud(dt) {
  standingsT -= dt;
  if (standingsT > 0) return;
  standingsT = 0.2;
  const ol = $('standings');
  ol.innerHTML = race.order.map((c) => {
    const lap = Math.max(1, Math.min(race.laps, c.lap));
    const tag = c.finished ? '🏁' : c.stunT > 0 ? '💫' : '';
    const it = c.item && c.rollT <= 0 ? `<i class="it">${ITEM_SVG[c.item]}</i>` : c.item ? '<i class="it roll">?</i>' : '';
    return `<li class="${c.shieldT > 0 ? 'sh' : ''}" style="--c:${c.color}"><span class="ps">${c.rank + 1}</span><span class="nm">${esc(c.name)}</span>${it}<span class="lp">${tag || lap + '/' + race.laps}</span></li>`;
  }).join('');
  const lead = race.order[0];
  const lap = Math.max(1, Math.min(race.laps, lead ? lead.lap : 1));
  $('lapinfo').innerHTML = `<span>Runde <b>${lap}</b>/${race.laps}</span><span>${fmtTime(race.time)}</span>` +
    (race.firstFinish !== null ? `<span class="warn">Slutt om ${Math.max(0, Math.ceil(25 - (race.time - race.firstFinish)))}s</span>` : '');
}

let hudSendT = 0;
function sendHud(dt) {
  hudSendT -= dt;
  if (hudSendT > 0) return;
  hudSendT = 0.12;
  for (const c of race.cars) {
    if (c.bot) continue;
    net.send(c.id, {
      t: 'hud', pos: c.rank + 1, n: race.cars.length, lap: Math.max(1, Math.min(race.laps, c.lap)), laps: race.laps,
      item: c.item, roll: c.rollT > 0, ch: c.charges, max: MAX_CHARGES, meter: Math.round(c.meter * 100) / 100,
      sh: c.shieldT > 0, st: c.stunT > 0, boost: c.boostT > 0, fin: c.finished,
      cd: race.phase === 'countdown' ? Math.ceil(race.count) : phase === 'intro' ? 4 : 0, surf: c.surf,
    });
  }
}

// ------------------------------------------------------------ hovedløkke
let last = performance.now(), acc = 0;
const STEP = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').className = ''; }
  if (phase === 'lobby') {
    const t = now / 1000;
    const pv = lobbyCars.map((p, k) => {
      const T = lobbyTrack, row = Math.floor(k / 2), idx = (T.N - 3 - row * 6 + T.N * 4) % T.N, off = (k % 2 ? 1 : -1) * T.W * 0.22;
      return { ...p, V: VEH[p.veh], x: T.xs[idx] - T.ty[idx] * off, y: T.ys[idx] + T.tx[idx] * off, h: T.hd[idx] + Math.sin(t * 2 + k) * 0.08 };
    });
    R.updateCamera([], dt, 'overview');
    R.draw(null, dt, { preview: pv });
    return;
  }
  if (!race) return;
  if (!paused && phase !== 'results') {
    if (phase === 'intro') {
      introT -= dt;
      if (introT <= 0) phase = 'race';
    } else {
      acc += dt;
      while (acc >= STEP) { race.step(STEP); acc -= STEP; }
    }
    handleEvents();
    if (resultTimer > 0) { resultTimer -= dt; if (resultTimer <= 0) finishRace(); }
    sendHud(dt);
    const avg = race.cars.filter((c) => !c.bot).reduce((s, c) => s + c.speed, 0) / Math.max(1, race.cars.filter((c) => !c.bot).length);
    engineHum(race.phase === 'race' ? Math.min(1, avg / 330) : 0);
  } else engineHum(0);
  if (phase !== 'results') updateHud(dt);
  R.updateCamera(phase === 'intro' ? [] : race.cars, paused ? 0 : dt, phase === 'intro' ? 'overview' : 'race');
  R.draw(race, paused ? 0 : dt);
}
requestAnimationFrame(frame);

// ------------------------------------------------------------ diverse
addEventListener('resize', () => { R.resize(); checkRotate(); });
let rotDismissed = false;
function checkRotate() {
  const portrait = innerHeight > innerWidth && innerWidth < 900;
  $('rotate').classList.toggle('hidden', !portrait || rotDismissed);
}
$('rotOk').onclick = () => { rotDismissed = true; checkRotate(); };
checkRotate();

let lock = null;
async function wakeLock() {
  try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wakeLock(); });
addEventListener('pointerdown', () => { unlockAudio(); wakeLock(); }, { once: true });

// for testing i nettleser
window.__tt = { get race() { return race; }, get phase() { return phase; }, players, settings, startSession, R };
