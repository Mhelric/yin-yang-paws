import {
  T_BRICK,
  T_EARTH,
  T_EMPTY,
  T_INK,
  T_MOSS,
  T_PAPER,
  T_PLAT,
  T_STONE,
  T_THORN,
  T_WATER,
  T_WOOD,
  type LevelDef,
  type ZoneTheme,
} from "@paws/sim";
import { ctx2d, hash2, makeCanvas } from "./pix";
import { BAMBOO, INK, MOSS, PAPER, TEMPLE_BRICK, THEMES, WOOD, type Theme } from "./theme";

const TS = 16;
const CHUNK_T = 16; // tiles per chunk side
const CHUNK = TS * CHUNK_T;
const MAX_CHUNKS = 28;

function isSolidish(t: number): boolean {
  return t === T_EARTH || t === T_STONE || t === T_BRICK || t === T_WOOD || t === T_MOSS;
}

/**
 * Bakes static terrain into 256x256 chunk canvases on demand (LRU-cached so
 * memory stays small on low-end phones). Water is drawn live by the scene.
 */
export class TerrainRenderer {
  private readonly chunks = new Map<number, { c: HTMLCanvasElement; used: number }>();
  private readonly zoneOfCol: Uint8Array;
  private readonly themes: ZoneTheme[];
  private useTick = 0;
  readonly waterTiles: number[] = []; // packed tile indices of water tiles

  constructor(private readonly level: LevelDef) {
    this.zoneOfCol = new Uint8Array(level.width);
    this.themes = level.zones.map((z) => z.key);
    for (const z of level.zones) for (let x = z.x0T; x <= z.x1T; x++) this.zoneOfCol[x] = z.id;
    for (let i = 0; i < level.tiles.length; i++) if (level.tiles[i] === T_WATER) this.waterTiles.push(i);
  }

  themeAt(tx: number): Theme {
    const x = tx < 0 ? 0 : tx >= this.level.width ? this.level.width - 1 : tx;
    return THEMES[this.themes[this.zoneOfCol[x]]];
  }

  themeKeyAt(tx: number): ZoneTheme {
    const x = tx < 0 ? 0 : tx >= this.level.width ? this.level.width - 1 : tx;
    return this.themes[this.zoneOfCol[x]];
  }

  tile(tx: number, ty: number): number {
    if (tx < 0 || tx >= this.level.width) return T_STONE;
    if (ty < 0) return T_EMPTY;
    if (ty >= this.level.height) return T_EARTH;
    return this.level.tiles[ty * this.level.width + tx];
  }

  /** Draw all chunks overlapping the view. camX/camY = top-left in px. */
  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number, vw: number, vh: number): void {
    const cx0 = Math.floor(camX / CHUNK);
    const cy0 = Math.floor(camY / CHUNK);
    const cx1 = Math.floor((camX + vw - 1) / CHUNK);
    const cy1 = Math.floor((camY + vh - 1) / CHUNK);
    const maxCx = Math.ceil(this.level.width / CHUNK_T) - 1;
    const maxCy = Math.ceil(this.level.height / CHUNK_T) - 1;
    for (let cy = Math.max(0, cy0); cy <= Math.min(maxCy, cy1); cy++) {
      for (let cx = Math.max(0, cx0); cx <= Math.min(maxCx, cx1); cx++) {
        const c = this.getChunk(cx, cy);
        ctx.drawImage(c, Math.round(cx * CHUNK - camX), Math.round(cy * CHUNK - camY));
      }
    }
  }

  /** Pre-bake chunks around a point (spreads work before they're needed). */
  warm(camX: number, camY: number, vw: number, vh: number, budget = 1): void {
    const cx0 = Math.floor((camX - CHUNK) / CHUNK);
    const cx1 = Math.floor((camX + vw + CHUNK) / CHUNK);
    const cy0 = Math.floor(camY / CHUNK);
    const cy1 = Math.floor((camY + vh) / CHUNK);
    const maxCx = Math.ceil(this.level.width / CHUNK_T) - 1;
    const maxCy = Math.ceil(this.level.height / CHUNK_T) - 1;
    for (let cy = Math.max(0, cy0); cy <= Math.min(maxCy, cy1) && budget > 0; cy++) {
      for (let cx = Math.max(0, cx0); cx <= Math.min(maxCx, cx1) && budget > 0; cx++) {
        if (!this.chunks.has(cy * 1000 + cx)) {
          this.getChunk(cx, cy);
          budget--;
        }
      }
    }
  }

  private getChunk(cx: number, cy: number): HTMLCanvasElement {
    const key = cy * 1000 + cx;
    const hit = this.chunks.get(key);
    if (hit) {
      hit.used = ++this.useTick;
      return hit.c;
    }
    let canvas: HTMLCanvasElement;
    if (this.chunks.size >= MAX_CHUNKS) {
      // recycle the least recently used canvas
      let oldKey = -1;
      let old = Infinity;
      this.chunks.forEach((v, k) => {
        if (v.used < old) {
          old = v.used;
          oldKey = k;
        }
      });
      canvas = this.chunks.get(oldKey)!.c;
      this.chunks.delete(oldKey);
      ctx2d(canvas).clearRect(0, 0, CHUNK, CHUNK);
    } else {
      canvas = makeCanvas(CHUNK, CHUNK);
    }
    this.bakeChunk(canvas, cx, cy);
    this.chunks.set(key, { c: canvas, used: ++this.useTick });
    return canvas;
  }

  private bakeChunk(canvas: HTMLCanvasElement, cx: number, cy: number): void {
    const ctx = ctx2d(canvas);
    const tx0 = cx * CHUNK_T;
    const ty0 = cy * CHUNK_T;
    // pass 1: tiles
    for (let j = 0; j < CHUNK_T; j++) {
      for (let i = 0; i < CHUNK_T; i++) {
        const tx = tx0 + i;
        const ty = ty0 + j;
        if (tx >= this.level.width || ty >= this.level.height) continue;
        const t = this.tile(tx, ty);
        if (t === T_EMPTY || t === T_WATER) continue;
        this.drawTile(ctx, t, tx, ty, i * TS, j * TS);
      }
    }
    // pass 2: surface decorations in the air cell above grassy tops
    for (let j = 0; j < CHUNK_T; j++) {
      for (let i = 0; i < CHUNK_T; i++) {
        const tx = tx0 + i;
        const ty = ty0 + j;
        if (tx >= this.level.width || ty >= this.level.height) continue;
        const t = this.tile(tx, ty);
        if (t !== T_EARTH) continue;
        if (this.tile(tx, ty - 1) !== T_EMPTY) continue;
        this.drawSurfaceDecor(ctx, tx, ty, i * TS, j * TS - TS);
      }
    }
  }

  private drawTile(ctx: CanvasRenderingContext2D, t: number, tx: number, ty: number, x: number, y: number): void {
    const th = this.themeAt(tx);
    const up = this.tile(tx, ty - 1);
    const dn = this.tile(tx, ty + 1);
    const lf = this.tile(tx - 1, ty);
    const rt = this.tile(tx + 1, ty);
    const airUp = !isSolidish(up) && up !== T_INK && up !== T_PAPER;
    const airDn = !isSolidish(dn);
    const airL = !isSolidish(lf);
    const airR = !isSolidish(rt);
    const h = hash2(tx, ty);
    switch (t) {
      case T_EARTH:
        this.earth(ctx, th, x, y, h, airUp, airDn, airL, airR);
        this.earthDepth(ctx, tx, ty, x, y, h, airL, airR, airDn);
        break;
      case T_STONE:
        this.stone(ctx, th, x, y, tx, ty, h, airUp, airDn, airL, airR);
        break;
      case T_BRICK:
        this.brick(ctx, x, y, tx, ty, airUp, airDn, airL, airR);
        break;
      case T_WOOD:
        this.wood(ctx, x, y, ty, airUp);
        break;
      case T_PLAT:
        this.bamboo(ctx, x, y, h, lf !== T_PLAT, rt !== T_PLAT);
        break;
      case T_THORN:
        this.thorns(ctx, x, y, h);
        break;
      case T_MOSS:
        this.moss(ctx, x, y, h, airUp);
        break;
      case T_INK:
        this.colourTile(ctx, x, y, INK, lf !== T_INK, rt !== T_INK, h, true);
        break;
      case T_PAPER:
        this.colourTile(ctx, x, y, PAPER, lf !== T_PAPER, rt !== T_PAPER, h, false);
        break;
    }
  }

  /** deeper soil gets darker, plus the odd buried treasure */
  private earthDepth(ctx: CanvasRenderingContext2D, tx: number, ty: number, x: number, y: number, h: number, airL: boolean, airR: boolean, airDn: boolean): void {
    // distance (in tiles) to the nearest open/other tile — smooth inset shading
    let d = 4;
    for (let r = 1; r <= 4 && d === 4; r++) {
      for (let k = -r; k <= r; k++) {
        if (
          this.tile(tx + k, ty - r) !== T_EARTH || this.tile(tx + k, ty + r) !== T_EARTH ||
          this.tile(tx - r, ty + k) !== T_EARTH || this.tile(tx + r, ty + k) !== T_EARTH
        ) {
          d = r - 1;
          break;
        }
      }
    }
    if (d >= 1) {
      ctx.fillStyle = `rgba(40,16,40,${Math.min(0.28, d * 0.07).toFixed(2)})`;
      ctx.fillRect(x, y, TS, TS);
    }
    if (d === 1) {
      // soft band where topsoil meets the deeper layer
      ctx.fillStyle = "rgba(40,16,40,0.08)";
      ctx.fillRect(x, y, TS, 3);
    }
    if (d >= 2 && !airL && !airR && !airDn) {
      const r = (h >>> 10) & 255;
      if (r < 10) {
        // chunky rock
        ctx.fillStyle = "#5a4a58";
        ctx.fillRect(x + 4, y + 6, 8, 5);
        ctx.fillRect(x + 5, y + 5, 6, 7);
        ctx.fillStyle = "#857487";
        ctx.fillRect(x + 5, y + 6, 4, 2);
        ctx.fillStyle = "#3c3040";
        ctx.fillRect(x + 6, y + 11, 6, 1);
      } else if (r === 77 || r === 141) {
        // a fish skeleton someone buried long ago
        ctx.fillStyle = "#e8dcc8";
        ctx.fillRect(x + 3, y + 8, 9, 1);
        for (let i = 0; i < 3; i++) ctx.fillRect(x + 5 + i * 2, y + 6, 1, 5);
        ctx.fillRect(x + 12, y + 7, 2, 3);
        ctx.fillRect(x + 1, y + 7, 2, 1);
        ctx.fillRect(x + 1, y + 9, 2, 1);
      } else if (r < 40) {
        // strata line
        ctx.fillStyle = "rgba(255,220,180,0.10)";
        const yy = y + 4 + (r & 7);
        ctx.fillRect(x, yy, TS, 1);
      }
    }
  }

  private earth(ctx: CanvasRenderingContext2D, th: Theme, x: number, y: number, h: number, airUp: boolean, airDn: boolean, airL: boolean, airR: boolean): void {
    ctx.fillStyle = th.dirt;
    ctx.fillRect(x, y, TS, TS);
    // speckles
    for (let k = 0; k < 6; k++) {
      const v = (h >>> (k * 5)) & 0xff;
      const px = v & 15;
      const py = (v >> 4) & 15;
      ctx.fillStyle = k % 3 === 0 ? th.dirtLight : th.dirtDark;
      ctx.fillRect(x + px, y + py, k % 2 === 0 ? 2 : 1, 1);
    }
    if ((h & 31) === 3) {
      // buried pebble
      ctx.fillStyle = th.stoneDark;
      ctx.fillRect(x + 5, y + 9, 4, 3);
      ctx.fillStyle = th.stoneLight;
      ctx.fillRect(x + 5, y + 9, 2, 1);
    }
    if (airL) {
      ctx.fillStyle = th.dirtDark;
      ctx.fillRect(x, y, 2, TS);
    }
    if (airR) {
      ctx.fillStyle = th.dirtDark;
      ctx.fillRect(x + TS - 2, y, 2, TS);
    }
    if (airDn) {
      ctx.fillStyle = th.dirtDark;
      ctx.fillRect(x, y + TS - 2, TS, 2);
      // hanging roots
      if ((h & 7) < 3) {
        ctx.fillStyle = th.dirtDark;
        const rx = x + 3 + ((h >> 3) & 9);
        ctx.fillRect(rx, y + TS, 1, 2 + ((h >> 8) & 3));
      }
    }
    if (airUp) {
      // grass cap with a jagged lower edge
      ctx.fillStyle = th.grassDark;
      ctx.fillRect(x, y, TS, 6);
      ctx.fillStyle = th.grass;
      ctx.fillRect(x, y, TS, 4);
      for (let i = 0; i < TS; i += 2) {
        const d = (h >>> i) & 3;
        ctx.fillStyle = th.grass;
        if (d === 0) ctx.fillRect(x + i, y + 4, 2, 1);
        ctx.fillStyle = th.grassDark;
        if (d === 1) ctx.fillRect(x + i, y + 6, 1, 1);
      }
      ctx.fillStyle = th.grassHi;
      ctx.fillRect(x, y, TS, 1);
      for (let i = 1; i < TS; i += 4) ctx.fillRect(x + i + ((h >> i) & 1), y + 1, 2, 1);
      // overhang on open sides
      if (airL) {
        ctx.fillStyle = th.grass;
        ctx.fillRect(x - 1, y, 1, 4);
        ctx.fillStyle = th.grassDark;
        ctx.fillRect(x, y + 4, 2, 3);
      }
      if (airR) {
        ctx.fillStyle = th.grass;
        ctx.fillRect(x + TS, y, 1, 4);
        ctx.fillStyle = th.grassDark;
        ctx.fillRect(x + TS - 2, y + 4, 2, 3);
      }
    }
  }

  private stone(ctx: CanvasRenderingContext2D, th: Theme, x: number, y: number, tx: number, ty: number, h: number, airUp: boolean, airDn: boolean, airL: boolean, airR: boolean): void {
    ctx.fillStyle = th.stone;
    ctx.fillRect(x, y, TS, TS);
    // two staggered blocks per tile
    const off = (ty & 1) * 8;
    ctx.fillStyle = th.stoneDark;
    ctx.fillRect(x, y + 7, TS, 1);
    ctx.fillRect(x + ((off + 4) & 15), y, 1, 7);
    ctx.fillRect(x + ((off + 12) & 15), y + 8, 1, 8);
    ctx.fillStyle = th.stoneLight;
    ctx.fillRect(x, y + 8, TS, 1);
    ctx.fillRect(x + ((off + 5) & 15), y, 1, 6);
    if ((h & 7) === 0) {
      ctx.fillStyle = th.stoneDark;
      ctx.fillRect(x + 9, y + 3, 3, 1);
      ctx.fillRect(x + 11, y + 4, 1, 2);
    }
    if (airL) {
      ctx.fillStyle = th.stoneDark;
      ctx.fillRect(x, y, 1, TS);
    }
    if (airR) {
      ctx.fillStyle = th.stoneDark;
      ctx.fillRect(x + TS - 1, y, 1, TS);
    }
    if (airDn) {
      ctx.fillStyle = th.stoneDark;
      ctx.fillRect(x, y + TS - 2, TS, 2);
    }
    if (airUp) {
      ctx.fillStyle = th.stoneLight;
      ctx.fillRect(x, y, TS, 2);
      if (th.dark === 0 && (tx * 3 + ty) % 4 !== 0) {
        ctx.fillStyle = th.grass;
        ctx.fillRect(x, y, TS, 2);
        ctx.fillStyle = th.grassHi;
        ctx.fillRect(x + (h & 7), y, 4, 1);
      }
    }
  }

  private brick(ctx: CanvasRenderingContext2D, x: number, y: number, tx: number, ty: number, airUp: boolean, airDn: boolean, airL: boolean, airR: boolean): void {
    const b = TEMPLE_BRICK;
    ctx.fillStyle = b.base;
    ctx.fillRect(x, y, TS, TS);
    ctx.fillStyle = b.mortar;
    for (let r = 0; r < 4; r++) {
      ctx.fillRect(x, y + r * 4 + 3, TS, 1);
      const off = ((ty * 4 + r) & 1) * 4 + (tx & 1) * 8;
      ctx.fillRect(x + (off & 15), y + r * 4, 1, 3);
      ctx.fillRect(x + ((off + 8) & 15), y + r * 4, 1, 3);
    }
    ctx.fillStyle = b.light;
    for (let r = 0; r < 4; r++) ctx.fillRect(x, y + r * 4, TS, 1);
    if (airL) {
      ctx.fillStyle = b.dark;
      ctx.fillRect(x, y, 2, TS);
    }
    if (airR) {
      ctx.fillStyle = b.dark;
      ctx.fillRect(x + TS - 2, y, 2, TS);
    }
    if (airDn) {
      ctx.fillStyle = b.dark;
      ctx.fillRect(x, y + TS - 3, TS, 3);
      ctx.fillStyle = b.gold;
      ctx.fillRect(x, y + TS - 3, TS, 1);
    }
    if (airUp) {
      ctx.fillStyle = b.red;
      ctx.fillRect(x, y, TS, 3);
      ctx.fillStyle = b.gold;
      ctx.fillRect(x, y + 3, TS, 1);
      ctx.fillStyle = "#e86a7a";
      ctx.fillRect(x, y, TS, 1);
    }
  }

  private wood(ctx: CanvasRenderingContext2D, x: number, y: number, ty: number, airUp: boolean): void {
    ctx.fillStyle = WOOD.base;
    ctx.fillRect(x, y, TS, TS);
    ctx.fillStyle = WOOD.dark;
    for (let r = 0; r < 4; r++) ctx.fillRect(x, y + r * 4 + 3, TS, 1);
    ctx.fillRect(x + ((ty * 5) & 15), y, 1, TS);
    ctx.fillStyle = WOOD.light;
    if (airUp) ctx.fillRect(x, y, TS, 1);
  }

  private bamboo(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, capL: boolean, capR: boolean): void {
    ctx.fillStyle = BAMBOO.dark;
    ctx.fillRect(x, y, TS, 6);
    ctx.fillStyle = BAMBOO.base;
    ctx.fillRect(x, y + 1, TS, 3);
    ctx.fillStyle = BAMBOO.light;
    ctx.fillRect(x, y + 1, TS, 1);
    ctx.fillStyle = BAMBOO.node;
    ctx.fillRect(x + 7 + (h & 3), y, 1, 6);
    // rope binding
    ctx.fillStyle = "#d8b878";
    ctx.fillRect(x + 2, y, 1, 6);
    if (capL) {
      ctx.fillStyle = BAMBOO.node;
      ctx.fillRect(x, y, 1, 6);
    }
    if (capR) {
      ctx.fillStyle = BAMBOO.node;
      ctx.fillRect(x + TS - 1, y, 1, 6);
    }
  }

  private thorns(ctx: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    // brambles in the lower part of the tile
    ctx.fillStyle = "#3a2448";
    ctx.fillRect(x, y + 12, TS, 4);
    ctx.fillStyle = "#5a3a6a";
    for (let i = 0; i < 4; i++) {
      const sx = x + i * 4 + ((h >> i) & 1);
      ctx.fillRect(sx + 1, y + 6, 1, 6);
      ctx.fillRect(sx, y + 9, 3, 1);
    }
    ctx.fillStyle = "#e8d8f0";
    for (let i = 0; i < 4; i++) {
      const sx = x + i * 4 + ((h >> i) & 1);
      ctx.fillRect(sx + 1, y + 5, 1, 1);
      ctx.fillRect(sx - 1, y + 9, 1, 1);
      ctx.fillRect(sx + 3, y + 9, 1, 1);
    }
    ctx.fillStyle = "#c84a6a";
    ctx.fillRect(x + 5 + (h & 3), y + 11, 2, 2);
  }

  private moss(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, airUp: boolean): void {
    ctx.fillStyle = MOSS.dark;
    ctx.fillRect(x, y, TS, TS);
    ctx.fillStyle = MOSS.base;
    ctx.fillRect(x, y + 1, TS, TS - 4);
    if (airUp) {
      ctx.fillStyle = MOSS.light;
      for (let i = 0; i < TS; i += 4) ctx.fillRect(x + i, y + ((h >> i) & 1), 3, 2);
    }
    ctx.fillStyle = "#f4f0a0";
    if ((h & 3) === 0) ctx.fillRect(x + 6, y + 5, 1, 1);
  }

  private colourTile(ctx: CanvasRenderingContext2D, x: number, y: number, c: typeof INK, capL: boolean, capR: boolean, h: number, ink: boolean): void {
    ctx.fillStyle = c.dark;
    ctx.fillRect(x, y, TS, TS);
    ctx.fillStyle = c.base;
    ctx.fillRect(x, y + 1, TS, TS - 3);
    ctx.fillStyle = c.light;
    ctx.fillRect(x, y + 1, TS, 1);
    if (capL) {
      ctx.fillStyle = c.dark;
      ctx.fillRect(x, y, 2, TS);
    }
    if (capR) {
      ctx.fillStyle = c.dark;
      ctx.fillRect(x + TS - 2, y, 2, TS);
    }
    // paw mark (gold for Melmel's ink, teal for Jaijai's paper)
    if ((h & 1) === 0 || capL) {
      ctx.fillStyle = c.mark;
      const px = x + 6;
      const py = y + 6;
      ctx.fillRect(px, py + 2, 4, 3);
      ctx.fillRect(px - 1, py, 1, 2);
      ctx.fillRect(px + 1, py - 1, 1, 2);
      ctx.fillRect(px + 3, py - 1, 1, 2);
      ctx.fillRect(px + 5, py, 1, 2);
    }
    if (ink) {
      ctx.fillStyle = "rgba(255,194,61,0.25)";
      ctx.fillRect(x, y + TS - 2, TS, 1);
    } else {
      ctx.fillStyle = "rgba(200,40,60,0.35)";
      ctx.fillRect(x + 12, y + 3, 2, 2);
    }
  }

  private drawSurfaceDecor(ctx: CanvasRenderingContext2D, tx: number, ty: number, x: number, y: number): void {
    const key = this.themeKeyAt(tx);
    const th = this.themeAt(tx);
    const h = hash2(tx * 7 + 3, ty * 13 + 1);
    const r = h & 15;
    // grass blades
    ctx.fillStyle = th.grass;
    for (let i = 0; i < 3; i++) {
      const bx = x + ((h >> (i * 4 + 4)) & 15);
      const bh = 1 + ((h >> (i * 3 + 16)) & 1);
      ctx.fillRect(bx, y + TS - bh, 1, bh);
    }
    if (key === "meadow" || key === "creek") {
      if (r < 3) {
        // flower
        const fx = x + 4 + ((h >> 8) & 7);
        ctx.fillStyle = th.grassDark;
        ctx.fillRect(fx, y + TS - 4, 1, 4);
        ctx.fillStyle = (h >> 12) & 1 ? "#ff8fb6" : "#ffe066";
        ctx.fillRect(fx - 1, y + TS - 6, 3, 1);
        ctx.fillRect(fx, y + TS - 7, 1, 3);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(fx, y + TS - 6, 1, 1);
      } else if (r === 5 && key === "creek") {
        ctx.fillStyle = "#3f8f5c";
        ctx.fillRect(x + 6, y + TS - 9, 1, 9);
        ctx.fillRect(x + 9, y + TS - 7, 1, 7);
        ctx.fillStyle = "#7a5032";
        ctx.fillRect(x + 6, y + TS - 11, 1, 3);
      }
    } else if (key === "grove") {
      if (r < 2) {
        ctx.fillStyle = BAMBOO.base;
        ctx.fillRect(x + 7, y + TS - 6, 2, 6);
        ctx.fillStyle = BAMBOO.light;
        ctx.fillRect(x + 9, y + TS - 6, 2, 1);
      }
    } else if (key === "ravine") {
      if (r < 3) {
        ctx.fillStyle = "#d8b060";
        ctx.fillRect(x + 3 + (r * 3), y + TS - 5, 1, 5);
        ctx.fillRect(x + 5 + (r * 3), y + TS - 4, 1, 4);
      }
    } else if (key === "caves") {
      if (r < 2) {
        // glowing mushroom
        ctx.fillStyle = "#c8b8e0";
        ctx.fillRect(x + 7, y + TS - 3, 1, 3);
        ctx.fillStyle = "#6ae0d0";
        ctx.fillRect(x + 5, y + TS - 5, 5, 2);
        ctx.fillStyle = "#c8fff4";
        ctx.fillRect(x + 6, y + TS - 5, 1, 1);
      }
    }
  }
}
