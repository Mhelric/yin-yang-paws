import {
  AIM_ANGLES,
  AIM_DEFAULT,
  AIM_HOLD_THRESHOLD,
  AIM_REPEAT_TICKS,
  ANIM_AIM,
  ANIM_BOOP,
  ANIM_BUBBLE,
  ANIM_CARRIED,
  ANIM_FALL,
  ANIM_HUG,
  ANIM_IDLE,
  ANIM_JUMP,
  ANIM_RUN,
  ANIM_SLEEP,
  ANIM_SPLAT,
  ANIM_SWIM,
  ANIM_VICTORY,
  BOOP_MAX_HOLD,
  BOOP_PUSH,
  BOOP_RANGE_SUB,
  BTN_ACTION,
  BTN_DOWN,
  BTN_JUMP,
  BTN_LEFT,
  BTN_PURR,
  BTN_RIGHT,
  BTN_UP,
  BUBBLE_MIN_TICKS,
  BUBBLE_SPEED,
  CAT_ACCEL_AIR,
  CAT_ACCEL_GROUND,
  CAT_CARRY_SPEED,
  CAT_DECEL_AIR,
  CAT_DECEL_GROUND,
  CAT_H,
  CAT_MAX_SPEED,
  CAT_SWIM_SPEED,
  CAT_THROW_VX,
  CAT_THROW_VY,
  CAT_W,
  CMD_BUBBLE,
  CMD_RESTART_ALL,
  CMD_RESTART_LANTERN,
  COYOTE_FRAMES,
  EGG_CRACKED,
  EGG_CRACK_FALL_PX,
  EGG_GRAVITY,
  EGG_H,
  EGG_HATCHED,
  EGG_HOP_EVERY,
  EGG_INTACT,
  EGG_LONELY_TICKS,
  EGG_MAX_FALL,
  EGG_SHATTERED,
  EGG_THROW_VX,
  EGG_THROW_VY,
  EGG_W,
  EGG_WATER_TICKS,
  EV2_CROW_BONK,
  EV2_CROW_CAW,
  EV2_CROW_DEFEAT,
  EV2_CROW_DIVE,
  EV2_CROW_SNATCH,
  EV2_CROW_STUN,
  EV2_DROP,
  EV2_EGG_DIZZY,
  EV2_HATCH_START,
  EV2_LADDER,
  EV2_PULLEY,
  EV2_SINK,
  EV2_TOSS_CAT,
  EV_BELL,
  EV_BOOP,
  EV_BUBBLE,
  EV_CATCH,
  EV_CHECKPOINT,
  EV_CRACK,
  EV_CRUMBLE,
  EV_DOOR,
  EV_EGG_HOP,
  EV_FISH,
  EV_GRAB,
  EV_HUG,
  EV_JUMP0,
  EV_JUMP1,
  EV_LAND0,
  EV_LAND1,
  EV_LANTERN,
  EV_MEND,
  EV_PHOTO,
  EV_PLATE_ON,
  EV_POP,
  EV_RESET,
  EV_SEESAW,
  EV_SHATTER,
  EV_SPLASH,
  EV_SPLAT0,
  EV_SPLAT1,
  EV_STEP0,
  EV_STEP1,
  EV_SWAP,
  EV_THROW,
  EV_VICTORY,
  GRAVITY,
  GRAVITY_APEX,
  GRAVITY_WATER,
  HOLDER_BUBBLE,
  HOLDER_CROW,
  HOLDER_NONE,
  HUG_MEND_TICKS,
  HUG_RANGE_SUB,
  JUMP_BUFFER_FRAMES,
  JUMP_VEL,
  JUMP_VEL_CARRY,
  JUMP_VEL_SWIM,
  MAX_FALL_SPEED,
  MAX_WATER_SINK,
  SHATTER_RESPAWN_TICKS,
  SPLAT_FALL_PX,
  SPLAT_TICKS,
  SUB,
  THROW_COOLDOWN,
  THROW_NO_AUTOCATCH_TICKS,
  TILE_SHIFT,
  T_MOSS,
  WIND_ACCEL_Y,
  WIND_MAX_RISE_CAT,
  WIND_MAX_RISE_EGG,
} from "./constants";
import {
  type Runtime,
  boxOverlap,
  depenetrate,
  getRuntime,
  inWaterAt,
  inWind,
  moveH,
  moveV,
  needMet,
  overlapsSolid,
  refreshPlatforms,
  solidFor,
  tileAt,
  touchesThorns,
} from "./collide";
import type { CatState, LevelDef, WorldState } from "./types";
import { copyWorldState, createWorldState } from "./world";

const posScratch = { x: 0, y: 0 };

function abs(v: number): number {
  return v < 0 ? -v : v;
}

function approach(v: number, target: number, step: number): number {
  if (v < target) return v + step > target ? target : v + step;
  if (v > target) return v - step < target ? target : v - step;
  return v;
}

function catCenterX(c: CatState): number {
  return c.x + (CAT_W >> 1);
}

function catCenterY(c: CatState): number {
  return c.y + (CAT_H >> 1);
}

// ============================================================================
// Reset helpers
// ============================================================================

export function resetToCheckpoint(w: WorldState, level: LevelDef): void {
  const cp = level.checkpoints[w.checkpoint] ?? level.checkpoints[0];
  const spawn = [
    [cp.spawn0X, cp.spawn0Y],
    [cp.spawn1X, cp.spawn1Y],
  ];
  for (let i = 0; i < 2; i++) {
    const c = w.cats[i];
    c.x = spawn[i][0];
    c.y = spawn[i][1];
    c.vx = 0;
    c.vy = 0;
    c.facing = i === 0 ? 1 : -1;
    c.grounded = 0;
    c.inWater = 0;
    c.onCat = 0;
    c.carriedBy = HOLDER_NONE;
    c.carrying = HOLDER_NONE;
    c.actionHold = 0;
    c.purrHold = 0;
    c.hugging = 0;
    c.throwCooldown = 0;
    c.splat = 0;
    c.bubble = 0;
    c.bubbleTicks = 0;
    c.airTopY = c.y;
    c.groundRef = 0;
    c.idleTicks = 0;
  }
  const e = w.egg;
  e.x = cp.eggX;
  e.y = cp.eggY;
  e.vx = 0;
  e.vy = 0;
  e.state = EGG_INTACT;
  e.holder = HOLDER_NONE;
  e.lastThrower = HOLDER_NONE;
  e.airborne = 0;
  e.noCatch = 0;
  e.grounded = 0;
  e.inWaterTicks = 0;
  e.shatterTimer = 0;
  e.aloneTicks = 0;
  e.hopTimer = 0;
  e.throwChain = 0;
  e.dizzy = 0;
  e.groundRef = 0;
  e.topY = e.y;
  w.hugMend = 0;
  // Reset transient props so nothing stays stuck
  for (let i = 0; i < w.movers.length; i++) {
    const m = level.movers[i];
    const s = w.movers[i];
    if (m.mode === 1) continue;
    s.x = m.x;
    s.y = m.y;
    s.vx = 0;
    s.vy = 0;
    s.dir = 1;
    s.pause = 0;
  }
  for (const s of w.pulleys) {
    s.t = 0;
    s.vt = 0;
  }
  for (const s of w.sinks) {
    s.d = 0;
    s.vd = 0;
  }
  for (const s of w.crumbles) {
    s.phase = 0;
    s.timer = 0;
  }
  const crow = w.crow;
  if (level.crow && crow.mode !== 7 && crow.mode !== 0) {
    crow.mode = 1;
    crow.timer = 120;
    crow.x = level.crow.perchX;
    crow.y = level.crow.perchY;
    crow.vx = 0;
    crow.vy = 0;
  }
  w.events |= EV_RESET;
}

function restartAll(w: WorldState, level: LevelDef): void {
  const fresh = createWorldState(level);
  const tick = w.tick;
  copyWorldState(fresh, w);
  w.tick = tick;
  w.events = EV_RESET;
  w.events2 = 0;
}

// ============================================================================
// Egg damage
// ============================================================================

function shatterEgg(w: WorldState): void {
  const e = w.egg;
  if (e.state === EGG_SHATTERED || e.state === EGG_HATCHED) return;
  e.state = EGG_SHATTERED;
  if (e.holder === 0 || e.holder === 1) {
    // leave holder so the shards appear where the cat was
  }
  e.holder = HOLDER_NONE;
  e.shatterTimer = SHATTER_RESPAWN_TICKS;
  e.vx = 0;
  e.vy = 0;
  w.events |= EV_SHATTER;
}

/** Returns true if the egg shattered. */
function damageEgg(w: WorldState): boolean {
  const e = w.egg;
  if (e.state === EGG_INTACT) {
    e.state = EGG_CRACKED;
    w.cracks++;
    w.events |= EV_CRACK;
    return false;
  }
  if (e.state === EGG_CRACKED) {
    shatterEgg(w);
    return true;
  }
  return false;
}

function nearestFreeCat(w: WorldState, x: number, y: number): number {
  let best = -1;
  let bestD = 0x7fffffff;
  for (let i = 0; i < 2; i++) {
    const c = w.cats[i];
    if (c.bubble) continue;
    const d = abs(catCenterX(c) - x) + abs(catCenterY(c) - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function bubbleEgg(w: WorldState): void {
  const e = w.egg;
  const target = nearestFreeCat(w, e.x, e.y);
  if (target < 0) return;
  e.holder = HOLDER_BUBBLE;
  e.bubbleTo = target;
  e.vx = 0;
  e.vy = 0;
  e.airborne = 0;
  e.inWaterTicks = 0;
  e.grounded = 0;
  w.events |= EV_BUBBLE;
}

// ============================================================================
// Cat helpers
// ============================================================================

function releaseCarried(w: WorldState, c: CatState): void {
  if (c.carrying !== HOLDER_NONE) {
    const p = w.cats[c.carrying];
    p.carriedBy = HOLDER_NONE;
    p.vy = -20;
    c.carrying = HOLDER_NONE;
  }
  if (c.carriedBy !== HOLDER_NONE) {
    w.cats[c.carriedBy].carrying = HOLDER_NONE;
    c.carriedBy = HOLDER_NONE;
  }
}

function bubbleCat(w: WorldState, slot: number, hurtEgg: boolean): void {
  const c = w.cats[slot];
  if (c.bubble) return;
  releaseCarried(w, c);
  c.bubble = 1;
  c.bubbleTicks = 0;
  c.vx = 0;
  c.vy = 0;
  c.splat = 0;
  c.hugging = 0;
  c.actionHold = 0;
  c.groundRef = 0;
  c.grounded = 0;
  c.onCat = 0;
  w.bubbles++;
  w.events |= EV_BUBBLE;
  if (w.egg.holder === slot && hurtEgg) {
    damageEgg(w);
  }
}

function placeEggOnCat(w: WorldState, c: CatState): void {
  w.egg.x = c.x + ((CAT_W - EGG_W) >> 1);
  w.egg.y = c.y - EGG_H + 3 * SUB;
}

function catCanHold(c: CatState): boolean {
  return c.carrying === HOLDER_NONE && c.bubble === 0;
}

// ============================================================================
// Signals & props
// ============================================================================

function weightOnRef(w: WorldState, ref: number): number {
  let weight = 0;
  for (let i = 0; i < 2; i++) {
    const c = w.cats[i];
    if (c.bubble || c.carriedBy !== HOLDER_NONE) continue;
    if (c.groundRef === ref) {
      weight += 1;
      if (w.egg.holder === i) weight += 1;
      if (c.carrying !== HOLDER_NONE) weight += 1;
      // partner standing on my head adds weight
      const o = w.cats[1 - i];
      if (o.onCat && !o.bubble) weight += 1;
    }
  }
  if (w.egg.holder === HOLDER_NONE && w.egg.groundRef === ref) weight += 1;
  return weight;
}

function updateSignals(w: WorldState, level: LevelDef): void {
  w.signals.set(w.latched);
  const e = w.egg;

  for (let i = 0; i < level.plates.length; i++) {
    const p = level.plates[i];
    let weight = 0;
    for (let c = 0; c < 2; c++) {
      const cat = w.cats[c];
      if (cat.bubble || cat.carriedBy !== HOLDER_NONE) continue;
      const bottom = cat.y + CAT_H;
      if (cat.x + CAT_W > p.x && cat.x < p.x + p.w && bottom >= p.y - 3 * SUB && bottom <= p.y + 3 * SUB) {
        weight += 1;
        if (e.holder === c) weight += 1;
        if (cat.carrying !== HOLDER_NONE) weight += 1;
        const o = w.cats[1 - c];
        if (o.onCat && !o.bubble) weight += 1;
      }
    }
    if (e.holder === HOLDER_NONE && e.state !== EGG_SHATTERED) {
      const bottom = e.y + EGG_H;
      if (e.x + EGG_W > p.x && e.x < p.x + p.w && bottom >= p.y - 3 * SUB && bottom <= p.y + 3 * SUB) {
        weight += 1;
      }
    }
    const pressed = weight >= p.weight ? 1 : 0;
    if (pressed && !w.plates[i]) w.events |= EV_PLATE_ON;
    w.plates[i] = pressed;
    if (pressed) {
      w.signals[p.ch] = 1;
      if (p.latch) w.latched[p.ch] = 1;
    }
  }

  for (let i = 0; i < level.triggers.length; i++) {
    const t = level.triggers[i];
    let on = false;
    if (t.who === 2) {
      on = e.state !== EGG_SHATTERED && boxOverlap(e.x, e.y, EGG_W, EGG_H, t.x, t.y, t.w, t.h);
    } else {
      let count = 0;
      for (let c = 0; c < 2; c++) {
        const cat = w.cats[c];
        if (!cat.bubble && boxOverlap(cat.x, cat.y, CAT_W, CAT_H, t.x, t.y, t.w, t.h)) count++;
      }
      on = t.who === 0 ? count > 0 : count === 2;
    }
    if (on) {
      if (t.latch && !w.latched[t.ch]) {
        w.latched[t.ch] = 1;
      }
      w.signals[t.ch] = 1;
    }
  }
}

function doorWouldCrush(w: WorldState, x: number, y: number, dw: number, dh: number): boolean {
  for (let i = 0; i < 2; i++) {
    const c = w.cats[i];
    if (c.bubble || c.carriedBy !== HOLDER_NONE) continue;
    if (boxOverlap(c.x, c.y, CAT_W, CAT_H, x, y, dw, dh)) return true;
  }
  const e = w.egg;
  if (e.holder === HOLDER_NONE && boxOverlap(e.x, e.y, EGG_W, EGG_H, x, y, dw, dh)) return true;
  return false;
}

function updateProps(w: WorldState, level: LevelDef, rt: Runtime): void {
  // Doors
  for (let i = 0; i < level.doors.length; i++) {
    const d = level.doors[i];
    const s = w.doors[i];
    const open = needMet(w, d.need) ? 1 : 0;
    if (open && !s.open) w.events |= EV_DOOR;
    s.open = open;
    const tx = open ? d.dx : 0;
    const ty = open ? d.dy : 0;
    let nx = approach(s.ox, tx, d.speed);
    let ny = approach(s.oy, ty, d.speed);
    if (!open && (nx !== s.ox || ny !== s.oy) && doorWouldCrush(w, d.x + nx, d.y + ny, d.w, d.h)) {
      // never close onto a cat or the egg: wait until they move away
      nx = s.ox;
      ny = s.oy;
    }
    s.vx = nx - s.ox;
    s.vy = ny - s.oy;
    s.ox = nx;
    s.oy = ny;
  }
  // Bridges / ladders
  for (let i = 0; i < level.bridges.length; i++) {
    const b = level.bridges[i];
    const s = w.bridges[i];
    const on = needMet(w, b.need);
    if (on && s.ext === 0) w.events2 |= EV2_LADDER;
    s.ext = approach(s.ext, on ? b.rows * 16 : 0, on ? 2 : 4);
  }
  // Movers
  for (let i = 0; i < level.movers.length; i++) {
    const m = level.movers[i];
    const s = w.movers[i];
    const px = s.x;
    const py = s.y;
    const powered = needMet(w, m.need);
    if (m.mode === 1) {
      if (powered) {
        if (s.pause > 0) {
          s.pause--;
        } else {
          const tx = s.dir > 0 ? m.x2 : m.x;
          const ty = s.dir > 0 ? m.y2 : m.y;
          s.x = approach(s.x, tx, m.speed);
          s.y = approach(s.y, ty, m.speed);
          if (s.x === tx && s.y === ty) {
            s.dir = -s.dir;
            s.pause = m.pause;
          }
        }
      }
    } else {
      const tx = powered ? m.x2 : m.x;
      const ty = powered ? m.y2 : m.y;
      s.x = approach(s.x, tx, m.speed);
      s.y = approach(s.y, ty, m.speed);
    }
    s.vx = s.x - px;
    s.vy = s.y - py;
  }
  // Seesaw riders deltas reset
  for (const s of w.seesaws) {
    s.vyL = 0;
    s.vyR = 0;
    if (s.cool > 0) s.cool--;
  }
  // Weights for pulleys / sinks / crumbles use last tick's groundRefs
  refreshPlatforms(level, w, rt);
  for (let i = 0; i < level.pulleys.length; i++) {
    const p = level.pulleys[i];
    const s = w.pulleys[i];
    const kl = rt.pulleyBase + i * 2;
    const wl = weightOnRef(w, kl + 1);
    const wr = weightOnRef(w, kl + 2);
    const target = wl > wr ? p.range : wr > wl ? -p.range : s.t;
    const nt = approach(s.t, target, p.speed);
    const vt = nt - s.t;
    if (vt !== 0 && s.vt === 0) w.events2 |= EV2_PULLEY;
    s.vt = vt;
    s.t = nt;
  }
  for (let i = 0; i < level.sinks.length; i++) {
    const p = level.sinks[i];
    const s = w.sinks[i];
    const weight = weightOnRef(w, rt.sinkBase + i + 1);
    const nd = weight >= 2 ? approach(s.d, p.depth, 4) : approach(s.d, 0, 6);
    if (nd > s.d && s.vd <= 0) w.events2 |= EV2_SINK;
    s.vd = nd - s.d;
    s.d = nd;
  }
  for (let i = 0; i < level.crumbles.length; i++) {
    const p = level.crumbles[i];
    const s = w.crumbles[i];
    const weight = weightOnRef(w, rt.crumbleBase + i + 1);
    if (s.phase === 0) {
      if (weight > 0) {
        s.phase = 1;
        s.timer = weight >= 2 ? 30 : 48;
        w.events |= EV_CRUMBLE;
      }
    } else if (s.phase === 1) {
      if (weight >= 2 && s.timer > 30) s.timer = 30;
      s.timer--;
      if (s.timer <= 0) {
        s.phase = 2;
        s.timer = 200;
      }
    } else {
      s.timer--;
      if (s.timer <= 0) {
        let blocked = false;
        for (let c = 0; c < 2; c++) {
          const cat = w.cats[c];
          if (boxOverlap(cat.x, cat.y, CAT_W, CAT_H, p.x, p.y - 2 * SUB, p.w, 8 * SUB)) blocked = true;
        }
        if (!blocked) {
          s.phase = 0;
          s.timer = 0;
        } else {
          s.timer = 10;
        }
      }
    }
  }
  for (const s of w.totems) if (s.cool > 0) s.cool--;
  for (const s of w.bells) if (s.ring > 0) s.ring--;
  refreshPlatforms(level, w, rt);
}

function applyRide(level: LevelDef, rt: Runtime, w: WorldState): void {
  for (let i = 0; i < 2; i++) {
    const c = w.cats[i];
    if (c.groundRef === 0 || c.bubble || c.carriedBy !== HOLDER_NONE) continue;
    const k = c.groundRef - 1;
    const dx = rt.pvx[k];
    const dy = rt.pvy[k];
    if (dx !== 0) c.x = moveH(level, rt, c.x, c.y, CAT_W, CAT_H, dx, i as 0 | 1);
    if (dy !== 0) c.y += dy;
  }
  const e = w.egg;
  if (e.holder === HOLDER_NONE && e.groundRef !== 0) {
    const k = e.groundRef - 1;
    if (rt.pvx[k] !== 0) e.x = moveH(level, rt, e.x, e.y, EGG_W, EGG_H, rt.pvx[k], 2);
    e.y += rt.pvy[k];
  }
}

// ============================================================================
// Throwing
// ============================================================================

function throwHeld(w: WorldState, level: LevelDef, rt: Runtime, slot: number, angle: number, planted: boolean, gentle: boolean): void {
  const c = w.cats[slot];
  const e = w.egg;
  const dir = c.facing;
  if (e.holder === slot) {
    e.holder = HOLDER_NONE;
    if (gentle) {
      // set it down softly in front of the cat
      posScratch.x = c.x + ((CAT_W - EGG_W) >> 1) + dir * 8 * SUB;
      posScratch.y = c.y + CAT_H - EGG_H;
      if (overlapsSolid(level, rt, posScratch.x, posScratch.y, EGG_W, EGG_H, 2)) {
        posScratch.x = c.x + ((CAT_W - EGG_W) >> 1);
      }
      e.x = posScratch.x;
      e.y = posScratch.y;
      e.vx = 0;
      e.vy = 0;
      e.airborne = 0;
      e.noCatch = 20;
      e.throwChain = 0;
      w.events2 |= EV2_DROP;
    } else {
      placeEggOnCat(w, c);
      posScratch.x = e.x;
      posScratch.y = e.y;
      depenetrate(level, rt, posScratch, EGG_W, EGG_H, 2);
      e.x = posScratch.x;
      e.y = posScratch.y;
      e.vx = dir * EGG_THROW_VX[angle] + (planted ? 0 : c.vx >> 2);
      e.vy = EGG_THROW_VY[angle];
      e.airborne = 1;
      e.noCatch = THROW_NO_AUTOCATCH_TICKS;
      e.throwChain++;
      w.throws++;
      w.events |= EV_THROW;
    }
    e.lastThrower = slot;
    e.grounded = 0;
    e.groundRef = 0;
    c.throwCooldown = THROW_COOLDOWN;
  } else if (c.carrying !== HOLDER_NONE) {
    const p = w.cats[c.carrying];
    c.carrying = HOLDER_NONE;
    p.carriedBy = HOLDER_NONE;
    p.x = c.x;
    p.y = c.y - CAT_H + 2 * SUB;
    posScratch.x = p.x;
    posScratch.y = p.y;
    depenetrate(level, rt, posScratch, CAT_W, CAT_H, p === w.cats[0] ? 0 : 1);
    p.x = posScratch.x;
    p.y = posScratch.y;
    if (gentle) {
      p.vx = dir * 10;
      p.vy = -24;
    } else {
      p.vx = dir * CAT_THROW_VX[angle] + (planted ? 0 : c.vx >> 2);
      p.vy = CAT_THROW_VY[angle];
      w.events2 |= EV2_TOSS_CAT;
    }
    p.airTopY = p.y;
    p.facing = dir;
    p.coyote = 0;
    c.throwCooldown = THROW_COOLDOWN;
    w.events |= EV_THROW;
  }
}

/** Grab / aim / throw state machine for a cat that is holding something. */
function handleHeldAction(w: WorldState, level: LevelDef, rt: Runtime, slot: number, btns: number, prev: number): boolean {
  const c = w.cats[slot];
  const just = (btns & BTN_ACTION) !== 0 && (prev & BTN_ACTION) === 0;
  const held = (btns & BTN_ACTION) !== 0;
  if (just) {
    c.actionHold = 1;
    c.aimAngle = AIM_DEFAULT;
    c.aimRepeat = 0;
    return false;
  }
  if (held && c.actionHold > 0) {
    c.actionHold++;
    if (c.actionHold >= AIM_HOLD_THRESHOLD) {
      // Aim mode: up/down tweak the arc, left/right flip direction
      const up = (btns & BTN_UP) !== 0;
      const down = (btns & BTN_DOWN) !== 0;
      const upJust = up && (prev & BTN_UP) === 0;
      const downJust = down && (prev & BTN_DOWN) === 0;
      if (c.aimRepeat > 0) c.aimRepeat--;
      if (upJust || (up && c.aimRepeat === 0)) {
        if (c.aimAngle < AIM_ANGLES - 1) c.aimAngle++;
        c.aimRepeat = AIM_REPEAT_TICKS;
      } else if (downJust || (down && c.aimRepeat === 0)) {
        if (c.aimAngle > 0) c.aimAngle--;
        c.aimRepeat = AIM_REPEAT_TICKS;
      }
      if (!up && !down) c.aimRepeat = 0;
      if ((btns & BTN_LEFT) !== 0) c.facing = -1;
      else if ((btns & BTN_RIGHT) !== 0) c.facing = 1;
      return true; // planted
    }
    return false;
  }
  if (!held && c.actionHold > 0) {
    const aiming = c.actionHold >= AIM_HOLD_THRESHOLD;
    let angle = c.aimAngle;
    let gentle = false;
    if (!aiming) {
      angle = (btns & BTN_UP) !== 0 ? 4 : AIM_DEFAULT;
      gentle = (btns & BTN_DOWN) !== 0;
      if ((btns & BTN_LEFT) !== 0) c.facing = -1;
      else if ((btns & BTN_RIGHT) !== 0) c.facing = 1;
    }
    throwHeld(w, level, rt, slot, angle, aiming, gentle);
    c.actionHold = 0;
    return false;
  }
  return false;
}

function tryGrab(w: WorldState, level: LevelDef, slot: number): void {
  const c = w.cats[slot];
  const o = w.cats[1 - slot];
  const e = w.egg;
  // 1. Egg (catch or pick up)
  if (e.holder === HOLDER_NONE && e.state !== EGG_SHATTERED && e.state !== EGG_HATCHED) {
    const dx = abs(catCenterX(c) - (e.x + (EGG_W >> 1)));
    const dy = abs(catCenterY(c) - (e.y + (EGG_H >> 1)));
    if (dx <= 20 * SUB && dy <= 22 * SUB) {
      takeEgg(w, slot);
      return;
    }
  }
  // 2. Partner (lift overhead)
  if (
    e.holder !== slot &&
    o.carriedBy === HOLDER_NONE &&
    o.carrying === HOLDER_NONE &&
    o.bubble === 0 &&
    c.onCat === 0 &&
    o.onCat === 0
  ) {
    const dx = abs(c.x - o.x);
    const dy = abs(c.y - o.y);
    if (dx <= 16 * SUB && dy <= 14 * SUB) {
      c.carrying = o === w.cats[0] ? 0 : 1;
      o.carriedBy = slot;
      o.actionHold = 0;
      o.hugging = 0;
      o.splat = 0;
      w.events |= EV_GRAB;
      return;
    }
  }
  // 3. Swap totem
  for (let i = 0; i < level.totems.length; i++) {
    const t = level.totems[i];
    const s = w.totems[i];
    if (s.cool > 0) continue;
    if (abs(catCenterX(c) - t.x) <= 14 * SUB && abs(c.y + CAT_H - t.y) <= 20 * SUB) {
      if (o.bubble || o.carriedBy !== HOLDER_NONE || o.carrying !== HOLDER_NONE) return;
      if (c.carrying !== HOLDER_NONE) return;
      const tx = c.x;
      const ty = c.y;
      c.x = o.x;
      c.y = o.y;
      o.x = tx;
      o.y = ty;
      const tvx = c.vx;
      c.vx = o.vx;
      o.vx = tvx;
      c.vy = 0;
      o.vy = 0;
      c.airTopY = c.y;
      o.airTopY = o.y;
      c.groundRef = 0;
      o.groundRef = 0;
      s.cool = 50;
      w.events |= EV_SWAP;
      return;
    }
  }
}

function takeEgg(w: WorldState, slot: number): void {
  const e = w.egg;
  if (e.airborne && e.lastThrower !== HOLDER_NONE && e.lastThrower !== slot) {
    w.catches++;
    w.events |= EV_CATCH;
    if (e.throwChain >= 3) {
      e.dizzy = 150;
      w.events2 |= EV2_EGG_DIZZY;
    }
  } else {
    w.events |= EV_GRAB;
  }
  e.holder = slot;
  e.airborne = 0;
  e.inWaterTicks = 0;
  e.aloneTicks = 0;
  e.groundRef = 0;
}

// ============================================================================
// Cat step
// ============================================================================

function stepCat(w: WorldState, level: LevelDef, rt: Runtime, slot: 0 | 1, input: number): void {
  const c = w.cats[slot];
  const o = w.cats[1 - slot];
  const btns = input & 0xff;
  const prev = c.prevButtons;
  const justJump = (btns & BTN_JUMP) !== 0 && (prev & BTN_JUMP) === 0;
  const justAction = (btns & BTN_ACTION) !== 0 && (prev & BTN_ACTION) === 0;
  const e = w.egg;

  if (c.throwCooldown > 0) c.throwCooldown--;
  c.animTick++;

  // ---------------- Bubble ----------------
  if (c.bubble) {
    c.bubbleTicks++;
    c.anim = ANIM_BUBBLE;
    if (!o.bubble) {
      const tx = catCenterX(o) - (CAT_W >> 1);
      const ty = o.y - 22 * SUB;
      const dx = tx - c.x;
      const dy = ty - c.y;
      const adx = abs(dx);
      const ady = abs(dy);
      const m = adx > ady ? adx : ady;
      if (m > BUBBLE_SPEED) {
        c.vx = ((dx * BUBBLE_SPEED) / m) | 0;
        c.vy = ((dy * BUBBLE_SPEED) / m) | 0;
      } else {
        c.vx = dx;
        c.vy = dy;
      }
      c.x += c.vx;
      c.y += c.vy;
      if (c.bubbleTicks >= BUBBLE_MIN_TICKS && adx <= 10 * SUB && ady <= 14 * SUB) {
        // pop next to partner
        c.bubble = 0;
        c.x = o.x;
        c.y = o.y - 6 * SUB;
        posScratch.x = c.x;
        posScratch.y = c.y;
        depenetrate(level, rt, posScratch, CAT_W, CAT_H, slot);
        c.x = posScratch.x;
        c.y = posScratch.y;
        c.vx = 0;
        c.vy = -26;
        c.airTopY = c.y;
        c.groundRef = 0;
        w.events |= EV_POP;
      }
    }
    if (e.holder === slot) placeEggOnCat(w, c);
    c.prevButtons = btns;
    return;
  }

  // ---------------- Carried overhead ----------------
  if (c.carriedBy !== HOLDER_NONE) {
    const carrier = w.cats[c.carriedBy];
    c.x = carrier.x;
    c.y = carrier.y - CAT_H + 2 * SUB;
    c.vx = carrier.vx;
    c.vy = carrier.vy;
    c.grounded = 0;
    c.onCat = 0;
    c.hugging = 0;
    c.groundRef = 0;
    c.airTopY = c.y;
    if ((btns & BTN_LEFT) !== 0) c.facing = -1;
    if ((btns & BTN_RIGHT) !== 0) c.facing = 1;
    // A carried cat holding the egg can still throw it (totem-pole throws!)
    if (e.holder === slot) handleHeldAction(w, level, rt, slot, btns, prev);
    if (justJump) {
      carrier.carrying = HOLDER_NONE;
      carrier.actionHold = 0;
      c.carriedBy = HOLDER_NONE;
      c.vy = JUMP_VEL;
      c.selfJump = 1;
      c.y -= 2 * SUB;
      w.events |= slot === 0 ? EV_JUMP0 : EV_JUMP1;
    } else {
      c.anim = ANIM_CARRIED;
      if (e.holder === slot) placeEggOnCat(w, c);
      c.prevButtons = btns;
      return;
    }
  }

  // ---------------- Water ----------------
  const wasInWater = c.inWater;
  c.inWater = inWaterAt(level, c.x, c.y, CAT_W, CAT_H) ? 1 : 0;
  if (c.inWater && !wasInWater) {
    w.events |= EV_SPLASH;
    if (e.holder === slot) {
      e.holder = HOLDER_NONE;
      e.vy = -30;
      e.vx = c.facing * 6;
      e.noCatch = 16;
      e.airborne = 0;
    }
    if (c.carrying !== HOLDER_NONE) releaseCarried(w, c);
  }

  // ---------------- Splat ----------------
  const splatted = c.splat > 0;
  if (splatted) c.splat--;

  // ---------------- Grab / aim / throw ----------------
  let planted = false;
  const holding = e.holder === slot || c.carrying !== HOLDER_NONE;
  if (!splatted) {
    if (holding) {
      planted = handleHeldAction(w, level, rt, slot, btns, prev);
    } else {
      c.actionHold = 0;
      if (justAction && !c.inWater && c.throwCooldown === 0) tryGrab(w, level, slot);
    }
  }

  // ---------------- Horizontal ----------------
  let moveDir = ((btns & BTN_RIGHT) !== 0 ? 1 : 0) - ((btns & BTN_LEFT) !== 0 ? 1 : 0);
  if (splatted || planted || c.hugging) moveDir = 0;
  if (moveDir !== 0) c.facing = moveDir;
  const carryingNow = e.holder === slot || c.carrying !== HOLDER_NONE;
  const maxSpd = c.inWater ? CAT_SWIM_SPEED : carryingNow ? CAT_CARRY_SPEED : CAT_MAX_SPEED;
  const accel = c.grounded ? CAT_ACCEL_GROUND : CAT_ACCEL_AIR;
  const decel = c.grounded ? CAT_DECEL_GROUND : CAT_DECEL_AIR;
  if (moveDir !== 0) {
    c.vx = approach(c.vx, moveDir * maxSpd, accel);
  } else {
    c.vx = approach(c.vx, 0, decel);
  }

  // ---------------- Jump ----------------
  if (c.grounded) c.coyote = COYOTE_FRAMES;
  else if (c.coyote > 0) c.coyote--;
  if (justJump) c.jumpBuf = JUMP_BUFFER_FRAMES;
  else if (c.jumpBuf > 0) c.jumpBuf--;

  const canJump = !splatted && !planted && !c.hugging;
  if (c.inWater) {
    if (justJump && canJump) {
      c.vy = JUMP_VEL_SWIM;
      c.jumpBuf = 0;
      w.events |= slot === 0 ? EV_JUMP0 : EV_JUMP1;
    }
  } else if (canJump && c.jumpBuf > 0 && c.coyote > 0) {
    c.vy = carryingNow ? JUMP_VEL_CARRY : JUMP_VEL;
    c.selfJump = 1;
    c.grounded = 0;
    c.onCat = 0;
    c.coyote = 0;
    c.jumpBuf = 0;
    c.groundRef = 0;
    c.airTopY = c.y;
    w.events |= slot === 0 ? EV_JUMP0 : EV_JUMP1;
  }
  // Variable jump height (only for our own jumps, never for tosses/launches)
  if (c.vy >= 0) c.selfJump = 0;
  if (c.selfJump && (btns & BTN_JUMP) === 0 && c.vy < -24 && !c.inWater) {
    c.vy = c.vy >> 1;
    c.selfJump = 0;
  }

  // ---------------- Gravity / wind ----------------
  if (inWind(level, w, c.x, c.y, CAT_W, CAT_H)) {
    c.vy += WIND_ACCEL_Y;
    if (c.vy < WIND_MAX_RISE_CAT) c.vy = WIND_MAX_RISE_CAT;
    c.airTopY = c.y;
  } else if (c.inWater) {
    c.vy += GRAVITY_WATER;
    if (c.vy > MAX_WATER_SINK) c.vy = MAX_WATER_SINK;
    c.airTopY = c.y;
  } else {
    const apex = (btns & BTN_JUMP) !== 0 && c.vy > -14 && c.vy < 10;
    c.vy += apex ? GRAVITY_APEX : GRAVITY;
    if (c.vy > MAX_FALL_SPEED) c.vy = MAX_FALL_SPEED;
  }

  // ---------------- Move ----------------
  let rideDx = 0;
  if (c.onCat && o.carriedBy === HOLDER_NONE && !o.bubble) rideDx = o.vx;
  c.x = moveH(level, rt, c.x, c.y, CAT_W, CAT_H, c.vx + rideDx, slot);
  if (rt.hit) c.vx = 0;
  const prevY = c.y;
  const fallVy = c.vy;
  c.y = moveV(level, rt, c.x, c.y, CAT_W, CAT_H, c.vy, slot);
  const wasGrounded = c.grounded;
  c.grounded = rt.grounded ? 1 : 0;
  c.groundRef = rt.grounded ? rt.landRef : 0;
  let landTile = rt.landTile;
  if (rt.grounded || rt.ceiling) c.vy = 0;
  c.onCat = 0;

  // Stand on partner's head
  if (
    !c.grounded &&
    fallVy >= 0 &&
    o.carriedBy === HOLDER_NONE &&
    c.carrying === HOLDER_NONE &&
    !o.onCat &&
    !o.bubble
  ) {
    const horiz = c.x + CAT_W > o.x + 3 * SUB && c.x < o.x + CAT_W - 3 * SUB;
    const prevBottom = prevY + CAT_H;
    if (horiz && prevBottom <= o.y + 5 * SUB && c.y + CAT_H >= o.y) {
      c.y = o.y - CAT_H;
      c.vy = 0;
      c.grounded = 1;
      c.onCat = 1;
      c.groundRef = 0;
      landTile = T_MOSS; // landing on a fluffy partner never splats
    }
  }

  // Seesaw launch: landing hard on the raised end flips it
  if (c.grounded && !wasGrounded && c.groundRef > 0) {
    const k = c.groundRef - 1;
    if (k >= rt.seesawBase && k < rt.seesawBase + level.seesaws.length * 2 && fallVy >= 26) {
      const si = (k - rt.seesawBase) >> 1;
      const left = ((k - rt.seesawBase) & 1) === 0;
      const s = w.seesaws[si];
      const raised = left ? s.tilt > 0 : s.tilt < 0;
      if (raised && s.cool === 0) launchSeesaw(w, level, rt, si, left);
    }
  }

  // Landing feedback & pancake splat
  if (c.grounded && !wasGrounded && !c.inWater) {
    const fallPx = (c.y - c.airTopY) / SUB;
    if (fallPx > SPLAT_FALL_PX && landTile !== T_MOSS) {
      c.splat = SPLAT_TICKS;
      c.splats++;
      c.vx = 0;
      w.events |= slot === 0 ? EV_SPLAT0 : EV_SPLAT1;
      if (e.holder === slot) {
        e.holder = HOLDER_NONE;
        e.vy = -34;
        e.vx = c.facing * 8;
        e.noCatch = 18;
        e.airborne = 0;
        placeEggOnCat(w, c);
      }
      if (c.carrying !== HOLDER_NONE) releaseCarried(w, c);
    } else if (fallPx > 8) {
      w.events |= slot === 0 ? EV_LAND0 : EV_LAND1;
    }
  }
  if (c.grounded) c.airTopY = c.y;
  else if (c.y < c.airTopY) c.airTopY = c.y;

  // Footsteps
  if (c.grounded && c.vx !== 0 && !c.inWater) {
    c.stepTick++;
    if (c.stepTick >= 14) {
      c.stepTick = 0;
      w.events |= slot === 0 ? EV_STEP0 : EV_STEP1;
    }
  } else {
    c.stepTick = 10;
  }

  // Hazards
  const fellOut = c.y > (level.height << TILE_SHIFT) + 24 * SUB;
  if (fellOut || touchesThorns(level, c.x, c.y, CAT_W, CAT_H)) {
    bubbleCat(w, slot, true);
    if (fellOut && !c.bubble) {
      // nothing
    }
    if (o.bubble && c.bubble) {
      // both bubbled: soft reset to the lantern (egg is kept as-is)
      const eggState = e.state === EGG_SHATTERED ? EGG_INTACT : e.state;
      resetToCheckpoint(w, level);
      e.state = eggState;
      w.resets++;
    }
    c.prevButtons = btns;
    return;
  }

  // Bell strikes
  for (let i = 0; i < level.bells.length; i++) {
    const b = level.bells[i];
    const bs = w.bells[i];
    if (bs.ring > 0 || c.grounded) continue;
    if (boxOverlap(c.x, c.y, CAT_W, CAT_H, b.x - 7 * SUB, b.y - 8 * SUB, 14 * SUB, 16 * SUB)) {
      ringBell(w, level, i);
    }
  }

  // Animation
  if (c.hugging) {
    c.anim = ANIM_HUG;
  } else if (splatted) {
    c.anim = ANIM_SPLAT;
  } else if (planted) {
    c.anim = ANIM_AIM;
  } else if (c.inWater) {
    c.anim = ANIM_SWIM;
  } else if (!c.grounded) {
    c.anim = c.vy < 0 ? ANIM_JUMP : ANIM_FALL;
  } else if (c.vx !== 0) {
    c.anim = ANIM_RUN;
  } else if (c.anim === ANIM_BOOP && c.animTick < 14) {
    // keep boop pose
  } else {
    c.anim = c.idleTicks > 480 ? ANIM_SLEEP : ANIM_IDLE;
  }
  if (btns === 0 && c.grounded && c.vx === 0) c.idleTicks++;
  else c.idleTicks = 0;

  c.prevButtons = btns;
}

function launchSeesaw(w: WorldState, level: LevelDef, rt: Runtime, si: number, landedLeft: boolean): void {
  const s = w.seesaws[si];
  const otherRef = rt.seesawBase + si * 2 + (landedLeft ? 1 : 0) + 1;
  const lift = 14 * SUB;
  s.tilt = landedLeft ? -1 : 1;
  s.cool = 20;
  if (landedLeft) {
    s.vyL = lift;
    s.vyR = -lift;
  } else {
    s.vyL = -lift;
    s.vyR = lift;
  }
  const p = level.seesaws[si];
  const dirOut = landedLeft ? 1 : -1;
  for (let i = 0; i < 2; i++) {
    const c = w.cats[i];
    if (c.groundRef === otherRef && !c.bubble && c.carriedBy === HOLDER_NONE) {
      c.vy = c.carrying !== HOLDER_NONE || w.egg.holder === i ? -88 : -98;
      c.vx = dirOut * 6;
      c.grounded = 0;
      c.groundRef = 0;
      c.coyote = 0;
      c.y -= 2 * SUB;
      c.airTopY = c.y;
      c.splat = 0;
    }
  }
  const e = w.egg;
  if (e.holder === HOLDER_NONE && e.groundRef === otherRef) {
    e.vy = -82;
    e.vx = dirOut * 4;
    e.grounded = 0;
    e.groundRef = 0;
    e.airborne = 1;
    e.lastThrower = HOLDER_NONE;
    e.noCatch = 0;
    e.y -= 2 * SUB;
  }
  void p;
  w.events |= EV_SEESAW;
}

function ringBell(w: WorldState, level: LevelDef, i: number): void {
  const b = level.bells[i];
  const bs = w.bells[i];
  bs.ring = 50;
  w.events |= EV_BELL;
  w.evBell = i;
  const crowBell = level.crow !== null && level.crow.bells.indexOf(i) >= 0;
  if (crowBell) {
    const crow = w.crow;
    if (bs.rung === 0 && crow.mode !== 0 && crow.mode !== 7 && crow.mode !== 5) {
      bs.rung = 1;
      crow.hp--;
      if (crow.mode === 6) dropEggFromCrow(w);
      crow.mode = 5;
      crow.timer = 150;
      crow.vx = 0;
      crow.vy = 0;
      w.events2 |= EV2_CROW_STUN;
    }
  } else {
    bs.rung = 1;
    if (b.ch >= 0) w.latched[b.ch] = 1;
  }
}

// ============================================================================
// Egg step
// ============================================================================

function stepEgg(w: WorldState, level: LevelDef, rt: Runtime): void {
  const e = w.egg;
  e.wobble++;
  if (e.dizzy > 0) e.dizzy--;
  if (e.noCatch > 0) e.noCatch--;

  if (e.holder === 0 || e.holder === 1) {
    const carrier = w.cats[e.holder];
    placeEggOnCat(w, carrier);
    e.vx = carrier.vx;
    e.vy = carrier.vy;
    e.grounded = 0;
    e.groundRef = 0;
    e.inWaterTicks = 0;
    e.aloneTicks = 0;
    if (carrier.actionHold === 0 && e.throwChain > 0 && carrier.grounded) e.throwChain = 0;
    e.topY = e.y;
    return;
  }
  if (e.holder === HOLDER_CROW) {
    const crow = w.crow;
    e.x = crow.x - (EGG_W >> 1);
    e.y = crow.y + 6 * SUB;
    e.vx = crow.vx;
    e.vy = crow.vy;
    e.topY = e.y;
    return;
  }
  if (e.holder === HOLDER_BUBBLE) {
    e.topY = e.y;
    const t = w.cats[e.bubbleTo];
    if (t.bubble) {
      const alt = nearestFreeCat(w, e.x, e.y);
      if (alt >= 0) e.bubbleTo = alt;
    }
    const target = w.cats[e.bubbleTo];
    const tx = target.x + ((CAT_W - EGG_W) >> 1);
    const ty = target.y - EGG_H - 10 * SUB;
    const dx = tx - e.x;
    const dy = ty - e.y;
    const adx = abs(dx);
    const ady = abs(dy);
    const m = adx > ady ? adx : ady;
    if (m > BUBBLE_SPEED) {
      e.x += ((dx * BUBBLE_SPEED) / m) | 0;
      e.y += ((dy * BUBBLE_SPEED) / m) | 0;
    } else {
      e.x = tx;
      e.y = ty;
    }
    if (adx <= 8 * SUB && ady <= 8 * SUB && !target.bubble) {
      w.events |= EV_POP;
      if (catCanHold(target) && target.carriedBy === HOLDER_NONE) {
        e.holder = e.bubbleTo;
        e.airborne = 0;
      } else {
        e.holder = HOLDER_NONE;
        e.vx = 0;
        e.vy = 0;
        e.noCatch = 10;
      }
    }
    return;
  }

  // ----- Free egg -----
  // Passive catch assist (manual grab always works; this helps phones)
  if (e.airborne && e.noCatch === 0) {
    for (let i = 0; i < 2; i++) {
      const c = w.cats[i];
      if (c.carriedBy !== HOLDER_NONE && w.egg.holder !== HOLDER_NONE) continue;
      if (c.carrying !== HOLDER_NONE || c.inWater || c.bubble || c.splat) continue;
      if (c.throwCooldown > 0) continue;
      if (e.lastThrower === i && e.vy <= 8) continue;
      const dx = abs(catCenterX(c) - (e.x + (EGG_W >> 1)));
      const dy = abs(catCenterY(c) - (e.y + (EGG_H >> 1)));
      if (dx <= 15 * SUB && dy <= 16 * SUB) {
        takeEgg(w, i);
        placeEggOnCat(w, c);
        return;
      }
    }
  }

  const inWater = inWaterAt(level, e.x, e.y, EGG_W, EGG_H);
  if (inWater) {
    e.topY = e.y;
    if (e.inWaterTicks === 0) w.events |= EV_SPLASH;
    e.inWaterTicks++;
    e.airborne = 0;
    e.vx = (e.vx * 7) >> 3;
    // buoyancy: bob near the surface
    e.vy = e.vy > 4 ? 4 : e.vy - 2;
    if (e.vy < -8) e.vy = -8;
    if (e.inWaterTicks >= EGG_WATER_TICKS) {
      bubbleEgg(w);
      return;
    }
  } else {
    e.inWaterTicks = 0;
    if (inWind(level, w, e.x, e.y, EGG_W, EGG_H)) {
      e.vy += WIND_ACCEL_Y;
      if (e.vy < WIND_MAX_RISE_EGG) e.vy = WIND_MAX_RISE_EGG;
      e.vx = (e.vx * 15) >> 4;
    } else {
      e.vy += EGG_GRAVITY;
      if (e.vy > EGG_MAX_FALL) e.vy = EGG_MAX_FALL;
    }
  }
  if (e.grounded) e.vx = approach(e.vx, 0, 3);

  // Lonely egg hops toward the nearest cat (never off a ledge)
  let near = false;
  for (let i = 0; i < 2; i++) {
    const c = w.cats[i];
    if (abs(catCenterX(c) - e.x) < 80 * SUB && abs(catCenterY(c) - e.y) < 64 * SUB) near = true;
  }
  if (near || !e.grounded) {
    if (near) e.aloneTicks = 0;
    e.hopTimer = 0;
  } else {
    e.aloneTicks++;
    if (e.aloneTicks >= EGG_LONELY_TICKS) {
      e.hopTimer++;
      if (e.hopTimer >= EGG_HOP_EVERY) {
        e.hopTimer = 0;
        const target = nearestFreeCat(w, e.x, e.y);
        if (target >= 0) {
          const dir = catCenterX(w.cats[target]) > e.x ? 1 : -1;
          const aheadX = (e.x + (EGG_W >> 1) + dir * 14 * SUB) >> TILE_SHIFT;
          const footY = (e.y + EGG_H + 4 * SUB) >> TILE_SHIFT;
          const ground = solidFor(tileAt(level, aheadX, footY), 2) || solidFor(tileAt(level, aheadX, footY + 1), 2);
          if (ground) {
            e.vy = -24;
            e.vx = dir * 10;
            e.grounded = 0;
            e.groundRef = 0;
            w.events |= EV_EGG_HOP;
          }
        }
      }
    }
  }

  e.x = moveH(level, rt, e.x, e.y, EGG_W, EGG_H, e.vx, 2);
  if (rt.hit) e.vx = -(e.vx >> 1);
  const impact = e.vy;
  e.y = moveV(level, rt, e.x, e.y, EGG_W, EGG_H, e.vy, 2);
  if (rt.grounded) {
    e.groundRef = rt.landRef;
    const wasAirborne = e.airborne;
    e.airborne = 0;
    const fallPx = (e.y - e.topY) / SUB;
    if (!e.grounded && fallPx > EGG_CRACK_FALL_PX && rt.landTile !== T_MOSS) {
      e.topY = e.y;
      if (damageEgg(w)) return;
      e.vy = -16;
      e.grounded = 0;
    } else if (!e.grounded && impact >= 20) {
      e.vy = -(impact >> 2); // cute little bounce
      e.grounded = 0;
    } else {
      e.vy = 0;
      e.grounded = 1;
    }
    if (wasAirborne) e.throwChain = 0;
    e.topY = e.y;
  } else {
    e.grounded = 0;
    e.groundRef = 0;
    if (rt.ceiling) e.vy = 0;
    if (e.y < e.topY) e.topY = e.y;
  }

  if (touchesThorns(level, e.x, e.y, EGG_W, EGG_H) || e.y > (level.height << TILE_SHIFT) + 16 * SUB) {
    if (!damageEgg(w)) bubbleEgg(w);
  }
}

// ============================================================================
// Purr: boop & hug
// ============================================================================

function stepPurr(w: WorldState, level: LevelDef, in0: number, in1: number): void {
  const c0 = w.cats[0];
  const c1 = w.cats[1];
  const e = w.egg;
  const inputs = [in0 & 0xff, in1 & 0xff];
  const close =
    abs(c0.x - c1.x) <= HUG_RANGE_SUB &&
    abs(c0.y - c1.y) <= 16 * SUB &&
    !c0.bubble && !c1.bubble &&
    c0.carriedBy === HOLDER_NONE && c1.carriedBy === HOLDER_NONE &&
    c0.carrying === HOLDER_NONE && c1.carrying === HOLDER_NONE;

  let hugWanted = false;
  for (let i = 0; i < 2; i++) {
    const c = w.cats[i];
    const o = w.cats[1 - i];
    const held = (inputs[i] & BTN_PURR) !== 0;
    if (held && !c.bubble) {
      c.purrHold++;
      if (c.purrHold > BOOP_MAX_HOLD) hugWanted = true;
    } else {
      if (c.purrHold > 0 && c.purrHold <= BOOP_MAX_HOLD && !c.bubble && !o.bubble) {
        // Boop!
        if (abs(c.x - o.x) <= BOOP_RANGE_SUB && abs(c.y - o.y) <= 18 * SUB && o.carriedBy === HOLDER_NONE) {
          const dir = o.x >= c.x ? 1 : -1;
          c.facing = dir;
          o.vx += dir * BOOP_PUSH;
          if (o.grounded) o.vy = -18;
          c.boops++;
          c.anim = ANIM_BOOP;
          c.animTick = 0;
          w.events |= EV_BOOP;
        }
      }
      c.purrHold = 0;
    }
  }

  if (hugWanted && close && c0.grounded && c1.grounded) {
    if (!c0.hugging || !c1.hugging) {
      w.hugs++;
      w.events |= EV_HUG;
    }
    c0.hugging = 1;
    c1.hugging = 1;
    c0.anim = ANIM_HUG;
    c1.anim = ANIM_HUG;
    c0.facing = c0.x <= c1.x ? 1 : -1;
    c1.facing = -c0.facing;
    c0.vx = 0;
    c1.vx = 0;
    w.hugTicks++;
    const midX = (c0.x + c1.x) >> 1;
    const midY = (c0.y + c1.y) >> 1;
    const eggNear =
      e.holder === 0 || e.holder === 1 ||
      (abs(e.x - midX) <= 34 * SUB && abs(e.y - midY) <= 26 * SUB);
    if (e.state === EGG_CRACKED && eggNear) {
      w.hugMend++;
      if (w.hugMend >= HUG_MEND_TICKS) {
        e.state = EGG_INTACT;
        w.hugMend = 0;
        w.mends++;
        w.events |= EV_MEND;
      }
    }
    // Hug zones (photo spots, shy snails...)
    const cx0 = c0.x + (CAT_W >> 1);
    const cx1 = c1.x + (CAT_W >> 1);
    for (let i = 0; i < level.hugZones.length; i++) {
      const z = level.hugZones[i];
      const in0z = cx0 >= z.x && cx0 <= z.x + z.w && c0.y + CAT_H >= z.y && c0.y <= z.y + z.h;
      const in1z = cx1 >= z.x && cx1 <= z.x + z.w && c1.y + CAT_H >= z.y && c1.y <= z.y + z.h;
      if (in0z && in1z && w.hugTicks >= 30) {
        if (z.ch >= 0) w.latched[z.ch] = 1;
        if (z.photo >= 0 && (w.photos & (1 << z.photo)) === 0) {
          w.photos |= 1 << z.photo;
          w.events |= EV_PHOTO;
          w.evPhoto = z.photo;
        }
      }
    }
  } else {
    c0.hugging = 0;
    c1.hugging = 0;
    w.hugTicks = 0;
    if (w.hugMend > 0) w.hugMend--;
  }
}

// ============================================================================
// Crow (finale)
// ============================================================================

function dropEggFromCrow(w: WorldState): void {
  const e = w.egg;
  if (e.holder !== HOLDER_CROW) return;
  e.holder = HOLDER_NONE;
  e.vx = 0;
  e.vy = 0;
  e.airborne = 1;
  e.lastThrower = HOLDER_NONE;
  e.noCatch = 0;
}

function moveCrowToward(crow: WorldState["crow"], tx: number, ty: number, speed: number): boolean {
  const dx = tx - crow.x;
  const dy = ty - crow.y;
  const adx = abs(dx);
  const ady = abs(dy);
  const m = adx > ady ? adx : ady;
  if (m <= speed) {
    crow.vx = dx;
    crow.vy = dy;
    crow.x = tx;
    crow.y = ty;
    return true;
  }
  crow.vx = ((dx * speed) / m) | 0;
  crow.vy = ((dy * speed) / m) | 0;
  crow.x += crow.vx;
  crow.y += crow.vy;
  if (crow.vx !== 0) crow.facing = crow.vx > 0 ? 1 : -1;
  return false;
}

function stepCrow(w: WorldState, level: LevelDef): void {
  const def = level.crow;
  if (!def) return;
  const crow = w.crow;
  const e = w.egg;
  if (crow.mode === 0) {
    if (w.signals[def.startCh]) {
      crow.mode = 1;
      crow.timer = 100;
      w.events2 |= EV2_CROW_CAW;
    }
    return;
  }
  if (crow.mode === 7) {
    if (crow.y > def.arenaTop - 200 * SUB) {
      moveCrowToward(crow, def.arenaX1 + 160 * SUB, def.arenaTop - 220 * SUB, 3 * SUB);
    }
    return;
  }
  if (crow.timer > 0) crow.timer--;
  const hoverY = def.arenaTop + 12 * SUB;
  const holder = e.holder;

  // Bonk: a cat jumping into the crow while it carries the egg
  if (crow.mode === 6 || crow.mode === 8 || crow.mode === 3) {
    for (let i = 0; i < 2; i++) {
      const c = w.cats[i];
      if (c.bubble || c.grounded) continue;
      if (boxOverlap(c.x, c.y, CAT_W, CAT_H, crow.x - 10 * SUB, crow.y - 8 * SUB, 20 * SUB, 16 * SUB)) {
        if (crow.mode === 6) {
          dropEggFromCrow(w);
          crow.mode = 4;
          crow.timer = 60;
          c.vy = -40;
          w.events2 |= EV2_CROW_BONK;
        }
      }
    }
  }

  switch (crow.mode) {
    case 1: {
      // perch
      moveCrowToward(crow, def.perchX, def.perchY, 2 * SUB);
      if (crow.timer === 0) {
        if (holder === 0 || holder === 1) {
          crow.mode = 2;
          crow.timer = 80;
          w.events2 |= EV2_CROW_CAW;
        } else if (holder === HOLDER_NONE && e.state !== EGG_SHATTERED) {
          crow.mode = 8;
          crow.timer = 0;
          w.events2 |= EV2_CROW_CAW;
        } else {
          crow.timer = 30;
        }
      }
      break;
    }
    case 2: {
      // telegraph above the egg holder
      if (holder !== 0 && holder !== 1) {
        crow.mode = holder === HOLDER_NONE ? 8 : 1;
        crow.timer = 40;
        break;
      }
      const t = w.cats[holder];
      const tx = t.x + (CAT_W >> 1);
      moveCrowToward(crow, tx, hoverY, 2 * SUB + 8);
      crow.tx = tx;
      crow.ty = t.y + (CAT_H >> 1);
      if (crow.timer === 0) {
        crow.mode = 3;
        crow.timer = 90;
        w.events2 |= EV2_CROW_DIVE;
      }
      break;
    }
    case 3: {
      // dive at the locked spot
      const arrived = moveCrowToward(crow, crow.tx, crow.ty, 4 * SUB + 8);
      for (let i = 0; i < 2; i++) {
        const c = w.cats[i];
        if (e.holder === i && boxOverlap(c.x - 2 * SUB, c.y - 12 * SUB, CAT_W + 4 * SUB, CAT_H + 12 * SUB, crow.x - 8 * SUB, crow.y - 6 * SUB, 16 * SUB, 12 * SUB)) {
          // knock the egg loose (soft: arena floor is moss)
          e.holder = HOLDER_NONE;
          e.vx = crow.facing * 14;
          e.vy = -46;
          e.airborne = 1;
          e.lastThrower = HOLDER_NONE;
          e.noCatch = 14;
          w.events2 |= EV2_CROW_SNATCH;
          crow.mode = 4;
          crow.timer = 70;
        }
      }
      if (e.holder === HOLDER_NONE && crow.mode === 3 &&
          boxOverlap(e.x, e.y, EGG_W, EGG_H, crow.x - 8 * SUB, crow.y - 6 * SUB, 16 * SUB, 12 * SUB) && e.noCatch === 0) {
        e.holder = HOLDER_CROW;
        crow.mode = 6;
        crow.timer = 540;
        w.events2 |= EV2_CROW_SNATCH;
      }
      if (crow.mode === 3 && (arrived || crow.timer === 0)) {
        crow.mode = 4;
        crow.timer = 60;
      }
      break;
    }
    case 4: {
      moveCrowToward(crow, def.perchX, def.perchY, 2 * SUB + 4);
      if (crow.timer === 0) {
        crow.mode = 1;
        crow.timer = 70;
      }
      break;
    }
    case 5: {
      // stunned: drift down a little and wobble
      crow.vx = 0;
      crow.vy = 0;
      if (crow.timer === 0) {
        if (crow.hp <= 0) {
          crow.mode = 7;
          if (def.defeatCh >= 0) w.latched[def.defeatCh] = 1;
          w.events2 |= EV2_CROW_DEFEAT;
        } else {
          crow.mode = 4;
          crow.timer = 50;
          w.events2 |= EV2_CROW_CAW;
        }
      }
      break;
    }
    case 6: {
      // carrying the egg: slow lazy patrol (cats can bonk it)
      const left = def.arenaX0 + 40 * SUB;
      const right = def.arenaX1 - 40 * SUB;
      const tx = crow.dives % 2 === 0 ? right : left;
      if (moveCrowToward(crow, tx, hoverY + 30 * SUB, SUB + 8)) crow.dives++;
      if (crow.timer === 0) {
        dropEggFromCrow(w);
        crow.mode = 4;
        crow.timer = 60;
      }
      break;
    }
    case 8: {
      // chase the loose egg slowly
      if (holder === 0 || holder === 1) {
        crow.mode = 1;
        crow.timer = 50;
        break;
      }
      if (holder !== HOLDER_NONE) break;
      moveCrowToward(crow, e.x + (EGG_W >> 1), e.y, SUB + 4);
      if (boxOverlap(e.x, e.y, EGG_W, EGG_H, crow.x - 7 * SUB, crow.y - 6 * SUB, 14 * SUB, 12 * SUB) && e.noCatch === 0) {
        e.holder = HOLDER_CROW;
        crow.mode = 6;
        crow.timer = 480;
        w.events2 |= EV2_CROW_SNATCH;
      }
      break;
    }
  }
}

// ============================================================================
// Main step
// ============================================================================

/**
 * Pure, deterministic 60 Hz world step.
 * Inputs are 16-bit words: low byte = buttons, high byte = one-shot command.
 */
export function stepWorld(w: WorldState, level: LevelDef, in0: number, in1: number): void {
  w.events = 0;
  w.events2 = 0;
  w.evFish = -1;
  w.evPhoto = -1;
  w.evBell = -1;
  w.tick++;
  const rt = getRuntime(level);

  const cmd0 = (in0 >> 8) & 0xff;
  const cmd1 = (in1 >> 8) & 0xff;
  if (cmd0 === CMD_RESTART_ALL || cmd1 === CMD_RESTART_ALL) {
    restartAll(w, level);
    return;
  }

  if (w.completed) {
    for (let i = 0; i < 2; i++) {
      w.cats[i].anim = ANIM_VICTORY;
      w.cats[i].animTick++;
      w.cats[i].prevButtons = (i === 0 ? in0 : in1) & 0xff;
    }
    w.egg.wobble++;
    return;
  }

  if (cmd0 === CMD_RESTART_LANTERN || cmd1 === CMD_RESTART_LANTERN) {
    resetToCheckpoint(w, level);
    return;
  }

  if (w.egg.state === EGG_SHATTERED) {
    w.egg.shatterTimer--;
    if (w.egg.shatterTimer <= 0) {
      resetToCheckpoint(w, level);
      w.resets++;
    }
    return;
  }

  for (let i = 0; i < 2; i++) {
    const cmd = i === 0 ? cmd0 : cmd1;
    if (cmd === CMD_BUBBLE && !w.cats[i].bubble && !w.cats[1 - i].bubble) {
      bubbleCat(w, i, false);
    }
  }

  updateSignals(w, level);
  updateProps(w, level, rt);
  applyRide(level, rt, w);

  // Carriers step before the carried cat so the carried one follows exactly.
  const first = w.cats[1].carrying !== HOLDER_NONE ? 1 : 0;
  stepCat(w, level, rt, first as 0 | 1, first === 0 ? in0 : in1);
  stepCat(w, level, rt, (1 - first) as 0 | 1, first === 0 ? in1 : in0);
  if ((w.egg.state as number) === EGG_SHATTERED) return;

  stepEgg(w, level, rt);
  if ((w.egg.state as number) === EGG_SHATTERED) return;

  stepPurr(w, level, in0, in1);
  stepCrow(w, level);

  // Lanterns light up near the glowing egg
  const e = w.egg;
  for (let i = 0; i < level.lanterns.length; i++) {
    const l = level.lanterns[i];
    const s = w.lanterns[i];
    if (s.lit) continue;
    if (abs(e.x + (EGG_W >> 1) - l.x) <= 26 * SUB && abs(e.y + EGG_H - l.y) <= 34 * SUB) {
      s.lit = 1;
      if (l.ch >= 0) w.latched[l.ch] = 1;
      w.events |= EV_LANTERN;
    }
  }

  // Checkpoints: the egg arriving at a lantern shrine
  for (let i = w.checkpoint + 1; i < level.checkpoints.length; i++) {
    const cp = level.checkpoints[i];
    if (abs(e.x + (EGG_W >> 1) - cp.x) <= 34 * SUB && abs(e.y + EGG_H - cp.y) <= 48 * SUB && e.state !== EGG_SHATTERED) {
      w.checkpoint = i;
      if (e.state === EGG_CRACKED) {
        e.state = EGG_INTACT;
        w.mends++;
      }
      w.events |= EV_CHECKPOINT;
    }
  }

  // Golden fish
  for (let i = 0; i < level.fish.length; i++) {
    const bit = 1 << i;
    if ((w.fishMask & bit) !== 0) continue;
    const f = level.fish[i];
    for (let c = 0; c < 2; c++) {
      const cat = w.cats[c];
      if (cat.bubble) continue;
      if (boxOverlap(cat.x, cat.y, CAT_W, CAT_H, f.x - 6 * SUB, f.y - 6 * SUB, 12 * SUB, 12 * SUB)) {
        w.fishMask = (w.fishMask | bit) >>> 0;
        if (c === 1) w.fishOwner = (w.fishOwner | bit) >>> 0;
        cat.fish++;
        w.events |= EV_FISH;
        w.evFish = i;
        break;
      }
    }
  }

  // Victory: both cats + egg at the Moon Nest, sharing a hug
  const c0 = w.cats[0];
  const c1 = w.cats[1];
  const nx = level.nestX;
  const ny = level.nestY;
  const rx = 44 * SUB;
  const ry = 40 * SUB;
  if (
    c0.hugging && c1.hugging &&
    abs(catCenterX(c0) - nx) <= rx && abs(c0.y + CAT_H - ny) <= ry &&
    abs(catCenterX(c1) - nx) <= rx && abs(c1.y + CAT_H - ny) <= ry &&
    abs(e.x + (EGG_W >> 1) - nx) <= rx + 16 * SUB && abs(e.y + EGG_H - ny) <= ry + 16 * SUB &&
    w.hugTicks >= 40
  ) {
    w.completed = 1;
    w.completionTick = w.tick;
    e.holder = HOLDER_NONE;
    e.x = nx - (EGG_W >> 1);
    e.y = ny - EGG_H - 4 * SUB;
    e.vx = 0;
    e.vy = 0;
    e.state = EGG_HATCHED;
    w.events |= EV_VICTORY;
    w.events2 |= EV2_HATCH_START;
  }
}

