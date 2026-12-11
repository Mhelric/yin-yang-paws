import { VIEW_H, VIEW_W_MAX, VIEW_W_MIN } from "@paws/sim";

/**
 * Adaptive logical resolution: height is always 270, width follows the screen
 * aspect (432..600). 16:9 phones get 480x270 (exact 2x on 960x540 screens);
 * 20:9 phones get a wider 600x270 view instead of black bars.
 */
export class Display {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  W = 480;
  readonly H = VIEW_H;
  scale = 1;
  portrait = false;
  /** portrait screen: the canvas is turned 90° with CSS so the game is always landscape */
  rotated = false;
  /** CSS-pixel rect of the canvas, for pointer mapping */
  rect = { left: 0, top: 0, width: 1, height: 1 };
  onResize: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx =
      (canvas.getContext("2d", { alpha: false, desynchronized: true }) as CanvasRenderingContext2D | null) ??
      canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D not supported");
    this.ctx = ctx;
    const onResize = (): void => this.resize();
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", () => setTimeout(onResize, 120));
    if (window.visualViewport) window.visualViewport.addEventListener("resize", onResize);
    this.resize();
  }

  resize(): void {
    const sw = window.innerWidth;
    const sh = window.innerHeight;
    // In portrait we lay the game out sideways (rotated with CSS) instead of
    // asking the player to turn the phone; touch input is un-rotated below.
    this.rotated = sh > sw * 1.05;
    this.portrait = false;
    const vw = this.rotated ? sh : sw;
    const vh = this.rotated ? sw : sh;
    const aspect = vw / Math.max(1, vh);
    let w = Math.round((VIEW_H * aspect) / 2) * 2;
    if (w < VIEW_W_MIN) w = VIEW_W_MIN;
    if (w > VIEW_W_MAX) w = VIEW_W_MAX;
    if (w !== this.W || this.canvas.width !== w) {
      this.W = w;
      this.canvas.width = w;
      this.canvas.height = VIEW_H;
    }
    const s = Math.min(vw / this.W, vh / VIEW_H);
    // Prefer exact integer device-pixel scaling when it costs < 6% of the screen
    const dpr = window.devicePixelRatio || 1;
    const devScale = s * dpr;
    const intDev = Math.floor(devScale);
    const chosen = intDev >= 1 && intDev / devScale >= 0.94 ? intDev / dpr : s;
    this.scale = chosen;
    const cssW = Math.floor(this.W * chosen);
    const cssH = Math.floor(VIEW_H * chosen);
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.canvas.style.transform = this.rotated ? "translate(-50%, -50%) rotate(90deg)" : "translate(-50%, -50%)";
    this.ctx.imageSmoothingEnabled = false;
    const r = this.canvas.getBoundingClientRect();
    this.rect = { left: r.left, top: r.top, width: r.width || cssW, height: r.height || cssH };
    if (this.onResize) this.onResize();
  }

  toLogical(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    if (this.rotated) {
      // the bounding box is the rotated rect: undo the 90° clockwise turn
      const lx = clientY - r.top; // distance from the game's left edge
      const ly = r.right - clientX; // distance from the game's top edge
      return {
        x: (lx / Math.max(1, r.height)) * this.W,
        y: (ly / Math.max(1, r.width)) * VIEW_H,
      };
    }
    return {
      x: ((clientX - r.left) / Math.max(1, r.width)) * this.W,
      y: ((clientY - r.top) / Math.max(1, r.height)) * VIEW_H,
    };
  }

  get isFullscreen(): boolean {
    const d = document as Document & { webkitFullscreenElement?: Element | null };
    return !!(document.fullscreenElement || d.webkitFullscreenElement);
  }

  /** Fullscreen + landscape lock (must be called from a user gesture). */
  async goFullscreen(): Promise<void> {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    try {
      if (!this.isFullscreen) {
        if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      }
    } catch {
      // not allowed (desktop / iOS) – fine
    }
    try {
      const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      if (o && o.lock) await o.lock("landscape");
    } catch {
      // not supported
    }
    setTimeout(() => this.resize(), 250);
  }
}

let wakeLock: { release: () => Promise<void> } | null = null;

export async function keepAwake(on: boolean): Promise<void> {
  const nav = navigator as Navigator & { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } };
  try {
    if (on && nav.wakeLock && !wakeLock) {
      wakeLock = await nav.wakeLock.request("screen");
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    wakeLock = null;
  }
}

export function vibrate(pattern: number | number[]): void {
  try {
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive) return; // browsers block it before the first tap
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch {
    // ignore
  }
}
