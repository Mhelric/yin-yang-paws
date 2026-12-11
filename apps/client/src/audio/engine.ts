import {
  EV2_CROW_BONK,
  EV2_CROW_CAW,
  EV2_CROW_DEFEAT,
  EV2_CROW_DIVE,
  EV2_CROW_SNATCH,
  EV2_CROW_STUN,
  EV2_EGG_DIZZY,
  EV2_LADDER,
  EV2_PULLEY,
  EV2_SINK,
  EV2_TOSS_CAT,
  EV_BELL,
  EV_BOOP,
  EV_BUBBLE,
  EV_CATCH,
  EV_CHECKPOINT,
  EV_CRACK,
  EV_CRUMBLE,
  EV_DOOR,
  EV_EGG_HOP,
  EV_FISH,
  EV_GRAB,
  EV_HUG,
  EV_JUMP0,
  EV_JUMP1,
  EV_LAND0,
  EV_LAND1,
  EV_LANTERN,
  EV_MEND,
  EV_PHOTO,
  EV_PLATE_ON,
  EV_POP,
  EV_RESET,
  EV_SEESAW,
  EV_SHATTER,
  EV_SPLASH,
  EV_SPLAT0,
  EV_SPLAT1,
  EV_STEP0,
  EV_STEP1,
  EV_SWAP,
  EV_THROW,
  EV_VICTORY,
} from "@paws/sim";
import { Music } from "./music";
import { SFX, renderSfx } from "./sfx";

type AC = AudioContext;

/** Mixer (music + sfx buses into a soft compressor) and sim-event mapping. */
export class AudioEngine {
  ctx: AC | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly lastPlayed = new Map<string, number>();
  music: Music | null = null;
  private musicVol = 0.6;
  private sfxVol = 0.8;
  private wantTrack = "title";
  private loading = false;

  /** Must be called from a user gesture (mobile autoplay rules). */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor({ latencyHint: "interactive" });
      this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;
      this.master = ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(comp);
      comp.connect(ctx.destination);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.sfxVol;
      this.sfxBus.connect(this.master);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicVol * 0.8;
      this.musicBus.connect(this.master);
      this.music = new Music(ctx, this.musicBus);
      this.music.play(this.wantTrack);
      void this.loadAll();
      document.addEventListener("visibilitychange", () => {
        if (!this.ctx) return;
        if (document.hidden) void this.ctx.suspend();
        else void this.ctx.resume();
      });
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private async loadAll(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    // most common sounds first so the first seconds already have audio
    const first = ["jump", "jump2", "land", "step", "grab", "throw", "catch", "ui_move", "ui_ok", "ui_back", "meow0", "meow1", "boop", "plate"];
    const rest = Object.keys(SFX).filter((k) => first.indexOf(k) < 0);
    for (const name of [...first, ...rest]) {
      try {
        const b = await renderSfx(name);
        if (b) this.buffers.set(name, b);
      } catch {
        // ignore a failed render; the game stays silent for that sound
      }
    }
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVol = music;
    this.sfxVol = sfx;
    if (this.musicBus) this.musicBus.gain.value = music * 0.8;
    if (this.sfxBus) this.sfxBus.gain.value = sfx;
  }

  playMusic(track: string): void {
    this.wantTrack = track;
    if (this.music) this.music.play(track);
  }

  setIntensity(v: number): void {
    if (this.music) this.music.intensity = v;
  }

  play(name: string, vol = 1, rate = 1, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || ctx.state !== "running") return;
    const buf = this.buffers.get(name);
    if (!buf) return;
    // de-duplicate the same sound in the same instant (e.g. rollback bursts)
    const now = ctx.currentTime;
    const last = this.lastPlayed.get(name) ?? -1;
    if (now - last < 0.035) return;
    this.lastPlayed.set(name, now);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(g);
    if (pan !== 0 && typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(this.sfxBus);
    } else {
      g.connect(this.sfxBus);
    }
    src.start();
  }

  /** Map one tick's sim events to sounds. `pan(s)` gives a stereo position for a cat. */
  onEvents(ev: number, ev2: number, pan: (slot: number) => number, localSlot: number): void {
    if (!ev && !ev2) return;
    const r = (): number => 0.94 + Math.random() * 0.12;
    if (ev & EV_JUMP0) this.play("jump", localSlot === 1 ? 0.6 : 1, 0.9 * r(), pan(0));
    if (ev & EV_JUMP1) this.play("jump2", localSlot === 0 ? 0.6 : 1, r(), pan(1));
    if (ev & EV_LAND0) this.play("land", 0.7, r(), pan(0));
    if (ev & EV_LAND1) this.play("land", 0.7, 1.15 * r(), pan(1));
    if (ev & EV_STEP0) this.play("step", 0.5, r(), pan(0));
    if (ev & EV_STEP1) this.play("step", 0.5, 1.2 * r(), pan(1));
    if (ev & EV_SPLAT0) {
      this.play("splat", 1, 0.9, pan(0));
      this.play("meow0", 0.8, 0.8);
    }
    if (ev & EV_SPLAT1) {
      this.play("splat", 1, 1.1, pan(1));
      this.play("meow1", 0.8, 0.8);
    }
    if (ev & EV_GRAB) this.play("grab", 0.9, r());
    if (ev & EV_THROW) this.play("throw", 0.9, r());
    if (ev2 & EV2_TOSS_CAT) this.play("toss");
    if (ev & EV_CATCH) this.play("catch");
    if (ev & EV_CRACK) this.play("crack");
    if (ev & EV_SHATTER) this.play("shatter");
    if (ev & EV_MEND) this.play("mend");
    if (ev & EV_CHECKPOINT) this.play("checkpoint");
    if (ev & EV_PLATE_ON) this.play("plate", 0.8);
    if (ev & EV_DOOR) this.play("door", 0.8);
    if (ev & EV_SPLASH) this.play("splash", 0.8, r());
    if (ev & EV_HUG) this.play("hug");
    if (ev & EV_BOOP) {
      this.play("boop");
      this.play(Math.random() < 0.5 ? "meow0" : "meow1", 0.5, 1.1);
    }
    if (ev & EV_BUBBLE) this.play("bubble");
    if (ev & EV_POP) this.play("pop");
    if (ev & EV_FISH) this.play("fish");
    if (ev & EV_BELL) this.play("bell");
    if (ev & EV_SEESAW) this.play("seesaw");
    if (ev & EV_CRUMBLE) this.play("crumble", 0.7);
    if (ev & EV_SWAP) this.play("swap");
    if (ev & EV_LANTERN) this.play("lantern");
    if (ev & EV_PHOTO) this.play("photo");
    if (ev & EV_EGG_HOP) this.play("hop", 0.6, r());
    if (ev & EV_RESET) this.play("reset");
    if (ev & EV_VICTORY) this.play("fanfare");
    if (ev2 & EV2_CROW_CAW) this.play("caw", 0.9, r());
    if (ev2 & EV2_CROW_DIVE) this.play("dive");
    if (ev2 & EV2_CROW_STUN) this.play("stun");
    if (ev2 & EV2_CROW_SNATCH) this.play("snatch");
    if (ev2 & EV2_CROW_DEFEAT) this.play("defeat");
    if (ev2 & EV2_CROW_BONK) this.play("bonk");
    if (ev2 & EV2_PULLEY) this.play("pulley", 0.6, r());
    if (ev2 & EV2_SINK) this.play("sink", 0.6, r());
    if (ev2 & EV2_LADDER) this.play("ladder");
    if (ev2 & EV2_EGG_DIZZY) this.play("egg_dizzy");
  }
}
