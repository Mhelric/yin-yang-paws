/**
 * Tiny pixel grid used to compose sprites procedurally before baking them
 * into canvases. Values are palette indices (0 = transparent).
 */
export class Grid {
  readonly d: Uint8Array;
  constructor(public readonly w: number, public readonly h: number) {
    this.d = new Uint8Array(w * h);
  }
  clear(): void {
    this.d.fill(0);
  }
  get(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.d[y * this.w + x];
  }
  set(x: number, y: number, c: number): void {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.d[y * this.w + x] = c;
  }
  /** set only if currently empty */
  under(x: number, y: number, c: number): void {
    if (this.get(x, y) === 0) this.set(x, y, c);
  }
  /** set only if currently filled (paint over) */
  over(x: number, y: number, c: number): void {
    if (this.get(x | 0, y | 0) !== 0) this.set(x, y, c);
  }
  rect(x: number, y: number, w: number, h: number, c: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  /** filled ellipse inside the box (pixel perfect, symmetric) */
  ellipse(x: number, y: number, w: number, h: number, c: number): void {
    const rx = w / 2;
    const ry = h / 2;
    const cx = x + rx;
    const cy = y + ry;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const dx = (x + i + 0.5 - cx) / rx;
        const dy = (y + j + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1.0) this.set(x + i, y + j, c);
      }
    }
  }
  /** rounded rectangle with corner cut radius (1 or 2) */
  rrect(x: number, y: number, w: number, h: number, r: number, c: number): void {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const cx = i < r ? r - i : i >= w - r ? i - (w - r - 1) : 0;
        const cy = j < r ? r - j : j >= h - r ? j - (h - r - 1) : 0;
        if (cx > 0 && cy > 0 && cx + cy > r + (r > 1 ? 1 : 0)) continue;
        this.set(x + i, y + j, c);
      }
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: number): void {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }
  /** Draw a 1px outline (color idx) around all filled pixels (4-neighborhood). */
  outline(c: number, diagonal = false): void {
    const w = this.w;
    const h = this.h;
    const src = this.d.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (src[y * w + x] !== 0) continue;
        const n =
          (x > 0 && src[y * w + x - 1] !== 0) ||
          (x < w - 1 && src[y * w + x + 1] !== 0) ||
          (y > 0 && src[(y - 1) * w + x] !== 0) ||
          (y < h - 1 && src[(y + 1) * w + x] !== 0) ||
          (diagonal &&
            ((x > 0 && y > 0 && src[(y - 1) * w + x - 1] !== 0) ||
              (x < w - 1 && y > 0 && src[(y - 1) * w + x + 1] !== 0) ||
              (x > 0 && y < h - 1 && src[(y + 1) * w + x - 1] !== 0) ||
              (x < w - 1 && y < h - 1 && src[(y + 1) * w + x + 1] !== 0)));
        if (n) this.d[y * w + x] = c;
      }
    }
  }
  /** Bake into a canvas region with a palette (index -> css color) */
  bake(ctx: CanvasRenderingContext2D, ox: number, oy: number, pal: string[], flip = false): void {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const v = this.d[y * this.w + x];
        if (!v) continue;
        ctx.fillStyle = pal[v];
        ctx.fillRect(ox + (flip ? this.w - 1 - x : x), oy + y, 1, 1);
      }
    }
  }
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  return x;
}

/** deterministic hash for decoration placement */
export function hash2(x: number, y: number): number {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) ^ 0x5bf03635;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

export function lerpColor(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

/** Draw a filled pixel circle directly on a canvas context */
export function pixCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  const rr = r * r + r * 0.8;
  for (let y = -r; y <= r; y++) {
    let span = 0;
    while (span <= r && span * span + y * y <= rr) span++;
    span--;
    if (span < 0) continue;
    ctx.fillRect(Math.round(cx - span), Math.round(cy + y), span * 2 + 1, 1);
  }
}

export function pixRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  let x = r;
  let y = 0;
  let err = 1 - r;
  while (x >= y) {
    const pts = [
      [x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y],
    ];
    for (const p of pts) ctx.fillRect(Math.round(cx + p[0]), Math.round(cy + p[1]), 1, 1);
    y++;
    if (err < 0) err += 2 * y + 1;
    else {
      x--;
      err += 2 * (y - x) + 1;
    }
  }
}
