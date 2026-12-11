import { VIEW_H, type ZoneTheme } from "@paws/sim";
import { ctx2d, hash2, makeCanvas, pixCircle } from "./pix";
import { THEMES, type Theme } from "./theme";

const STRIP_W = 512;

interface ThemeLayers {
  sky: HTMLCanvasElement; // 1 x VIEW_H gradient
  far: HTMLCanvasElement; // STRIP_W x 140
  mid: HTMLCanvasElement; // STRIP_W x 160
  stars: boolean;
}

function noise1(x: number, seed: number): number {
  // smooth value noise in 0..1
  const i = Math.floor(x);
  const f = x - i;
  const a = (hash2(i, seed) & 1023) / 1023;
  const b = (hash2(i + 1, seed) & 1023) / 1023;
  const t = f * f * (3 - 2 * f);
  return a * (1 - t) + b * t;
}

function wrapNoise(x: number, period: number, seed: number): number {
  // tileable across STRIP_W
  const p = x % period;
  return noise1(p, seed) * (1 - p / period) + noise1(p - period, seed) * (p / period);
}

function makeSky(t: Theme): HTMLCanvasElement {
  const c = makeCanvas(1, VIEW_H);
  const x = ctx2d(c);
  const g = x.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, t.skyTop);
  g.addColorStop(1, t.skyBottom);
  x.fillStyle = g;
  x.fillRect(0, 0, 1, VIEW_H);
  return c;
}

function makeFar(t: Theme, key: ZoneTheme): HTMLCanvasElement {
  const H = 140;
  const c = makeCanvas(STRIP_W, H);
  const x = ctx2d(c);
  const seed = key.length * 31;
  for (let i = 0; i < STRIP_W; i++) {
    let h: number;
    if (key === "caves") {
      // stalactites hanging from the top
      const n = wrapNoise(i / 18, STRIP_W / 18, seed) * 0.7 + wrapNoise(i / 5, STRIP_W / 5, seed + 3) * 0.3;
      const len = Math.round(20 + n * 70);
      x.fillStyle = t.far;
      x.fillRect(i, 0, 1, len);
      x.fillStyle = t.farHi;
      if (i % 9 === 0) x.fillRect(i, len - 3, 1, 2);
      // floor bumps
      const fl = Math.round(10 + wrapNoise(i / 30, STRIP_W / 30, seed + 9) * 30);
      x.fillStyle = t.far;
      x.fillRect(i, H - fl, 1, fl);
      continue;
    }
    const n = wrapNoise(i / 64, STRIP_W / 64, seed) * 0.65 + wrapNoise(i / 16, STRIP_W / 16, seed + 7) * 0.35;
    h = Math.round(40 + n * 90);
    x.fillStyle = t.far;
    x.fillRect(i, H - h, 1, h);
    // ridge highlight / snow caps
    x.fillStyle = t.farHi;
    x.fillRect(i, H - h, 1, key === "meadow" || key === "creek" ? 3 : 2);
  }
  return c;
}

function makeMid(t: Theme, key: ZoneTheme): HTMLCanvasElement {
  const H = 170;
  const c = makeCanvas(STRIP_W, H);
  const x = ctx2d(c);
  const seed = key.length * 17 + 5;
  if (key === "grove") {
    // bamboo forest stalks
    for (let k = 0; k < 36; k++) {
      const bx = (hash2(k, seed) % STRIP_W) | 0;
      const w = 3 + (k % 3);
      x.fillStyle = k % 2 ? t.mid : t.midHi;
      x.fillRect(bx, 0, w, H);
      x.fillStyle = t.near;
      for (let y = (k * 13) % 24; y < H; y += 24) x.fillRect(bx, y, w, 1);
      // leaves
      x.fillStyle = t.midHi;
      for (let y = 10 + (k % 5) * 7; y < H - 40; y += 37) {
        x.fillRect(bx + w, y, 6, 2);
        x.fillRect(bx - 5, y + 9, 5, 2);
      }
    }
    return c;
  }
  if (key === "temple" || key === "summit") {
    // distant pagodas & clouds
    for (let k = 0; k < 3; k++) {
      const px = 60 + k * 170;
      const base = H - 20;
      x.fillStyle = t.mid;
      for (let f = 0; f < 4; f++) {
        const w = 46 - f * 9;
        const y = base - f * 22;
        x.fillRect(px - w / 2, y - 14, w, 14);
        x.fillStyle = t.midHi;
        x.fillRect(px - w / 2 - 6, y - 16, w + 12, 3);
        x.fillStyle = t.mid;
      }
      x.fillRect(px - 1, base - 112, 2, 24);
      x.fillStyle = "#ffd27a";
      x.fillRect(px - 2, base - 40, 4, 3);
      x.fillRect(px - 2, base - 62, 4, 3);
      x.fillStyle = t.mid;
    }
    x.fillRect(0, H - 22, STRIP_W, 22);
    return c;
  }
  if (key === "caves") {
    for (let i = 0; i < STRIP_W; i++) {
      const n = wrapNoise(i / 22, STRIP_W / 22, seed);
      const len = Math.round(30 + n * 60);
      x.fillStyle = t.mid;
      x.fillRect(i, H - len, 1, len);
      if (i % 37 < 3) {
        x.fillStyle = "#5ad8c8";
        x.fillRect(i, H - len - 4, 1, 4);
      }
    }
    return c;
  }
  // rolling hills with tree clumps
  for (let i = 0; i < STRIP_W; i++) {
    const n = wrapNoise(i / 40, STRIP_W / 40, seed) * 0.8 + wrapNoise(i / 9, STRIP_W / 9, seed + 2) * 0.2;
    const h = Math.round(30 + n * (key === "ravine" ? 110 : 60));
    x.fillStyle = t.mid;
    x.fillRect(i, H - h, 1, h);
    x.fillStyle = t.midHi;
    x.fillRect(i, H - h, 1, 2);
    if (key === "ravine" && i % 64 < 2) {
      x.fillStyle = t.near;
      x.fillRect(i, H - h, 1, h);
    }
  }
  if (key !== "ravine") {
    for (let k = 0; k < 14; k++) {
      const tx = (hash2(k, seed + 11) % STRIP_W) | 0;
      const n = wrapNoise(tx / 40, STRIP_W / 40, seed) * 0.8 + wrapNoise(tx / 9, STRIP_W / 9, seed + 2) * 0.2;
      const gy = H - Math.round(30 + n * 60);
      const r = 6 + (k % 3) * 2;
      x.fillStyle = t.near;
      x.fillRect(tx, gy - r, 2, r);
      pixCircle(x, tx + 1, gy - r - 3, r - 2, k % 2 ? t.near : t.mid);
      pixCircle(x, tx - 1, gy - r - 5, r - 4, t.midHi);
    }
  }
  return c;
}

/**
 * Parallax background: sky gradient, sun/moon, stars, far mountains, mid
 * layer and drifting clouds. Themes crossfade at zone borders.
 */
export class Background {
  private readonly layers = new Map<ZoneTheme, ThemeLayers>();
  private readonly cloud: HTMLCanvasElement;

  constructor() {
    this.cloud = makeCanvas(48, 18);
    const c = ctx2d(this.cloud);
    c.fillStyle = "#ffffff";
    pixCircle(c, 14, 11, 6, "#ffffff");
    pixCircle(c, 24, 8, 8, "#ffffff");
    pixCircle(c, 34, 11, 6, "#ffffff");
    c.fillRect(8, 11, 32, 6);
  }

  private get(key: ZoneTheme): ThemeLayers {
    let l = this.layers.get(key);
    if (!l) {
      const t = THEMES[key];
      l = { sky: makeSky(t), far: makeFar(t, key), mid: makeMid(t, key), stars: t.isMoon };
      this.layers.set(key, l);
    }
    return l;
  }

  draw(ctx: CanvasRenderingContext2D, W: number, camX: number, camY: number, levelH: number, key: ZoneTheme, alpha: number, time: number): void {
    const t = THEMES[key];
    const l = this.get(key);
    const prevA = ctx.globalAlpha;
    ctx.globalAlpha = alpha;
    ctx.drawImage(l.sky, 0, 0, W, VIEW_H);
    // vertical parallax: background sinks as the camera climbs
    const climb = Math.max(0, levelH - VIEW_H - camY);
    if (l.stars) {
      for (let i = 0; i < 60; i++) {
        const h = hash2(i, 77);
        const sx = ((h & 1023) / 1023) * W;
        const sy = (((h >> 10) & 511) / 511) * VIEW_H * 0.6;
        const tw = ((time * 0.002 + i) % 3) < 0.3 ? 0.4 : 1;
        ctx.fillStyle = `rgba(255,255,240,${(0.4 + ((h >> 20) & 7) / 14) * tw})`;
        ctx.fillRect(Math.round(sx), Math.round(sy), (h >> 25) & 1 ? 2 : 1, 1);
      }
    }
    // sun / moon
    const sunX = W * 0.72 - ((camX * 0.02) % 40);
    const sunY = VIEW_H * t.sunY + climb * 0.04;
    if (key !== "caves") {
      pixCircle(ctx, sunX, sunY, t.isMoon ? 16 : 20, t.isMoon ? "rgba(240,236,255,0.18)" : "rgba(255,240,180,0.25)");
      pixCircle(ctx, sunX, sunY, t.isMoon ? 12 : 14, t.sun);
      if (t.isMoon) {
        ctx.fillStyle = "rgba(180,170,220,0.6)";
        ctx.fillRect(Math.round(sunX - 4), Math.round(sunY - 3), 3, 3);
        ctx.fillRect(Math.round(sunX + 3), Math.round(sunY + 2), 2, 2);
      }
    }
    // clouds
    if (key !== "caves") {
      ctx.globalAlpha = alpha * (t.isMoon ? 0.25 : 0.8);
      for (let i = 0; i < 5; i++) {
        const speed = 0.004 + i * 0.002;
        const span = W + 96;
        const cx = ((((i * 211 - camX * 0.08 - time * speed) % span) + span) % span) - 48;
        const cy = 20 + i * 17 + climb * 0.05;
        ctx.drawImage(this.cloud, Math.round(cx), Math.round(cy));
      }
      ctx.globalAlpha = alpha;
    }
    // far + mid strips
    const farY = (key === "caves" ? 110 : 8) + climb * 0.08;
    this.strip(ctx, l.far, W, camX * 0.12, farY);
    if (key !== "caves") {
      ctx.fillStyle = t.far;
      ctx.fillRect(0, Math.round(farY) + 140, W, VIEW_H);
    }
    const midY = (key === "caves" ? 110 : 34) + climb * 0.18;
    this.strip(ctx, l.mid, W, camX * 0.3, midY);
    ctx.fillStyle = t.mid;
    ctx.fillRect(0, Math.round(midY) + 170, W, VIEW_H);
    if (key === "caves") {
      // ceiling layer for caves
      this.strip(ctx, l.far, W, camX * 0.2 + 100, farY - 110);
    }
    ctx.globalAlpha = prevA;
  }

  private strip(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, W: number, scroll: number, y: number): void {
    let x = -(((scroll % STRIP_W) + STRIP_W) % STRIP_W);
    const yy = Math.round(y);
    while (x < W) {
      ctx.drawImage(img, Math.round(x), yy);
      x += STRIP_W;
    }
  }
}
