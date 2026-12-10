import {
  BTN_ACTION,
  BTN_HUG,
  BTN_JUMP,
  BTN_LEFT,
  BTN_RIGHT,
  EMOTE_CATCH,
  EMOTE_HEART,
  EMOTE_HERE,
  EMOTE_PANIC,
  VIEW_H,
  VIEW_W,
} from "@paws/sim";

/**
 * Responsive Multi-Touch 4-Button Arcade HUD + Desktop Keyboard & Gamepad Input Manager.
 * Coordinates are mapped directly into the 320x180 logical pixel canvas!
 */

export interface TouchZone {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

// Logical 320x180 Touch Button Rectangles (sized generously for 5.0" Galaxy J2 Pro thumbs!)
export const HUD_BTN_LEFT: TouchZone = { id: "left", x: 6, y: 136, w: 38, h: 38, label: "◀" };
export const HUD_BTN_RIGHT: TouchZone = { id: "right", x: 48, y: 136, w: 38, h: 38, label: "▶" };
export const HUD_BTN_ACTION: TouchZone = { id: "action", x: 230, y: 138, w: 40, h: 36, label: "GRAB" };
export const HUD_BTN_JUMP: TouchZone = { id: "jump", x: 274, y: 134, w: 40, h: 40, label: "JUMP" };

// Top Expressive Couple Bar (works with both tap and mouse click!)
export const TOP_BTN_HERE: TouchZone = { id: "e_here", x: 100, y: 3, w: 28, h: 13, label: "HERE" };
export const TOP_BTN_CATCH: TouchZone = { id: "e_catch", x: 130, y: 3, w: 33, h: 13, label: "CATCH" };
export const TOP_BTN_HUG: TouchZone = { id: "e_hug", x: 165, y: 3, w: 29, h: 13, label: "♥HUG" };
export const TOP_BTN_PANIC: TouchZone = { id: "e_panic", x: 196, y: 3, w: 20, h: 13, label: "!!" };
export const TOP_BTN_SWAP: TouchZone = { id: "swap", x: 218, y: 3, w: 32, h: 13, label: "SWAP" };
export const TOP_BTN_MUTE: TouchZone = { id: "mute", x: 282, y: 3, w: 16, h: 13, label: "♪" };
export const TOP_BTN_MENU: TouchZone = { id: "menu", x: 300, y: 3, w: 16, h: 13, label: "X" };

export type CanvasTapCallback = (lx: number, ly: number) => void;

export class InputController {
  private readonly keys = new Set<string>();
  private readonly activePointers = new Map<number, { x: number; y: number }>();
  public showTouchHud = false;
  public touchButtonsMask = 0;

  private pendingEmote = 0;
  private swapRequested = false;
  private muteRequested = false;
  private menuRequested = false;
  private onTap: CanvasTapCallback | null = null;
  private onUnlockAudio: (() => void) | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.showTouchHud =
      "ontouchstart" in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 980;

    window.addEventListener("keydown", (e) => {
      if (this.onUnlockAudio) this.onUnlockAudio();
      const code = e.code;
      if (
        code === "ArrowUp" ||
        code === "ArrowDown" ||
        code === "ArrowLeft" ||
        code === "ArrowRight" ||
        code === "Space" ||
        code === "Tab"
      ) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        if (code === "Digit1") this.pendingEmote = EMOTE_HERE;
        else if (code === "Digit2") this.pendingEmote = EMOTE_CATCH;
        else if (code === "Digit3") this.pendingEmote = EMOTE_HEART;
        else if (code === "Digit4") this.pendingEmote = EMOTE_PANIC;
        else if (code === "Tab") this.swapRequested = true;
        else if (code === "KeyM") this.muteRequested = true;
        else if (code === "KeyT") this.showTouchHud = !this.showTouchHud;
        else if (code === "Escape") this.menuRequested = true;
      }
      this.keys.add(code);
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener("blur", () => {
      this.keys.clear();
      this.activePointers.clear();
      this.touchButtonsMask = 0;
    });

    // Unified Touch + Mouse Handling mapped cleanly into 320x180 logical space
    canvas.addEventListener(
      "touchstart",
      (e) => {
        e.preventDefault();
        this.showTouchHud = true;
        if (this.onUnlockAudio) this.onUnlockAudio();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const pt = this.clientToLogical(t.clientX, t.clientY);
          this.activePointers.set(t.identifier, pt);
          this.handleDiscreteTap(pt.x, pt.y);
        }
        this.recomputeTouchMask();
      },
      { passive: false },
    );

    canvas.addEventListener(
      "touchmove",
      (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const pt = this.clientToLogical(t.clientX, t.clientY);
          this.activePointers.set(t.identifier, pt);
        }
        this.recomputeTouchMask();
      },
      { passive: false },
    );

    const endTouch = (e: TouchEvent): void => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        this.activePointers.delete(e.changedTouches[i].identifier);
      }
      this.recomputeTouchMask();
    };
    canvas.addEventListener("touchend", endTouch, { passive: false });
    canvas.addEventListener("touchcancel", endTouch, { passive: false });

    canvas.addEventListener("mousedown", (e) => {
      if (this.onUnlockAudio) this.onUnlockAudio();
      const pt = this.clientToLogical(e.clientX, e.clientY);
      this.activePointers.set(-1, pt);
      this.handleDiscreteTap(pt.x, pt.y);
      this.recomputeTouchMask();
    });

    window.addEventListener("mousemove", (e) => {
      if (this.activePointers.has(-1)) {
        this.activePointers.set(-1, this.clientToLogical(e.clientX, e.clientY));
        this.recomputeTouchMask();
      }
    });

    window.addEventListener("mouseup", () => {
      if (this.activePointers.delete(-1)) {
        this.recomputeTouchMask();
      }
    });
  }

  public setCallbacks(onTap: CanvasTapCallback, onUnlockAudio: () => void): void {
    this.onTap = onTap;
    this.onUnlockAudio = onUnlockAudio;
  }

  private clientToLogical(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * VIEW_W;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * VIEW_H;
    return { x, y };
  }

  private inZone(px: number, py: number, z: TouchZone, pad = 2): boolean {
    return (
      px >= z.x - pad &&
      px <= z.x + z.w + pad &&
      py >= z.y - pad &&
      py <= z.y + z.h + pad
    );
  }

  private handleDiscreteTap(lx: number, ly: number): void {
    if (this.onTap) {
      this.onTap(lx, ly);
    }
    if (this.inZone(lx, ly, TOP_BTN_HERE, 1)) this.pendingEmote = EMOTE_HERE;
    else if (this.inZone(lx, ly, TOP_BTN_CATCH, 1)) this.pendingEmote = EMOTE_CATCH;
    else if (this.inZone(lx, ly, TOP_BTN_HUG, 1)) this.pendingEmote = EMOTE_HEART;
    else if (this.inZone(lx, ly, TOP_BTN_PANIC, 1)) this.pendingEmote = EMOTE_PANIC;
    else if (this.inZone(lx, ly, TOP_BTN_SWAP, 1)) this.swapRequested = true;
    else if (this.inZone(lx, ly, TOP_BTN_MUTE, 1)) this.muteRequested = true;
    else if (this.inZone(lx, ly, TOP_BTN_MENU, 1)) this.menuRequested = true;
  }

  private recomputeTouchMask(): void {
    let mask = 0;
    this.activePointers.forEach((pt) => {
      if (this.inZone(pt.x, pt.y, HUD_BTN_LEFT, 4)) mask |= BTN_LEFT;
      if (this.inZone(pt.x, pt.y, HUD_BTN_RIGHT, 4)) mask |= BTN_RIGHT;
      if (this.inZone(pt.x, pt.y, HUD_BTN_JUMP, 4)) mask |= BTN_JUMP;
      if (this.inZone(pt.x, pt.y, HUD_BTN_ACTION, 4)) mask |= BTN_ACTION;
      if (this.inZone(pt.x, pt.y, TOP_BTN_HUG, 2)) mask |= BTN_HUG;
    });
    this.touchButtonsMask = mask;
  }

  /**
   * For Online Mode (1 player controls their assigned cat via WASD OR Arrows OR Touch OR Gamepad 0)
   */
  public sampleSinglePlayerButtons(): number {
    let b = this.touchButtonsMask;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) b |= BTN_LEFT;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) b |= BTN_RIGHT;
    if (
      this.keys.has("KeyW") ||
      this.keys.has("ArrowUp") ||
      this.keys.has("Space") ||
      this.keys.has("KeyZ")
    ) {
      b |= BTN_JUMP;
    }
    if (
      this.keys.has("KeyE") ||
      this.keys.has("KeyF") ||
      this.keys.has("KeyJ") ||
      this.keys.has("KeyX") ||
      this.keys.has("ShiftLeft") ||
      this.keys.has("ShiftRight") ||
      this.keys.has("Enter")
    ) {
      b |= BTN_ACTION;
    }
    if (this.keys.has("KeyQ") || this.keys.has("KeyH") || this.keys.has("KeyC")) {
      b |= BTN_HUG;
    }
    b |= this.sampleGamepad(0);
    return b;
  }

  /**
   * For Same-Device Couch Co-op (P1 = WASD/Space/E/Q, P2 = Arrows/Enter/Shift)
   * OR Solo Practice (activeControlledSlot receives touch + single-player bindings too!)
   */
  public sampleLocalCoopButtons(activeTouchSlot: 0 | 1): [number, number] {
    let b0 = activeTouchSlot === 0 ? this.touchButtonsMask : 0;
    let b1 = activeTouchSlot === 1 ? this.touchButtonsMask : 0;

    // P1 (WASD + Space/W + E/F + Q/H)
    if (this.keys.has("KeyA")) b0 |= BTN_LEFT;
    if (this.keys.has("KeyD")) b0 |= BTN_RIGHT;
    if (this.keys.has("KeyW") || this.keys.has("Space")) b0 |= BTN_JUMP;
    if (this.keys.has("KeyE") || this.keys.has("KeyF")) b0 |= BTN_ACTION;
    if (this.keys.has("KeyQ") || this.keys.has("KeyH")) b0 |= BTN_HUG;

    // P2 (Arrows + Up/Slash + Enter/Shift/Period + Comma)
    if (this.keys.has("ArrowLeft")) b1 |= BTN_LEFT;
    if (this.keys.has("ArrowRight")) b1 |= BTN_RIGHT;
    if (this.keys.has("ArrowUp") || this.keys.has("Slash")) b1 |= BTN_JUMP;
    if (
      this.keys.has("Enter") ||
      this.keys.has("ShiftRight") ||
      this.keys.has("Period")
    ) {
      b1 |= BTN_ACTION;
    }
    if (this.keys.has("Comma") || this.keys.has("KeyC")) b1 |= BTN_HUG;

    b0 |= this.sampleGamepad(0);
    b1 |= this.sampleGamepad(1);
    return [b0, b1];
  }

  private sampleGamepad(index: number): number {
    if (!navigator.getGamepads) return 0;
    const pads = navigator.getGamepads();
    const gp = pads[index];
    if (!gp) return 0;
    let b = 0;
    if (gp.axes[0] < -0.35 || gp.buttons[14]?.pressed) b |= BTN_LEFT;
    if (gp.axes[0] > 0.35 || gp.buttons[15]?.pressed) b |= BTN_RIGHT;
    if (gp.buttons[0]?.pressed || gp.buttons[1]?.pressed) b |= BTN_JUMP;
    if (gp.buttons[2]?.pressed || gp.buttons[3]?.pressed || gp.buttons[5]?.pressed) {
      b |= BTN_ACTION;
    }
    if (gp.buttons[4]?.pressed) b |= BTN_HUG;
    return b;
  }

  public consumePendingEmote(): number {
    const e = this.pendingEmote;
    this.pendingEmote = 0;
    return e;
  }

  public consumeSwapRequested(): boolean {
    const s = this.swapRequested;
    this.swapRequested = false;
    return s;
  }

  public consumeMuteRequested(): boolean {
    const m = this.muteRequested;
    this.muteRequested = false;
    return m;
  }

  public consumeMenuRequested(): boolean {
    const m = this.menuRequested;
    this.menuRequested = false;
    return m;
  }
}
