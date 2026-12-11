/**
 * Every sound effect is synthesized once at startup with an OfflineAudioContext
 * (mono, 22 kHz) so playback is a cheap buffer start — no samples to download.
 */

const RATE = 22050;

type Ctx = OfflineAudioContext;
type Wave = OscillatorType;

interface ToneOpts {
  type?: Wave;
  f0: number;
  f1?: number;
  t0?: number;
  dur: number;
  vol?: number;
  attack?: number;
  curve?: "exp" | "lin";
  vibrato?: number; // Hz
  vibDepth?: number; // Hz
  filter?: number; // lowpass cutoff
  q?: number;
}

function tone(ctx: Ctx, o: ToneOpts): void {
  const t0 = o.t0 ?? 0;
  const osc = ctx.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 !== undefined) {
    if (o.curve === "lin") osc.frequency.linearRampToValueAtTime(o.f1, t0 + o.dur);
    else osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t0 + o.dur);
  }
  const g = ctx.createGain();
  const vol = o.vol ?? 0.3;
  const atk = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  let node: AudioNode = osc;
  if (o.filter) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = o.filter;
    f.Q.value = o.q ?? 0.7;
    osc.connect(f);
    node = f;
  }
  node.connect(g);
  g.connect(ctx.destination);
  if (o.vibrato) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = o.vibrato;
    const lg = ctx.createGain();
    lg.gain.value = o.vibDepth ?? 10;
    lfo.connect(lg);
    lg.connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + o.dur + 0.02);
  }
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noiseBuffer(ctx: Ctx): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = b.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < d.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    d[i] = (seed / 0x7fffffff) * 2 - 1;
  }
  noiseBuf = b;
  return b;
}

interface NoiseOpts {
  t0?: number;
  dur: number;
  vol?: number;
  type?: BiquadFilterType;
  f0: number;
  f1?: number;
  q?: number;
  attack?: number;
}

function noise(ctx: Ctx, o: NoiseOpts): void {
  const t0 = o.t0 ?? 0;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const f = ctx.createBiquadFilter();
  f.type = o.type ?? "lowpass";
  f.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + o.dur);
  f.Q.value = o.q ?? 0.8;
  const g = ctx.createGain();
  const vol = o.vol ?? 0.3;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + (o.attack ?? 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  src.connect(f);
  f.connect(g);
  g.connect(ctx.destination);
  src.start(t0, Math.random() * 1.5);
  src.stop(t0 + o.dur + 0.02);
}

function bell(ctx: Ctx, f: number, t0: number, dur: number, vol: number): void {
  tone(ctx, { f0: f, t0, dur, vol });
  tone(ctx, { f0: f * 2.76, t0, dur: dur * 0.5, vol: vol * 0.35 });
  tone(ctx, { f0: f * 5.4, t0, dur: dur * 0.25, vol: vol * 0.12 });
}

function meow(ctx: Ctx, pitch: number, t0 = 0, len = 0.36, vol = 0.22): void {
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(380 * pitch, t0);
  osc.frequency.linearRampToValueAtTime(560 * pitch, t0 + len * 0.35);
  osc.frequency.linearRampToValueAtTime(330 * pitch, t0 + len);
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 3;
  f.frequency.setValueAtTime(700, t0);
  f.frequency.linearRampToValueAtTime(1600, t0 + len * 0.3);
  f.frequency.linearRampToValueAtTime(800, t0 + len);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.04);
  g.gain.setValueAtTime(vol, t0 + len * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  osc.connect(f);
  f.connect(g);
  g.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + len + 0.02);
}

const N = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

export const SFX: Record<string, { dur: number; make: (ctx: Ctx) => void }> = {
  jump: { dur: 0.14, make: (c) => tone(c, { type: "square", f0: 330, f1: 700, dur: 0.12, vol: 0.12, filter: 2400 }) },
  jump2: { dur: 0.14, make: (c) => tone(c, { type: "square", f0: 420, f1: 880, dur: 0.12, vol: 0.12, filter: 2800 }) },
  land: { dur: 0.1, make: (c) => { noise(c, { dur: 0.07, vol: 0.18, f0: 600, f1: 200 }); tone(c, { f0: 140, f1: 60, dur: 0.08, vol: 0.2 }); } },
  step: { dur: 0.04, make: (c) => noise(c, { dur: 0.03, vol: 0.07, type: "bandpass", f0: 1400, q: 1.5 }) },
  splat: { dur: 0.4, make: (c) => { noise(c, { dur: 0.25, vol: 0.3, f0: 1200, f1: 150 }); tone(c, { type: "triangle", f0: 300, f1: 60, dur: 0.35, vol: 0.3, vibrato: 18, vibDepth: 30 }); } },
  grab: { dur: 0.1, make: (c) => tone(c, { f0: 620, f1: 980, dur: 0.07, vol: 0.18 }) },
  throw: { dur: 0.22, make: (c) => noise(c, { dur: 0.2, vol: 0.2, type: "bandpass", f0: 700, f1: 2600, q: 1.2, attack: 0.03 }) },
  toss: { dur: 0.35, make: (c) => { noise(c, { dur: 0.25, vol: 0.18, type: "bandpass", f0: 600, f1: 2400, q: 1.2, attack: 0.03 }); tone(c, { type: "triangle", f0: 500, f1: 1300, dur: 0.3, vol: 0.12, vibrato: 9, vibDepth: 25 }); } },
  catch: { dur: 0.3, make: (c) => { tone(c, { type: "triangle", f0: N(81), dur: 0.1, vol: 0.2 }); tone(c, { type: "triangle", f0: N(88), t0: 0.07, dur: 0.2, vol: 0.2 }); } },
  crack: { dur: 0.3, make: (c) => { for (let i = 0; i < 3; i++) noise(c, { t0: i * 0.05, dur: 0.04, vol: 0.3, type: "highpass", f0: 2500 }); tone(c, { type: "triangle", f0: 500, f1: 380, t0: 0.05, dur: 0.2, vol: 0.12 }); } },
  shatter: { dur: 0.7, make: (c) => { for (let i = 0; i < 6; i++) noise(c, { t0: i * 0.04, dur: 0.06, vol: 0.28, type: "highpass", f0: 1800 + i * 300 }); tone(c, { type: "triangle", f0: 660, f1: 160, t0: 0.1, dur: 0.55, vol: 0.18 }); } },
  mend: { dur: 0.7, make: (c) => [72, 76, 79, 84].forEach((n, i) => tone(c, { f0: N(n), t0: i * 0.08, dur: 0.35, vol: 0.14 })) },
  checkpoint: { dur: 1.4, make: (c) => { bell(c, N(79), 0, 1.0, 0.16); bell(c, N(84), 0.12, 1.2, 0.16); bell(c, N(91), 0.24, 1.1, 0.1); } },
  plate: { dur: 0.1, make: (c) => { tone(c, { type: "square", f0: 220, dur: 0.04, vol: 0.12, filter: 1200 }); tone(c, { type: "square", f0: 330, t0: 0.04, dur: 0.05, vol: 0.1, filter: 1400 }); } },
  door: { dur: 0.6, make: (c) => { noise(c, { dur: 0.5, vol: 0.22, f0: 300, f1: 120, attack: 0.05 }); tone(c, { type: "sawtooth", f0: 70, f1: 55, dur: 0.45, vol: 0.06, filter: 300 }); } },
  splash: { dur: 0.45, make: (c) => { noise(c, { dur: 0.35, vol: 0.28, type: "bandpass", f0: 2000, f1: 400, q: 0.9 }); tone(c, { f0: 600, f1: 200, dur: 0.12, vol: 0.12 }); } },
  hug: { dur: 0.9, make: (c) => { tone(c, { type: "sawtooth", f0: 48, dur: 0.8, vol: 0.12, filter: 260, vibrato: 24, vibDepth: 6, attack: 0.1 }); [76, 79, 83].forEach((n, i) => tone(c, { f0: N(n), t0: 0.1 + i * 0.1, dur: 0.4, vol: 0.08 })); } },
  purr: { dur: 0.5, make: (c) => tone(c, { type: "sawtooth", f0: 46, dur: 0.45, vol: 0.1, filter: 240, vibrato: 26, vibDepth: 5, attack: 0.06 }) },
  boop: { dur: 0.12, make: (c) => tone(c, { f0: 950, f1: 1500, dur: 0.09, vol: 0.2 }) },
  bubble: { dur: 0.35, make: (c) => tone(c, { f0: 300, f1: 900, dur: 0.3, vol: 0.18, vibrato: 14, vibDepth: 60 }) },
  pop: { dur: 0.1, make: (c) => { tone(c, { f0: 1000, f1: 200, dur: 0.06, vol: 0.25 }); noise(c, { dur: 0.03, vol: 0.15, type: "highpass", f0: 3000 }); } },
  fish: { dur: 0.4, make: (c) => { tone(c, { type: "square", f0: N(83), dur: 0.07, vol: 0.12, filter: 4000 }); tone(c, { type: "square", f0: N(88), t0: 0.07, dur: 0.3, vol: 0.12, filter: 4000 }); } },
  bell: { dur: 1.6, make: (c) => { bell(c, N(84), 0, 1.4, 0.22); bell(c, N(84) * 1.01, 0.01, 1.2, 0.08); } },
  seesaw: { dur: 0.4, make: (c) => tone(c, { f0: 140, f1: 620, dur: 0.32, vol: 0.22, vibrato: 16, vibDepth: 40 }) },
  crumble: { dur: 0.35, make: (c) => { for (let i = 0; i < 4; i++) noise(c, { t0: i * 0.06, dur: 0.06, vol: 0.14, f0: 1400 - i * 200 }); } },
  swap: { dur: 0.4, make: (c) => { tone(c, { f0: 400, f1: 1300, dur: 0.16, vol: 0.16 }); tone(c, { f0: 1300, f1: 400, t0: 0.15, dur: 0.2, vol: 0.16 }); } },
  lantern: { dur: 1.0, make: (c) => { noise(c, { dur: 0.4, vol: 0.18, f0: 200, f1: 1400, attack: 0.1 }); bell(c, N(88), 0.15, 0.8, 0.1); } },
  photo: { dur: 0.25, make: (c) => { noise(c, { dur: 0.04, vol: 0.3, type: "highpass", f0: 2000 }); noise(c, { t0: 0.09, dur: 0.06, vol: 0.25, type: "highpass", f0: 1500 }); } },
  hop: { dur: 0.08, make: (c) => tone(c, { f0: 520, f1: 760, dur: 0.06, vol: 0.12 }) },
  reset: { dur: 0.6, make: (c) => [79, 74, 71, 67].forEach((n, i) => tone(c, { type: "triangle", f0: N(n), t0: i * 0.09, dur: 0.18, vol: 0.14 })) },
  caw: { dur: 0.6, make: (c) => { for (let i = 0; i < 2; i++) { tone(c, { type: "sawtooth", f0: 760, f1: 480, t0: i * 0.22, dur: 0.18, vol: 0.16, filter: 1800, q: 4 }); noise(c, { t0: i * 0.22, dur: 0.15, vol: 0.06, type: "bandpass", f0: 1500 }); } } },
  dive: { dur: 0.5, make: (c) => noise(c, { dur: 0.45, vol: 0.22, type: "bandpass", f0: 400, f1: 3000, q: 2, attack: 0.15 }) },
  stun: { dur: 0.6, make: (c) => { tone(c, { type: "square", f0: 320, f1: 80, dur: 0.16, vol: 0.18, filter: 1500 }); [96, 100, 96, 100].forEach((n, i) => tone(c, { f0: N(n), t0: 0.15 + i * 0.08, dur: 0.07, vol: 0.06 })); } },
  defeat: { dur: 1.4, make: (c) => { tone(c, { type: "sawtooth", f0: 700, f1: 200, dur: 0.6, vol: 0.14, filter: 1800, q: 3 }); [72, 76, 79, 84, 88].forEach((n, i) => tone(c, { type: "triangle", f0: N(n), t0: 0.5 + i * 0.1, dur: 0.4, vol: 0.14 })); } },
  bonk: { dur: 0.2, make: (c) => tone(c, { type: "square", f0: 260, f1: 90, dur: 0.14, vol: 0.16, filter: 1200 }) },
  snatch: { dur: 0.5, make: (c) => { tone(c, { type: "sawtooth", f0: 500, f1: 900, dur: 0.15, vol: 0.12, filter: 1600, q: 3 }); noise(c, { dur: 0.3, vol: 0.15, type: "bandpass", f0: 900, f1: 2500 }); } },
  pulley: { dur: 0.3, make: (c) => tone(c, { type: "sawtooth", f0: 95, f1: 120, dur: 0.25, vol: 0.08, filter: 700, q: 6, vibrato: 30, vibDepth: 20 }) },
  sink: { dur: 0.2, make: (c) => tone(c, { f0: 240, f1: 110, dur: 0.15, vol: 0.18 }) },
  ladder: { dur: 0.35, make: (c) => { for (let i = 0; i < 3; i++) tone(c, { type: "square", f0: 300 + i * 40, t0: i * 0.08, dur: 0.05, vol: 0.08, filter: 1500 }); } },
  zone: { dur: 1.2, make: (c) => [67, 71, 74, 79].forEach((n, i) => bell(c, N(n), i * 0.12, 0.8, 0.07)) },
  egg_dizzy: { dur: 0.5, make: (c) => tone(c, { type: "triangle", f0: 900, f1: 500, dur: 0.45, vol: 0.1, vibrato: 12, vibDepth: 80 }) },
  ui_move: { dur: 0.05, make: (c) => tone(c, { type: "square", f0: 660, dur: 0.035, vol: 0.07, filter: 3000 }) },
  ui_ok: { dur: 0.15, make: (c) => { tone(c, { type: "square", f0: 880, dur: 0.05, vol: 0.08, filter: 3000 }); tone(c, { type: "square", f0: 1320, t0: 0.05, dur: 0.08, vol: 0.08, filter: 3000 }); } },
  ui_back: { dur: 0.15, make: (c) => { tone(c, { type: "square", f0: 660, dur: 0.05, vol: 0.08, filter: 3000 }); tone(c, { type: "square", f0: 440, t0: 0.05, dur: 0.08, vol: 0.08, filter: 3000 }); } },
  ready: { dur: 0.5, make: (c) => [72, 79, 84].forEach((n, i) => tone(c, { type: "triangle", f0: N(n), t0: i * 0.07, dur: 0.25, vol: 0.14 })) },
  emote: { dur: 0.12, make: (c) => tone(c, { f0: 1200, f1: 1600, dur: 0.08, vol: 0.12 }) },
  meow0: { dur: 0.45, make: (c) => meow(c, 0.82) },
  meow1: { dur: 0.45, make: (c) => meow(c, 1.22) },
  hatch_crack: { dur: 0.25, make: (c) => { for (let i = 0; i < 2; i++) noise(c, { t0: i * 0.06, dur: 0.05, vol: 0.3, type: "highpass", f0: 2200 }); } },
  chirp: { dur: 0.5, make: (c) => { for (let i = 0; i < 3; i++) tone(c, { f0: 2200, f1: 3400, t0: i * 0.12, dur: 0.08, vol: 0.12 }); } },
  fanfare: { dur: 2.2, make: (c) => {
    const seq: [number, number, number][] = [[72, 0, 0.15], [76, 0.15, 0.15], [79, 0.3, 0.15], [84, 0.45, 0.5], [81, 0.95, 0.15], [84, 1.1, 0.9]];
    for (const [n, t, d] of seq) { tone(c, { type: "square", f0: N(n), t0: t, dur: d + 0.1, vol: 0.1, filter: 3000 }); tone(c, { type: "triangle", f0: N(n - 12), t0: t, dur: d + 0.1, vol: 0.12 }); }
    bell(c, N(96), 1.1, 1.0, 0.06);
  } },
};

export async function renderSfx(name: string): Promise<AudioBuffer | null> {
  const def = SFX[name];
  if (!def) return null;
  const OAC = (window as unknown as { OfflineAudioContext?: typeof OfflineAudioContext; webkitOfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!OAC) return null;
  const ctx = new OAC(1, Math.ceil(RATE * (def.dur + 0.05)), RATE);
  def.make(ctx);
  return ctx.startRendering();
}
