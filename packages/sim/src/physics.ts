import {
  ANIM_FALL,
  ANIM_HUG,
  ANIM_IDLE,
  ANIM_JUMP,
  ANIM_RUN,
  ANIM_SWIM,
  ANIM_VICTORY,
  BTN_ACTION,
  BTN_HUG,
  BTN_JUMP,
  BTN_LEFT,
  BTN_RIGHT,
  CAT_ACCEL_AIR,
  CAT_ACCEL_GROUND,
  CAT_CARRY_SPEED,
  CAT_DECEL_AIR,
  CAT_DECEL_GROUND,
  CAT_H,
  CAT_MAX_SPEED,
  CAT_SWIM_SPEED,
  CAT_W,
  COYOTE_FRAMES,
  EGG_CRACKED,
  EGG_CRACK_IMPACT_VY,
  EGG_GRAVITY,
  EGG_H,
  EGG_HATCHED,
  EGG_INTACT,
  EGG_MAX_FALL,
  EGG_SHATTERED,
  EGG_W,
  EGG_WATER_FLOAT_LIMIT,
  EVT_CAT0_JUMP,
  EVT_CAT1_JUMP,
  EVT_CHECKPOINT,
  EVT_EGG_CRACK,
  EVT_EGG_MEND,
  EVT_EGG_SHATTER,
  EVT_GRAB,
  EVT_HUG_START,
  EVT_MIDAIR_CATCH,
  EVT_NONE,
  EVT_SPLASH,
  EVT_SWITCH_OPEN,
  EVT_THROW,
  EVT_VICTORY,
  GRAVITY,
  GRAVITY_WATER,
  HOLDER_CAT0,
  HOLDER_CAT1,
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
  SUB,
  THROW_CAT_UP_VY,
  THROW_CAT_VX,
  THROW_CAT_VY,
  THROW_EGG_UP_VY,
  THROW_EGG_VX,
  THROW_EGG_VY,
  TILE_BAMBOO_PLAT,
  TILE_EARTH,
  TILE_GRASS_TOP,
  TILE_MOSS_CUSHION,
  TILE_SPIKE,
  TILE_STONE,
  TILE_SUB,
  TILE_WATER_DEEP,
  TILE_WATER_TOP,
  WIND_ACCEL_Y,
  WIND_MAX_RISE_CAT,
  WIND_MAX_RISE_EGG,
} from "./constants";
import type { CatState, GateState, LevelDef, RaftState, WorldState } from "./types";

function makeCat(id: 0 | 1, x: number, y: number): CatState {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: false,
    inWater: false,
    onCat: false,
    carriedBy: HOLDER_NONE,
    carryingCat: HOLDER_NONE,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    actionHoldTicks: 0,
    prevButtons: 0,
    anim: ANIM_IDLE,
    animTick: 0,
    hugging: false,
    throwCooldown: 0,
  };
}

export function createWorldState(level: LevelDef): WorldState {
  const cp = level.checkpoints[0];
  const gates: GateState[] = level.gates.map((g) => ({
    ...g,
    y: g.yClosed,
    latched: false,
    active: false,
  }));
  const rafts: RaftState[] = level.rafts.map((r) => ({
    ...r,
    x: r.xStart,
    vx: 0,
    powered: false,
  }));

  return {
    tick: 0,
    cats: [makeCat(0, cp.spawn0X, cp.spawn0Y), makeCat(1, cp.spawn1X, cp.spawn1Y)],
    egg: {
      x: cp.eggSpawnX,
      y: cp.eggSpawnY,
      vx: 0,
      vy: 0,
      state: EGG_INTACT,
      holder: HOLDER_NONE,
      lastThrower: HOLDER_NONE,
      airborneFromThrow: false,
      grounded: false,
      inWaterTicks: 0,
      shatterTimer: 0,
      mendTicks: 0,
      wobbleTick: 0,
    },
    gates,
    rafts,
    platePressed: new Uint8Array(level.plates.length),
    activeCheckpoint: 0,
    hugMendProgress: 0,
    completed: false,
    completionTick: 0,
    midAirCatches: 0,
    hugsShared: 0,
    cracksMended: 0,
    resetsCount: 0,
    events: EVT_NONE,
  };
}

export function copyWorldState(src: WorldState, dst: WorldState): void {
  dst.tick = src.tick;
  for (let i = 0; i < 2; i++) {
    const sc = src.cats[i];
    const dc = dst.cats[i];
    dc.x = sc.x;
    dc.y = sc.y;
    dc.vx = sc.vx;
    dc.vy = sc.vy;
    dc.facing = sc.facing;
    dc.grounded = sc.grounded;
    dc.inWater = sc.inWater;
    dc.onCat = sc.onCat;
    dc.carriedBy = sc.carriedBy;
    dc.carryingCat = sc.carryingCat;
    dc.coyoteTimer = sc.coyoteTimer;
    dc.jumpBufferTimer = sc.jumpBufferTimer;
    dc.actionHoldTicks = sc.actionHoldTicks;
    dc.prevButtons = sc.prevButtons;
    dc.anim = sc.anim;
    dc.animTick = sc.animTick;
    dc.hugging = sc.hugging;
    dc.throwCooldown = sc.throwCooldown;
  }
  const se = src.egg;
  const de = dst.egg;
  de.x = se.x;
  de.y = se.y;
  de.vx = se.vx;
  de.vy = se.vy;
  de.state = se.state;
  de.holder = se.holder;
  de.lastThrower = se.lastThrower;
  de.airborneFromThrow = se.airborneFromThrow;
  de.grounded = se.grounded;
  de.inWaterTicks = se.inWaterTicks;
  de.shatterTimer = se.shatterTimer;
  de.mendTicks = se.mendTicks;
  de.wobbleTick = se.wobbleTick;

  for (let i = 0; i < src.gates.length; i++) {
    dst.gates[i].y = src.gates[i].y;
    dst.gates[i].latched = src.gates[i].latched;
    dst.gates[i].active = src.gates[i].active;
  }
  for (let i = 0; i < src.rafts.length; i++) {
    dst.rafts[i].x = src.rafts[i].x;
    dst.rafts[i].vx = src.rafts[i].vx;
    dst.rafts[i].powered = src.rafts[i].powered;
  }
  dst.platePressed.set(src.platePressed);
  dst.activeCheckpoint = src.activeCheckpoint;
  dst.hugMendProgress = src.hugMendProgress;
  dst.completed = src.completed;
  dst.completionTick = src.completionTick;
  dst.midAirCatches = src.midAirCatches;
  dst.hugsShared = src.hugsShared;
  dst.cracksMended = src.cracksMended;
  dst.resetsCount = src.resetsCount;
  dst.events = src.events;
}

export function resetToCheckpoint(state: WorldState, level: LevelDef): void {
  const cp = level.checkpoints[state.activeCheckpoint] ?? level.checkpoints[0];
  const c0 = state.cats[0];
  const c1 = state.cats[1];

  c0.x = cp.spawn0X;
  c0.y = cp.spawn0Y;
  c0.vx = 0;
  c0.vy = 0;
  c0.grounded = false;
  c0.inWater = false;
  c0.onCat = false;
  c0.carriedBy = HOLDER_NONE;
  c0.carryingCat = HOLDER_NONE;
  c0.actionHoldTicks = 0;
  c0.hugging = false;
  c0.throwCooldown = 0;

  c1.x = cp.spawn1X;
  c1.y = cp.spawn1Y;
  c1.vx = 0;
  c1.vy = 0;
  c1.grounded = false;
  c1.inWater = false;
  c1.onCat = false;
  c1.carriedBy = HOLDER_NONE;
  c1.carryingCat = HOLDER_NONE;
  c1.actionHoldTicks = 0;
  c1.hugging = false;
  c1.throwCooldown = 0;

  const egg = state.egg;
  egg.x = cp.eggSpawnX;
  egg.y = cp.eggSpawnY;
  egg.vx = 0;
  egg.vy = 0;
  egg.state = EGG_INTACT;
  egg.holder = HOLDER_NONE;
  egg.lastThrower = HOLDER_NONE;
  egg.airborneFromThrow = false;
  egg.grounded = false;
  egg.inWaterTicks = 0;
  egg.shatterTimer = 0;
  state.hugMendProgress = 0;
  state.resetsCount++;
}

function getTile(level: LevelDef, tx: number, ty: number): number {
  if (tx < 0 || tx >= level.width) return TILE_STONE;
  if (ty < 0) return 0;
  if (ty >= level.height) return TILE_SPIKE;
  return level.tiles[ty * level.width + tx];
}

function isFullSolid(t: number): boolean {
  return (
    t === TILE_GRASS_TOP ||
    t === TILE_EARTH ||
    t === TILE_STONE ||
    t === TILE_MOSS_CUSHION
  );
}

function isWaterTile(t: number): boolean {
  return t === TILE_WATER_TOP || t === TILE_WATER_DEEP;
}

function overlapsBox(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function isInWind(level: LevelDef, x: number, y: number, w: number, h: number): boolean {
  for (let i = 0; i < level.windZones.length; i++) {
    const wz = level.windZones[i];
    if (overlapsBox(x, y, w, h, wz.x, wz.y, wz.w, wz.h)) {
      return true;
    }
  }
  return false;
}

function checkWaterOverlap(level: LevelDef, x: number, y: number, w: number, h: number): boolean {
  const cx = (x + (w >> 1)) >> 8; // divide by TILE_SUB (256)
  const cy = (y + (h >> 1)) >> 8;
  return isWaterTile(getTile(level, cx, cy));
}

function checkSpikeOverlap(level: LevelDef, x: number, y: number, w: number, h: number): boolean {
  const x0 = (x + 2 * SUB) >> 8;
  const x1 = (x + w - 2 * SUB) >> 8;
  const y0 = (y + 2 * SUB) >> 8;
  const y1 = (y + h - 1) >> 8;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (getTile(level, tx, ty) === TILE_SPIKE) return true;
    }
  }
  return false;
}

function moveHorizontal(
  level: LevelDef,
  gates: GateState[],
  x: number,
  y: number,
  w: number,
  h: number,
  dx: number,
): { x: number; hit: boolean } {
  if (dx === 0) return { x, hit: false };
  let nx = x + dx;
  let hit = false;

  const y0 = y >> 8;
  const y1 = (y + h - 1) >> 8;

  if (dx > 0) {
    const rightTile = (nx + w - 1) >> 8;
    for (let ty = y0; ty <= y1; ty++) {
      if (isFullSolid(getTile(level, rightTile, ty))) {
        nx = (rightTile << 8) - w;
        hit = true;
        break;
      }
    }
  } else {
    const leftTile = nx >> 8;
    for (let ty = y0; ty <= y1; ty++) {
      if (isFullSolid(getTile(level, leftTile, ty))) {
        nx = (leftTile + 1) << 8;
        hit = true;
        break;
      }
    }
  }

  // Gate AABB collision
  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    if (overlapsBox(nx, y, w, h, g.x, g.y, g.w, g.h)) {
      if (dx > 0) {
        nx = g.x - w;
      } else {
        nx = g.x + g.w;
      }
      hit = true;
    }
  }

  return { x: nx, hit };
}

function moveVertical(
  level: LevelDef,
  gates: GateState[],
  rafts: RaftState[],
  x: number,
  y: number,
  w: number,
  h: number,
  dy: number,
): { y: number; grounded: boolean; hitCeiling: boolean; landedTile: number } {
  let ny = y + dy;
  let grounded = false;
  let hitCeiling = false;
  let landedTile = 0;

  const x0 = x >> 8;
  const x1 = (x + w - 1) >> 8;

  if (dy >= 0) {
    const prevBottom = y + h;
    const bottomTile = (ny + h) >> 8;
    for (let tx = x0; tx <= x1; tx++) {
      const t = getTile(level, tx, bottomTile);
      const tileTop = bottomTile << 8;
      if (isFullSolid(t)) {
        if (ny + h >= tileTop && prevBottom <= tileTop + 6 * SUB) {
          ny = tileTop - h;
          grounded = true;
          landedTile = t;
        }
      } else if (t === TILE_BAMBOO_PLAT) {
        if (prevBottom <= tileTop + 3 * SUB && ny + h >= tileTop) {
          ny = tileTop - h;
          grounded = true;
          landedTile = t;
        }
      }
    }

    // Moving Raft top collision
    for (let i = 0; i < rafts.length; i++) {
      const r = rafts[i];
      if (x + w > r.x + SUB && x < r.x + r.w - SUB) {
        if (prevBottom <= r.y + 4 * SUB && ny + h >= r.y) {
          ny = r.y - h;
          grounded = true;
          landedTile = TILE_BAMBOO_PLAT;
        }
      }
    }

    // Gate top collision
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      if (overlapsBox(x, ny, w, h, g.x, g.y, g.w, g.h) && prevBottom <= g.y + 4 * SUB) {
        ny = g.y - h;
        grounded = true;
        landedTile = TILE_STONE;
      }
    }
  } else {
    const topTile = ny >> 8;
    for (let tx = x0; tx <= x1; tx++) {
      if (isFullSolid(getTile(level, tx, topTile))) {
        ny = (topTile + 1) << 8;
        hitCeiling = true;
        break;
      }
    }
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      if (overlapsBox(x, ny, w, h, g.x, g.y, g.w, g.h)) {
        ny = g.y + g.h;
        hitCeiling = true;
      }
    }
  }

  return { y: ny, grounded, hitCeiling, landedTile };
}

function getStandingRaftCarryDx(rafts: RaftState[], x: number, y: number, w: number, h: number): number {
  const bottom = y + h;
  for (let i = 0; i < rafts.length; i++) {
    const r = rafts[i];
    if (
      r.vx !== 0 &&
      x + w > r.x &&
      x < r.x + r.w &&
      bottom >= r.y - 2 * SUB &&
      bottom <= r.y + 3 * SUB
    ) {
      return r.vx;
    }
  }
  return 0;
}

function shatterEgg(state: WorldState): void {
  if (state.egg.state !== EGG_SHATTERED && state.egg.state !== EGG_HATCHED) {
    state.egg.state = EGG_SHATTERED;
    state.egg.holder = HOLDER_NONE;
    state.egg.shatterTimer = SHATTER_RESPAWN_TICKS;
    state.egg.vx = 0;
    state.egg.vy = 0;
    state.events |= EVT_EGG_SHATTER;
  }
}

function crackOrShatterEgg(state: WorldState): void {
  if (state.egg.state === EGG_INTACT) {
    state.egg.state = EGG_CRACKED;
    state.events |= EVT_EGG_CRACK;
  } else if (state.egg.state === EGG_CRACKED) {
    shatterEgg(state);
  }
}

/**
 * Pure, deterministic 60Hz world step. Zero heap allocations per tick.
 */
export function stepWorld(
  state: WorldState,
  level: LevelDef,
  p0Buttons: number,
  p1Buttons: number,
): void {
  state.events = EVT_NONE;
  state.tick++;

  if (state.completed) {
    state.cats[0].anim = ANIM_VICTORY;
    state.cats[1].anim = ANIM_VICTORY;
    state.cats[0].animTick++;
    state.cats[1].animTick++;
    state.egg.wobbleTick++;
    return;
  }

  // Handle Shattered Egg respawn countdown
  if (state.egg.state === EGG_SHATTERED) {
    state.egg.shatterTimer--;
    if (state.egg.shatterTimer <= 0) {
      resetToCheckpoint(state, level);
    }
    return;
  }

  const inputs0 = p0Buttons;
  const inputs1 = p1Buttons;

  // =========================================================================
  // 1. EVALUATE PRESSURE PLATES, GATES & FERRY RAFTS
  // =========================================================================
  for (let i = 0; i < state.rafts.length; i++) {
    state.rafts[i].powered = false;
  }
  for (let i = 0; i < state.gates.length; i++) {
    state.gates[i].active = state.gates[i].latched;
  }

  for (let i = 0; i < level.plates.length; i++) {
    const p = level.plates[i];
    let weight = 0;

    for (let c = 0; c < 2; c++) {
      const cat = state.cats[c];
      if (
        cat.carriedBy === HOLDER_NONE &&
        cat.x + CAT_W > p.x &&
        cat.x < p.x + p.w &&
        cat.y + CAT_H >= p.y - 4 * SUB &&
        cat.y + CAT_H <= p.y + 4 * SUB
      ) {
        weight += 1;
        if (state.egg.holder === c) weight += 1;
        if (cat.carryingCat !== HOLDER_NONE) weight += 1;
      }
    }

    if (
      state.egg.holder === HOLDER_NONE &&
      state.egg.x + EGG_W > p.x &&
      state.egg.x < p.x + p.w &&
      state.egg.y + EGG_H >= p.y - 4 * SUB &&
      state.egg.y + EGG_H <= p.y + 4 * SUB
    ) {
      weight += 1;
    }

    const pressed = weight >= p.requiredWeight ? 1 : 0;
    if (pressed && state.platePressed[i] === 0) {
      state.events |= EVT_SWITCH_OPEN;
    }
    state.platePressed[i] = pressed;

    if (pressed) {
      if (p.latchesGateId >= 0) {
        state.gates[p.latchesGateId].latched = true;
        state.gates[p.latchesGateId].active = true;
      }
      if (p.drivesGateId >= 0) {
        state.gates[p.drivesGateId].active = true;
      }
      if (p.drivesRaftId >= 0) {
        state.rafts[p.drivesRaftId].powered = true;
      }
    }
  }

  // Step Gates smoothly
  for (let i = 0; i < state.gates.length; i++) {
    const g = state.gates[i];
    const targetY = g.active ? g.yOpen : g.yClosed;
    const speed = 16; // 1 px/tick
    if (g.y < targetY) {
      g.y = g.y + speed > targetY ? targetY : g.y + speed;
    } else if (g.y > targetY) {
      g.y = g.y - speed < targetY ? targetY : g.y - speed;
    }
  }

  // Step Ferry Rafts smoothly
  for (let i = 0; i < state.rafts.length; i++) {
    const r = state.rafts[i];
    const prevX = r.x;
    const targetX = r.powered ? r.xEnd : r.xStart;
    const raftSpeed = 16; // 1.0 px/tick
    if (r.x < targetX) {
      r.x = r.x + raftSpeed > targetX ? targetX : r.x + raftSpeed;
    } else if (r.x > targetX) {
      r.x = r.x - raftSpeed < targetX ? targetX : r.x - raftSpeed;
    }
    r.vx = r.x - prevX;
  }

  // =========================================================================
  // 2. STEP BOTH SYMMETRIC CATS
  // =========================================================================
  for (let c = 0; c < 2; c++) {
    const cat = state.cats[c];
    const other = state.cats[1 - c];
    const btns = c === 0 ? inputs0 : inputs1;
    const justJump = (btns & BTN_JUMP) !== 0 && (cat.prevButtons & BTN_JUMP) === 0;
    const justAction = (btns & BTN_ACTION) !== 0 && (cat.prevButtons & BTN_ACTION) === 0;
    const holdingAction = (btns & BTN_ACTION) !== 0;

    if (cat.throwCooldown > 0) cat.throwCooldown--;

    // If currently carried overhead by partner:
    if (cat.carriedBy !== HOLDER_NONE) {
      const carrier = state.cats[cat.carriedBy];
      cat.x = carrier.x;
      cat.y = carrier.y - CAT_H + 2 * SUB;
      cat.vx = carrier.vx;
      cat.vy = carrier.vy;
      cat.grounded = false;
      cat.onCat = false;
      cat.hugging = false;
      if ((btns & BTN_LEFT) !== 0) cat.facing = -1;
      if ((btns & BTN_RIGHT) !== 0) cat.facing = 1;

      //Carried cat can hop off voluntarily with Jump!
      if (justJump) {
        carrier.carryingCat = HOLDER_NONE;
        carrier.actionHoldTicks = 0;
        cat.carriedBy = HOLDER_NONE;
        cat.vy = JUMP_VEL;
        cat.y -= 3 * SUB;
        state.events |= c === 0 ? EVT_CAT0_JUMP : EVT_CAT1_JUMP;
      } else {
        cat.prevButtons = btns;
        cat.anim = ANIM_IDLE;
        cat.animTick++;
        continue;
      }
    }

    // Water detection
    const wasInWater = cat.inWater;
    cat.inWater = checkWaterOverlap(level, cat.x, cat.y, CAT_W, CAT_H);
    if (cat.inWater && !wasInWater) {
      state.events |= EVT_SPLASH;
      // Cats cannot hold egg underwater — gently pops upward out of paws!
      if (state.egg.holder === c) {
        state.egg.holder = HOLDER_NONE;
        state.egg.vy = -28;
        state.egg.vx = cat.vx;
      }
    }

    const isCarryingAnything =
      state.egg.holder === c || cat.carryingCat !== HOLDER_NONE;

    // Grab / Aim / Throw Logic
    if (!isCarryingAnything) {
      cat.actionHoldTicks = 0;
      if (justAction && !cat.inWater) {
        // Priority 1: Grab or Catch Egg
        if (state.egg.holder === HOLDER_NONE && state.egg.state !== EGG_SHATTERED) {
          const dx = Math.abs(cat.x + (CAT_W >> 1) - (state.egg.x + (EGG_W >> 1)));
          const dy = Math.abs(cat.y + (CAT_H >> 1) - (state.egg.y + (EGG_H >> 1)));
          if (dx <= 20 * SUB && dy <= 20 * SUB) {
            if (state.egg.airborneFromThrow && state.egg.lastThrower !== c) {
              state.midAirCatches++;
              state.events |= EVT_MIDAIR_CATCH;
            } else {
              state.events |= EVT_GRAB;
            }
            state.egg.holder = c;
            state.egg.airborneFromThrow = false;
            state.egg.inWaterTicks = 0;
          }
        }
        // Priority 2: Pick up Partner overhead (Bayanihan Bros style!)
        if (
          state.egg.holder !== c &&
          other.carriedBy === HOLDER_NONE &&
          other.carryingCat === HOLDER_NONE &&
          !cat.onCat &&
          !other.onCat
        ) {
          const dx = Math.abs(cat.x - other.x);
          const dy = Math.abs(cat.y - other.y);
          if (dx <= 16 * SUB && dy <= 14 * SUB) {
            cat.carryingCat = other.id;
            other.carriedBy = c;
            other.actionHoldTicks = 0;
            state.events |= EVT_GRAB;
          }
        }
      }
    } else {
      // Currently holding Egg or Partner
      if (justAction) {
        cat.actionHoldTicks = 1;
      } else if (holdingAction && cat.actionHoldTicks > 0) {
        cat.actionHoldTicks++;
      } else if (!holdingAction && cat.actionHoldTicks > 0) {
        // Release to THROW!
        const dirLeft = (btns & BTN_LEFT) !== 0;
        const dirRight = (btns & BTN_RIGHT) !== 0;
        const throwDir = dirLeft ? -1 : dirRight ? 1 : 0;

        if (state.egg.holder === c) {
          state.egg.holder = HOLDER_NONE;
          state.egg.x = cat.x + ((CAT_W - EGG_W) >> 1);
          state.egg.y = cat.y - EGG_H + 2 * SUB;
          if (throwDir === 0) {
            state.egg.vx = cat.vx >> 1;
            state.egg.vy = THROW_EGG_UP_VY;
          } else {
            cat.facing = throwDir;
            state.egg.vx = throwDir * THROW_EGG_VX + (cat.vx >> 2);
            state.egg.vy = THROW_EGG_VY;
          }
          state.egg.lastThrower = c;
          state.egg.airborneFromThrow = true;
          state.egg.grounded = false;
          cat.throwCooldown = 14;
          state.events |= EVT_THROW;
        } else if (cat.carryingCat !== HOLDER_NONE) {
          const partner = state.cats[cat.carryingCat];
          cat.carryingCat = HOLDER_NONE;
          partner.carriedBy = HOLDER_NONE;
          partner.x = cat.x;
          partner.y = cat.y - CAT_H;
          if (throwDir === 0) {
            partner.vx = cat.vx >> 1;
            partner.vy = THROW_CAT_UP_VY;
          } else {
            cat.facing = throwDir;
            partner.vx = throwDir * THROW_CAT_VX + (cat.vx >> 2);
            partner.vy = THROW_CAT_VY;
          }
          cat.throwCooldown = 14;
          state.events |= EVT_THROW;
        }
        cat.actionHoldTicks = 0;
      }
    }

    // Horizontal Movement
    const moveDir =
      ((btns & BTN_RIGHT) !== 0 ? 1 : 0) - ((btns & BTN_LEFT) !== 0 ? 1 : 0);
    if (moveDir !== 0) {
      cat.facing = moveDir as 1 | -1;
    }

    const carryingNow = state.egg.holder === c || cat.carryingCat !== HOLDER_NONE;
    const maxSpd = cat.inWater
      ? CAT_SWIM_SPEED
      : carryingNow
        ? CAT_CARRY_SPEED
        : CAT_MAX_SPEED;
    const accel = cat.grounded ? CAT_ACCEL_GROUND : CAT_ACCEL_AIR;
    const decel = cat.grounded ? CAT_DECEL_GROUND : CAT_DECEL_AIR;

    if (moveDir !== 0) {
      const targetVx = moveDir * maxSpd;
      if (cat.vx < targetVx) {
        cat.vx = cat.vx + accel > targetVx ? targetVx : cat.vx + accel;
      } else if (cat.vx > targetVx) {
        cat.vx = cat.vx - accel < targetVx ? targetVx : cat.vx - accel;
      }
    } else {
      if (cat.vx > 0) {
        cat.vx = cat.vx - decel < 0 ? 0 : cat.vx - decel;
      } else if (cat.vx < 0) {
        cat.vx = cat.vx + decel > 0 ? 0 : cat.vx + decel;
      }
    }

    // Coyote & Jump Buffer Timers
    if (cat.grounded) {
      cat.coyoteTimer = COYOTE_FRAMES;
    } else if (cat.coyoteTimer > 0) {
      cat.coyoteTimer--;
    }

    if (justJump) {
      cat.jumpBufferTimer = JUMP_BUFFER_FRAMES;
    } else if (cat.jumpBufferTimer > 0) {
      cat.jumpBufferTimer--;
    }

    // Execute Jump or Swim Stroke
    if (cat.inWater) {
      if (justJump) {
        cat.vy = JUMP_VEL_SWIM;
        cat.jumpBufferTimer = 0;
        state.events |= c === 0 ? EVT_CAT0_JUMP : EVT_CAT1_JUMP;
      }
    } else if (cat.jumpBufferTimer > 0 && cat.coyoteTimer > 0) {
      cat.vy = carryingNow ? JUMP_VEL_CARRY : JUMP_VEL;
      cat.grounded = false;
      cat.onCat = false;
      cat.coyoteTimer = 0;
      cat.jumpBufferTimer = 0;
      state.events |= c === 0 ? EVT_CAT0_JUMP : EVT_CAT1_JUMP;
    }

    // Variable Jump Height on early button release
    if ((btns & BTN_JUMP) === 0 && cat.vy < -24 && !cat.inWater) {
      cat.vy = cat.vy >> 1;
    }

    // Gravity & Wind Updrafts
    if (isInWind(level, cat.x, cat.y, CAT_W, CAT_H)) {
      cat.vy += WIND_ACCEL_Y;
      if (cat.vy < WIND_MAX_RISE_CAT) cat.vy = WIND_MAX_RISE_CAT;
    } else if (cat.inWater) {
      cat.vy += GRAVITY_WATER;
      if (cat.vy > MAX_WATER_SINK) cat.vy = MAX_WATER_SINK;
    } else {
      cat.vy += GRAVITY;
      if (cat.vy > MAX_FALL_SPEED) cat.vy = MAX_FALL_SPEED;
    }

    // Inherit moving raft velocity or bottom-cat stack velocity!
    let rideDx = getStandingRaftCarryDx(state.rafts, cat.x, cat.y, CAT_W, CAT_H);
    if (cat.onCat && other.carriedBy === HOLDER_NONE) {
      rideDx += other.vx;
    }

    const hRes = moveHorizontal(
      level,
      state.gates,
      cat.x,
      cat.y,
      CAT_W,
      CAT_H,
      cat.vx + rideDx,
    );
    cat.x = hRes.x;
    if (hRes.hit) cat.vx = 0;

    const prevY = cat.y;
    const vRes = moveVertical(
      level,
      state.gates,
      state.rafts,
      cat.x,
      cat.y,
      CAT_W,
      CAT_H,
      cat.vy,
    );
    cat.y = vRes.y;
    cat.grounded = vRes.grounded;
    cat.onCat = false;
    if (vRes.grounded || vRes.hitCeiling) {
      cat.vy = 0;
    }

    // Cat-on-Cat Stacking Check (stand atop your partner's head!)
    if (
      !cat.grounded &&
      cat.vy >= 0 &&
      other.carriedBy === HOLDER_NONE &&
      cat.carryingCat === HOLDER_NONE &&
      !other.onCat
    ) {
      const horizOverlap =
        cat.x + CAT_W > other.x + 3 * SUB && cat.x < other.x + CAT_W - 3 * SUB;
      const prevBottom = prevY + CAT_H;
      const newBottom = cat.y + CAT_H;
      if (horizOverlap && prevBottom <= other.y + 5 * SUB && newBottom >= other.y) {
        cat.y = other.y - CAT_H;
        cat.vy = 0;
        cat.grounded = true;
        cat.onCat = true;
      }
    }

    // Bramble Spike Hazard Check on Cat
    if (checkSpikeOverlap(level, cat.x, cat.y, CAT_W, CAT_H)) {
      if (state.egg.holder === c) {
        shatterEgg(state);
        return;
      } else {
        // Forgiving partner respawn: pop back to checkpoint spawn safely!
        const cp = level.checkpoints[state.activeCheckpoint];
        cat.x = c === 0 ? cp.spawn0X : cp.spawn1X;
        cat.y = c === 0 ? cp.spawn0Y : cp.spawn1Y;
        cat.vx = 0;
        cat.vy = 0;
        state.events |= EVT_SPLASH;
      }
    }

    // Animation Selection
    cat.animTick++;
    if (cat.inWater) {
      cat.anim = ANIM_SWIM;
    } else if (!cat.grounded) {
      cat.anim = cat.vy < 0 ? ANIM_JUMP : ANIM_FALL;
    } else if (cat.vx !== 0) {
      cat.anim = ANIM_RUN;
    } else {
      cat.anim = ANIM_IDLE;
    }

    cat.prevButtons = btns;
  }

  // =========================================================================
  // 3. STEP THE FRAGILE STARLIGHT EGG
  // =========================================================================
  const egg = state.egg;
  egg.wobbleTick++;

  if (egg.holder === HOLDER_CAT0 || egg.holder === HOLDER_CAT1) {
    const carrier = state.cats[egg.holder];
    egg.x = carrier.x + ((CAT_W - EGG_W) >> 1);
    egg.y = carrier.y - EGG_H;
    egg.vx = carrier.vx;
    egg.vy = carrier.vy;
    egg.grounded = false;
    egg.inWaterTicks = 0;
  } else {
    // Passive Mid-Air Catch Assist for smooth mobile co-op!
    if (egg.airborneFromThrow) {
      for (let c = 0; c < 2; c++) {
        const cat = state.cats[c];
        if (
          cat.carriedBy === HOLDER_NONE &&
          cat.carryingCat === HOLDER_NONE &&
          !cat.inWater &&
          cat.throwCooldown === 0 &&
          (egg.lastThrower !== c || egg.vy > 8)
        ) {
          const dx = Math.abs(cat.x + (CAT_W >> 1) - (egg.x + (EGG_W >> 1)));
          const dy = Math.abs(cat.y + (CAT_H >> 1) - (egg.y + (EGG_H >> 1)));
          if (dx <= 14 * SUB && dy <= 15 * SUB) {
            egg.holder = c;
            if (egg.lastThrower !== c) {
              state.midAirCatches++;
              state.events |= EVT_MIDAIR_CATCH;
            } else {
              state.events |= EVT_GRAB;
            }
            egg.airborneFromThrow = false;
            egg.inWaterTicks = 0;
            break;
          }
        }
      }
    }

    if (egg.holder === HOLDER_NONE) {
      const eggInWater = checkWaterOverlap(level, egg.x, egg.y, EGG_W, EGG_H);
      if (eggInWater) {
        if (egg.inWaterTicks === 0) state.events |= EVT_SPLASH;
        egg.inWaterTicks++;
        // Bob gently on water surface briefly before cracking/sinking!
        egg.vx = (egg.vx * 7) >> 3;
        egg.vy = egg.vy > 6 ? 6 : egg.vy - 1;
        if (egg.inWaterTicks >= EGG_WATER_FLOAT_LIMIT) {
          shatterEgg(state);
          return;
        }
      } else {
        egg.inWaterTicks = 0;
        if (isInWind(level, egg.x, egg.y, EGG_W, EGG_H)) {
          egg.vy += WIND_ACCEL_Y;
          if (egg.vy < WIND_MAX_RISE_EGG) egg.vy = WIND_MAX_RISE_EGG;
          // Gentle horizontal centering drift inside wind updraft
          egg.vx = (egg.vx * 15) >> 4;
        } else {
          egg.vy += EGG_GRAVITY;
          if (egg.vy > EGG_MAX_FALL) egg.vy = EGG_MAX_FALL;
        }
      }

      if (egg.grounded) {
        if (egg.vx > 0) egg.vx = egg.vx - 3 < 0 ? 0 : egg.vx - 3;
        else if (egg.vx < 0) egg.vx = egg.vx + 3 > 0 ? 0 : egg.vx + 3;
      }

      const raftDx = getStandingRaftCarryDx(state.rafts, egg.x, egg.y, EGG_W, EGG_H);
      const eh = moveHorizontal(
        level,
        state.gates,
        egg.x,
        egg.y,
        EGG_W,
        EGG_H,
        egg.vx + raftDx,
      );
      egg.x = eh.x;
      if (eh.hit) {
        egg.vx = -(egg.vx >> 1);
      }

      const impactVy = egg.vy;
      const ev = moveVertical(
        level,
        state.gates,
        state.rafts,
        egg.x,
        egg.y,
        EGG_W,
        EGG_H,
        egg.vy,
      );
      egg.y = ev.y;

      if (ev.grounded) {
        egg.airborneFromThrow = false;
        if (!egg.grounded && impactVy >= EGG_CRACK_IMPACT_VY) {
          // Landing on soft Moss Cushion protects the egg completely!
          if (ev.landedTile !== TILE_MOSS_CUSHION) {
            crackOrShatterEgg(state);
            if (state.egg.state === EGG_SHATTERED) return;
          }
          // Small cute bounce
          egg.vy = -18;
          egg.grounded = false;
        } else {
          egg.vy = 0;
          egg.grounded = true;
        }
      } else {
        egg.grounded = false;
        if (ev.hitCeiling) egg.vy = 0;
      }

      if (checkSpikeOverlap(level, egg.x, egg.y, EGG_W, EGG_H)) {
        shatterEgg(state);
        return;
      }
    }
  }

  // =========================================================================
  // 4. COUPLE HUG & PURR MEND MECHANIC
  // =========================================================================
  const c0 = state.cats[0];
  const c1 = state.cats[1];
  const hugRequested = (inputs0 & BTN_HUG) !== 0 || (inputs1 & BTN_HUG) !== 0;
  const catsDistX = Math.abs(c0.x - c1.x);
  const catsDistY = Math.abs(c0.y - c1.y);

  if (
    hugRequested &&
    catsDistX <= HUG_RANGE_SUB &&
    catsDistY <= 16 * SUB &&
    c0.grounded &&
    c1.grounded
  ) {
    if (!c0.hugging || !c1.hugging) {
      state.hugsShared++;
      state.events |= EVT_HUG_START;
    }
    c0.hugging = true;
    c1.hugging = true;
    c0.anim = ANIM_HUG;
    c1.anim = ANIM_HUG;
    c0.facing = c0.x <= c1.x ? 1 : -1;
    c1.facing = c0.x <= c1.x ? -1 : 1;

    // If Egg is Cracked and close to the hugging couple, purr-mend it!
    const midX = (c0.x + c1.x) >> 1;
    const midY = (c0.y + c1.y) >> 1;
    const eggNearCouple =
      egg.holder === HOLDER_CAT0 ||
      egg.holder === HOLDER_CAT1 ||
      (Math.abs(egg.x - midX) <= 32 * SUB && Math.abs(egg.y - midY) <= 24 * SUB);

    if (egg.state === EGG_CRACKED && eggNearCouple) {
      state.hugMendProgress++;
      if (state.hugMendProgress >= HUG_MEND_TICKS) {
        egg.state = EGG_INTACT;
        state.hugMendProgress = 0;
        state.cracksMended++;
        state.events |= EVT_EGG_MEND;
      }
    }
  } else {
    c0.hugging = false;
    c1.hugging = false;
    if (state.hugMendProgress > 0) {
      state.hugMendProgress--;
    }
  }

  // =========================================================================
  // 5. CHECKPOINT ACTIVATION & SACRED SHRINE VICTORY
  // =========================================================================
  for (let i = state.activeCheckpoint + 1; i < level.checkpoints.length; i++) {
    const cp = level.checkpoints[i];
    const cpX = cp.tileX * TILE_SUB;
    const cpY = cp.tileY * TILE_SUB;
    if (Math.abs(egg.x - cpX) <= 32 * SUB && Math.abs(egg.y - cpY) <= 36 * SUB) {
      state.activeCheckpoint = i;
      if (egg.state === EGG_CRACKED) {
        egg.state = EGG_INTACT;
        state.cracksMended++;
      }
      state.events |= EVT_CHECKPOINT;
    }
  }

  // Victory Check: Both Cats + Egg together at the Sacred Moonlit Nest!
  const goalRangeX = 38 * SUB;
  const goalRangeY = 34 * SUB;
  if (
    Math.abs(c0.x + (CAT_W >> 1) - level.goalX) <= goalRangeX &&
    Math.abs(c0.y + CAT_H - level.goalY) <= goalRangeY &&
    Math.abs(c1.x + (CAT_W >> 1) - level.goalX) <= goalRangeX &&
    Math.abs(c1.y + CAT_H - level.goalY) <= goalRangeY &&
    Math.abs(egg.x + (EGG_W >> 1) - level.goalX) <= goalRangeX &&
    Math.abs(egg.y + EGG_H - level.goalY) <= goalRangeY
  ) {
    state.completed = true;
    state.completionTick = state.tick;
    egg.holder = HOLDER_NONE;
    egg.x = level.goalX - (EGG_W >> 1);
    egg.y = level.goalY - EGG_H;
    egg.vx = 0;
    egg.vy = 0;
    egg.state = EGG_HATCHED;
    state.events |= EVT_VICTORY;
  }
}
