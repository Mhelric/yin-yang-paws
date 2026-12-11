/**
 * Small procedural soundtrack: each zone has its own key, tempo, chords and
 * instruments; melodies are generated once from a fixed seed (so they repeat
 * like a real tune) and scheduled with a lookahead timer.
 */

export interface Track {
  bpm: number;
  root: number; // midi note of the key
  scale: number[];
  chords: number[][]; // chord tones as scale degrees, one chord per bar
  lead: OscillatorType;
  leadVol: number;
  leadOct: number;
  arp: boolean;
  drums: 0 | 1 | 2; // 0 none, 1 soft, 2 lively
  pad: boolean;
  bellLead?: boolean;
  swing?: number;
  seed: number;
  density: number; // melody note probability
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MIXO = [0, 2, 4, 5, 7, 9, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const IN_SEN = [0, 1, 5, 7, 10, 12, 13]; // japanese flavour (7 entries for degree math)

export const TRACKS: Record<string, Track> = {
  title: { bpm: 84, root: 60, scale: MAJOR, chords: [[0, 2, 4], [5, 7, 9], [3, 5, 7], [4, 6, 8]], lead: "triangle", leadVol: 0.07, leadOct: 1, arp: true, drums: 0, pad: true, seed: 3, density: 0.45 },
  meadow: { bpm: 112, root: 62, scale: MAJOR, chords: [[0, 2, 4], [4, 6, 8], [5, 7, 9], [3, 5, 7]], lead: "square", leadVol: 0.045, leadOct: 1, arp: true, drums: 2, pad: false, seed: 11, density: 0.6, swing: 0.08 },
  creek: { bpm: 100, root: 65, scale: MAJOR, chords: [[0, 2, 4], [3, 5, 7], [1, 3, 5], [4, 6, 8]], lead: "triangle", leadVol: 0.08, leadOct: 1, arp: true, drums: 1, pad: true, seed: 23, density: 0.5 },
  grove: { bpm: 92, root: 64, scale: IN_SEN, chords: [[0, 2, 4], [3, 5, 0], [0, 2, 4], [4, 1, 3]], lead: "triangle", leadVol: 0.09, leadOct: 1, arp: false, drums: 1, pad: true, bellLead: true, seed: 31, density: 0.42 },
  ravine: { bpm: 120, root: 62, scale: MIXO, chords: [[0, 2, 4], [6, 8, 10], [3, 5, 7], [0, 2, 4]], lead: "square", leadVol: 0.045, leadOct: 1, arp: true, drums: 2, pad: false, seed: 41, density: 0.62 },
  caves: { bpm: 76, root: 57, scale: DORIAN, chords: [[0, 2, 4], [5, 7, 9], [3, 5, 7], [4, 6, 8]], lead: "sine", leadVol: 0.08, leadOct: 1, arp: false, drums: 0, pad: true, bellLead: true, seed: 53, density: 0.3 },
  temple: { bpm: 88, root: 62, scale: IN_SEN, chords: [[0, 2, 4], [1, 3, 5], [0, 2, 4], [3, 5, 0]], lead: "triangle", leadVol: 0.09, leadOct: 1, arp: true, drums: 1, pad: true, bellLead: true, seed: 67, density: 0.45 },
  summit: { bpm: 132, root: 57, scale: MINOR, chords: [[0, 2, 4], [5, 7, 9], [6, 8, 10], [4, 6, 8]], lead: "square", leadVol: 0.05, leadOct: 1, arp: true, drums: 2, pad: false, seed: 79, density: 0.65 },
  ending: { bpm: 80, root: 60, scale: MAJOR, chords: [[0, 2, 4], [3, 5, 7], [5, 7, 9], [4, 6, 8]], lead: "triangle", leadVol: 0.09, leadOct: 1, arp: true, drums: 0, pad: true, bellLead: true, seed: 97, density: 0.5 },
};

const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

function rng(seed: number): () => number {
  let s = seed * 7919 + 17;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** 2 phrases x 4 bars x 16 steps of scale degrees (or null) */
function composeMelody(t: Track): (number | null)[][] {
  const r = rng(t.seed);
  const phrases: (number | null)[][] = [];
  for (let p = 0; p < 2; p++) {
    const steps: (number | null)[] = [];
    let last = t.chords[0][0] + 7;
    for (let bar = 0; bar < 4; bar++) {
      const chord = t.chords[bar % t.chords.length];
      for (let s = 0; s < 16; s++) {
        const strong = s % 4 === 0;
        const play = s % 2 === 0 ? r() < (strong ? t.density + 0.25 : t.density) : r() < t.density * 0.2;
        if (!play || (bar === 3 && s > 10)) {
          steps.push(null);
          continue;
        }
        let deg: number;
        if (strong) deg = chord[Math.floor(r() * chord.length)] + 7;
        else deg = last + (r() < 0.5 ? -1 : 1) * (r() < 0.75 ? 1 : 2);
        if (deg < 4) deg += 2;
        if (deg > 13) deg -= 3;
        last = deg;
        steps.push(deg);
      }
    }
    // end phrase on the root
    steps[48] = 7;
    phrases.push(steps);
  }
  return phrases;
}

export class Music {
  private track: Track | null = null;
  private trackName = "";
  private pending: string | null = null;
  private melody: (number | null)[][] = [];
  private step = 0;
  private nextTime = 0;
  private timer = 0;
  private readonly bus: GainNode;
  private noise: AudioBuffer;
  intensity = 0; // 0..1, raises drum energy (crow fight)

  constructor(private readonly ctx: AudioContext, out: AudioNode) {
    this.bus = ctx.createGain();
    this.bus.gain.value = 1;
    this.bus.connect(out);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  get current(): string {
    return this.trackName;
  }

  play(name: string): void {
    if (name === this.trackName && !this.pending) return;
    if (!TRACKS[name]) return;
    if (!this.track) {
      this.start(name);
      return;
    }
    this.pending = name;
    // fade out; switch at the next bar
    const t = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setValueAtTime(this.bus.gain.value, t);
    this.bus.gain.linearRampToValueAtTime(0.0001, t + 0.8);
  }

  stop(): void {
    window.clearInterval(this.timer);
    this.timer = 0;
    this.track = null;
    this.trackName = "";
  }

  private start(name: string): void {
    this.track = TRACKS[name];
    this.trackName = name;
    this.pending = null;
    this.melody = composeMelody(this.track);
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    const t = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setValueAtTime(0.0001, t);
    this.bus.gain.linearRampToValueAtTime(1, t + 0.6);
    if (!this.timer) this.timer = window.setInterval(() => this.schedule(), 30);
  }

  private schedule(): void {
    const t = this.track;
    if (!t) return;
    if (this.ctx.state !== "running") {
      this.nextTime = this.ctx.currentTime + 0.05;
      return;
    }
    const stepDur = 60 / t.bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.15) {
      if (this.pending && this.step % 16 === 0) {
        const next = this.pending;
        this.start(next);
        return;
      }
      const swing = t.swing && this.step % 2 === 1 ? stepDur * t.swing : 0;
      this.playStep(t, this.step, this.nextTime + swing, stepDur);
      this.nextTime += stepDur;
      this.step++;
    }
  }

  private note(type: OscillatorType, freq: number, time: number, dur: number, vol: number, filter = 0): void {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    if (filter) {
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = filter;
      o.connect(f);
      f.connect(g);
    } else o.connect(g);
    g.connect(this.bus);
    o.start(time);
    o.stop(time + dur + 0.03);
  }

  private drum(time: number, kind: "kick" | "hat" | "snare", vol: number): void {
    const c = this.ctx;
    if (kind === "kick") {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(140, time);
      o.frequency.exponentialRampToValueAtTime(45, time + 0.12);
      const g = c.createGain();
      g.gain.setValueAtTime(vol, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);
      o.connect(g);
      g.connect(this.bus);
      o.start(time);
      o.stop(time + 0.17);
      return;
    }
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = kind === "hat" ? "highpass" : "bandpass";
    f.frequency.value = kind === "hat" ? 6000 : 1800;
    const g = c.createGain();
    const d = kind === "hat" ? 0.04 : 0.12;
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + d);
    s.connect(f);
    f.connect(g);
    g.connect(this.bus);
    s.start(time);
    s.stop(time + d + 0.02);
  }

  private deg(t: Track, d: number, oct = 0): number {
    const n = t.scale.length;
    const o = Math.floor(d / n);
    const i = ((d % n) + n) % n;
    return t.root + t.scale[i] + (o + oct) * 12;
  }

  private playStep(t: Track, step: number, time: number, sd: number): void {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chord = t.chords[bar % t.chords.length];
    // bass
    if (s === 0 || s === 8 || (t.drums === 2 && s === 14)) {
      this.note("triangle", mtof(this.deg(t, chord[0], -2)), time, sd * (s === 14 ? 2 : 6), 0.16);
    }
    // pad (one chord per bar)
    if (t.pad && s === 0) {
      for (const d of chord) this.note("sine", mtof(this.deg(t, d, 0)), time, sd * 16, 0.025);
    }
    // arpeggio
    if (t.arp && s % 2 === 0) {
      const d = chord[(s / 2) % chord.length] + (s >= 8 ? 7 : 0);
      this.note("square", mtof(this.deg(t, d, 0)), time, sd * 1.5, 0.018, 1600);
    }
    // melody: AABA over 16 bars
    const section = Math.floor(bar / 4) % 4;
    const phrase = this.melody[section === 2 ? 1 : 0];
    const m = phrase[(bar % 4) * 16 + s];
    if (m !== null && m !== undefined) {
      const f = mtof(this.deg(t, m, t.leadOct - 1));
      if (t.bellLead) {
        this.note("sine", f, time, sd * 6, t.leadVol);
        this.note("sine", f * 2.76, time, sd * 2, t.leadVol * 0.2);
      } else {
        this.note(t.lead, f, time, sd * 2.2, t.leadVol, t.lead === "square" ? 2600 : 0);
      }
    }
    // drums
    const energy = t.drums + (this.intensity > 0.5 ? 1 : 0);
    if (energy >= 1) {
      if (s === 0 || (energy >= 2 && s === 8)) this.drum(time, "kick", 0.22);
      if (energy >= 2 && (s === 4 || s === 12)) this.drum(time, "snare", 0.06);
      if (s % 4 === 2) this.drum(time, "hat", 0.035);
      if (energy >= 3 && s % 2 === 1) this.drum(time, "hat", 0.02);
    }
  }
}
