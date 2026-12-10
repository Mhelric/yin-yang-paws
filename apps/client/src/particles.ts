import {
  EVT_CAT0_JUMP,
  EVT_CAT1_JUMP,
  EVT_CHECKPOINT,
  EVT_EGG_CRACK,
  EVT_EGG_MEND,
  EVT_EGG_SHATTER,
  EVT_HUG_START,
  EVT_MIDAIR_CATCH,
  EVT_SPLASH,
  EVT_VICTORY,
  SUB,
  TILE_SUB,
  type LevelDef,
  type WorldState,
} from "@paws/sim";
import { drawPixelText } from "./font";

/**
 * Zero-GC Fixed-Pool Particle & World Popup System.
 * All structs are allocated once at boot so 0 objects are created during 60 FPS gameplay.
 */

const MAX_PARTICLES = 96;
const MAX_POPUPS = 10;

const KIND_SQUARE = 0;
const KIND_HEART = 1;
const KIND_STAR = 2;

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: number;
}

interface WorldPopup {
  active: boolean;
  x: number;
  y: number;
  life: number;
  text: string;
  color: string;
}

export class ParticlePool {
  private readonly particles: Particle[] = [];
  private readonly popups: WorldPopup[] = [];
  private cursor = 0;
  private popupCursor = 0;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 2,
        color: "#ffffff",
        kind: KIND_SQUARE,
      });
    }
    for (let i = 0; i < MAX_POPUPS; i++) {
      this.popups.push({
        active: false,
        x: 0,
        y: 0,
        life: 0,
        text: "",
        color: "#ffd166",
      });
    }
  }

  public spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: string,
    kind = KIND_SQUARE,
  ): void {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.color = color;
    p.kind = kind;
  }

  public spawnPopup(x: number, y: number, text: string, color: string): void {
    const pop = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % MAX_POPUPS;
    pop.active = true;
    pop.x = x;
    pop.y = y;
    pop.life = 56;
    pop.text = text;
    pop.color = color;
  }

  public emitFromEvents(state: WorldState, level: LevelDef, events: number): void {
    if (events === 0) return;

    if (events & EVT_CAT0_JUMP) {
      const cx = (state.cats[0].x / SUB) + 6;
      const cy = (state.cats[0].y / SUB) + 13;
      for (let i = 0; i < 4; i++) {
        this.spawn(cx, cy, (i - 1.5) * 0.7, -0.4 - Math.random() * 0.5, 16, 2, "#cbd5e1");
      }
    }
    if (events & EVT_CAT1_JUMP) {
      const cx = (state.cats[1].x / SUB) + 6;
      const cy = (state.cats[1].y / SUB) + 13;
      for (let i = 0; i < 4; i++) {
        this.spawn(cx, cy, (i - 1.5) * 0.7, -0.4 - Math.random() * 0.5, 16, 2, "#fff8f0");
      }
    }
    if (events & EVT_MIDAIR_CATCH) {
      const ex = (state.egg.x / SUB) + 5;
      const ey = (state.egg.y / SUB) - 4;
      this.spawnPopup(ex, ey, "NICE CATCH! ★", "#ffd166");
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        this.spawn(
          ex,
          ey + 6,
          Math.cos(ang) * 1.6,
          Math.sin(ang) * 1.6 - 0.5,
          28,
          2,
          i % 2 === 0 ? "#ffd166" : "#72efdd",
          KIND_STAR,
        );
      }
    }
    if (events & EVT_EGG_CRACK) {
      const ex = (state.egg.x / SUB) + 5;
      const ey = (state.egg.y / SUB) - 4;
      this.spawnPopup(ex, ey, "CRACKED! HUG TO MEND!", "#ff758f");
      for (let i = 0; i < 8; i++) {
        this.spawn(
          ex,
          ey + 6,
          (Math.random() - 0.5) * 2.4,
          -1.2 - Math.random() * 1.4,
          24,
          2,
          "#fffcf2",
        );
      }
    }
    if (events & EVT_EGG_SHATTER) {
      const ex = (state.egg.x / SUB) + 5;
      const ey = (state.egg.y / SUB);
      this.spawnPopup(ex, ey - 4, "OOPS! TRY AGAIN!", "#ff4d6d");
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        this.spawn(
          ex,
          ey + 4,
          Math.cos(ang) * 2.1,
          Math.sin(ang) * 2.0 - 0.8,
          30,
          2,
          i % 3 === 0 ? "#ffd166" : "#fffcf2",
        );
      }
    }
    if (events & EVT_HUG_START) {
      const mx = ((state.cats[0].x + state.cats[1].x) >> 1) / SUB + 6;
      const my = ((state.cats[0].y + state.cats[1].y) >> 1) / SUB - 2;
      this.spawnPopup(mx, my - 4, "PURR HUG ♥", "#ff8fab");
      for (let i = 0; i < 5; i++) {
        this.spawn(
          mx + (i - 2) * 4,
          my,
          (i - 2) * 0.25,
          -0.8 - Math.random() * 0.4,
          36,
          2,
          "#ff758f",
          KIND_HEART,
        );
      }
    }
    if (events & EVT_EGG_MEND) {
      const ex = (state.egg.x / SUB) + 5;
      const ey = (state.egg.y / SUB) - 4;
      this.spawnPopup(ex, ey, "MENDED WITH LOVE ♥", "#72efdd");
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        this.spawn(
          ex,
          ey + 6,
          Math.cos(ang) * 1.4,
          Math.sin(ang) * 1.4 - 0.6,
          34,
          2,
          i % 2 === 0 ? "#ff758f" : "#72efdd",
          KIND_HEART,
        );
      }
    }
    if (events & EVT_CHECKPOINT) {
      const cp = level.checkpoints[state.activeCheckpoint];
      const cx = cp.tileX * 16 + 8;
      const cy = cp.tileY * 16 - 8;
      this.spawnPopup(cx, cy, "LANTERN LIT ★", "#ffd166");
      for (let i = 0; i < 10; i++) {
        this.spawn(
          cx + (Math.random() - 0.5) * 10,
          cy + 8,
          (Math.random() - 0.5) * 1.5,
          -1.0 - Math.random() * 1.2,
          32,
          2,
          "#ffd166",
        );
      }
    }
    if (events & EVT_SPLASH) {
      const ex = (state.egg.x / SUB) + 5;
      const ey = (state.egg.y / SUB) + 8;
      for (let i = 0; i < 7; i++) {
        this.spawn(
          ex,
          ey,
          (Math.random() - 0.5) * 2.0,
          -1.2 - Math.random() * 1.0,
          20,
          2,
          "#90e0ef",
        );
      }
    }
    if (events & EVT_VICTORY) {
      const gx = level.goalX / TILE_SUB * 16;
      const gy = level.goalY / TILE_SUB * 16 - 12;
      this.spawnPopup(gx, gy - 10, "STARLIGHT HATCHED! ♥", "#ffd166");
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        this.spawn(
          gx,
          gy,
          Math.cos(ang) * 2.2,
          Math.sin(ang) * 2.2 - 0.8,
          60,
          2,
          i % 2 === 0 ? "#ffd166" : "#ff758f",
          i % 3 === 0 ? KIND_HEART : KIND_STAR,
        );
      }
    }
  }

  public step(state: WorldState): void {
    // Emit continuous subtle heart bubbles while hugging!
    if ((state.cats[0].hugging || state.cats[1].hugging) && state.tick % 10 === 0) {
      const mx = ((state.cats[0].x + state.cats[1].x) >> 1) / SUB + 6;
      const my = ((state.cats[0].y + state.cats[1].y) >> 1) / SUB;
      this.spawn(
        mx + (Math.random() - 0.5) * 10,
        my,
        (Math.random() - 0.5) * 0.3,
        -0.7,
        28,
        1,
        "#ff758f",
        KIND_HEART,
      );
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.x += p.vx;
      p.y += p.vy;
      if (p.kind === KIND_SQUARE) {
        p.vy += 0.06;
      }
      p.life--;
      if (p.life <= 0) p.active = false;
    }

    for (let i = 0; i < MAX_POPUPS; i++) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      pop.y -= 0.32;
      pop.life--;
      if (pop.life <= 0) pop.active = false;
    }
  }

  public render(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const sx = (p.x - camX) | 0;
      const sy = (p.y - camY) | 0;
      ctx.fillStyle = p.color;
      if (p.kind === KIND_HEART) {
        ctx.fillRect(sx - 1, sy, 1, 1);
        ctx.fillRect(sx + 1, sy, 1, 1);
        ctx.fillRect(sx - 1, sy + 1, 3, 1);
        ctx.fillRect(sx, sy + 2, 1, 1);
      } else if (p.kind === KIND_STAR) {
        ctx.fillRect(sx, sy - 1, 1, 3);
        ctx.fillRect(sx - 1, sy, 3, 1);
      } else {
        ctx.fillRect(sx, sy, p.size, p.size);
      }
    }

    for (let i = 0; i < MAX_POPUPS; i++) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      const sx = (pop.x - camX) | 0;
      const sy = (pop.y - camY) | 0;
      drawPixelText(ctx, pop.text, sx, sy, pop.color, 1, "#0b0c14", "center");
    }
  }
}
