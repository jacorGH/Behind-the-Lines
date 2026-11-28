// All sound is synthesized with WebAudio — no audio files to ship.
let ctx = null, master = null, room = null, noiseBuf = null;
export const listener = { x: 0, y: 0 };

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 6;
  master.connect(comp); comp.connect(ctx.destination);
  // short slap-back echo: sounds like shots bouncing off village walls
  room = ctx.createGain(); room.gain.value = 0.35;
  const delay = ctx.createDelay(1); delay.delayTime.value = 0.11;
  const fb = ctx.createGain(); fb.gain.value = 0.3;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
  room.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

function out(vol, x, y) {
  // distance attenuation + stereo pan relative to the player
  let v = vol, pan = 0;
  if (x !== undefined) {
    const dx = x - listener.x, dy = y - listener.y, dist = Math.hypot(dx, dy);
    v *= Math.max(0, 1 - dist / 34) ** 1.6;
    pan = Math.max(-1, Math.min(1, dx / 12));
  }
  if (v < 0.01) return null;
  const g = ctx.createGain(); g.gain.value = v;
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    g.connect(p); p.connect(master); p.connect(room);
  } else { g.connect(master); g.connect(room); }
  return g;
}

function noise(dest, t, dur, f0, f1, vol, type = 'lowpass', q = 0.8) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
}
function tone(dest, t, dur, f0, f1, vol, type = 'sine') {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}

const SFX = {
  smg(d, t) { noise(d, t, 0.09, 3200, 500, 0.9); tone(d, t, 0.07, 160, 60, 0.7); },
  rifle(d, t) { noise(d, t, 0.22, 4200, 300, 1); tone(d, t, 0.12, 140, 40, 0.9); noise(d, t + 0.02, 0.4, 900, 120, 0.25); },
  kar(d, t) { noise(d, t, 0.25, 3000, 250, 0.9); tone(d, t, 0.12, 120, 40, 0.8); },
  mp40(d, t) { noise(d, t, 0.08, 2600, 450, 0.8); tone(d, t, 0.06, 150, 60, 0.5); },
  mg42(d, t) { noise(d, t, 0.06, 2400, 600, 0.75); tone(d, t, 0.05, 110, 50, 0.6); },
  pistol(d, t) { noise(d, t, 0.1, 3500, 600, 0.7); },
  ping(d, t) { tone(d, t, 0.9, 2650, 2500, 0.35); tone(d, t, 0.6, 4100, 3900, 0.15); tone(d, t, 0.4, 5900, 5800, 0.06); },
  boom(d, t) { noise(d, t, 1.4, 1800, 60, 1); tone(d, t, 0.9, 90, 25, 1); noise(d, t + 0.05, 2.2, 500, 40, 0.4); },
  rumble(d, t) { noise(d, t, 2.5, 220, 40, 0.8); tone(d, t, 1.6, 50, 22, 0.6); },
  hurt(d, t) { noise(d, t, 0.18, 500, 120, 0.8); tone(d, t, 0.15, 110, 60, 0.6, 'triangle'); },
  hit(d, t) { tone(d, t, 0.04, 2400, 1800, 0.35, 'square'); },
  thud(d, t) { noise(d, t, 0.12, 700, 150, 0.6); },
  ric(d, t) { tone(d, t, 0.25, 3200 + Math.random() * 1500, 900, 0.12, 'sawtooth'); },
  click(d, t) { noise(d, t, 0.03, 5000, 3000, 0.5, 'bandpass', 3); },
  reload(d, t) { noise(d, t, 0.04, 4000, 2000, 0.6, 'bandpass', 2); noise(d, t + 0.35, 0.05, 2500, 1200, 0.7, 'bandpass', 2); },
  pickup(d, t) { tone(d, t, 0.09, 880, 880, 0.3, 'triangle'); tone(d, t + 0.09, 0.14, 1320, 1320, 0.3, 'triangle'); },
  pin(d, t) { tone(d, t, 0.05, 3800, 2900, 0.2, 'square'); noise(d, t + 0.08, 0.05, 3000, 1000, 0.4); },
  bounce(d, t) { noise(d, t, 0.06, 1500, 400, 0.5); },
  roll(d, t) { noise(d, t, 0.3, 900, 200, 0.5); },
  whistle(d, t) {
    for (let k = 0; k < 2; k++) {
      const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
      const s = t + k * 0.45;
      o.frequency.value = 2900; lfo.frequency.value = 38; lg.gain.value = 180;
      lfo.connect(lg); lg.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.25, s + 0.02);
      g.gain.setValueAtTime(0.25, s + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.38);
      o.connect(g); g.connect(d); o.start(s); lfo.start(s); o.stop(s + 0.4); lfo.stop(s + 0.4);
    }
  },
  grease(d, t) { noise(d, t, 0.1, 2200, 400, 0.85); tone(d, t, 0.08, 130, 50, 0.7); },
  bar(d, t) { noise(d, t, 0.16, 3600, 300, 1); tone(d, t, 0.1, 120, 40, 0.9); },
  shotgun(d, t) { noise(d, t, 0.35, 2800, 150, 1); tone(d, t, 0.18, 100, 30, 1); setTimeout(() => { if (ctx) { const g = out(0.6); g && noise(g, ctx.currentTime, 0.05, 1800, 900, 0.6, 'bandpass', 2); g && noise(g, ctx.currentTime + 0.12, 0.06, 1400, 700, 0.7, 'bandpass', 2); } }, 420); },
  silenced(d, t) { noise(d, t, 0.05, 1200, 400, 0.35); tone(d, t, 0.03, 300, 120, 0.2); },
  welrod(d, t) { noise(d, t, 0.06, 900, 300, 0.25); noise(d, t + 0.01, 0.02, 4000, 3000, 0.15, 'bandpass', 3); },
  bolt(d, t) { noise(d, t, 0.05, 3000, 1500, 0.6, 'bandpass', 2); noise(d, t + 0.18, 0.06, 2200, 1100, 0.7, 'bandpass', 2); },
  bark(d, t) { for (const o of [0, 0.22]) { noise(d, t + o, 0.12, 900, 350, 0.9, 'bandpass', 3); tone(d, t + o, 0.1, 420, 260, 0.35, 'sawtooth'); } },
  yelp(d, t) { tone(d, t, 0.25, 1400, 700, 0.3, 'sawtooth'); tone(d, t + 0.28, 0.25, 1300, 650, 0.22, 'sawtooth'); },
  growl(d, t) { noise(d, t, 0.6, 260, 180, 0.4, 'bandpass', 4); tone(d, t, 0.6, 85, 75, 0.25, 'sawtooth'); },
  bite(d, t) { noise(d, t, 0.08, 1500, 400, 0.8); tone(d, t, 0.06, 200, 90, 0.5, 'square'); },
  clack(d, t) { noise(d, t, 0.05, 700, 300, 0.45, 'bandpass', 3); noise(d, t + 0.11, 0.05, 650, 280, 0.35, 'bandpass', 3); },
  trainwhistle(d, t) {
    for (const f of [520, 660, 780]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.1); g.gain.setValueAtTime(0.08, t + 1.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      o.connect(lp); lp.connect(g); g.connect(d); o.start(t); o.stop(t + 1.85);
    }
    noise(d, t, 1.8, 3000, 2000, 0.12, 'bandpass', 1);
  },
  type(d, t) { noise(d, t, 0.025, 4200 + Math.random() * 1500, 2500, 0.5, 'bandpass', 2.5); tone(d, t, 0.02, 180, 120, 0.15, 'square'); },
  bell(d, t) { tone(d, t, 0.7, 2350, 2300, 0.18); tone(d, t, 0.4, 4700, 4650, 0.05); },
  stamp(d, t) { noise(d, t, 0.12, 500, 120, 0.9); tone(d, t, 0.1, 90, 50, 0.6); },
  tick(d, t) { tone(d, t, 0.03, 1800, 1700, 0.18, 'square'); },
  // radio: morse keying while you tamper, a burst of static when it's done
  morse(d, t) { const n = 1 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) tone(d, t + i * 0.09, Math.random() < 0.5 ? 0.04 : 0.11, 760, 760, 0.12, 'sine'); },
  static(d, t) { for (let i = 0; i < 7; i++) noise(d, t + i * 0.06 + Math.random() * 0.03, 0.05 + Math.random() * 0.06, 2600, 1800, 0.35, 'bandpass', 1.5); noise(d, t, 0.6, 3000, 2400, 0.18, 'bandpass', 0.7); },
  hiss(d, t) { noise(d, t, 1.6, 7000, 3500, 0.45, 'highpass'); noise(d, t, 0.15, 1200, 300, 0.5); },
  box(d, t) { noise(d, t, 0.12, 600, 200, 0.7); noise(d, t + 0.05, 0.08, 1800, 900, 0.3, 'bandpass', 2); },
  // that "!" sting — a nod to a certain sneaking mission
  sting(d, t) { tone(d, t, 0.09, 740, 740, 0.22, 'square'); tone(d, t + 0.09, 0.35, 1480, 1460, 0.22, 'square'); tone(d, t + 0.09, 0.35, 1109, 1100, 0.1, 'triangle'); },
  stab(d, t) { noise(d, t, 0.12, 900, 200, 0.7); tone(d, t, 0.1, 90, 50, 0.6); },
  glass(d, t) { for (let i = 0; i < 6; i++) tone(d, t + i * 0.03, 0.2, 3000 + Math.random() * 3000, 2000, 0.12, 'triangle'); noise(d, t, 0.3, 6000, 2000, 0.4, 'highpass'); },
  siren(d, t) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(400, t); o.frequency.linearRampToValueAtTime(900, t + 0.8); o.frequency.linearRampToValueAtTime(400, t + 1.6);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.1); g.gain.setValueAtTime(0.18, t + 1.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    o.connect(f); f.connect(g); g.connect(d); o.start(t); o.stop(t + 1.75);
  },
  free(d, t) { tone(d, t, 0.12, 660, 660, 0.25, 'triangle'); tone(d, t + 0.12, 0.12, 880, 880, 0.25, 'triangle'); tone(d, t + 0.24, 0.3, 1100, 1100, 0.25, 'triangle'); },
  win(d, t) { [523, 659, 784, 1046].forEach((f, i) => tone(d, t + i * 0.16, 0.5, f, f, 0.25, 'triangle')); },
  lose(d, t) { [392, 330, 262].forEach((f, i) => tone(d, t + i * 0.3, 0.6, f, f * 0.98, 0.25, 'triangle')); },
};

export function sfx(name, vol = 1, x, y) {
  if (!ctx || !SFX[name]) return;
  const d = out(vol, x, y);
  if (d) SFX[name](d, ctx.currentTime);
}
