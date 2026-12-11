import {
  ANIM_IDLE,
  EGG_INTACT,
  HOLDER_NONE,
} from "./constants";
import type {
  BellState,
  BridgeState,
  CatState,
  CrowState,
  CrumbleState,
  DoorState,
  EggState,
  LanternState,
  LevelDef,
  MoverState,
  PulleyState,
  SeesawState,
  SinkState,
  TotemState,
  WorldState,
} from "./types";

// ----------------------------------------------------------------------------
// Key lists drive copy / checksum / serialization. Adding a field to a state
// interface without listing it here is caught by the compile-time checks below.
// ----------------------------------------------------------------------------
export const CAT_KEYS = [
  "x", "y", "vx", "vy", "facing", "grounded", "inWater", "onCat", "carriedBy",
  "carrying", "coyote", "jumpBuf", "actionHold", "aimAngle", "aimRepeat",
  "prevButtons", "anim", "animTick", "hugging", "purrHold", "throwCooldown",
  "splat", "bubble", "bubbleTicks", "airTopY", "groundRef", "idleTicks", "boops",
  "fish", "splats", "wasGrounded", "stepTick", "selfJump",
] as const satisfies readonly (keyof CatState)[];

export const EGG_KEYS = [
  "x", "y", "vx", "vy", "state", "holder", "lastThrower", "airborne", "noCatch",
  "grounded", "inWaterTicks", "shatterTimer", "aloneTicks", "hopTimer",
  "throwChain", "dizzy", "wobble", "groundRef", "bubbleTo", "heightScare", "topY",
] as const satisfies readonly (keyof EggState)[];

export const DOOR_KEYS = ["ox", "oy", "vx", "vy", "open"] as const satisfies readonly (keyof DoorState)[];
export const BRIDGE_KEYS = ["ext"] as const satisfies readonly (keyof BridgeState)[];
export const MOVER_KEYS = ["x", "y", "vx", "vy", "dir", "pause"] as const satisfies readonly (keyof MoverState)[];
export const PULLEY_KEYS = ["t", "vt"] as const satisfies readonly (keyof PulleyState)[];
export const SINK_KEYS = ["d", "vd"] as const satisfies readonly (keyof SinkState)[];
export const CRUMBLE_KEYS = ["phase", "timer"] as const satisfies readonly (keyof CrumbleState)[];
export const SEESAW_KEYS = ["tilt", "cool", "vyL", "vyR"] as const satisfies readonly (keyof SeesawState)[];
export const TOTEM_KEYS = ["cool"] as const satisfies readonly (keyof TotemState)[];
export const BELL_KEYS = ["ring", "rung"] as const satisfies readonly (keyof BellState)[];
export const LANTERN_KEYS = ["lit"] as const satisfies readonly (keyof LanternState)[];
export const CROW_KEYS = [
  "mode", "timer", "x", "y", "vx", "vy", "tx", "ty", "hp", "facing", "dives",
] as const satisfies readonly (keyof CrowState)[];

export const WORLD_SCALAR_KEYS = [
  "tick", "checkpoint", "fishMask", "fishOwner", "photos", "hugMend", "hugTicks",
  "completed", "completionTick", "catches", "hugs", "mends", "resets", "bubbles",
  "cracks", "throws",
] as const satisfies readonly (keyof WorldState)[];

// Compile-time exhaustiveness: every state key must appear in its key list.
type Missing<T, K extends readonly (keyof T)[]> = Exclude<keyof T, K[number]>;
type AssertNever<T extends never> = T;
export type _CatCheck = AssertNever<Missing<CatState, typeof CAT_KEYS>>;
export type _EggCheck = AssertNever<Missing<EggState, typeof EGG_KEYS>>;
export type _CrowCheck = AssertNever<Missing<CrowState, typeof CROW_KEYS>>;
export type _DoorCheck = AssertNever<Missing<DoorState, typeof DOOR_KEYS>>;
export type _MoverCheck = AssertNever<Missing<MoverState, typeof MOVER_KEYS>>;
export type _SeesawCheck = AssertNever<Missing<SeesawState, typeof SEESAW_KEYS>>;
export type _WorldCheck = AssertNever<
  Exclude<
    Missing<WorldState, typeof WORLD_SCALAR_KEYS>,
    | "cats" | "egg" | "doors" | "bridges" | "movers" | "pulleys" | "sinks" | "crumbles"
    | "seesaws" | "totems" | "bells" | "lanterns" | "crow" | "signals" | "latched"
    | "plates" | "events" | "events2" | "evFish" | "evPhoto" | "evBell"
  >
>;

function makeCat(x: number, y: number, facing: number): CatState {
  return {
    x, y, vx: 0, vy: 0, facing, grounded: 0, inWater: 0, onCat: 0,
    carriedBy: HOLDER_NONE, carrying: HOLDER_NONE, coyote: 0, jumpBuf: 0,
    actionHold: 0, aimAngle: 2, aimRepeat: 0, prevButtons: 0, anim: ANIM_IDLE,
    animTick: 0, hugging: 0, purrHold: 0, throwCooldown: 0, splat: 0, bubble: 0,
    bubbleTicks: 0, airTopY: y, groundRef: 0, idleTicks: 0, boops: 0, fish: 0,
    splats: 0, wasGrounded: 0, stepTick: 0, selfJump: 0,
  };
}

function makeEgg(x: number, y: number): EggState {
  return {
    x, y, vx: 0, vy: 0, state: EGG_INTACT, holder: HOLDER_NONE,
    lastThrower: HOLDER_NONE, airborne: 0, noCatch: 0, grounded: 0, inWaterTicks: 0,
    shatterTimer: 0, aloneTicks: 0, hopTimer: 0, throwChain: 0, dizzy: 0, wobble: 0,
    groundRef: 0, bubbleTo: 0, heightScare: 0, topY: y,
  };
}

export function createWorldState(level: LevelDef, checkpoint = 0): WorldState {
  const cp = level.checkpoints[checkpoint] ?? level.checkpoints[0];
  const world: WorldState = {
    tick: 0,
    cats: [makeCat(cp.spawn0X, cp.spawn0Y, 1), makeCat(cp.spawn1X, cp.spawn1Y, -1)],
    egg: makeEgg(cp.eggX, cp.eggY),
    doors: level.doors.map(() => ({ ox: 0, oy: 0, vx: 0, vy: 0, open: 0 })),
    bridges: level.bridges.map(() => ({ ext: 0 })),
    movers: level.movers.map((m) => ({ x: m.x, y: m.y, vx: 0, vy: 0, dir: 1, pause: 0 })),
    pulleys: level.pulleys.map(() => ({ t: 0, vt: 0 })),
    sinks: level.sinks.map(() => ({ d: 0, vd: 0 })),
    crumbles: level.crumbles.map(() => ({ phase: 0, timer: 0 })),
    seesaws: level.seesaws.map(() => ({ tilt: -1, cool: 0, vyL: 0, vyR: 0 })),
    totems: level.totems.map(() => ({ cool: 0 })),
    bells: level.bells.map(() => ({ ring: 0, rung: 0 })),
    lanterns: level.lanterns.map(() => ({ lit: 0 })),
    crow: {
      mode: 0, timer: 0,
      x: level.crow ? level.crow.perchX : 0,
      y: level.crow ? level.crow.perchY : 0,
      vx: 0, vy: 0, tx: 0, ty: 0, hp: level.crow ? level.crow.bells.length : 0,
      facing: -1, dives: 0,
    },
    signals: new Uint8Array(Math.max(1, level.channels.length)),
    latched: new Uint8Array(Math.max(1, level.channels.length)),
    plates: new Uint8Array(Math.max(1, level.plates.length)),
    checkpoint: cp === level.checkpoints[checkpoint] ? checkpoint : 0,
    fishMask: 0,
    fishOwner: 0,
    photos: 0,
    hugMend: 0,
    hugTicks: 0,
    completed: 0,
    completionTick: 0,
    catches: 0,
    hugs: 0,
    mends: 0,
    resets: 0,
    bubbles: 0,
    cracks: 0,
    throws: 0,
    events: 0,
    events2: 0,
    evFish: -1,
    evPhoto: -1,
    evBell: -1,
  };
  if (checkpoint > 0) {
    applyCheckpointProgress(world, level, checkpoint);
  }
  return world;
}

/**
 * When starting (or resuming) from a later lantern, everything a couple must
 * have done to get there is considered done: latch every channel used by
 * triggers located before that lantern, and light earlier lanterns.
 */
export function applyCheckpointProgress(world: WorldState, level: LevelDef, checkpoint: number): void {
  const cpX = level.checkpoints[checkpoint].x;
  const latchIfBefore = (x: number, ch: number): void => {
    if (ch >= 0 && x < cpX) world.latched[ch] = 1;
  };
  for (const p of level.plates) if (p.latch) latchIfBefore(p.x, p.ch);
  for (const t of level.triggers) if (t.latch) latchIfBefore(t.x, t.ch);
  for (const h of level.hugZones) latchIfBefore(h.x, h.ch);
  for (let i = 0; i < level.bells.length; i++) {
    const b = level.bells[i];
    if (b.x < cpX && (!level.crow || level.crow.bells.indexOf(i) < 0)) {
      latchIfBefore(b.x, b.ch);
      world.bells[i].rung = 1;
    }
  }
  for (let i = 0; i < level.lanterns.length; i++) {
    const l = level.lanterns[i];
    if (l.x < cpX) {
      world.lanterns[i].lit = 1;
      latchIfBefore(l.x, l.ch);
    }
  }
  world.signals.set(world.latched);
}

function copyKeys<T>(src: T, dst: T, keys: readonly (keyof T)[]): void {
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    dst[k] = src[k];
  }
}

function copyArr<T>(src: T[], dst: T[], keys: readonly (keyof T)[]): void {
  for (let i = 0; i < src.length; i++) copyKeys(src[i], dst[i], keys);
}

/** Allocation-free deep copy (used every frame by rollback). */
export function copyWorldState(src: WorldState, dst: WorldState): void {
  copyKeys(src, dst, WORLD_SCALAR_KEYS);
  copyKeys(src.cats[0], dst.cats[0], CAT_KEYS);
  copyKeys(src.cats[1], dst.cats[1], CAT_KEYS);
  copyKeys(src.egg, dst.egg, EGG_KEYS);
  copyArr(src.doors, dst.doors, DOOR_KEYS);
  copyArr(src.bridges, dst.bridges, BRIDGE_KEYS);
  copyArr(src.movers, dst.movers, MOVER_KEYS);
  copyArr(src.pulleys, dst.pulleys, PULLEY_KEYS);
  copyArr(src.sinks, dst.sinks, SINK_KEYS);
  copyArr(src.crumbles, dst.crumbles, CRUMBLE_KEYS);
  copyArr(src.seesaws, dst.seesaws, SEESAW_KEYS);
  copyArr(src.totems, dst.totems, TOTEM_KEYS);
  copyArr(src.bells, dst.bells, BELL_KEYS);
  copyArr(src.lanterns, dst.lanterns, LANTERN_KEYS);
  copyKeys(src.crow, dst.crow, CROW_KEYS);
  dst.signals.set(src.signals);
  dst.latched.set(src.latched);
  dst.plates.set(src.plates);
  dst.events = src.events;
  dst.events2 = src.events2;
  dst.evFish = src.evFish;
  dst.evPhoto = src.evPhoto;
  dst.evBell = src.evBell;
}

/** Visit every persistent integer of the world in a fixed order. */
export function visitWorldInts(w: WorldState, f: (v: number) => void): void {
  for (const k of WORLD_SCALAR_KEYS) f(w[k]);
  for (const c of w.cats) for (const k of CAT_KEYS) f(c[k]);
  for (const k of EGG_KEYS) f(w.egg[k]);
  for (const s of w.doors) for (const k of DOOR_KEYS) f(s[k]);
  for (const s of w.bridges) for (const k of BRIDGE_KEYS) f(s[k]);
  for (const s of w.movers) for (const k of MOVER_KEYS) f(s[k]);
  for (const s of w.pulleys) for (const k of PULLEY_KEYS) f(s[k]);
  for (const s of w.sinks) for (const k of SINK_KEYS) f(s[k]);
  for (const s of w.crumbles) for (const k of CRUMBLE_KEYS) f(s[k]);
  for (const s of w.seesaws) for (const k of SEESAW_KEYS) f(s[k]);
  for (const s of w.totems) for (const k of TOTEM_KEYS) f(s[k]);
  for (const s of w.bells) for (const k of BELL_KEYS) f(s[k]);
  for (const s of w.lanterns) for (const k of LANTERN_KEYS) f(s[k]);
  for (const k of CROW_KEYS) f(w.crow[k]);
  for (let i = 0; i < w.signals.length; i++) f(w.signals[i]);
  for (let i = 0; i < w.latched.length; i++) f(w.latched[i]);
  for (let i = 0; i < w.plates.length; i++) f(w.plates[i]);
}

/** Overwrite every persistent integer from a source of values (inverse of visit). */
export function loadWorldInts(w: WorldState, next: () => number): void {
  for (const k of WORLD_SCALAR_KEYS) w[k] = next();
  for (const c of w.cats) for (const k of CAT_KEYS) c[k] = next();
  for (const k of EGG_KEYS) w.egg[k] = next();
  for (const s of w.doors) for (const k of DOOR_KEYS) s[k] = next();
  for (const s of w.bridges) for (const k of BRIDGE_KEYS) s[k] = next();
  for (const s of w.movers) for (const k of MOVER_KEYS) s[k] = next();
  for (const s of w.pulleys) for (const k of PULLEY_KEYS) s[k] = next();
  for (const s of w.sinks) for (const k of SINK_KEYS) s[k] = next();
  for (const s of w.crumbles) for (const k of CRUMBLE_KEYS) s[k] = next();
  for (const s of w.seesaws) for (const k of SEESAW_KEYS) s[k] = next();
  for (const s of w.totems) for (const k of TOTEM_KEYS) s[k] = next();
  for (const s of w.bells) for (const k of BELL_KEYS) s[k] = next();
  for (const s of w.lanterns) for (const k of LANTERN_KEYS) s[k] = next();
  for (const k of CROW_KEYS) w.crow[k] = next();
  for (let i = 0; i < w.signals.length; i++) w.signals[i] = next();
  for (let i = 0; i < w.latched.length; i++) w.latched[i] = next();
  for (let i = 0; i < w.plates.length; i++) w.plates[i] = next();
}

/** 32-bit FNV-1a style checksum over the persistent state. */
export function worldChecksum(w: WorldState): number {
  let h = 0x811c9dc5 | 0;
  visitWorldInts(w, (v) => {
    h ^= v | 0;
    h = Math.imul(h, 0x01000193);
    h ^= (v / 4294967296) | 0; // high bits for large values
    h = Math.imul(h, 0x01000193);
  });
  return h >>> 0;
}

export function cloneWorld(level: LevelDef, src: WorldState): WorldState {
  const dst = createWorldState(level);
  copyWorldState(src, dst);
  return dst;
}
