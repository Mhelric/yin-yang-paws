import {
  BTN_ACTION,
  BTN_DOWN,
  BTN_JUMP,
  BTN_LEFT,
  BTN_PURR,
  BTN_RIGHT,
  BTN_UP,
} from "@paws/sim";
import type { Display } from "../display";

export type NavKey = "up" | "down" | "left" | "right" | "ok" | "back";

export interface TouchButton {
  id: "jump" | "grab" | "purr" | "emote" | "pause" | "bubble";
  x: number;
  y: number;
  r: number;
}

interface Pointer {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  role: "stick" | "button" | "ui";
  button: TouchButton["id"] | null;
  t0: number;
}

/**
 * Unified input: touch (floating stick + thumb buttons), keyboard, gamepads.
 * The game reads buttons; menus receive taps and nav keys.
 */
export class Controls {
  private readonly keys = new Set<string>();
  private readonly pointers = new Map<number, Pointer>();
  touchMode = false;
  /** Touch HUD only during gameplay */
  gameplayTouch = false;
  showBubbleButton = false;
  touchButtons: TouchButton[] = [];
  stick = { active: false, ox: 0, oy: 0, x: 0, y: 0 };
  touchMask = 0;
  private padPrev = [0, 0, 0, 0];
  private padNavPrev = 0;
  private padNavRepeat = 0;

  onTap: ((x: number, y: number) => void) | null = null;
  onNav: ((k: NavKey) => void) | null = null;
  onFirstGesture: (() => void) | null = null;
  /** one-shot gameplay requests */
  emoteRequested = false;
  pauseRequested = false;
  bubbleRequested = false;
  emoteKey = 0; // 1..6 quick emote from number keys

  constructor(private readonly display: Display) {
    const c = display.canvas;
    window.addEventListener("keydown", (e) => {
      this.gesture();
      const code = e.code;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(code)) e.preventDefault();
      if (!this.keys.has(code)) {
        this.touchMode = false;
        if (this.onNav) {
          if (code === "ArrowUp" || code === "KeyW") this.onNav("up");
          else if (code === "ArrowDown" || code === "KeyS") this.onNav("down");
          else if (code === "ArrowLeft" || code === "KeyA") this.onNav("left");
          else if (code === "ArrowRight" || code === "KeyD") this.onNav("right");
          else if (code === "Enter" || code === "Space" || code === "KeyE") this.onNav("ok");
          else if (code === "Escape" || code === "Backspace") this.onNav("back");
        }
        if (code === "Escape" || code === "KeyP") this.pauseRequested = true;
        if (code === "KeyB") this.bubbleRequested = true;
        if (code >= "Digit1" && code <= "Digit6") this.emoteKey = Number(code.slice(5));
      }
      this.keys.add(code);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.pointers.clear();
      this.stick.active = false;
      this.touchMask = 0;
    });

    const opts = { passive: false } as AddEventListenerOptions;
    c.addEventListener("touchstart", (e) => {
      e.preventDefault();
      this.touchMode = true;
      this.gesture();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        this.pointerDown(t.identifier, t.clientX, t.clientY);
      }
    }, opts);
    c.addEventListener("touchmove", (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        this.pointerMove(t.identifier, t.clientX, t.clientY);
      }
    }, opts);
    const end = (e: TouchEvent): void => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) this.pointerUp(e.changedTouches[i].identifier);
    };
    c.addEventListener("touchend", end, opts);
    c.addEventListener("touchcancel", end, opts);

    c.addEventListener("mousedown", (e) => {
      this.gesture();
      this.pointerDown(-1, e.clientX, e.clientY);
    });
    window.addEventListener("mousemove", (e) => {
      if (this.pointers.has(-1)) this.pointerMove(-1, e.clientX, e.clientY);
    });
    window.addEventListener("mouseup", () => {
      if (this.pointers.has(-1)) this.pointerUp(-1);
    });
    document.addEventListener("contextmenu", (e) => e.preventDefault());
    this.layout();
  }

  private gesture(): void {
    if (this.onFirstGesture) this.onFirstGesture();
  }

  /** player-chosen size of the action buttons (settings slider) */
  sizeScale = 1;

  /** Recompute touch button positions for the current logical width. */
  layout(): void {
    const W = this.display.W;
    const H = this.display.H;
    const k = this.sizeScale;
    const q = (v: number): number => Math.round(v * k);
    this.touchButtons = [
      { id: "jump", x: W - q(44), y: H - q(46), r: q(30) },
      { id: "grab", x: W - q(108), y: H - q(30), r: q(24) },
      { id: "purr", x: W - q(92), y: H - q(92), r: q(20) },
      { id: "emote", x: W - 50, y: 20, r: 13 },
      { id: "pause", x: W - 20, y: 20, r: 13 },
      { id: "bubble", x: 26, y: 58, r: 15 },
    ];
  }

  private hitButton(x: number, y: number): TouchButton | null {
    let best: TouchButton | null = null;
    let bestD = Infinity;
    for (const b of this.touchButtons) {
      if (b.id === "bubble" && !this.showBubbleButton) continue;
      const dx = x - b.x;
      const dy = y - b.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const slack = b.id === "jump" || b.id === "grab" || b.id === "purr" ? 10 : 4;
      if (d <= b.r + slack && d < bestD) {
        best = b;
        bestD = d;
      }
    }
    return best;
  }

  private pointerDown(id: number, cx: number, cy: number): void {
    const p = this.display.toLogical(cx, cy);
    const ptr: Pointer = { id, x: p.x, y: p.y, startX: p.x, startY: p.y, role: "ui", button: null, t0: performance.now() };
    if (this.gameplayTouch && (id !== -1 || this.touchMode)) {
      const b = this.hitButton(p.x, p.y);
      if (b) {
        ptr.role = "button";
        ptr.button = b.id;
        if (b.id === "emote") this.emoteRequested = true;
        if (b.id === "pause") this.pauseRequested = true;
        if (b.id === "bubble") this.bubbleRequested = true;
      } else if (p.x < this.display.W * 0.5 && p.y > 50 && !this.stick.active) {
        ptr.role = "stick";
        this.stick.active = true;
        this.stick.ox = p.x;
        this.stick.oy = p.y;
        this.stick.x = p.x;
        this.stick.y = p.y;
      }
    }
    this.pointers.set(id, ptr);
    if (ptr.role === "ui" && this.onTap) this.onTap(p.x, p.y);
    this.recompute();
  }

  private pointerMove(id: number, cx: number, cy: number): void {
    const ptr = this.pointers.get(id);
    if (!ptr) return;
    const p = this.display.toLogical(cx, cy);
    ptr.x = p.x;
    ptr.y = p.y;
    if (ptr.role === "stick") {
      // Stick base follows the thumb if dragged far (no dead "max range")
      const maxR = 26;
      let dx = p.x - this.stick.ox;
      let dy = p.y - this.stick.oy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > maxR) {
        this.stick.ox = p.x - (dx / d) * maxR;
        this.stick.oy = p.y - (dy / d) * maxR;
        dx = p.x - this.stick.ox;
        dy = p.y - this.stick.oy;
      }
      this.stick.x = p.x;
      this.stick.y = p.y;
    } else if (ptr.role === "button" && (ptr.button === "jump" || ptr.button === "grab" || ptr.button === "purr")) {
      // allow sliding the thumb between the action buttons
      const b = this.hitButton(p.x, p.y);
      if (b && (b.id === "jump" || b.id === "grab" || b.id === "purr")) ptr.button = b.id;
    }
    this.recompute();
  }

  private pointerUp(id: number): void {
    const ptr = this.pointers.get(id);
    if (ptr && ptr.role === "stick") this.stick.active = false;
    this.pointers.delete(id);
    this.recompute();
  }

  private recompute(): void {
    let m = 0;
    this.pointers.forEach((p) => {
      if (p.role === "button") {
        if (p.button === "jump") m |= BTN_JUMP;
        else if (p.button === "grab") m |= BTN_ACTION;
        else if (p.button === "purr") m |= BTN_PURR;
      } else if (p.role === "stick") {
        const dx = this.stick.x - this.stick.ox;
        const dy = this.stick.y - this.stick.oy;
        if (dx > 7) m |= BTN_RIGHT;
        if (dx < -7) m |= BTN_LEFT;
        if (dy < -13 && Math.abs(dy) > Math.abs(dx) * 0.6) m |= BTN_UP;
        if (dy > 13 && Math.abs(dy) > Math.abs(dx) * 0.6) m |= BTN_DOWN;
      }
    });
    this.touchMask = m;
  }

  /** Online: one player per device, every input method combined. */
  sample(): number {
    let b = this.touchMask;
    const k = this.keys;
    if (k.has("KeyA") || k.has("ArrowLeft")) b |= BTN_LEFT;
    if (k.has("KeyD") || k.has("ArrowRight")) b |= BTN_RIGHT;
    // W / Up both jump and aim upward (jumping is disabled while aiming)
    if (k.has("KeyW") || k.has("ArrowUp")) b |= BTN_UP | BTN_JUMP;
    if (k.has("KeyS") || k.has("ArrowDown")) b |= BTN_DOWN;
    if (k.has("Space") || k.has("KeyK") || k.has("KeyZ")) b |= BTN_JUMP;
    if (k.has("KeyJ") || k.has("KeyF") || k.has("KeyX") || k.has("ShiftLeft")) b |= BTN_ACTION;
    if (k.has("KeyL") || k.has("KeyG") || k.has("KeyC") || k.has("KeyQ")) b |= BTN_PURR;
    b |= this.samplePad(0);
    return b;
  }

  /** Dev couch mode: P1 = WASD+Space/F/G, P2 = arrows + . / */
  sampleCouch(): [number, number] {
    const k = this.keys;
    let a = 0;
    let c = 0;
    if (k.has("KeyA")) a |= BTN_LEFT;
    if (k.has("KeyD")) a |= BTN_RIGHT;
    if (k.has("KeyW")) a |= BTN_UP | BTN_JUMP;
    if (k.has("KeyS")) a |= BTN_DOWN;
    if (k.has("Space")) a |= BTN_JUMP;
    if (k.has("KeyF")) a |= BTN_ACTION;
    if (k.has("KeyG")) a |= BTN_PURR;
    if (k.has("ArrowLeft")) c |= BTN_LEFT;
    if (k.has("ArrowRight")) c |= BTN_RIGHT;
    if (k.has("ArrowDown")) c |= BTN_DOWN;
    if (k.has("ArrowUp")) c |= BTN_JUMP | BTN_UP;
    if (k.has("Period") || k.has("Numpad1")) c |= BTN_ACTION;
    if (k.has("Slash") || k.has("Numpad2")) c |= BTN_PURR;
    a |= this.touchMask | this.samplePad(0);
    c |= this.samplePad(1);
    return [a, c];
  }

  private samplePad(index: number): number {
    if (!navigator.getGamepads) return 0;
    const gp = navigator.getGamepads()[index];
    if (!gp) return 0;
    let b = 0;
    const ax = gp.axes[0] ?? 0;
    const ay = gp.axes[1] ?? 0;
    if (ax < -0.4 || gp.buttons[14]?.pressed) b |= BTN_LEFT;
    if (ax > 0.4 || gp.buttons[15]?.pressed) b |= BTN_RIGHT;
    if (ay < -0.5 || gp.buttons[12]?.pressed) b |= BTN_UP;
    if (ay > 0.5 || gp.buttons[13]?.pressed) b |= BTN_DOWN;
    if (gp.buttons[0]?.pressed) b |= BTN_JUMP;
    if (gp.buttons[2]?.pressed || gp.buttons[1]?.pressed || gp.buttons[7]?.pressed) b |= BTN_ACTION;
    if (gp.buttons[3]?.pressed || gp.buttons[5]?.pressed) b |= BTN_PURR;
    const startNow = gp.buttons[9]?.pressed ? 1 : 0;
    if (startNow && !this.padPrev[index]) this.pauseRequested = true;
    this.padPrev[index] = startNow;
    return b;
  }

  /** Gamepad menu navigation (call once per frame while in menus). */
  pollPadNav(): void {
    if (!this.onNav || !navigator.getGamepads) return;
    const gp = navigator.getGamepads()[0];
    if (!gp) return;
    const ax = gp.axes[0] ?? 0;
    const ay = gp.axes[1] ?? 0;
    let m = 0;
    if (ay < -0.5 || gp.buttons[12]?.pressed) m |= 1;
    if (ay > 0.5 || gp.buttons[13]?.pressed) m |= 2;
    if (ax < -0.5 || gp.buttons[14]?.pressed) m |= 4;
    if (ax > 0.5 || gp.buttons[15]?.pressed) m |= 8;
    if (gp.buttons[0]?.pressed) m |= 16;
    if (gp.buttons[1]?.pressed) m |= 32;
    const fresh = m & ~this.padNavPrev;
    if (m & 15) {
      this.padNavRepeat++;
      if (this.padNavRepeat > 18 && this.padNavRepeat % 6 === 0) this.emitNav(m & 15);
    } else {
      this.padNavRepeat = 0;
    }
    if (fresh) this.emitNav(fresh);
    this.padNavPrev = m;
  }

  private emitNav(m: number): void {
    if (!this.onNav) return;
    if (m & 1) this.onNav("up");
    if (m & 2) this.onNav("down");
    if (m & 4) this.onNav("left");
    if (m & 8) this.onNav("right");
    if (m & 16) this.onNav("ok");
    if (m & 32) this.onNav("back");
  }

  isPressed(id: TouchButton["id"]): boolean {
    let on = false;
    this.pointers.forEach((p) => {
      if (p.role === "button" && p.button === id) on = true;
    });
    return on;
  }

  consume<K extends "emoteRequested" | "pauseRequested" | "bubbleRequested">(k: K): boolean {
    const v = this[k];
    this[k] = false;
    return v;
  }

  consumeEmoteKey(): number {
    const v = this.emoteKey;
    this.emoteKey = 0;
    return v;
  }
}
