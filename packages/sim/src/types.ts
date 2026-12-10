export interface CatState {
  id: 0 | 1; // 0 = Black Cat (Yin), 1 = White Cat (Yang)
  x: number; // subpixels (top-left of hitbox)
  y: number; // subpixels
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  inWater: boolean;
  onCat: boolean; // True when stacked atop partner's head!
  carriedBy: number; // HOLDER_NONE, 0, or 1
  carryingCat: number; // HOLDER_NONE, 0, or 1
  coyoteTimer: number;
  jumpBufferTimer: number;
  actionHoldTicks: number;
  prevButtons: number;
  anim: number;
  animTick: number;
  hugging: boolean;
  throwCooldown: number;
}

export interface EggState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: number; // EGG_INTACT | EGG_CRACKED | EGG_SHATTERED | EGG_HATCHED
  holder: number; // HOLDER_NONE | HOLDER_CAT0 | HOLDER_CAT1
  lastThrower: number; // Tracked for Mid-Air Catch combo detection!
  airborneFromThrow: boolean;
  grounded: boolean;
  inWaterTicks: number;
  shatterTimer: number;
  mendTicks: number;
  wobbleTick: number;
}

export interface CheckpointDef {
  id: number;
  tileX: number;
  tileY: number;
  spawn0X: number; // subpixels
  spawn0Y: number;
  spawn1X: number;
  spawn1Y: number;
  eggSpawnX: number;
  eggSpawnY: number;
}

export interface WindZoneDef {
  x: number; // subpixels
  y: number;
  w: number;
  h: number;
}

export interface PlateDef {
  id: number;
  x: number; // subpixels
  y: number;
  w: number;
  requiredWeight: number; // 1 = one cat or egg, 2 = cat+egg or two cats
  latchesGateId: number; // -1 if momentary, >=0 if permanent latch
  drivesGateId: number; // >=0 for momentary gate/bridge
  drivesRaftId: number; // >=0 to power moving ferry raft
}

export interface GateState {
  id: number;
  x: number; // subpixels
  yClosed: number;
  yOpen: number;
  y: number; // current subpixel y
  w: number;
  h: number;
  latched: boolean;
  active: boolean;
}

export interface RaftState {
  id: number;
  xStart: number;
  xEnd: number;
  x: number;
  y: number;
  vx: number; // delta x applied this tick so riders move seamlessly!
  w: number;
  h: number;
  powered: boolean;
}

export interface SignpostDef {
  tileX: number;
  tileY: number;
  lines: [string, string];
}

export interface LevelDef {
  width: number; // in tiles
  height: number; // in tiles
  tiles: Uint8Array;
  checkpoints: CheckpointDef[];
  windZones: WindZoneDef[];
  plates: PlateDef[];
  gates: Omit<GateState, "y" | "latched" | "active">[];
  rafts: Omit<RaftState, "x" | "vx" | "powered">[];
  goalX: number; // subpixels center of Sacred Nest
  goalY: number;
  signposts: SignpostDef[];
}

export interface WorldState {
  tick: number;
  cats: [CatState, CatState];
  egg: EggState;
  gates: GateState[];
  rafts: RaftState[];
  platePressed: Uint8Array; // length = level.plates.length
  activeCheckpoint: number;
  hugMendProgress: number; // 0..HUG_MEND_TICKS
  completed: boolean;
  completionTick: number;
  // Couple Expedition Stats
  midAirCatches: number;
  hugsShared: number;
  cracksMended: number;
  resetsCount: number;
  // Per-tick transient event bitflags (cleared at start of stepWorld)
  events: number;
}
