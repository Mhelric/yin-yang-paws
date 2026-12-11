// ============================================================================
// Coordinate system
// ============================================================================
// Logical view height is fixed at 270 px; width adapts per device (432..600).
// The sim never depends on the view size (each phone renders its own camera).
export const VIEW_H = 270;
export const VIEW_W_MIN = 432;
export const VIEW_W_MAX = 600;
export const VIEW_W_DEFAULT = 480;

export const TILE_SIZE = 16;
export const SUB = 16; // 1 px = 16 subpixels (integer math, zero float drift)
export const TILE_SUB = TILE_SIZE * SUB; // 256 subpixels per tile
export const TILE_SHIFT = 8; // subpixel >> 8 = tile index

export const SIM_HZ = 60;

// ============================================================================
// Tiles
// ============================================================================
export const T_EMPTY = 0;
export const T_EARTH = 1; // grassy ground (look depends on zone theme)
export const T_STONE = 2; // rock / cave stone
export const T_BRICK = 3; // temple brick
export const T_WOOD = 4; // wooden solid (bridges, houses)
export const T_PLAT = 5; // one-way bamboo platform
export const T_WATER = 6;
export const T_THORN = 7; // brambles: bubble the cat, crack the egg
export const T_MOSS = 8; // soft solid: egg never cracks, cats never splat
export const T_INK = 9; // solid only for Melmel (black cat, slot 0) and the egg
export const T_PAPER = 10; // solid only for Jaijai (white cat, slot 1) and the egg

// ============================================================================
// Input bits (1 byte per frame per player)
// ============================================================================
export const BTN_LEFT = 1 << 0;
export const BTN_RIGHT = 1 << 1;
export const BTN_JUMP = 1 << 2;
export const BTN_ACTION = 1 << 3; // grab / hold-to-aim / throw
export const BTN_PURR = 1 << 4; // tap = boop, hold = hug
export const BTN_UP = 1 << 5;
export const BTN_DOWN = 1 << 6;
/** @deprecated alias kept for older call sites */
export const BTN_HUG = BTN_PURR;

// One-shot commands (second input byte)
export const CMD_NONE = 0;
export const CMD_BUBBLE = 1; // float to partner
export const CMD_RESTART_LANTERN = 2; // both cats + egg back to last lantern
export const CMD_RESTART_ALL = 3; // full level restart (victory screen)

// ============================================================================
// Cat physics (subpixels per 60 Hz tick)
// ============================================================================
export const CAT_W_PX = 12;
export const CAT_H_PX = 14;
export const CAT_W = CAT_W_PX * SUB;
export const CAT_H = CAT_H_PX * SUB;

export const CAT_MAX_SPEED = 28; // 1.75 px/tick
export const CAT_CARRY_SPEED = 22;
export const CAT_SWIM_SPEED = 18;
export const CAT_ACCEL_GROUND = 6;
export const CAT_DECEL_GROUND = 8;
export const CAT_ACCEL_AIR = 4;
export const CAT_DECEL_AIR = 2;

export const GRAVITY = 3;
export const GRAVITY_APEX = 2; // gentle hang near the top of a held jump
export const GRAVITY_WATER = 1;
export const MAX_FALL_SPEED = 62;
export const MAX_WATER_SINK = 12;

export const JUMP_VEL = -74; // ~3.4 tile apex
export const JUMP_VEL_CARRY = -61; // ~2.4 tile apex
export const JUMP_VEL_SWIM = -46;
export const COYOTE_FRAMES = 7;
export const JUMP_BUFFER_FRAMES = 8;

export const AIM_HOLD_THRESHOLD = 10; // hold grab this long -> aim mode (plant feet, show arc)
export const AIM_REPEAT_TICKS = 12;
export const AIM_ANGLES = 5; // 0 lob .. 4 straight up
export const AIM_DEFAULT = 2;

// Egg throw arcs per aim angle [vx, vy]
export const EGG_THROW_VX = [16, 30, 28, 17, 0];
export const EGG_THROW_VY = [-38, -46, -60, -70, -74];
// Partner toss arcs per aim angle [vx, vy]
export const CAT_THROW_VX = [22, 44, 40, 24, 0];
export const CAT_THROW_VY = [-50, -62, -74, -82, -86];

export const THROW_NO_AUTOCATCH_TICKS = 12; // fixes "partner steals the pass"
export const THROW_COOLDOWN = 14;

export const SPLAT_FALL_PX = 104; // > 6.5 tiles of falling = pancake
export const SPLAT_TICKS = 26;
export const BOOP_MAX_HOLD = 10; // purr pressed shorter than this = boop
export const BOOP_RANGE_SUB = 22 * SUB;
export const BOOP_PUSH = 22;
export const HUG_RANGE_SUB = 24 * SUB;
export const HUG_MEND_TICKS = 90;
export const BUBBLE_SPEED = 26; // subpixels/tick
export const BUBBLE_MIN_TICKS = 40;

// ============================================================================
// Egg
// ============================================================================
export const EGG_W_PX = 10;
export const EGG_H_PX = 12;
export const EGG_W = EGG_W_PX * SUB;
export const EGG_H = EGG_H_PX * SUB;
export const EGG_GRAVITY = 2;
export const EGG_MAX_FALL = 52;
export const EGG_CRACK_FALL_PX = 120; // egg cracks only when it falls more than 7.5 tiles (throws never crack it)
export const EGG_WATER_TICKS = 180; // floating this long -> bubbles back to a cat (no damage)
export const EGG_LONELY_TICKS = 600; // 10 s alone -> starts hopping toward the nearest cat
export const EGG_HOP_EVERY = 70;
export const SHATTER_RESPAWN_TICKS = 50;

export const EGG_INTACT = 0;
export const EGG_CRACKED = 1;
export const EGG_SHATTERED = 2;
export const EGG_HATCHED = 3;

export const HOLDER_NONE = 255;
export const HOLDER_CAT0 = 0;
export const HOLDER_CAT1 = 1;
export const HOLDER_CROW = 2;
export const HOLDER_BUBBLE = 3;

// Wind
export const WIND_ACCEL_Y = -6;
export const WIND_MAX_RISE_CAT = -40;
export const WIND_MAX_RISE_EGG = -36;

// ============================================================================
// Animation ids (sim-chosen, renderer-interpreted)
// ============================================================================
export const ANIM_IDLE = 0;
export const ANIM_RUN = 1;
export const ANIM_JUMP = 2;
export const ANIM_FALL = 3;
export const ANIM_SWIM = 4;
export const ANIM_HUG = 5;
export const ANIM_VICTORY = 6;
export const ANIM_SPLAT = 7;
export const ANIM_AIM = 8;
export const ANIM_CARRIED = 9;
export const ANIM_BUBBLE = 10;
export const ANIM_BOOP = 11;
export const ANIM_SLEEP = 12;

// Emotes (sent outside the sim)
export const EMOTE_NONE = 0;
export const EMOTE_HERE = 1;
export const EMOTE_CATCH = 2;
export const EMOTE_HEART = 3;
export const EMOTE_PANIC = 4;
export const EMOTE_WAIT = 5;
export const EMOTE_GO = 6;

// ============================================================================
// Events (two 32-bit words per tick; used for SFX/VFX only)
// ============================================================================
export const EV_JUMP0 = 1 << 0;
export const EV_JUMP1 = 1 << 1;
export const EV_LAND0 = 1 << 2;
export const EV_LAND1 = 1 << 3;
export const EV_SPLAT0 = 1 << 4;
export const EV_SPLAT1 = 1 << 5;
export const EV_GRAB = 1 << 6;
export const EV_THROW = 1 << 7;
export const EV_CATCH = 1 << 8; // mid-air catch from partner
export const EV_CRACK = 1 << 9;
export const EV_SHATTER = 1 << 10;
export const EV_MEND = 1 << 11;
export const EV_CHECKPOINT = 1 << 12;
export const EV_PLATE_ON = 1 << 13;
export const EV_DOOR = 1 << 14;
export const EV_SPLASH = 1 << 15;
export const EV_HUG = 1 << 16;
export const EV_BOOP = 1 << 17;
export const EV_BUBBLE = 1 << 18;
export const EV_POP = 1 << 19;
export const EV_FISH = 1 << 20;
export const EV_BELL = 1 << 21;
export const EV_SEESAW = 1 << 22;
export const EV_CRUMBLE = 1 << 23;
export const EV_SWAP = 1 << 24;
export const EV_LANTERN = 1 << 25;
export const EV_PHOTO = 1 << 26;
export const EV_EGG_HOP = 1 << 27;
export const EV_VICTORY = 1 << 28;
export const EV_RESET = 1 << 29;
export const EV_STEP0 = 1 << 30;
export const EV_STEP1 = (1 << 31) >>> 0;

export const EV2_CROW_CAW = 1 << 0;
export const EV2_CROW_DIVE = 1 << 1;
export const EV2_CROW_STUN = 1 << 2;
export const EV2_CROW_SNATCH = 1 << 3;
export const EV2_CROW_DEFEAT = 1 << 4;
export const EV2_CROW_BONK = 1 << 5;
export const EV2_PULLEY = 1 << 6;
export const EV2_SINK = 1 << 7;
export const EV2_TOSS_CAT = 1 << 8;
export const EV2_DROP = 1 << 9;
export const EV2_HATCH_START = 1 << 10;
export const EV2_EGG_DIZZY = 1 << 11;
export const EV2_ZONE = 1 << 12;
export const EV2_LADDER = 1 << 13;
