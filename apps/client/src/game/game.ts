import {
  CAT_W,
  CMD_BUBBLE,
  CMD_RESTART_ALL,
  CMD_RESTART_LANTERN,
  EMOTE_CATCH,
  EMOTE_GO,
  EMOTE_HEART,
  EMOTE_HERE,
  EMOTE_PANIC,
  EMOTE_WAIT,
  EV2_ZONE,
  EV_PHOTO,
  RollbackSession,
  SUB,
  createWorldState,
  stepWorld,
  type InputBatch,
  type LevelDef,
  type StartMsg,
  type WorldState,
} from "@paws/sim";
import type { AudioEngine } from "../audio/engine";
import type { Controls } from "../input/controls";
import { NetClient, type NetStatus } from "../net/client";
import { Scene } from "../render/scene";

export const EMOTES: { id: number; text: string }[] = [
  { id: EMOTE_HERE, text: "over here!" },
  { id: EMOTE_CATCH, text: "catch!" },
  { id: EMOTE_HEART, text: "♥" },
  { id: EMOTE_PANIC, text: "help!" },
  { id: EMOTE_WAIT, text: "wait!" },
  { id: EMOTE_GO, text: "go go!" },
];

export interface LobbyState {
  connected: number;
  ready: number;
  slot: number;
  checkpoint: number;
}

/** Owns the simulation driver (local couch or online rollback) and the scene. */
export class Game {
  readonly scene: Scene;
  readonly mode: "online" | "couch";
  private readonly localWorld: WorldState | null = null;
  rs: RollbackSession | null = null;
  net: NetClient | null = null;
  localSlot = 0;
  started = false;
  pendingCmd = 0;
  /** gameplay input is muted while a menu is open */
  inputBlocked = false;
  lobby: LobbyState = { connected: 0, ready: 0, slot: 0, checkpoint: 0 };
  netStatus: NetStatus = "idle";
  partnerPaused = false;
  stallFrames = 0;
  private lastResync = 0;
  readonly photos: (HTMLCanvasElement | null)[] = [];
  playFrames = 0;
  onStart: (() => void) | null = null;
  onLobby: (() => void) | null = null;
  onStatus: ((s: NetStatus) => void) | null = null;
  shake = true;
  vibrate: ((p: number | number[]) => void) | null = null;

  constructor(
    readonly level: LevelDef,
    private readonly controls: Controls,
    private readonly audio: AudioEngine,
    mode: "online" | "couch",
    room = "",
    checkpoint = 0,
  ) {
    this.mode = mode;
    this.scene = new Scene(level);
    if (mode === "couch") {
      this.localWorld = createWorldState(level, checkpoint);
      this.localSlot = -1;
      this.started = true;
    } else {
      this.net = new NetClient(level, room, {
        onWelcome: (m) => {
          this.localSlot = m.slot;
          this.lobby.slot = m.slot;
          if (this.rs) this.rs.localSlot = m.slot as 0 | 1;
        },
        onLobby: (m) => {
          this.lobby = { connected: m.connected, ready: m.ready, slot: m.yourSlot, checkpoint: m.checkpoint };
          this.localSlot = m.yourSlot;
          this.onLobby?.();
        },
        onStart: (w, m) => this.load(w, m),
        onInput: (b) => this.remoteInput(b),
        onCheck: (f, s) => this.rs?.serverCheck(f, s),
        onEmote: (m) => this.showEmote(m.slot, m.emote),
        onPeer: (_c, paused) => {
          this.partnerPaused = ((paused >> (1 - this.localSlot)) & 1) === 1;
        },
        onStatus: (s) => {
          this.netStatus = s;
          this.onStatus?.(s);
        },
      });
      this.net.connect();
    }
  }

  get world(): WorldState {
    return this.localWorld ?? (this.rs as RollbackSession).world;
  }

  get hasWorld(): boolean {
    return this.localWorld !== null || this.rs !== null;
  }

  get partnerConnected(): boolean {
    if (this.mode === "couch") return true;
    return ((this.lobby.connected >> (1 - this.localSlot)) & 1) === 1;
  }

  /** True when the partner's inputs stopped arriving (lag spike or disconnect). */
  get waitingForPartner(): boolean {
    return this.mode === "online" && this.started && (this.stallFrames > 40 || !this.partnerConnected);
  }

  private load(w: WorldState, m: StartMsg): void {
    this.localSlot = m.slot;
    if (!this.rs) this.rs = new RollbackSession(this.level, m.slot as 0 | 1);
    this.rs.localSlot = m.slot as 0 | 1;
    const local = m.slot === 0 ? m.inputs0 : m.inputs1;
    const remote = m.slot === 0 ? m.inputs1 : m.inputs0;
    // re-send our already-played inputs from the server's head (same values)
    this.rs.load(w, local, local.length, remote, remote.length, this.started);
    this.scene.fx.clear();
    this.scene.follow(this.rs.world, this.localSlot, 480, 270, true);
    const first = !this.started;
    this.started = true;
    this.stallFrames = 0;
    if (first) this.onStart?.();
  }

  private remoteInput(b: InputBatch): void {
    if (!this.rs) return;
    this.rs.addRemote(b.start, b.inputs, b.inputs.length, b.adv);
  }

  showEmote(slot: number, id: number): void {
    const e = EMOTES.find((x) => x.id === id);
    if (!e) return;
    this.scene.emote(slot, e.text);
    this.audio.play(slot === 0 ? "meow0" : "meow1", 0.7);
  }

  sendEmote(id: number): void {
    const w = this.world;
    const s = this.localSlot < 0 ? 0 : this.localSlot;
    if (this.net) {
      const c = w.cats[s];
      this.net.emote(id, c.x / SUB, c.y / SUB);
    } else {
      this.showEmote(s, id);
    }
  }

  restartFromLantern(): void {
    this.pendingCmd = CMD_RESTART_LANTERN;
  }
  restartAll(): void {
    this.pendingCmd = CMD_RESTART_ALL;
  }
  bubble(): void {
    this.pendingCmd = CMD_BUBBLE;
  }

  private sampleLocal = (): number => {
    let v = this.inputBlocked ? 0 : this.controls.sample();
    if (this.pendingCmd) {
      v |= this.pendingCmd << 8;
      this.pendingCmd = 0;
    }
    return v;
  };

  /** One fixed 60 Hz step. */
  tick(W: number, H: number): void {
    if (this.mode === "couch" && this.localWorld) {
      let [a, b] = this.inputBlocked ? [0, 0] : this.controls.sampleCouch();
      if (this.pendingCmd) {
        a |= this.pendingCmd << 8;
        this.pendingCmd = 0;
      }
      stepWorld(this.localWorld, this.level, a, b);
      const w = this.localWorld;
      this.handleEvents(w, w.events, w.events2, w.evFish, w.evPhoto, w.evBell);
      this.playFrames++;
    } else if (this.rs && this.started) {
      const rs = this.rs;
      let steps = 1;
      // catch up quickly if we fell behind the partner (tab was hidden, etc.)
      const behind = -rs.localAdvantage;
      if (behind > 3) steps = Math.min(8, 1 + (behind >> 1));
      for (let i = 0; i < steps; i++) {
        const ran = rs.update(this.sampleLocal, i === 0);
        if (rs.outCount > 0 && this.net) this.net.sendInputs(rs.outStart, rs.outBuf, rs.outCount, Math.max(-31, Math.min(31, Math.round(rs.smoothedAdvantage * 4))));
        this.handleEvents(rs.world, rs.events, rs.events2, rs.evFish, rs.evPhoto, rs.evBell);
        if (ran) this.playFrames++;
        if (!ran) break;
      }
      this.stallFrames = rs.stalled ? this.stallFrames + 1 : 0;
      if (rs.desynced && performance.now() - this.lastResync > 2000 && this.net) {
        this.lastResync = performance.now();
        rs.desynced = false;
        this.net.resync();
      }
    }
    if (this.hasWorld) {
      const w = this.world;
      this.scene.follow(w, this.localSlot, W, H);
      this.scene.update(w, W, H);
      const ws = this.world;
      const intensity = ws.crow.mode >= 1 && ws.crow.mode <= 6 ? 1 : 0;
      this.audio.setIntensity(intensity);
    }
  }

  private handleEvents(w: WorldState, ev: number, ev2: number, evFish: number, evPhoto: number, evBell: number): void {
    if (!ev && !ev2) return;
    this.scene.onEvents(w, ev, ev2, evFish, evPhoto, evBell);
    const camMid = this.scene.camX + 240;
    const pan = (s: number): number => ((w.cats[s].x + (CAT_W >> 1)) / SUB - camMid) / 300;
    this.audio.onEvents(ev, ev2, pan, this.localSlot);
    if (ev & EV_PHOTO && evPhoto >= 0) {
      const idx = evPhoto;
      this.scene.capture = (c) => {
        const snap = document.createElement("canvas");
        snap.width = 192;
        snap.height = 108;
        const sx = snap.getContext("2d") as CanvasRenderingContext2D;
        sx.imageSmoothingEnabled = true;
        // crop to 16:9 around the centre
        const ch = c.height;
        const cw = Math.min(c.width, Math.round(ch * 16 / 9));
        sx.drawImage(c, (c.width - cw) >> 1, 0, cw, ch, 0, 0, 192, 108);
        this.photos[idx] = snap;
      };
    }
    if (ev2 & EV2_ZONE) this.audio.play("zone", 0.6);
    if (this.vibrate) {
      // light haptics for the big moments
      if (ev & ((1 << 4) | (1 << 5))) this.vibrate(30); // splat
      if (ev & (1 << 10)) this.vibrate([40, 30, 60]); // shatter
    }
  }

  setPaused(on: boolean): void {
    this.net?.pause(on);
  }

  destroy(): void {
    this.net?.close();
  }
}
