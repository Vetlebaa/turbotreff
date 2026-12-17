// Enkle syntetiske lydeffekter (Web Audio). Lyden følger AirPlay til TV-en.
let ac = null, master = null, engine = null;
export let muted = false;

export function unlockAudio() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
  } catch {}
}
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.55; }

function tone({ f = 440, f2 = null, d = 0.15, type = 'square', v = 0.2, delay = 0 }) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.02);
}
function noise({ d = 0.3, v = 0.3, f = 1200, q = 1, f2 = null, delay = 0 }) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay, len = Math.ceil(ac.sampleRate * d), buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = buf; fl.type = 'bandpass'; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  src.connect(fl); fl.connect(g); g.connect(master); src.start(t);
}

export const sfx = {
  count: () => tone({ f: 520, d: 0.25, type: 'square', v: 0.18 }),
  go: () => { tone({ f: 1040, d: 0.5, type: 'square', v: 0.2 }); tone({ f: 1560, d: 0.5, type: 'triangle', v: 0.12 }); },
  pickup: () => { tone({ f: 660, f2: 1320, d: 0.12, type: 'triangle', v: 0.15 }); tone({ f: 990, f2: 1760, d: 0.12, type: 'triangle', v: 0.1, delay: 0.08 }); },
  boost: () => noise({ d: 0.7, v: 0.35, f: 400, f2: 2400, q: 2 }),
  rocket: () => noise({ d: 0.6, v: 0.3, f: 2000, f2: 500, q: 3 }),
  boom: () => { noise({ d: 0.8, v: 0.6, f: 300, f2: 60, q: 0.7 }); tone({ f: 110, f2: 40, d: 0.5, type: 'sine', v: 0.4 }); },
  oil: () => { tone({ f: 300, f2: 120, d: 0.35, type: 'sawtooth', v: 0.12 }); noise({ d: 0.3, v: 0.2, f: 800, q: 4 }); },
  shield: () => { tone({ f: 400, f2: 1200, d: 0.35, type: 'sine', v: 0.2 }); tone({ f: 600, f2: 1800, d: 0.35, type: 'sine', v: 0.12, delay: 0.05 }); },
  blocked: () => tone({ f: 1500, f2: 900, d: 0.2, type: 'triangle', v: 0.2 }),
  swap: () => { for (let i = 0; i < 6; i++) tone({ f: 400 + i * 150, d: 0.09, type: 'square', v: 0.1, delay: i * 0.05 }); },
  refill: () => { for (let i = 0; i < 3; i++) tone({ f: 700 + i * 220, d: 0.1, type: 'triangle', v: 0.15, delay: i * 0.07 }); },
  charge: () => tone({ f: 880, f2: 1320, d: 0.1, type: 'triangle', v: 0.08 }),
  bump: () => noise({ d: 0.12, v: 0.25, f: 200, q: 1 }),
  wall: () => noise({ d: 0.15, v: 0.2, f: 600, q: 1 }),
  lap: () => { tone({ f: 784, d: 0.12, type: 'square', v: 0.12 }); tone({ f: 1047, d: 0.2, type: 'square', v: 0.12, delay: 0.12 }); },
  finish: () => [523, 659, 784, 1047].forEach((f, i) => tone({ f, d: 0.25, type: 'square', v: 0.13, delay: i * 0.12 })),
  join: () => { tone({ f: 600, d: 0.08, type: 'triangle', v: 0.15 }); tone({ f: 900, d: 0.12, type: 'triangle', v: 0.15, delay: 0.08 }); },
  fanfare: () => [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone({ f, d: 0.3, type: 'square', v: 0.12, delay: i * 0.16 })),
};

// Motorbrum som følger gjennomsnittsfarten
export function engineHum(speed01) {
  if (!ac || muted) { if (engine) engine.g.gain.value = 0; return; }
  if (!engine) {
    const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500;
    g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(master); o.start(); o2.start();
    engine = { o, o2, g, f };
  }
  const t = ac.currentTime;
  engine.o.frequency.setTargetAtTime(45 + speed01 * 90, t, 0.1);
  engine.o2.frequency.setTargetAtTime(46.5 + speed01 * 92, t, 0.1);
  engine.f.frequency.setTargetAtTime(300 + speed01 * 700, t, 0.1);
  engine.g.gain.setTargetAtTime(speed01 > 0.01 ? 0.035 + speed01 * 0.05 : 0, t, 0.2);
}
