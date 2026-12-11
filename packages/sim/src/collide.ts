import {
  SUB,
  TILE_SHIFT,
  T_BRICK,
  T_EARTH,
  T_INK,
  T_MOSS,
  T_PAPER,
  T_PLAT,
  T_STONE,
  T_THORN,
  T_WATER,
  T_WOOD,
} from "./constants";
import type { LevelDef, WorldState } from "./types";

/** who: 0 = Melmel (black cat), 1 = Jaijai (white cat), 2 = egg */
export type Who = 0 | 1 | 2;

export function tileAt(level: LevelDef, tx: number, ty: number): number {
  if (tx < 0 || tx >= level.width) return T_STONE;
  if (ty < 0 || ty >= level.height) return 0;
  return level.tiles[ty * level.width + tx];
}

export function solidFor(t: number, who: Who): boolean {
  if (t === T_EARTH || t === T_STONE || t === T_BRICK || t === T_WOOD || t === T_MOSS) return true;
  if (t === T_INK) return who !== 1;
  if (t === T_PAPER) return who !== 0;
  return false;
}

// ----------------------------------------------------------------------------
// Per-level runtime scratch: dynamic platform table (no per-tick allocation)
// ----------------------------------------------------------------------------
export interface Runtime {
  n: number;
  px: Int32Array;
  py: Int32Array;
  pw: Int32Array;
  ph: Int32Array;
  pvx: Int32Array;
  pvy: Int32Array;
  on: Uint8Array; // currently exists
  full: Uint8Array; // full solid (doors) vs one-way
  weight: Int32Array; // things resting on it (computed each tick)
  doorBase: number;
  moverBase: number;
  pulleyBase: number;
  sinkBase: number;
  crumbleBase: number;
  seesawBase: number;
  bridgeBase: number[];
  // collision outputs
  hit: boolean;
  grounded: boolean;
  ceiling: boolean;
  landTile: number;
  landRef: number;
}

const runtimes = new WeakMap<LevelDef, Runtime>();

export function getRuntime(level: LevelDef): Runtime {
  let rt = runtimes.get(level);
  if (rt) return rt;
  let n = 0;
  const doorBase = n;
  n += level.doors.length;
  const moverBase = n;
  n += level.movers.length;
  const pulleyBase = n;
  n += level.pulleys.length * 2;
  const sinkBase = n;
  n += level.sinks.length;
  const crumbleBase = n;
  n += level.crumbles.length;
  const seesawBase = n;
  n += level.seesaws.length * 2;
  const bridgeBase: number[] = [];
  for (const b of level.bridges) {
    bridgeBase.push(n);
    n += b.rows;
  }
  const cap = Math.max(1, n);
  rt = {
    n,
    px: new Int32Array(cap),
    py: new Int32Array(cap),
    pw: new Int32Array(cap),
    ph: new Int32Array(cap),
    pvx: new Int32Array(cap),
    pvy: new Int32Array(cap),
    on: new Uint8Array(cap),
    full: new Uint8Array(cap),
    weight: new Int32Array(cap),
    doorBase,
    moverBase,
    pulleyBase,
    sinkBase,
    crumbleBase,
    seesawBase,
    bridgeBase,
    hit: false,
    grounded: false,
    ceiling: false,
    landTile: 0,
    landRef: 0,
  };
  for (let i = 0; i < level.doors.length; i++) rt.full[doorBase + i] = 1;
  runtimes.set(level, rt);
  return rt;
}

export const SEESAW_PAD_W = 18 * SUB;
export const SEESAW_LIFT = 7 * SUB;

/** Rebuild the dynamic platform table from current world state. */
export function refreshPlatforms(level: LevelDef, w: WorldState, rt: Runtime): void {
  for (let i = 0; i < level.doors.length; i++) {
    const d = level.doors[i];
    const s = w.doors[i];
    const k = rt.doorBase + i;
    rt.px[k] = d.x + s.ox;
    rt.py[k] = d.y + s.oy;
    rt.pw[k] = d.w;
    rt.ph[k] = d.h;
    rt.pvx[k] = s.vx;
    rt.pvy[k] = s.vy;
    rt.on[k] = 1;
  }
  for (let i = 0; i < level.movers.length; i++) {
    const m = level.movers[i];
    const s = w.movers[i];
    const k = rt.moverBase + i;
    rt.px[k] = s.x;
    rt.py[k] = s.y;
    rt.pw[k] = m.w;
    rt.ph[k] = m.h;
    rt.pvx[k] = s.vx;
    rt.pvy[k] = s.vy;
    rt.on[k] = 1;
  }
  for (let i = 0; i < level.pulleys.length; i++) {
    const p = level.pulleys[i];
    const s = w.pulleys[i];
    const kl = rt.pulleyBase + i * 2;
    const kr = kl + 1;
    rt.px[kl] = p.lx;
    rt.py[kl] = p.y + s.t;
    rt.pw[kl] = p.w;
    rt.ph[kl] = 6 * SUB;
    rt.pvx[kl] = 0;
    rt.pvy[kl] = s.vt;
    rt.on[kl] = 1;
    rt.px[kr] = p.rx;
    rt.py[kr] = p.y - s.t;
    rt.pw[kr] = p.w;
    rt.ph[kr] = 6 * SUB;
    rt.pvx[kr] = 0;
    rt.pvy[kr] = -s.vt;
    rt.on[kr] = 1;
  }
  for (let i = 0; i < level.sinks.length; i++) {
    const p = level.sinks[i];
    const s = w.sinks[i];
    const k = rt.sinkBase + i;
    rt.px[k] = p.x;
    rt.py[k] = p.y + s.d;
    rt.pw[k] = p.w;
    rt.ph[k] = 4 * SUB;
    rt.pvx[k] = 0;
    rt.pvy[k] = s.vd;
    rt.on[k] = 1;
  }
  for (let i = 0; i < level.crumbles.length; i++) {
    const p = level.crumbles[i];
    const s = w.crumbles[i];
    const k = rt.crumbleBase + i;
    rt.px[k] = p.x;
    rt.py[k] = p.y;
    rt.pw[k] = p.w;
    rt.ph[k] = 6 * SUB;
    rt.pvx[k] = 0;
    rt.pvy[k] = 0;
    rt.on[k] = s.phase < 2 ? 1 : 0;
  }
  for (let i = 0; i < level.seesaws.length; i++) {
    const p = level.seesaws[i];
    const s = w.seesaws[i];
    const kl = rt.seesawBase + i * 2;
    const kr = kl + 1;
    rt.px[kl] = p.x - p.half;
    rt.py[kl] = p.y + (s.tilt < 0 ? SEESAW_LIFT : -SEESAW_LIFT);
    rt.pw[kl] = SEESAW_PAD_W;
    rt.ph[kl] = 4 * SUB;
    rt.pvx[kl] = 0;
    rt.pvy[kl] = s.vyL;
    rt.on[kl] = 1;
    rt.px[kr] = p.x + p.half - SEESAW_PAD_W;
    rt.py[kr] = p.y + (s.tilt > 0 ? SEESAW_LIFT : -SEESAW_LIFT);
    rt.pw[kr] = SEESAW_PAD_W;
    rt.ph[kr] = 4 * SUB;
    rt.pvx[kr] = 0;
    rt.pvy[kr] = s.vyR;
    rt.on[kr] = 1;
  }
  for (let i = 0; i < level.bridges.length; i++) {
    const b = level.bridges[i];
    const ext = w.bridges[i].ext;
    for (let r = 0; r < b.rows; r++) {
      const k = rt.bridgeBase[i] + r;
      rt.px[k] = b.x;
      rt.py[k] = b.y + r * b.gap;
      rt.pw[k] = b.w;
      rt.ph[k] = 5 * SUB;
      rt.pvx[k] = 0;
      rt.pvy[k] = 0;
      rt.on[k] = ext >= (r + 1) * 16 ? 1 : 0;
    }
  }
}

function overlap(
  ax: number, ay: number, aw: number, ah: number,
  bx: number, by: number, bw: number, bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function boxOverlap(
  ax: number, ay: number, aw: number, ah: number,
  bx: number, by: number, bw: number, bh: number,
): boolean {
  return overlap(ax, ay, aw, ah, bx, by, bw, bh);
}

export function overlapsSolid(
  level: LevelDef, rt: Runtime, x: number, y: number, w: number, h: number, who: Who,
): boolean {
  const x0 = x >> TILE_SHIFT;
  const x1 = (x + w - 1) >> TILE_SHIFT;
  const y0 = y >> TILE_SHIFT;
  const y1 = (y + h - 1) >> TILE_SHIFT;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (solidFor(tileAt(level, tx, ty), who)) return true;
    }
  }
  for (let k = 0; k < rt.n; k++) {
    if (rt.full[k] && rt.on[k] && overlap(x, y, w, h, rt.px[k], rt.py[k], rt.pw[k], rt.ph[k])) {
      return true;
    }
  }
  return false;
}

/** Push a box out of solids (upward first, then sideways). Returns new [x,y] via rt.hit flag. */
export function depenetrate(
  level: LevelDef, rt: Runtime, pos: { x: number; y: number }, w: number, h: number, who: Who,
): void {
  if (!overlapsSolid(level, rt, pos.x, pos.y, w, h, who)) return;
  for (let d = SUB; d <= 24 * SUB; d += SUB) {
    if (!overlapsSolid(level, rt, pos.x, pos.y - d, w, h, who)) {
      pos.y -= d;
      return;
    }
    if (!overlapsSolid(level, rt, pos.x - d, pos.y, w, h, who)) {
      pos.x -= d;
      return;
    }
    if (!overlapsSolid(level, rt, pos.x + d, pos.y, w, h, who)) {
      pos.x += d;
      return;
    }
  }
}

export function moveH(
  level: LevelDef, rt: Runtime, x: number, y: number, w: number, h: number, dx: number, who: Who,
): number {
  rt.hit = false;
  if (dx === 0) return x;
  let nx = x + dx;
  const y0 = y >> TILE_SHIFT;
  const y1 = (y + h - 1) >> TILE_SHIFT;
  if (dx > 0) {
    const tx = (nx + w - 1) >> TILE_SHIFT;
    for (let ty = y0; ty <= y1; ty++) {
      if (solidFor(tileAt(level, tx, ty), who)) {
        nx = (tx << TILE_SHIFT) - w;
        rt.hit = true;
        break;
      }
    }
  } else {
    const tx = nx >> TILE_SHIFT;
    for (let ty = y0; ty <= y1; ty++) {
      if (solidFor(tileAt(level, tx, ty), who)) {
        nx = (tx + 1) << TILE_SHIFT;
        rt.hit = true;
        break;
      }
    }
  }
  for (let k = 0; k < rt.n; k++) {
    if (!rt.full[k] || !rt.on[k]) continue;
    if (overlap(nx, y, w, h, rt.px[k], rt.py[k], rt.pw[k], rt.ph[k])) {
      if (dx > 0) nx = rt.px[k] - w;
      else nx = rt.px[k] + rt.pw[k];
      rt.hit = true;
    }
  }
  return nx;
}

export function moveV(
  level: LevelDef, rt: Runtime, x: number, y: number, w: number, h: number, dy: number, who: Who,
): number {
  rt.grounded = false;
  rt.ceiling = false;
  rt.landTile = 0;
  rt.landRef = 0;
  let ny = y + dy;
  const x0 = x >> TILE_SHIFT;
  const x1 = (x + w - 1) >> TILE_SHIFT;

  if (dy >= 0) {
    const prevBottom = y + h;
    const ty = (ny + h) >> TILE_SHIFT;
    const tileTop = ty << TILE_SHIFT;
    for (let tx = x0; tx <= x1; tx++) {
      const t = tileAt(level, tx, ty);
      if (solidFor(t, who)) {
        if (ny + h >= tileTop && prevBottom <= tileTop + 6 * SUB) {
          ny = tileTop - h;
          rt.grounded = true;
          if (rt.landTile !== T_MOSS) rt.landTile = t;
        }
      } else if (t === T_PLAT) {
        if (prevBottom <= tileTop + 3 * SUB && ny + h >= tileTop) {
          ny = tileTop - h;
          rt.grounded = true;
          if (rt.landTile === 0) rt.landTile = t;
        }
      }
    }
    for (let k = 0; k < rt.n; k++) {
      if (!rt.on[k]) continue;
      const top = rt.py[k];
      if (x + w <= rt.px[k] + SUB || x >= rt.px[k] + rt.pw[k] - SUB) continue;
      // Platforms that moved up this tick: allow a larger catch window
      const tol = (rt.pvy[k] < 0 ? -rt.pvy[k] : 0) + 5 * SUB;
      if (prevBottom <= top + tol && ny + h >= top) {
        if (!rt.grounded || top - h < ny) {
          ny = top - h;
        }
        rt.grounded = true;
        rt.landRef = k + 1;
        rt.landTile = T_PLAT;
      }
    }
  } else {
    const ty = ny >> TILE_SHIFT;
    for (let tx = x0; tx <= x1; tx++) {
      if (solidFor(tileAt(level, tx, ty), who)) {
        ny = (ty + 1) << TILE_SHIFT;
        rt.ceiling = true;
        break;
      }
    }
    for (let k = 0; k < rt.n; k++) {
      if (!rt.full[k] || !rt.on[k]) continue;
      if (overlap(x, ny, w, h, rt.px[k], rt.py[k], rt.pw[k], rt.ph[k])) {
        ny = rt.py[k] + rt.ph[k];
        rt.ceiling = true;
      }
    }
  }
  return ny;
}

export function inWaterAt(level: LevelDef, x: number, y: number, w: number, h: number): boolean {
  const cx = (x + (w >> 1)) >> TILE_SHIFT;
  const cy = (y + (h >> 1)) >> TILE_SHIFT;
  return tileAt(level, cx, cy) === T_WATER;
}

export function touchesThorns(level: LevelDef, x: number, y: number, w: number, h: number): boolean {
  const x0 = (x + 3 * SUB) >> TILE_SHIFT;
  const x1 = (x + w - 3 * SUB) >> TILE_SHIFT;
  const y0 = (y + 4 * SUB) >> TILE_SHIFT;
  const y1 = (y + h - 1) >> TILE_SHIFT;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (tileAt(level, tx, ty) === T_THORN) {
        // thorn hitbox is the lower 10px of the tile
        if (y + h > (ty << TILE_SHIFT) + 6 * SUB) return true;
      }
    }
  }
  return false;
}

export function inWind(level: LevelDef, w: WorldState, x: number, y: number, bw: number, bh: number): boolean {
  for (let i = 0; i < level.winds.length; i++) {
    const z = level.winds[i];
    if (!needMet(w, z.need)) continue;
    if (overlap(x, y, bw, bh, z.x, z.y, z.w, z.h)) return true;
  }
  return false;
}

export function needMet(w: WorldState, need: number[]): boolean {
  for (let i = 0; i < need.length; i++) {
    if (w.signals[need[i]] === 0) return false;
  }
  return true;
}
