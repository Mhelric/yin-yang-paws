// ============================================================================
// Static level definition (compiled once from ASCII zone maps)
// All positions are in SUBPIXELS unless the field name ends in "T" (tiles).
// ============================================================================

export type ZoneTheme = "meadow" | "creek" | "grove" | "ravine" | "caves" | "temple" | "summit";

export interface ZoneDef {
  id: number;
  key: ZoneTheme;
  name: string;
  x0T: number; // first tile column (inclusive)
  x1T: number; // last tile column (inclusive)
  camTopT: number; // camera clamp top (tile row)
  camBottomT: number; // camera clamp bottom (tile row, exclusive)
}

export interface CheckpointDef {
  x: number; // lantern base (center x, top of ground y)
  y: number;
  spawn0X: number;
  spawn0Y: number;
  spawn1X: number;
  spawn1Y: number;
  eggX: number;
  eggY: number;
}

export interface WindDef {
  x: number;
  y: number;
  w: number;
  h: number;
  need: number[]; // channels that must be on (empty = always blowing)
}

export interface PlateDef {
  x: number;
  y: number; // surface y (top of the tile the plate sits on)
  w: number;
  weight: number; // 1 = one cat or the egg, 2 = two things
  ch: number;
  latch: boolean;
}

export interface TriggerDef {
  x: number;
  y: number;
  w: number;
  h: number;
  who: 0 | 1 | 2; // 0 any cat, 1 both cats, 2 egg
  ch: number;
  latch: boolean;
}

export interface HugZoneDef {
  x: number;
  y: number;
  w: number;
  h: number;
  ch: number; // -1 none
  photo: number; // -1 none, else photo index 0..7
}

export interface BellDef {
  x: number; // center
  y: number;
  ch: number;
}

export type DoorSkin = "stone" | "temple" | "bamboo" | "snail" | "gate";

export interface DoorDef {
  x: number;
  y: number;
  w: number;
  h: number;
  dx: number; // open offset
  dy: number;
  speed: number;
  need: number[];
  skin: DoorSkin;
}

export interface BridgeDef {
  x: number;
  y: number; // top row y
  w: number;
  rows: number;
  gap: number; // subpixels between rows
  need: number[];
  skin: "ladder" | "bridge";
}

export interface MoverDef {
  x: number;
  y: number;
  w: number;
  h: number;
  x2: number;
  y2: number;
  speed: number;
  mode: 0 | 1 | 2; // 0 = go to B while powered, 1 = loop forever, 2 = go to B once latched
  need: number[];
  pause: number; // ticks to wait at each end (loop mode)
  skin: "raft" | "lift" | "cloud";
}

export interface PulleyDef {
  lx: number;
  rx: number;
  y: number; // rest top y of both pads
  w: number;
  range: number; // max travel either way
  speed: number;
}

export interface SinkDef {
  x: number;
  y: number;
  w: number;
  depth: number;
}

export interface CrumbleDef {
  x: number;
  y: number;
  w: number;
}

export interface SeesawDef {
  x: number; // pivot center
  y: number; // pivot top (plank rests here at center)
  half: number; // half length of plank
}

export interface TotemDef {
  x: number;
  y: number; // base (ground) y, center x
}

export interface LanternDef {
  x: number;
  y: number;
  ch: number; // -1 none
}

export interface FishDef {
  x: number;
  y: number;
}

export interface SignDef {
  x: number;
  y: number;
  icon: string; // pictogram key (renderer)
  text: string;
}

export interface DecorDef {
  x: number;
  y: number;
  kind: string;
}

export interface CrowDef {
  arenaX0: number;
  arenaX1: number;
  arenaTop: number;
  groundY: number; // floor top in arena
  perchX: number;
  perchY: number;
  startCh: number;
  defeatCh: number;
  bells: number[]; // indices into bells[]
}

export interface LevelDef {
  width: number; // tiles
  height: number;
  tiles: Uint8Array;
  zones: ZoneDef[];
  channels: string[]; // channel names, index = channel id
  checkpoints: CheckpointDef[];
  winds: WindDef[];
  plates: PlateDef[];
  triggers: TriggerDef[];
  hugZones: HugZoneDef[];
  bells: BellDef[];
  doors: DoorDef[];
  bridges: BridgeDef[];
  movers: MoverDef[];
  pulleys: PulleyDef[];
  sinks: SinkDef[];
  crumbles: CrumbleDef[];
  seesaws: SeesawDef[];
  totems: TotemDef[];
  lanterns: LanternDef[];
  fish: FishDef[];
  signs: SignDef[];
  decor: DecorDef[];
  crow: CrowDef | null;
  nestX: number;
  nestY: number;
  photoCount: number;
}

// ============================================================================
// Dynamic world state. EVERY field is a number (booleans are 0/1) so the
// state can be copied, checksummed and serialized generically by key lists.
// ============================================================================

export interface CatState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number; // 1 | -1
  grounded: number;
  inWater: number;
  onCat: number;
  carriedBy: number; // HOLDER_NONE | 0 | 1
  carrying: number; // partner slot being carried, or HOLDER_NONE
  coyote: number;
  jumpBuf: number;
  actionHold: number;
  aimAngle: number;
  aimRepeat: number;
  prevButtons: number;
  anim: number;
  animTick: number;
  hugging: number;
  purrHold: number;
  throwCooldown: number;
  splat: number;
  bubble: number;
  bubbleTicks: number;
  airTopY: number;
  groundRef: number; // 0 none, >0 dynamic platform id + 1
  idleTicks: number;
  boops: number;
  fish: number;
  splats: number;
  wasGrounded: number;
  stepTick: number;
  selfJump: number; // 1 while rising from our own jump (variable height applies)
}

export interface EggState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: number;
  holder: number;
  lastThrower: number;
  airborne: number; // in flight from a throw
  noCatch: number;
  grounded: number;
  inWaterTicks: number;
  shatterTimer: number;
  aloneTicks: number;
  hopTimer: number;
  throwChain: number;
  dizzy: number;
  wobble: number;
  groundRef: number;
  bubbleTo: number; // cat slot the egg bubble floats to
  heightScare: number;
  topY: number; // highest point since last resting (fall-height cracking)
}

export interface DoorState {
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  open: number;
}

export interface BridgeState {
  ext: number; // 0..rows*16 extension progress
}

export interface MoverState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: number; // 1 toward B, -1 toward A
  pause: number;
}

export interface PulleyState {
  t: number; // + = left pad lower
  vt: number;
}

export interface SinkState {
  d: number;
  vd: number;
}

export interface CrumbleState {
  phase: number; // 0 solid, 1 shaking, 2 fallen
  timer: number;
}

export interface SeesawState {
  tilt: number; // -1 left end down, +1 right end down
  cool: number;
  vyL: number; // vertical delta applied this tick (for riders)
  vyR: number;
}

export interface TotemState {
  cool: number;
}

export interface BellState {
  ring: number;
  rung: number;
}

export interface LanternState {
  lit: number;
}

export interface CrowState {
  mode: number; // 0 dormant, 1 perch, 2 telegraph, 3 dive, 4 recover, 5 stunned, 6 carry egg, 7 defeated/fly away, 8 chase loose egg
  timer: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  hp: number;
  facing: number;
  dives: number;
}

export interface WorldState {
  tick: number;
  cats: [CatState, CatState];
  egg: EggState;
  doors: DoorState[];
  bridges: BridgeState[];
  movers: MoverState[];
  pulleys: PulleyState[];
  sinks: SinkState[];
  crumbles: CrumbleState[];
  seesaws: SeesawState[];
  totems: TotemState[];
  bells: BellState[];
  lanterns: LanternState[];
  crow: CrowState;
  signals: Uint8Array;
  latched: Uint8Array;
  plates: Uint8Array;
  checkpoint: number;
  fishMask: number;
  fishOwner: number;
  photos: number;
  hugMend: number;
  hugTicks: number;
  completed: number;
  completionTick: number;
  catches: number;
  hugs: number;
  mends: number;
  resets: number;
  bubbles: number;
  cracks: number;
  throws: number;
  // transient (not serialized/checksummed)
  events: number;
  events2: number;
  evFish: number;
  evPhoto: number;
  evBell: number;
}
