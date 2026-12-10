// Viewport & Coordinate System (320x180 scales exact 3x to Galaxy J2 Pro 960x540)
export const VIEW_W = 320;
export const VIEW_H = 180;
export const TILE_SIZE = 16;
export const SUB = 16; // 1 pixel = 16 subpixels (integer math, zero float drift)
export const TILE_SUB = TILE_SIZE * SUB; // 256 subpixels per tile

export const SIM_HZ = 60;
export const SERVER_BROADCAST_EVERY = 3; // 60 / 3 = 20 Hz authoritative snapshots

// Tile IDs
export const TILE_EMPTY = 0;
export const TILE_GRASS_TOP = 1;
export const TILE_EARTH = 2;
export const TILE_STONE = 3;
export const TILE_BAMBOO_PLAT = 4; // One-way jump-through platform
export const TILE_WATER_TOP = 5;
export const TILE_WATER_DEEP = 6;
export const TILE_SPIKE = 7;
export const TILE_MOSS_CUSHION = 8; // Soft landing pad: egg never cracks here!

// Input Bitmask (1 byte)
export const BTN_LEFT = 1 << 0;
export const BTN_RIGHT = 1 << 1;
export const BTN_JUMP = 1 << 2;
export const BTN_ACTION = 1 << 3; // Grab / Carry / Aim & Throw
export const BTN_HUG = 1 << 4; // Hug / Purr / Heart

// Symmetric Cat Dimensions (in pixels & subpixels)
export const CAT_W_PX = 12;
export const CAT_H_PX = 14;
export const CAT_W = CAT_W_PX * SUB;
export const CAT_H = CAT_H_PX * SUB;

// Egg Dimensions
export const EGG_W_PX = 10;
export const EGG_H_PX = 12;
export const EGG_W = EGG_W_PX * SUB;
export const EGG_H = EGG_H_PX * SUB;

// Symmetric Cat Physics Constants (in subpixels per 60Hz tick)
export const CAT_MAX_SPEED = 28; // 1.75 px/tick (105 px/sec) -> ~5 tile solo jump gap
export const CAT_CARRY_SPEED = 22; // 1.375 px/tick -> ~3.4 tile carry jump gap
export const CAT_SWIM_SPEED = 19;
export const CAT_ACCEL_GROUND = 6;
export const CAT_DECEL_GROUND = 7;
export const CAT_ACCEL_AIR = 4;
export const CAT_DECEL_AIR = 2;

export const GRAVITY = 3;
export const GRAVITY_WATER = 1;
export const MAX_FALL_SPEED = 60; // 3.75 px/tick
export const MAX_WATER_SINK = 14;

export const JUMP_VEL = -74; // ~54 px (~3.37 tiles) solo apex; +14px cat-stack clears 4+ tiles!
export const JUMP_VEL_CARRY = -61; // ~37.8 px (~2.36 tiles) carry apex; cannot solo 3-tile (48px) terrace!
export const JUMP_VEL_SWIM = -44;
export const COYOTE_FRAMES = 7;
export const JUMP_BUFFER_FRAMES = 7;
export const AIM_HOLD_THRESHOLD = 9; // >=9 frames shows dotted trajectory arc

// Throw Velocities (subpixels/tick)
export const THROW_EGG_VX = 30; // ~7 tile horizontal arc over ~1.0s
export const THROW_EGG_VY = -60; // ~55 px (~3.45 tiles) arc height -> reaches 3-tile terraces!
export const THROW_EGG_UP_VY = -72; // ~80 px (~5.0 tiles) vertical pass to high cliffs!

export const THROW_CAT_VX = 44; // ~8 tile partner toss!
export const THROW_CAT_VY = -72; // ~3.5 tile partner toss height!
export const THROW_CAT_UP_VY = -78; // ~4.1 tile vertical partner boost!

// Egg Physics
export const EGG_GRAVITY = 2; // Slightly floatier than cats for heroic mid-air catches!
export const EGG_MAX_FALL = 50;
export const EGG_CRACK_IMPACT_VY = 38; // Hard drop threshold (>3.2 tiles onto hard ground)
export const EGG_WATER_FLOAT_LIMIT = 110; // ~1.8s floating before water crack/sink

// Wind Updraft Force
export const WIND_ACCEL_Y = -6;
export const WIND_MAX_RISE_CAT = -38;
export const WIND_MAX_RISE_EGG = -36;

// Hug / Purr Mend Duration
export const HUG_RANGE_SUB = 24 * SUB;
export const HUG_MEND_TICKS = 110; // ~1.83s of purr-hugging mends a cracked egg!
export const SHATTER_RESPAWN_TICKS = 32; // ~0.53s funny poof then 0ms reset

// Egg States
export const EGG_INTACT = 0;
export const EGG_CRACKED = 1;
export const EGG_SHATTERED = 2;
export const EGG_HATCHED = 3; // Level victory!

// Holder IDs
export const HOLDER_NONE = 255;
export const HOLDER_CAT0 = 0;
export const HOLDER_CAT1 = 1;

// Cat Animation Identifiers (packed for renderer)
export const ANIM_IDLE = 0;
export const ANIM_RUN = 1;
export const ANIM_JUMP = 2;
export const ANIM_FALL = 3;
export const ANIM_SWIM = 4;
export const ANIM_HUG = 5;
export const ANIM_VICTORY = 6;

// Emote / Ping Types
export const EMOTE_NONE = 0;
export const EMOTE_HERE = 1; // "Here! / Look!"
export const EMOTE_CATCH = 2; // "Catch!"
export const EMOTE_HEART = 3; // "Love / Purr"
export const EMOTE_PANIC = 4; // "Meow!! Panic!"

// Sim Event Bitflags (emitted per tick without allocations for SFX/VFX)
export const EVT_NONE = 0;
export const EVT_CAT0_JUMP = 1 << 0;
export const EVT_CAT1_JUMP = 1 << 1;
export const EVT_GRAB = 1 << 2;
export const EVT_THROW = 1 << 3;
export const EVT_MIDAIR_CATCH = 1 << 4;
export const EVT_EGG_CRACK = 1 << 5;
export const EVT_EGG_SHATTER = 1 << 6;
export const EVT_EGG_MEND = 1 << 7;
export const EVT_CHECKPOINT = 1 << 8;
export const EVT_SWITCH_OPEN = 1 << 9;
export const EVT_SPLASH = 1 << 10;
export const EVT_HUG_START = 1 << 11;
export const EVT_VICTORY = 1 << 12;

// Binary Protocol Opcodes
export const OP_C2S_INPUT = 0x01;
export const OP_S2C_SNAPSHOT = 0x02;
export const OP_PING_EMOTE = 0x03;
export const OP_ROOM_STATE = 0x04;
export const OP_RESTART_LEVEL = 0x05;
