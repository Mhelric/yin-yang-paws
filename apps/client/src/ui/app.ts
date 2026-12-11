import {
  EGG_H,
  EGG_W,
  SUB,
  createWorldState,
  stepWorld,
  type LevelDef,
  type WorldState,
} from "@paws/sim";
import type { AudioEngine } from "../audio/engine";
import { keepAwake, vibrate, type Display } from "../display";
import { EMOTES, Game } from "../game/game";
import type { Controls, NavKey } from "../input/controls";
import { ROOM_ALPHABET, generateRoomCode, isRoomCode } from "../net/client";
import { CELL } from "../render/catArt";
import { drawText, textWidth, wrapText } from "../render/font";
import { pixCircle } from "../render/pix";
import { CAT_NAMES, Scene, countBits } from "../render/scene";
import { type Settings, lastRoom, loadSettings, saveSettings, setLastRoom } from "./settings";
import {
  CREAM,
  GOLD,
  INK,
  PINK,
  TEAL,
  drawButton,
  drawSlider,
  hit,
  panel,
  toggle,
  type Button,
} from "./widgets";

type ScreenId = "title" | "join" | "lobby" | "game" | "ending";
type Overlay = null | "pause" | "settings" | "help" | "emote" | "confirmLeave" | "confirmRestart";

const PHOTO_CAPTIONS = ["sunrise", "koi pond", "shrine", "sunset", "fireflies", "moon gate", "summit", "home"];
const TIPS = [
  "the egg is too heavy to jump with. toss it!",
  "stand on your partner's head to reach high ledges",
  "cracked egg? hug right next to it to mend it",
  "lost? the bubble button floats you to your partner",
  "tap purr to boop. hold it together to hug",
  "hold grab to aim, let go to throw",
  "lanterns save your progress for both of you",
];
const DEV = new URLSearchParams(location.search).get("dev") === "1";

interface Toast {
  text: string;
  t: number;
}

/** The whole front-end: title, room flow, in-game HUD/overlays and the ending. */
export class App {
  screen: ScreenId = "title";
  overlay: Overlay = null;
  settings: Settings = loadSettings();
  game: Game | null = null;
  private titleScene: Scene | null = null;
  private titleWorld: WorldState | null = null;
  private buttons: Button[] = [];
  private focus = 0;
  private pressed: { id: string; t: number } | null = null;
  private joinCode = "";
  private toast: Toast | null = null;
  private time = 0;
  private frame = 0;
  private bannerT = 0;
  private bannerText = "";
  private bannerSub = "";
  private lastZone = -1;
  private youBanner = 0;
  private endingT = 0;
  private completedFor = 0;
  private tipIndex = Math.floor(Math.random() * TIPS.length);
  private pendingRoom: string | null = null;
  private settingsFrom: Overlay | "title" = null;
  private audioReady = false;

  constructor(
    private readonly display: Display,
    private readonly controls: Controls,
    private readonly audio: AudioEngine,
    private readonly level: LevelDef,
  ) {
    controls.sizeScale = this.settings.touchSize;
    controls.layout();
    controls.onTap = (x, y) => this.tap(x, y);
    controls.onNav = (k) => this.nav(k);
    controls.onFirstGesture = () => {
      if (!this.audioReady) {
        this.audioReady = true;
        audio.unlock();
        audio.setVolumes(this.settings.music, this.settings.sfx);
      } else {
        audio.unlock();
      }
    };
    window.addEventListener("keydown", (e) => {
      if (this.screen === "join" && !this.overlay) {
        const k = e.key.toUpperCase();
        if (k.length === 1 && ROOM_ALPHABET.indexOf(k) >= 0 && this.joinCode.length < 4) {
          this.joinCode += k;
          this.audio.play("ui_move");
        } else if (e.key === "Backspace") {
          this.joinCode = this.joinCode.slice(0, -1);
        } else if (e.key === "Enter" && this.joinCode.length === 4) {
          this.enterRoom(this.joinCode);
        }
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) this.game?.net?.kick();
    });
    const q = new URLSearchParams(location.search).get("room");
    if (q && isRoomCode(q.toUpperCase())) this.pendingRoom = q.toUpperCase();
    const qp = new URLSearchParams(location.search);
    if (DEV && qp.get("autojoin") === "1" && this.pendingRoom) {
      // dev split harness: join straight away (tokens per peer so two iframes get two slots)
      const room = this.pendingRoom;
      this.pendingRoom = null;
      this.enterRoom(room);
      if (qp.get("autoready") === "1" && this.game) {
        const g = this.game;
        const prev = g.onLobby;
        g.onLobby = () => {
          prev?.();
          if (g.net && ((g.lobby.ready >> g.localSlot) & 1) === 0 && !g.started) g.net.ready(true);
        };
      }
    }
    if (DEV && new URLSearchParams(location.search).get("couch") === "1") {
      this.startCouch(Number(new URLSearchParams(location.search).get("cp") ?? 0));
    }
  }

  // ==========================================================================
  // Flow
  // ==========================================================================
  private go(s: ScreenId): void {
    this.screen = s;
    this.overlay = null;
    this.focus = 0;
    this.controls.gameplayTouch = s === "game";
    if (s === "title") this.audio.playMusic("title");
  }

  private startCouch(cp = 0): void {
    this.game?.destroy();
    this.game = new Game(this.level, this.controls, this.audio, "couch", "", cp);
    this.applySettingsToGame();
    this.titleScene = null;
    this.titleWorld = null;
    this.go("game");
    this.youBanner = 0;
  }

  private enterRoom(code: string): void {
    this.game?.destroy();
    setLastRoom(code);
    const g = new Game(this.level, this.controls, this.audio, "online", code);
    this.game = g;
    this.applySettingsToGame();
    g.onStart = () => {
      this.titleScene = null;
      this.titleWorld = null;
      this.go("game");
      this.youBanner = 220;
      this.lastZone = -1;
      void keepAwake(true);
    };
    g.onStatus = (s) => {
      if (s === "full") {
        this.showToast("that room is full");
        this.leave();
      } else if (s === "version") {
        this.showToast("the game was updated - please refresh");
        this.leave();
      }
    };
    this.joinCode = "";
    this.go("lobby");
  }

  private leave(): void {
    this.game?.destroy();
    this.game = null;
    void keepAwake(false);
    this.go("title");
  }

  private applySettingsToGame(): void {
    const g = this.game;
    this.audio.setVolumes(this.settings.music, this.settings.sfx);
    if (!g) return;
    g.scene.reducedShake = !this.settings.shake;
    g.vibrate = this.settings.vibrate ? vibrate : null;
  }

  private showToast(text: string): void {
    this.toast = { text, t: 150 };
  }

  private async share(code: string): Promise<void> {
    const url = `${location.origin}${location.pathname}?room=${code}`;
    const nav = navigator as Navigator & { share?: (d: { title: string; text: string; url: string }) => Promise<void> };
    try {
      if (nav.share) {
        await nav.share({ title: "Yin & Yang Paws", text: `Come play with me! Room ${code}`, url });
        return;
      }
    } catch {
      // cancelled; fall through to copy
    }
    try {
      await navigator.clipboard.writeText(url);
      this.showToast("link copied!");
    } catch {
      this.showToast(`room code: ${code}`);
    }
  }

  // ==========================================================================
  // Input
  // ==========================================================================
  private activate(id: string): void {
    const g = this.game;
    this.pressed = { id, t: 8 };
    if (id.startsWith("key:")) {
      const k = id.slice(4);
      if (k === "DEL") this.joinCode = this.joinCode.slice(0, -1);
      else if (this.joinCode.length < 4) this.joinCode += k;
      this.audio.play("ui_move");
      return;
    }
    if (id.startsWith("emote:")) {
      g?.sendEmote(Number(id.slice(6)));
      this.overlay = null;
      g && (g.inputBlocked = false);
      return;
    }
    this.audio.play(id === "back" || id === "resume" ? "ui_back" : "ui_ok");
    switch (id) {
      case "continue":
        if (lastRoom()) this.enterRoom(lastRoom() as string);
        break;
      case "pendingRoom":
        if (this.pendingRoom) this.enterRoom(this.pendingRoom);
        this.pendingRoom = null;
        break;
      case "create":
        this.enterRoom(generateRoomCode());
        break;
      case "join":
        this.joinCode = "";
        this.go("join");
        break;
      case "joinGo":
        if (this.joinCode.length === 4) this.enterRoom(this.joinCode);
        break;
      case "couch":
        this.startCouch();
        break;
      case "settings":
        this.settingsFrom = this.overlay ?? "title";
        this.overlay = "settings";
        this.focus = 0;
        break;
      case "help":
        this.settingsFrom = this.overlay ?? "title";
        this.overlay = "help";
        this.focus = 0;
        break;
      case "back":
        if (this.overlay === "settings" || this.overlay === "help") {
          saveSettings(this.settings);
          this.overlay = this.settingsFrom === "title" ? null : (this.settingsFrom as Overlay);
          this.focus = 0;
        } else if (this.overlay) {
          this.closeOverlay();
        } else if (this.screen === "join") this.go("title");
        else if (this.screen === "lobby") this.leave();
        break;
      case "share":
        if (g?.net) void this.share(g.net.room);
        break;
      case "ready":
        if (g?.net) {
          const me = (g.lobby.ready >> g.localSlot) & 1;
          g.net.ready(!me);
          if (!me) this.audio.play("ready");
        }
        break;
      case "swap":
        g?.net?.swap();
        break;
      case "resume":
        this.closeOverlay();
        break;
      case "restart":
        this.overlay = "confirmRestart";
        this.focus = 0;
        break;
      case "restartYes":
        g?.restartFromLantern();
        this.closeOverlay();
        break;
      case "leave":
        this.overlay = "confirmLeave";
        this.focus = 0;
        break;
      case "leaveYes":
        this.leave();
        break;
      case "no":
        this.overlay = "pause";
        this.focus = 0;
        break;
      case "playAgain":
        g?.restartAll();
        this.endingT = 0;
        this.completedFor = 0;
        this.go("game");
        break;
      case "toTitle":
        this.leave();
        break;
      case "skip":
        this.skipCutscene();
        break;
      case "shake":
        this.settings.shake = !this.settings.shake;
        this.applySettingsToGame();
        break;
      case "vibrate":
        this.settings.vibrate = !this.settings.vibrate;
        if (this.settings.vibrate) vibrate(30);
        this.applySettingsToGame();
        break;
      case "pauseBtn":
        this.openPause();
        break;
      case "emoteBtn":
        this.openEmote();
        break;
      case "bubbleBtn":
        g?.bubble();
        break;
    }
  }

  private openPause(): void {
    if (!this.game) return;
    this.overlay = "pause";
    this.focus = 0;
    this.game.inputBlocked = true;
    this.game.setPaused(true);
    this.controls.gameplayTouch = false;
  }

  private openEmote(): void {
    if (!this.game) return;
    this.overlay = "emote";
    this.focus = 0;
    this.controls.gameplayTouch = false;
  }

  private closeOverlay(): void {
    this.overlay = null;
    this.focus = 0;
    if (this.game) {
      this.game.inputBlocked = false;
      this.game.setPaused(false);
    }
    this.controls.gameplayTouch = this.screen === "game";
  }

  private tap(x: number, y: number): void {
    // sliders in settings
    if (this.overlay === "settings") {
      for (const b of this.buttons) {
        if ((b.id === "music" || b.id === "sfx" || b.id === "touch") && hit(b, x, y, 4)) {
          const v = Math.max(0, Math.min(1, (x - b.x) / b.w));
          this.setSlider(b.id, v);
          return;
        }
      }
    }
    if (this.overlay === "emote") {
      // tapping outside the wheel closes it
      const b = this.buttons.find((bb) => hit(bb, x, y, 4));
      if (!b) {
        this.closeOverlay();
        return;
      }
    }
    for (let i = 0; i < this.buttons.length; i++) {
      const b = this.buttons[i];
      if (!b.disabled && hit(b, x, y)) {
        this.focus = i;
        this.activate(b.id);
        return;
      }
    }
  }

  private setSlider(id: string, v: number): void {
    v = Math.round(v * 20) / 20;
    if (id === "music") this.settings.music = v;
    else if (id === "sfx") {
      this.settings.sfx = v;
      this.audio.play("boop", 1);
    } else if (id === "touch") {
      this.settings.touchSize = 0.85 + v * 0.4;
      this.controls.sizeScale = this.settings.touchSize;
      this.controls.layout();
    }
    this.applySettingsToGame();
  }

  private nav(k: NavKey): void {
    if (this.screen === "game" && !this.overlay) return; // gameplay keys are handled by the sim
    const n = this.buttons.length;
    if (n === 0) return;
    const cur = this.buttons[this.focus];
    if (this.overlay === "settings" && cur && (k === "left" || k === "right")) {
      const d = k === "left" ? -0.05 : 0.05;
      if (cur.id === "music") return this.setSlider("music", Math.max(0, Math.min(1, this.settings.music + d)));
      if (cur.id === "sfx") return this.setSlider("sfx", Math.max(0, Math.min(1, this.settings.sfx + d)));
      if (cur.id === "touch") return this.setSlider("touch", Math.max(0, Math.min(1, (this.settings.touchSize - 0.85) / 0.4 + d)));
    }
    if (k === "back") {
      if (this.overlay === "pause") this.closeOverlay();
      else this.activate("back");
      return;
    }
    if (k === "ok") {
      if (cur && !cur.disabled) this.activate(cur.id);
      return;
    }
    // spatial navigation: pick the nearest button in the pressed direction
    if (!cur) {
      this.focus = 0;
      return;
    }
    const cx = cur.x + cur.w / 2;
    const cy = cur.y + cur.h / 2;
    let best = -1;
    let bestScore = Infinity;
    for (let i = 0; i < n; i++) {
      if (i === this.focus || this.buttons[i].disabled) continue;
      const b = this.buttons[i];
      const dx = b.x + b.w / 2 - cx;
      const dy = b.y + b.h / 2 - cy;
      const ok = (k === "up" && dy < -2) || (k === "down" && dy > 2) || (k === "left" && dx < -2) || (k === "right" && dx > 2);
      if (!ok) continue;
      const primary = k === "up" || k === "down" ? Math.abs(dy) : Math.abs(dx);
      const secondary = k === "up" || k === "down" ? Math.abs(dx) : Math.abs(dy);
      const score = primary + secondary * 2;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best >= 0) {
      this.focus = best;
      this.audio.play("ui_move");
    }
  }

  // ==========================================================================
  // Update (60 Hz)
  // ==========================================================================
  update(): void {
    this.frame++;
    const W = this.display.W;
    const H = this.display.H;
    this.controls.pollPadNav();
    if (this.toast && --this.toast.t <= 0) this.toast = null;
    if (this.pressed && --this.pressed.t <= 0) this.pressed = null;
    if (this.bannerT > 0) this.bannerT--;
    if (this.youBanner > 0) this.youBanner--;

    const g = this.game;
    if (this.screen === "title" || this.screen === "join" || (this.screen === "lobby" && !(g && g.started))) {
      if (!this.titleScene) {
        this.titleScene = new Scene(this.level);
        this.titleScene.showSigns = false;
        this.titleWorld = createWorldState(this.level, 0);
      }
      const tw = this.titleWorld as WorldState;
      stepWorld(tw, this.level, 0, 0);
      const s = this.titleScene;
      s.update(tw, W, H);
      s.camX = 40 + Math.sin(this.frame * 0.003) * 24;
      s.camY = this.level.zones[0].camBottomT * 16 - H - 6;
    }

    if (g && (this.screen === "game" || this.screen === "ending" || (this.screen === "lobby" && g.started))) {
      // couch mode freezes fully while paused; online keeps running for the partner
      const freeze = g.mode === "couch" && (this.overlay === "pause" || this.overlay === "settings" || this.overlay === "help" || this.overlay === "confirmLeave" || this.overlay === "confirmRestart");
      if (!freeze) g.tick(W, H);
      if (this.screen === "lobby" && g.started) this.go("game");
      if (this.screen === "game") this.updateGame(g);
    }
  }

  private updateGame(g: Game): void {
    const c = this.controls;
    if (c.consume("pauseRequested")) {
      if (this.overlay) this.closeOverlay();
      else this.openPause();
    }
    if (c.consume("emoteRequested")) {
      if (this.overlay === "emote") this.closeOverlay();
      else if (!this.overlay) this.openEmote();
    }
    if (c.consume("bubbleRequested") && !this.overlay) g.bubble();
    const ek = c.consumeEmoteKey();
    if (ek > 0 && ek <= EMOTES.length) g.sendEmote(EMOTES[ek - 1].id);

    if (!g.hasWorld) return;
    const w = g.world;
    // bubble button when the cats are far apart
    const me = g.localSlot < 0 ? 0 : g.localSlot;
    const a = w.cats[me];
    const b = w.cats[1 - me];
    const dist = Math.abs(a.x - b.x) / SUB + Math.abs(a.y - b.y) / SUB;
    c.showBubbleButton = !this.overlay && dist > 240 && !a.bubble && !b.bubble;

    // zone banner + music
    const zi = g.scene.zoneIndex;
    if (zi !== this.lastZone && zi >= 0) {
      const first = this.lastZone < 0;
      this.lastZone = zi;
      const z = this.level.zones[zi];
      this.bannerText = z.name;
      this.bannerSub = `chapter ${zi + 1} of ${this.level.zones.length}`;
      this.bannerT = first ? 200 : 170;
      this.audio.playMusic(z.key);
    }
    // ending
    if (w.completed) {
      this.completedFor++;
      if (this.completedFor > 150 && this.screen === "game") {
        this.screen = "ending";
        this.overlay = null;
        this.endingT = 0;
        this.focus = 0;
        this.controls.gameplayTouch = false;
        this.audio.playMusic("ending");
      }
    } else {
      this.completedFor = 0;
    }
  }

  // ==========================================================================
  // Draw
  // ==========================================================================
  draw(now: number): void {
    this.time = now;
    const ctx = this.display.ctx;
    const W = this.display.W;
    const H = this.display.H;
    this.buttons = [];
    ctx.imageSmoothingEnabled = false;
    if (this.display.portrait) {
      this.drawRotate(ctx, W, H);
      return;
    }
    const g = this.game;
    switch (this.screen) {
      case "title":
        this.drawTitleBg(ctx, W, H);
        this.drawTitle(ctx, W, H);
        break;
      case "join":
        this.drawTitleBg(ctx, W, H);
        this.drawJoin(ctx, W, H);
        break;
      case "lobby":
        this.drawTitleBg(ctx, W, H);
        this.drawLobby(ctx, W, H);
        break;
      case "game":
        if (g && g.hasWorld) {
          g.scene.draw(ctx, g.world, W, H, now, g.mode === "online" ? g.localSlot : -1);
          this.drawHud(ctx, g, W, H);
        } else {
          ctx.fillStyle = "#1a1430";
          ctx.fillRect(0, 0, W, H);
        }
        break;
      case "ending":
        if (g && g.hasWorld) this.drawEnding(ctx, g, W, H);
        break;
    }
    this.drawOverlay(ctx, W, H);
    if (this.toast) {
      const tw = textWidth(this.toast.text) + 16;
      const y = H - 40;
      panel(ctx, (W - tw) >> 1, y, tw, 16, INK, "#1a1428");
      drawText(ctx, this.toast.text, W >> 1, y + 4, "#ffffff", { align: "center", shadow: null });
    }
    // clamp focus after layout
    if (this.focus >= this.buttons.length) this.focus = Math.max(0, this.buttons.length - 1);
  }

  private btn(b: Button): void {
    this.buttons.push(b);
    const i = this.buttons.length - 1;
    const focused = i === this.focus && !this.controls.touchMode;
    drawButton(this.display.ctx, b, focused, this.pressed?.id === b.id, this.time);
  }

  private drawRotate(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    ctx.fillStyle = "#1a1430";
    ctx.fillRect(0, 0, W, H);
    const cx = W >> 1;
    const cy = (H >> 1) - 20;
    const a = Math.sin(this.time * 0.003) * 0.5 + 0.5;
    ctx.fillStyle = "#ffffff";
    const pw = Math.round(30 + a * 20);
    const ph = Math.round(50 - a * 20);
    ctx.fillRect(cx - (pw >> 1), cy - (ph >> 1), pw, ph);
    ctx.fillStyle = "#1a1430";
    ctx.fillRect(cx - (pw >> 1) + 3, cy - (ph >> 1) + 3, pw - 6, ph - 6);
    drawText(ctx, "turn your phone sideways", cx, cy + 44, "#ffffff", { align: "center", scale: 2 });
    drawText(ctx, "♥", cx, cy - 4, PINK, { align: "center", scale: 2 });
  }

  // ---------------------------------------------------------------- title --
  private drawTitleBg(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const s = this.titleScene;
    const w = this.titleWorld;
    if (s && w) s.draw(ctx, w, W, H, this.time, -2);
    else {
      ctx.fillStyle = "#7ec8f2";
      ctx.fillRect(0, 0, W, H);
    }
  }

  private drawLogo(ctx: CanvasRenderingContext2D, W: number, y: number): void {
    const bob = Math.round(Math.sin(this.time * 0.002) * 2);
    // yin-yang paw emblem
    const cx = W >> 1;
    const r = 11;
    pixCircle(ctx, cx, y + 10 + bob, r + 2, INK);
    pixCircle(ctx, cx, y + 10 + bob, r, "#f7f3fb");
    ctx.fillStyle = "#2b2740";
    for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx < 0; xx++) if (xx * xx + yy * yy <= r * r + r) ctx.fillRect(cx + xx, y + 10 + bob + yy, 1, 1);
    pixCircle(ctx, cx, y + 10 + bob - (r >> 1), r >> 1, "#2b2740");
    pixCircle(ctx, cx, y + 10 + bob + (r >> 1), r >> 1, "#f7f3fb");
    pixCircle(ctx, cx, y + 10 + bob - (r >> 1), 1, "#f7f3fb");
    pixCircle(ctx, cx, y + 10 + bob + (r >> 1), 1, "#2b2740");
    drawText(ctx, "Yin & Yang Paws", cx, y + 28 + bob, "#ffffff", { align: "center", scale: 3, outline: 2, shadow: INK });
    drawText(ctx, "a cozy co-op adventure for two", cx, y + 58, "#fff3d6", { align: "center", outline: 1 });
  }

  private drawTitle(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    // soft vignette at the top for logo contrast
    const grad = ctx.createLinearGradient(0, 0, 0, 120);
    grad.addColorStop(0, "rgba(40,20,70,0.45)");
    grad.addColorStop(1, "rgba(40,20,70,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 120);
    this.drawLogo(ctx, W, 14);
    const bw = 150;
    const bh = 20;
    const x = (W - bw) >> 1;
    let y = 96;
    const gap = 25;
    if (this.pendingRoom) {
      this.btn({ id: "pendingRoom", label: `join room ${this.pendingRoom}`, x, y, w: bw, h: bh, color: "gold" });
      y += gap;
    } else if (lastRoom()) {
      this.btn({ id: "continue", label: `continue  ${lastRoom()}`, x, y, w: bw, h: bh, color: "gold" });
      y += gap;
    }
    this.btn({ id: "create", label: "create a room", x, y, w: bw, h: bh, color: "pink" });
    y += gap;
    this.btn({ id: "join", label: "join a room", x, y, w: bw, h: bh, color: "teal" });
    y += gap;
    const half = (bw - 6) >> 1;
    this.btn({ id: "help", label: "how to play", x, y, w: half, h: bh });
    this.btn({ id: "settings", label: "settings", x: x + half + 6, y, w: half, h: bh });
    y += gap;
    if (DEV) this.btn({ id: "couch", label: "couch test (dev)", x, y, w: bw, h: bh, color: "plum" });
    drawText(ctx, "best with sound on ♪", W - 6, H - 12, "#ffffff", { align: "right", outline: 1, alpha: 0.8 });
    drawText(ctx, "Jaijai & Melmel", 6, H - 12, "#ffffff", { outline: 1, alpha: 0.8 });
  }

  // ----------------------------------------------------------------- join --
  private drawJoin(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    ctx.fillStyle = "rgba(30,16,56,0.55)";
    ctx.fillRect(0, 0, W, H);
    const pw = 300;
    const ph = 222;
    const px = (W - pw) >> 1;
    const py = 18;
    panel(ctx, px, py, pw, ph);
    drawText(ctx, "enter the room code", W >> 1, py + 10, INK, { align: "center", scale: 2, shadow: null });
    // code boxes
    for (let i = 0; i < 4; i++) {
      const bx = (W >> 1) - 70 + i * 36;
      const by = py + 34;
      ctx.fillStyle = INK;
      ctx.fillRect(bx, by, 32, 30);
      ctx.fillStyle = i === this.joinCode.length ? "#fff3c0" : "#ffffff";
      ctx.fillRect(bx + 2, by + 2, 28, 26);
      const ch = this.joinCode[i];
      if (ch) drawText(ctx, ch, bx + 16, by + 8, INK, { align: "center", scale: 2, shadow: null });
      else if (i === this.joinCode.length && Math.floor(this.time / 400) % 2 === 0) {
        ctx.fillStyle = INK;
        ctx.fillRect(bx + 10, by + 22, 12, 2);
      }
    }
    // keypad 8 x 4
    const kw = 30;
    const kh = 22;
    const kx = (W - 8 * (kw + 4) + 4) >> 1;
    const ky = py + 74;
    for (let i = 0; i < ROOM_ALPHABET.length; i++) {
      const c = ROOM_ALPHABET[i];
      this.btn({ id: `key:${c}`, label: c, x: kx + (i % 8) * (kw + 4), y: ky + Math.floor(i / 8) * (kh + 4), w: kw, h: kh });
    }
    const by = ky + 4 * (kh + 4) + 4;
    this.btn({ id: "back", label: "back", x: kx, y: by, w: 64, h: 20 });
    this.btn({ id: "key:DEL", label: "◀ del", x: kx + 70, y: by, w: 64, h: 20 });
    this.btn({ id: "joinGo", label: "join!", x: kx + 8 * (kw + 4) - 4 - 120, y: by, w: 120, h: 20, color: "pink", disabled: this.joinCode.length !== 4 });
  }

  // ---------------------------------------------------------------- lobby --
  private drawLobby(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const g = this.game;
    if (!g || !g.net) return;
    ctx.fillStyle = "rgba(30,16,56,0.5)";
    ctx.fillRect(0, 0, W, H);
    const code = g.net.room;
    const pw = Math.min(W - 24, 380);
    const px = (W - pw) >> 1;
    const py = 12;
    const ph = H - 24;
    panel(ctx, px, py, pw, ph);
    drawText(ctx, "room", W >> 1, py + 8, "#8a7a9a", { align: "center", shadow: null });
    drawText(ctx, code.split("").join(" "), W >> 1, py + 19, INK, { align: "center", scale: 3, shadow: null });
    const status = g.netStatus;
    const connecting = status === "connecting" || status === "reconnecting" || status === "idle";
    // cat cards
    const cw = 118;
    const ch = 104;
    const gap = 16;
    const cx0 = (W >> 1) - cw - (gap >> 1);
    const cy = py + 50;
    for (let s = 0; s < 2; s++) {
      const x = cx0 + s * (cw + gap);
      const mine = !connecting && g.localSlot === s;
      const here = ((g.lobby.connected >> s) & 1) === 1;
      const ready = ((g.lobby.ready >> s) & 1) === 1;
      panel(ctx, x, cy, cw, ch, s === 0 ? "#3a3458" : "#ffffff", s === 0 ? "#2b2740" : "#e8e0f0");
      const sc = this.titleScene;
      if (sc) {
        const atlas = sc.cats[s];
        const anim = !here ? "sleep" : ready ? "victory" : "idle";
        const n = atlas.frames[anim];
        const f = Math.floor(this.frame / (anim === "victory" ? 8 : 16)) % n;
        const col = atlas.index[anim] + f;
        ctx.drawImage(atlas.canvas, col * CELL, (s === 1 ? 1 : 0) * CELL, CELL, CELL, x + (cw >> 1) - CELL, cy + 6, CELL * 2, CELL * 2);
      }
      const nameCol = s === 0 ? "#ffc23d" : "#1d8f7c";
      drawText(ctx, CAT_NAMES[s], x + (cw >> 1), cy + 58, nameCol, { align: "center", scale: 2, shadow: s === 0 ? INK : null });
      const st = !here ? "waiting..." : ready ? "ready! ♥" : mine ? "that's you" : "here!";
      drawText(ctx, st, x + (cw >> 1), cy + 78, s === 0 ? "#ffffff" : INK, { align: "center", shadow: s === 0 ? INK : null });
      if (mine) {
        const ty = cy - 7 + Math.round(Math.sin(this.time * 0.006) * 1.5);
        panel(ctx, x + (cw >> 1) - 18, ty, 36, 13, GOLD, "#d39a2a");
        drawText(ctx, "you", x + (cw >> 1), ty + 3, INK, { align: "center", shadow: null });
      }
    }
    const by = cy + ch + 10;
    const meReady = ((g.lobby.ready >> g.localSlot) & 1) === 1;
    const bothHere = (g.lobby.connected & 3) === 3;
    if (connecting) {
      drawText(ctx, "connecting" + ".".repeat(1 + (Math.floor(this.time / 300) % 3)), W >> 1, by + 6, INK, { align: "center", shadow: null });
    } else {
      this.btn({ id: "ready", label: meReady ? "not ready" : "ready!", x: (W >> 1) - 60, y: by, w: 120, h: 22, color: meReady ? "cream" : "pink" });
    }
    const by2 = by + 28;
    this.btn({ id: "back", label: "leave", x: px + 10, y: by2, w: 70, h: 18 });
    this.btn({ id: "swap", label: "swap cats", x: (W >> 1) - 45, y: by2, w: 90, h: 18, disabled: connecting });
    this.btn({ id: "share", label: "invite", x: px + pw - 80, y: by2, w: 70, h: 18, color: "teal" });
    let msg: string;
    if (!bothHere) msg = "send your partner the room code (or tap invite)";
    else if (meReady && (this.frame >> 8) % 2 === 1) msg = "tip: " + TIPS[(this.tipIndex + (this.frame >> 9)) % TIPS.length];
    else if (!meReady) msg = "tap ready when you're both set!";
    else msg = "waiting for your partner to be ready...";
    if (g.lobby.checkpoint > 0 && !connecting) {
      const cp = this.level.checkpoints[g.lobby.checkpoint];
      const z = cp ? this.level.zones.find((zz) => cp.x >= zz.x0T * 256 && cp.x <= zz.x1T * 256 + 255) : null;
      if (z) msg = `saved progress: ${z.name}. ` + msg;
    }
    const lines = wrapText(msg, pw - 24);
    lines.forEach((l, i) => drawText(ctx, l, W >> 1, by2 + 25 + i * 9, "#6a5a7a", { align: "center", shadow: null }));
  }

  // ------------------------------------------------------------------ HUD --
  private drawHud(ctx: CanvasRenderingContext2D, g: Game, W: number, H: number): void {
    const w = g.world;
    const L = this.level;
    // collectibles
    const fish = countBits(w.fishMask);
    const photos = countBits(w.photos);
    panel(ctx, 4, 4, 92, 18, "rgba(255,248,236,0.92)", "rgba(232,216,196,0.92)");
    // fish icon
    ctx.fillStyle = "#c48a3a";
    ctx.fillRect(9, 10, 8, 5);
    ctx.fillStyle = "#ffcf4d";
    ctx.fillRect(9, 11, 7, 3);
    ctx.fillRect(17, 9, 2, 7);
    ctx.fillStyle = INK;
    ctx.fillRect(10, 11, 1, 1);
    drawText(ctx, `${fish}/${L.fish.length}`, 22, 9, INK, { shadow: null });
    // camera icon
    ctx.fillStyle = INK;
    ctx.fillRect(52, 9, 11, 8);
    ctx.fillStyle = "#f7f3fb";
    ctx.fillRect(53, 10, 9, 6);
    ctx.fillStyle = INK;
    ctx.fillRect(56, 11, 3, 3);
    ctx.fillRect(54, 8, 3, 1);
    drawText(ctx, `${photos}/${L.photoCount}`, 66, 9, INK, { shadow: null });

    // online status
    if (g.mode === "online" && g.net) {
      const rtt = g.net.rtt;
      const col = rtt < 120 ? TEAL : rtt < 250 ? GOLD : "#ff5d7a";
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = INK;
        ctx.fillRect(101 + i * 4, 15 - i * 3, 3, 4 + i * 3);
        ctx.fillStyle = i === 0 || (i === 1 && rtt < 250) || (i === 2 && rtt < 120) ? col : "#8a7a9a";
        ctx.fillRect(102 + i * 4, 16 - i * 3, 1, 2 + i * 3);
      }
    }

    // touch controls
    const c = this.controls;
    const showTouch = c.touchMode;
    for (const b of c.touchButtons) {
      if (b.id === "bubble" && !c.showBubbleButton) continue;
      const isSmall = b.id === "pause" || b.id === "emote" || b.id === "bubble";
      if (!showTouch && !isSmall) continue;
      const r = b.r;
      const down = c.isPressed(b.id);
      const alpha = isSmall ? 0.9 : down ? 0.85 : 0.5;
      ctx.globalAlpha = alpha;
      pixCircle(ctx, b.x, b.y + (down ? 1 : 0), r, INK);
      const fill = b.id === "jump" ? PINK : b.id === "grab" ? TEAL : b.id === "purr" ? "#ff5d7a" : b.id === "bubble" ? "#7fd4ff" : CREAM;
      pixCircle(ctx, b.x, b.y + (down ? 1 : 0) - (down ? 0 : 1), r - 2, fill);
      ctx.globalAlpha = 1;
      const label = b.id === "jump" ? "▲" : b.id === "grab" ? "grab" : b.id === "purr" ? "♥" : b.id === "pause" ? "II" : b.id === "emote" ? "!" : "o";
      const tc = b.id === "pause" || b.id === "emote" ? INK : "#ffffff";
      drawText(ctx, label, b.x, b.y - 4 + (down ? 1 : 0), tc, { align: "center", scale: b.id === "jump" || b.id === "purr" ? 2 : 1, shadow: tc === "#ffffff" ? "rgba(20,10,40,0.5)" : null, outline: 0 });
      if (b.id === "bubble") drawText(ctx, "float", b.x, b.y + r + 2, "#ffffff", { align: "center" });
      if (isSmall) this.buttons.push({ id: b.id === "pause" ? "pauseBtn" : b.id === "emote" ? "emoteBtn" : "bubbleBtn", label: "", x: b.x - r, y: b.y - r, w: r * 2, h: r * 2 });
    }
    if (showTouch) {
      if (c.stick.active) {
        ctx.globalAlpha = 0.45;
        pixCircle(ctx, c.stick.ox, c.stick.oy, 26, INK);
        pixCircle(ctx, c.stick.ox, c.stick.oy, 24, "#ffffff");
        ctx.globalAlpha = 0.85;
        const dx = Math.max(-20, Math.min(20, c.stick.x - c.stick.ox));
        const dy = Math.max(-20, Math.min(20, c.stick.y - c.stick.oy));
        pixCircle(ctx, c.stick.ox + dx, c.stick.oy + dy, 12, INK);
        pixCircle(ctx, c.stick.ox + dx, c.stick.oy + dy - 1, 10, CREAM);
        ctx.globalAlpha = 1;
      } else if (this.frame < 60 * 90) {
        // hint where the stick lives during the first minutes
        ctx.globalAlpha = 0.25;
        pixCircle(ctx, 60, H - 52, 24, "#ffffff");
        ctx.globalAlpha = 0.6;
        drawText(ctx, "◀ move ▶", 60, H - 56, "#ffffff", { align: "center" });
        ctx.globalAlpha = 1;
      }
    }

    // zone banner
    if (this.bannerT > 0) {
      const t = this.bannerT;
      const k2 = t > 150 ? (200 - t) / 50 : t < 30 ? t / 30 : 1;
      const a = Math.max(0, Math.min(1, k2));
      const y = 38;
      ctx.globalAlpha = a;
      const tw = Math.max(textWidth(this.bannerText, 2), textWidth(this.bannerSub)) + 40;
      ctx.fillStyle = "rgba(30,16,56,0.55)";
      ctx.fillRect((W - tw) >> 1, y - 4, tw, 34);
      ctx.fillStyle = GOLD;
      ctx.fillRect((W - tw) >> 1, y - 4, tw, 1);
      ctx.fillRect((W - tw) >> 1, y + 29, tw, 1);
      drawText(ctx, this.bannerSub, W >> 1, y, "#fff3d6", { align: "center" });
      drawText(ctx, this.bannerText, W >> 1, y + 11, "#ffffff", { align: "center", scale: 2, outline: 1 });
      ctx.globalAlpha = 1;
    }
    if (this.youBanner > 0 && g.mode === "online") {
      const a = Math.min(1, this.youBanner / 30);
      const name = CAT_NAMES[g.localSlot] ?? "";
      ctx.globalAlpha = a;
      drawText(ctx, `you are ${name} ♥`, W >> 1, H - 30, g.localSlot === 0 ? "#ffc23d" : "#bff5ea", { align: "center", scale: 1, outline: 1 });
      ctx.globalAlpha = 1;
    }

    // waiting for partner
    if (g.waitingForPartner && this.overlay === null) {
      const partner = CAT_NAMES[1 - g.localSlot] ?? "your partner";
      const recon = g.netStatus === "reconnecting" || g.netStatus === "connecting";
      const text = recon ? "reconnecting..." : `waiting for ${partner}...`;
      const sub = recon ? "hang on, getting you back in" : g.partnerConnected ? "their connection is slow - one sec" : "the game picks up as soon as they're back";
      const tw = Math.max(textWidth(text, 2), textWidth(sub)) + 30;
      const x = (W - tw) >> 1;
      const y = (H >> 1) - 26;
      panel(ctx, x, y, tw, 42);
      drawText(ctx, text, W >> 1, y + 8, INK, { align: "center", scale: 2, shadow: null });
      drawText(ctx, sub, W >> 1, y + 27, "#6a5a7a", { align: "center", shadow: null });
      // spinning yarn
      const a = this.time * 0.006;
      pixCircle(ctx, x + 12, y + 14, 5, PINK);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x + 12 + Math.round(Math.cos(a) * 3), y + 14 + Math.round(Math.sin(a) * 3), 1, 1);
    } else if (g.partnerPaused && this.overlay === null) {
      const partner = CAT_NAMES[1 - g.localSlot] ?? "partner";
      drawText(ctx, `${partner} is in the menu`, W >> 1, 28, "#ffffff", { align: "center", outline: 1 });
    }
  }

  // -------------------------------------------------------------- overlays --
  private drawOverlay(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const o = this.overlay;
    if (!o) return;
    if (o === "emote") {
      const g = this.game;
      if (!g) return;
      ctx.fillStyle = "rgba(20,10,40,0.25)";
      ctx.fillRect(0, 0, W, H);
      const cx = W >> 1;
      const cy = (H >> 1) + 10;
      EMOTES.forEach((e, i) => {
        const a = -Math.PI / 2 + (i / EMOTES.length) * Math.PI * 2;
        const bx = cx + Math.round(Math.cos(a) * 78) - 40;
        const by = cy + Math.round(Math.sin(a) * 58) - 10;
        this.btn({ id: `emote:${e.id}`, label: `${i + 1} ${e.text}`, x: bx, y: by, w: 80, h: 20, color: i === 2 ? "pink" : "cream" });
      });
      drawText(ctx, "say something!", cx, cy - 4, "#ffffff", { align: "center", outline: 1 });
      return;
    }
    ctx.fillStyle = "rgba(20,10,40,0.6)";
    ctx.fillRect(0, 0, W, H);
    if (o === "pause") {
      const pw = 190;
      const ph = 168;
      const px = (W - pw) >> 1;
      const py = (H - ph) >> 1;
      panel(ctx, px, py, pw, ph);
      drawText(ctx, "paused", W >> 1, py + 10, INK, { align: "center", scale: 2, shadow: null });
      const bx = px + 20;
      const bw = pw - 40;
      let y = py + 32;
      this.btn({ id: "resume", label: "keep playing", x: bx, y, w: bw, h: 20, color: "pink" });
      y += 25;
      this.btn({ id: "restart", label: "back to last lantern", x: bx, y, w: bw, h: 20 });
      y += 25;
      const half = (bw - 6) >> 1;
      this.btn({ id: "help", label: "controls", x: bx, y, w: half, h: 20 });
      this.btn({ id: "settings", label: "settings", x: bx + half + 6, y, w: half, h: 20 });
      y += 25;
      this.btn({ id: "leave", label: "leave game", x: bx, y, w: bw, h: 20 });
      if (this.game?.mode === "online") {
        drawText(ctx, "the world keeps going for your partner", W >> 1, py + ph - 14, "#8a7a9a", { align: "center", shadow: null });
      }
    } else if (o === "confirmRestart" || o === "confirmLeave") {
      const pw = 230;
      const ph = 84;
      const px = (W - pw) >> 1;
      const py = (H - ph) >> 1;
      panel(ctx, px, py, pw, ph);
      const q = o === "confirmRestart" ? "go back to the last lantern?" : "leave the game?";
      const sub = o === "confirmRestart" ? "both cats and the egg return there" : "progress is saved at the last lantern";
      drawText(ctx, q, W >> 1, py + 12, INK, { align: "center", shadow: null });
      drawText(ctx, sub, W >> 1, py + 26, "#8a7a9a", { align: "center", shadow: null });
      this.btn({ id: "no", label: "no", x: px + 20, y: py + 50, w: 86, h: 20 });
      this.btn({ id: o === "confirmRestart" ? "restartYes" : "leaveYes", label: "yes", x: px + pw - 106, y: py + 50, w: 86, h: 20, color: "pink" });
    } else if (o === "settings") {
      const pw = 250;
      const ph = 184;
      const px = (W - pw) >> 1;
      const py = (H - ph) >> 1;
      panel(ctx, px, py, pw, ph);
      drawText(ctx, "settings", W >> 1, py + 10, INK, { align: "center", scale: 2, shadow: null });
      const lx = px + 16;
      const sx = px + 110;
      const sw = 120;
      let y = py + 36;
      const row = (label: string): void => {
        drawText(ctx, label, lx, y + 2, INK, { shadow: null });
      };
      const focusId = this.buttons[this.focus]?.id;
      row("music");
      drawSlider(ctx, sx, y, sw, this.settings.music, false);
      this.buttons.push({ id: "music", label: "", x: sx, y, w: sw, h: 12 });
      y += 22;
      row("sounds");
      drawSlider(ctx, sx, y, sw, this.settings.sfx, false);
      this.buttons.push({ id: "sfx", label: "", x: sx, y, w: sw, h: 12 });
      y += 22;
      row("button size");
      drawSlider(ctx, sx, y, sw, (this.settings.touchSize - 0.85) / 0.4, false);
      this.buttons.push({ id: "touch", label: "", x: sx, y, w: sw, h: 12 });
      y += 22;
      row("screen shake");
      toggle(ctx, sx, y, this.settings.shake, false);
      this.buttons.push({ id: "shake", label: "", x: sx, y, w: 24, h: 12 });
      y += 22;
      row("vibration");
      toggle(ctx, sx, y, this.settings.vibrate, false);
      this.buttons.push({ id: "vibrate", label: "", x: sx, y, w: 24, h: 12 });
      y += 26;
      this.btn({ id: "back", label: "done", x: (W >> 1) - 50, y, w: 100, h: 20, color: "teal" });
      // focus marker for keyboard users
      if (!this.controls.touchMode) {
        const fb = this.buttons[this.focus];
        if (fb && fb.id !== "back" && fb.id === focusId) {
          ctx.fillStyle = GOLD;
          ctx.fillRect(lx - 8, fb.y + 3, 4, 5);
        }
      }
    } else if (o === "help") {
      const pw = Math.min(W - 20, 400);
      const ph = 236;
      const px = (W - pw) >> 1;
      const py = (H - ph) >> 1;
      panel(ctx, px, py, pw, ph);
      drawText(ctx, "how to play", W >> 1, py + 8, INK, { align: "center", scale: 2, shadow: null });
      const lines: [string, string][] = [
        ["move", "left thumb anywhere  /  A D or arrows"],
        ["jump", "▲ button  /  W, space"],
        ["grab", "pick up the egg or your partner  /  J or F"],
        ["throw", "hold grab to aim (up/down), let go to throw"],
        ["purr ♥", "tap: boop!  hold together: hug  /  L or G"],
        ["float", "bubble button floats you to your partner  /  B"],
        ["emotes", "! button  /  keys 1-6"],
      ];
      let y = py + 30;
      for (const [a, b] of lines) {
        drawText(ctx, a, px + 14, y, "#d9587e", { shadow: null });
        drawText(ctx, b, px + 70, y, INK, { shadow: null });
        y += 13;
      }
      y += 4;
      drawText(ctx, "keep the star egg safe and bring it home together.", W >> 1, y, "#6a5a7a", { align: "center", shadow: null });
      y += 11;
      drawText(ctx, "big falls crack it - hug next to it to mend it.", W >> 1, y, "#6a5a7a", { align: "center", shadow: null });
      y += 11;
      drawText(ctx, "lanterns save your progress for both of you.", W >> 1, y, "#6a5a7a", { align: "center", shadow: null });
      this.btn({ id: "back", label: "got it!", x: (W >> 1) - 50, y: py + ph - 30, w: 100, h: 20, color: "teal" });
    }
  }

  // --------------------------------------------------------------- ending --
  private drawEnding(ctx: CanvasRenderingContext2D, g: Game, W: number, H: number): void {
    this.endingT++;
    const t = this.endingT;
    const w = g.world;
    const s = g.scene;
    s.draw(ctx, w, W, H, this.time, -1);
    const ex = Math.round((w.egg.x + (EGG_W >> 1)) / SUB - s.camX);
    const ey = Math.round((w.egg.y + EGG_H) / SUB - s.camY);
    // hatch cutscene (first ~6 s)
    if (t < 380) {
      const bars = Math.min(28, t);
      ctx.fillStyle = "#0c0818";
      ctx.fillRect(0, 0, W, bars);
      ctx.fillRect(0, H - bars, W, bars);
      if (t === 90 || t === 170 || t === 230) {
        this.audio.play("hatch_crack");
        s.shake.add(1.5);
        s.fx.burst(1, (w.egg.x + (EGG_W >> 1)) / SUB, w.egg.y / SUB, 6, 1.2, "#fff6e0", 24, 0.1);
      }
      if (t === 270) {
        this.audio.play("chirp");
        s.fx.burst(4, (w.egg.x + (EGG_W >> 1)) / SUB, w.egg.y / SUB, 16, 2, "#ffe066", 40, 0.02);
        s.flash = 0.6;
      }
      if (t >= 270) {
        // the star chick!
        const f = t < 300 ? 1 : Math.floor(t / 20) % 2 === 0 ? 2 : 0;
        ctx.drawImage(s.egg.chick, f * 16, 0, 16, 16, ex - 8, ey - 16, 16, 16);
        if (t > 300 && t % 50 === 0) this.audio.play("chirp", 0.6);
      }
      const caption = t < 90 ? "home at last..." : t < 270 ? "the star egg is hatching!" : "a little star chick!";
      drawText(ctx, caption, W >> 1, H - 20, "#ffffff", { align: "center", outline: 1 });
      if (t > 60) {
        this.btn({ id: "skip", label: "skip ▶", x: W - 62, y: 4, w: 56, h: 16, small: true });
      }
      return;
    }
    // chick keeps bouncing beside the cats
    const f = Math.floor(t / 20) % 2 === 0 ? 2 : 0;
    ctx.drawImage(s.egg.chick, f * 16, 0, 16, 16, ex - 8, ey - 16 - (f === 2 ? 2 : 0), 16, 16);
    ctx.fillStyle = "rgba(20,10,40,0.55)";
    ctx.fillRect(0, 0, W, H);
    const k = Math.min(1, (t - 380) / 30);
    ctx.globalAlpha = k;
    drawText(ctx, "the end ♥", W >> 1, 10, "#ffffff", { align: "center", scale: 3, outline: 2 });
    drawText(ctx, "Jaijai & Melmel brought the star egg home", W >> 1, 38, "#fff3d6", { align: "center", outline: 1 });
    // photo album
    const n = this.level.photoCount;
    const pw = 70;
    const ph = 52;
    const gap = 8;
    const total = n * pw + (n - 1) * gap;
    const x0 = (W - total) >> 1;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (pw + gap);
      const tilt = (i % 2 === 0 ? -1 : 1) * 1;
      const y = 54 + tilt;
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.fillRect(x + 2, y + 2, pw, ph);
      ctx.fillStyle = "#fffdf6";
      ctx.fillRect(x, y, pw, ph);
      const photo = g.photos[i];
      if (photo) ctx.drawImage(photo, x + 3, y + 3, pw - 6, 36);
      else {
        ctx.fillStyle = "#3a3458";
        ctx.fillRect(x + 3, y + 3, pw - 6, 36);
        drawText(ctx, "?", x + (pw >> 1), y + 16, "#8a7ab0", { align: "center", scale: 1, shadow: null });
      }
      drawText(ctx, PHOTO_CAPTIONS[i] ?? "", x + (pw >> 1), y + 41, "#6a5a7a", { align: "center", shadow: null });
    }
    // awards
    const c0 = w.cats[0];
    const c1 = w.cats[1];
    const awards: string[] = [];
    const secs = Math.floor(g.playFrames / 60);
    awards.push(`time together: ${Math.floor(secs / 60)}m ${secs % 60}s`);
    awards.push(`golden fish: ${countBits(w.fishMask)}/${this.level.fish.length}   photos: ${countBits(w.photos)}/${n}`);
    awards.push(`hugs: ${w.hugs}   catches: ${w.catches}   egg mended: ${w.mends}x`);
    const pick = (a: number, b: number, title: string, zero: string): string => {
      if (a === 0 && b === 0) return zero;
      if (a === b) return `${title}: a tie! (${a} each)`;
      return `${title}: ${a > b ? "Melmel" : "Jaijai"} (${Math.max(a, b)})`;
    };
    awards.push(pick(c0.splats, c1.splats, "pancake champion", "nobody went splat. wow!"));
    awards.push(pick(c0.boops, c1.boops, "boop bandit", "zero boops?! go boop each other"));
    awards.push(pick(c0.fish, c1.fish, "fish finder", "the fish are still out there..."));
    let y = 116;
    for (const a of awards) {
      drawText(ctx, a, W >> 1, y, "#ffffff", { align: "center", outline: 1 });
      y += 12;
    }
    ctx.globalAlpha = 1;
    if (t > 420) {
      this.btn({ id: "playAgain", label: "play again", x: (W >> 1) - 104, y: H - 32, w: 100, h: 20, color: "pink" });
      this.btn({ id: "toTitle", label: "title screen", x: (W >> 1) + 4, y: H - 32, w: 100, h: 20 });
    }
  }

  /** Called by activate() for the cutscene skip button. */
  skipCutscene(): void {
    if (this.endingT < 380) this.endingT = 380;
  }
}
