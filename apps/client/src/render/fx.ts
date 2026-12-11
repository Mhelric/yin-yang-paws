import { drawText } from "./font";

/** Lightweight pooled particles + floating text + screen shake. */

export const P_DUST = 0;
export const P_SPARK = 1;
export const P_HEART = 2;
export const P_DROP = 3;
export const P_STAR = 4;
export const P_PETAL = 5;
export const P_LEAF = 6;
export const P_FIREFLY = 7;
export const P_SHARD = 8;
export const P_BUBBLE = 9;
export const P_FEATHER = 10;
export const P_WIND = 11;
export const P_CONFETTI = 12;
export const P_NOTE = 13;

const MAX = 320;

export class Particles {
  readonly x = new Float32Array(MAX);
  readonly y = new Float32Array(MAX);
  readonly vx = new Float32Array(MAX);
  readonly vy = new Float32Array(MAX);
  readonly life = new Float32Array(MAX);
  readonly max = new Float32Array(MAX);
  readonly kind = new Uint8Array(MAX);
  readonly color: string[] = new Array<string>(MAX).fill("#fff");
  readonly grav = new Float32Array(MAX);
  readonly size = new Uint8Array(MAX);
  private next = 0;
  count = 0;

  spawn(kind: number, x: number, y: number, vx: number, vy: number, life: number, color: string, grav = 0, size = 1): void {
    let i = -1;
    for (let k = 0; k < MAX; k++) {
      const j = (this.next + k) % MAX;
      if (this.life[j] <= 0) {
        i = j;
        break;
      }
    }
    if (i < 0) i = this.next;
    this.next = (i + 1) % MAX;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = life;
    this.max[i] = life;
    this.kind[i] = kind;
    this.color[i] = color;
    this.grav[i] = grav;
    this.size[i] = size;
  }

  burst(kind: number, x: number, y: number, n: number, speed: number, color: string, life = 30, grav = 0.08, up = 0): void {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.6);
      this.spawn(kind, x, y, Math.cos(a) * s, Math.sin(a) * s - up, life * (0.7 + Math.random() * 0.5), color, grav, 1 + ((Math.random() * 2) | 0));
    }
  }

  update(): void {
    let c = 0;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      c++;
      this.life[i] -= 1;
      this.vy[i] += this.grav[i];
      const k = this.kind[i];
      if (k === P_PETAL || k === P_LEAF || k === P_FEATHER) {
        this.vx[i] += Math.sin((this.life[i] + i * 7) * 0.08) * 0.03;
        this.vy[i] = Math.min(this.vy[i], 0.5);
      } else if (k === P_FIREFLY) {
        this.vx[i] += (Math.random() - 0.5) * 0.06;
        this.vy[i] += (Math.random() - 0.5) * 0.06;
        this.vx[i] *= 0.98;
        this.vy[i] *= 0.98;
      } else if (k === P_BUBBLE || k === P_NOTE) {
        this.vx[i] += Math.sin((this.life[i] + i) * 0.15) * 0.04;
      }
      this.x[i] += this.vx[i];
      this.y[i] += this.vy[i];
    }
    this.count = c;
  }

  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number, W: number, H: number): void {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      const x = Math.round(this.x[i] - camX);
      const y = Math.round(this.y[i] - camY);
      if (x < -8 || y < -8 || x > W + 8 || y > H + 8) continue;
      const t = this.life[i] / this.max[i];
      const k = this.kind[i];
      ctx.fillStyle = this.color[i];
      switch (k) {
        case P_HEART:
          ctx.globalAlpha = Math.min(1, t * 2);
          ctx.fillRect(x - 2, y - 1, 2, 2);
          ctx.fillRect(x + 1, y - 1, 2, 2);
          ctx.fillRect(x - 2, y, 5, 2);
          ctx.fillRect(x - 1, y + 2, 3, 1);
          ctx.fillRect(x, y + 3, 1, 1);
          ctx.globalAlpha = 1;
          break;
        case P_STAR:
          ctx.globalAlpha = Math.min(1, t * 2);
          ctx.fillRect(x, y - 2, 1, 5);
          ctx.fillRect(x - 2, y, 5, 1);
          ctx.globalAlpha = 1;
          break;
        case P_FIREFLY: {
          const flick = 0.4 + 0.6 * Math.abs(Math.sin((this.life[i] + i * 13) * 0.07));
          ctx.globalAlpha = flick * Math.min(1, t * 3);
          ctx.fillStyle = "rgba(220,255,140,0.35)";
          ctx.fillRect(x - 1, y - 1, 3, 3);
          ctx.fillStyle = this.color[i];
          ctx.fillRect(x, y, 1, 1);
          ctx.globalAlpha = 1;
          break;
        }
        case P_BUBBLE:
          ctx.globalAlpha = Math.min(1, t * 2);
          ctx.fillRect(x - 1, y - 2, 3, 1);
          ctx.fillRect(x - 1, y + 2, 3, 1);
          ctx.fillRect(x - 2, y - 1, 1, 3);
          ctx.fillRect(x + 2, y - 1, 1, 3);
          ctx.globalAlpha = 1;
          break;
        case P_WIND:
          ctx.globalAlpha = Math.min(0.7, t);
          ctx.fillRect(x, y, 1, 4 + this.size[i] * 2);
          ctx.globalAlpha = 1;
          break;
        case P_NOTE:
          ctx.globalAlpha = Math.min(1, t * 2);
          ctx.fillRect(x, y - 3, 1, 4);
          ctx.fillRect(x - 2, y, 3, 2);
          ctx.fillRect(x + 1, y - 3, 2, 1);
          ctx.globalAlpha = 1;
          break;
        default:
          if (k === P_DUST) ctx.globalAlpha = t * 0.8;
          ctx.fillRect(x, y, this.size[i], this.size[i]);
          ctx.globalAlpha = 1;
      }
    }
  }

  clear(): void {
    this.life.fill(0);
  }
}

interface FloatText {
  text: string;
  x: number;
  y: number;
  t: number;
  max: number;
  color: string;
  scale: number;
  world: boolean;
}

export class FloatTexts {
  private items: FloatText[] = [];

  add(text: string, x: number, y: number, color = "#ffffff", scale = 1, life = 70, world = true): void {
    if (this.items.length > 12) this.items.shift();
    this.items.push({ text, x, y, t: life, max: life, color, scale, world });
  }

  update(): void {
    for (const f of this.items) {
      f.t--;
      f.y -= f.t > f.max - 12 ? 0.8 : 0.15;
    }
    this.items = this.items.filter((f) => f.t > 0);
  }

  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const f of this.items) {
      const pop = f.t > f.max - 6 ? 1 + (f.t - (f.max - 6)) * 0.08 : 1;
      const x = f.world ? f.x - camX : f.x;
      const y = f.world ? f.y - camY : f.y;
      drawText(ctx, f.text, Math.round(x), Math.round(y), f.color, {
        align: "center",
        scale: f.scale * (pop > 1.2 ? 2 : 1) > f.scale ? f.scale : f.scale,
        outline: 2,
        alpha: Math.min(1, f.t / 15),
      });
    }
  }

  clear(): void {
    this.items = [];
  }
}

export class Shake {
  amount = 0;
  x = 0;
  y = 0;
  enabled = true;
  add(a: number): void {
    if (!this.enabled) return;
    this.amount = Math.min(6, this.amount + a);
  }
  update(): void {
    if (this.amount > 0.05) {
      this.x = Math.round((Math.random() * 2 - 1) * this.amount);
      this.y = Math.round((Math.random() * 2 - 1) * this.amount);
      this.amount *= 0.82;
    } else {
      this.amount = 0;
      this.x = 0;
      this.y = 0;
    }
  }
}
