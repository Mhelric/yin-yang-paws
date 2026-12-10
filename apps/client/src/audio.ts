import {
  EVT_CAT0_JUMP,
  EVT_CAT1_JUMP,
  EVT_CHECKPOINT,
  EVT_EGG_CRACK,
  EVT_EGG_MEND,
  EVT_EGG_SHATTER,
  EVT_GRAB,
  EVT_HUG_START,
  EVT_MIDAIR_CATCH,
  EVT_SPLASH,
  EVT_SWITCH_OPEN,
  EVT_THROW,
  EVT_VICTORY,
} from "@paws/sim";

/**
 * Zero-RAM Procedural 8-Bit Chiptune & Cat Meow/Purr Synthesizer.
 * Uses ~0 MB of decoded PCM memory (critical for 1.5 GB RAM Samsung Galaxy J2 Pro)
 * and < 5 KB of code! Automatically suspends when browser tab is hidden.
 */

// Cozy Bamboo Pentatonic Melody (MIDI notes, 0 = rest)
const MELODY_NOTES = [
  72, 0, 74, 76, 79, 0, 76, 0,
  81, 0, 79, 76, 74, 0, 72, 0,
  69, 0, 72, 74, 76, 0, 79, 81,
  79, 0, 76, 74, 72, 0, 0, 0,
];

const BASS_NOTES = [
  48, 0, 55, 0, 48, 0, 55, 0,
  53, 0, 60, 0, 50, 0, 55, 0,
  45, 0, 52, 0, 48, 0, 55, 0,
  53, 0, 55, 0, 48, 0, 48, 0,
];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  public muted = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  constructor() {
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) {
        void this.ctx.suspend();
      } else if (!this.muted) {
        void this.ctx.resume();
      }
    });
  }

  public unlock(): void {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      // Tiny 0.12s mono noise buffer (~20 KB total!) for splashes & cracks
      const len = (this.ctx.sampleRate * 0.12) | 0;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.startBgmLoop();
    }
    if (this.ctx && this.ctx.state === "suspended" && !this.muted) {
      void this.ctx.resume();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx) {
      if (this.muted) void this.ctx.suspend();
      else void this.ctx.resume();
    }
    return this.muted;
  }

  private startBgmLoop(): void {
    if (this.bgmTimer !== null) return;
    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== "running" || document.hidden) {
        return;
      }
      const step = this.bgmStep % MELODY_NOTES.length;
      this.bgmStep++;

      const m = MELODY_NOTES[step];
      if (m > 0) {
        this.tone(midiToHz(m), midiToHz(m), 0.19, "triangle", 0.032);
      }
      const b = BASS_NOTES[step];
      if (b > 0) {
        this.tone(midiToHz(b), midiToHz(b), 0.22, "sine", 0.045);
      }
    }, 210);
  }

  private tone(
    fStart: number,
    fEnd: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, t0);
    if (fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t0 + dur);
    }
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
  }

  private noise(dur: number, vol: number, filterHz: number): void {
    if (this.muted || !this.ctx || !this.noiseBuf || this.ctx.state !== "running") return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(filterHz, t0);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t0);
    src.stop(t0 + dur);
  }

  public playEvents(events: number): void {
    if (events === 0) return;
    if (events & EVT_CAT0_JUMP) {
      // Black Cat soft warm "mew-up!"
      this.tone(310, 510, 0.11, "triangle", 0.09);
    }
    if (events & EVT_CAT1_JUMP) {
      // White Cat bright sweet "mi-up!"
      this.tone(410, 660, 0.11, "triangle", 0.09);
    }
    if (events & EVT_GRAB) {
      this.tone(280, 540, 0.08, "sine", 0.1);
    }
    if (events & EVT_THROW) {
      this.tone(540, 260, 0.13, "triangle", 0.09);
    }
    if (events & EVT_MIDAIR_CATCH) {
      // Heroic 3-note sparkle!
      this.tone(523.25, 523.25, 0.09, "triangle", 0.11, 0);
      this.tone(659.25, 659.25, 0.09, "triangle", 0.11, 0.06);
      this.tone(1046.5, 1046.5, 0.18, "triangle", 0.12, 0.12);
    }
    if (events & EVT_EGG_CRACK) {
      this.noise(0.09, 0.16, 1800);
      this.tone(620, 340, 0.16, "sawtooth", 0.07);
      this.tone(540, 300, 0.16, "sawtooth", 0.07, 0.12);
    }
    if (events & EVT_EGG_SHATTER) {
      this.noise(0.12, 0.18, 900);
      this.tone(380, 110, 0.34, "triangle", 0.12);
    }
    if (events & EVT_HUG_START) {
      // Cute purr trill!
      this.tone(190, 235, 0.14, "sine", 0.09, 0);
      this.tone(220, 275, 0.16, "sine", 0.09, 0.11);
    }
    if (events & EVT_EGG_MEND) {
      this.tone(440, 440, 0.11, "triangle", 0.11, 0);
      this.tone(554.37, 554.37, 0.11, "triangle", 0.11, 0.08);
      this.tone(659.25, 880, 0.25, "triangle", 0.13, 0.16);
    }
    if (events & EVT_CHECKPOINT) {
      this.tone(587.33, 587.33, 0.1, "triangle", 0.1, 0);
      this.tone(880, 880, 0.22, "triangle", 0.11, 0.09);
    }
    if (events & EVT_SWITCH_OPEN) {
      this.tone(220, 330, 0.14, "square", 0.05);
    }
    if (events & EVT_SPLASH) {
      this.noise(0.11, 0.12, 1100);
    }
    if (events & EVT_VICTORY) {
      const fanfare = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < fanfare.length; i++) {
        this.tone(fanfare[i], fanfare[i], 0.24, "triangle", 0.13, i * 0.11);
      }
    }
  }

  public playEmoteChirp(slot: number, emoteId: number): void {
    const base = slot === 0 ? 460 : 580;
    if (emoteId === 4) {
      // Panic meow!!
      this.tone(base * 1.4, base * 0.85, 0.18, "sawtooth", 0.06);
    } else if (emoteId === 3) {
      // Sweet heart chirp
      this.tone(base, base * 1.35, 0.15, "sine", 0.1);
    } else {
      this.tone(base, base * 1.2, 0.1, "triangle", 0.09);
    }
  }
}
