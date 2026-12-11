import { compileLevel, type Ent, type ZoneSpec } from "./compile";
import type { LevelDef, ZoneTheme } from "./types";

/**
 * "The Long Way to the Moon Nest" — the demo level.
 *
 * Zones are authored with a tiny builder instead of hand-aligned ASCII so
 * puzzle geometry can be tuned by changing numbers. Coordinates:
 *   x = tile column from the zone's left edge
 *   h = height in tiles from the zone's bottom. A floor "at h" means solid
 *       tiles fill heights 0..h-1 and things stand on height h.
 *
 * Player capabilities (measured in test/caps.test.ts):
 *   solo jump 3 tiles · carrying the egg 2 tiles · head-stack 4 tiles
 *   partner toss 5 tiles · seesaw launch 6 tiles · running gap 4 tiles
 *   (2-3 with the egg) · egg throw ~8 tiles far / ~6 tiles straight up
 */

const MARKS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

type DoorSkinName = "stone" | "temple" | "bamboo" | "snail" | "gate";

class ZoneBuilder {
  private readonly grid: string[][];
  private readonly ents: Record<string, Ent[]> = {};
  private readonly cellMark = new Map<string, string>();
  private next = 0;
  private cpCount = 0;

  constructor(
    readonly key: ZoneTheme,
    readonly name: string,
    readonly W: number,
    readonly H: number,
    readonly camTop = 0,
  ) {
    this.grid = [];
    for (let r = 0; r < H; r++) this.grid.push(new Array<string>(W).fill("."));
  }

  /** fill columns x0..x1 (inclusive), heights h0..h1-1 */
  fill(x0: number, x1: number, h0: number, h1: number, ch: string): this {
    for (let x = x0; x <= x1; x++) {
      for (let h = h0; h < h1; h++) {
        if (x < 0 || x >= this.W || h < 0 || h >= this.H) continue;
        this.grid[this.H - 1 - h][x] = ch;
      }
    }
    return this;
  }

  /** replace the whole column range with ground up to (not including) height h */
  ground(x0: number, x1: number, h: number, ch = "#"): this {
    this.fill(x0, x1, 0, this.H, ".");
    return this.fill(x0, x1, 0, h, ch);
  }

  clear(x0: number, x1: number, h0: number, h1: number): this {
    return this.fill(x0, x1, h0, h1, ".");
  }

  /** entity anchored at the cell whose bottom is at height h */
  put(x: number, h: number, ...ents: Ent[]): this {
    const key = `${x},${h}`;
    let m = this.cellMark.get(key);
    if (!m) {
      m = MARKS[this.next++];
      if (!m) throw new Error(`Zone ${this.name}: out of markers`);
      this.cellMark.set(key, m);
      this.ents[m] = [];
    }
    this.ents[m].push(...ents);
    return this;
  }

  // ---- semantic helpers -------------------------------------------------
  cp(x: number, h: number, egg: [number, number] = [0, 0]): this {
    return this.put(x, h, { t: "cp", egg, order: this.cpCount++ });
  }
  sign(x: number, h: number, icon: string, text: string): this {
    return this.put(x, h, { t: "sign", icon, text });
  }
  decor(x: number, h: number, kind: string, dxPx = 0): this {
    return this.put(x, h, { t: "decor", kind, dxPx });
  }
  fish(x: number, h: number): this {
    return this.put(x, h, { t: "fish" });
  }
  plate(x: number, h: number, ch: string, latch = false, w = 2, weight = 1): this {
    return this.put(x, h, { t: "plate", ch, latch, w, weight });
  }
  /** rectangle trigger covering heights floor..floor+k */
  zoneTrig(x: number, floor: number, w: number, k: number, ch: string, who: 0 | 1 | 2 = 0): this {
    return this.put(x, floor + k - 1, { t: "zone", w, h: k, ch, who, latch: true });
  }
  hug(x: number, floor: number, w: number, opts: { ch?: string; photo?: number }): this {
    return this.put(x, floor + 1, { t: "hug", w, h: 2, ...opts });
  }
  /** door standing on `floor`, k tiles tall */
  door(x: number, floor: number, w: number, k: number, need: string[], skin: DoorSkinName, dx = 0, dy = -k): this {
    return this.put(x, floor + k - 1, { t: "door", w, h: k, need, skin, dx, dy, speed: 12 });
  }
  /** ladder whose top rung surface is at height `top`, rungs every 2 tiles */
  ladder(x: number, top: number, rows: number, need: string[], w = 2): this {
    return this.put(x, top - 1, { t: "ladder", rows, need, w, gap: 2 });
  }
  /** horizontal bridge with its surface at height `top` */
  bridge(x: number, top: number, w: number, need: string[]): this {
    return this.put(x, top - 1, { t: "bridge", rows: 1, need, w });
  }
  /** moving platform with its top surface at height `top` */
  mover(x: number, top: number, w: number, to: [number, number], need: string[], skin: "raft" | "lift" | "cloud", speed = 12, mode: 0 | 1 = 0): this {
    return this.put(x, top - 1, { t: "mover", w, to, need, skin, speed, mode, hPx: 6 });
  }
  bell(x: number, h: number, ch?: string, crow = false): this {
    return this.put(x, h, { t: "bell", ch, crow });
  }
  /** wind column from height h0 up to h1 */
  wind(x: number, w: number, h0: number, h1: number, need?: string[]): this {
    return this.put(x, h1 - 1, { t: "wind", w, h: h1 - h0, need });
  }
  /** one-way bamboo step with its surface at height `top` */
  step(x0: number, x1: number, top: number, ch = "="): this {
    return this.fill(x0, x1, top - 1, top, ch);
  }

  build(): ZoneSpec {
    const rows = this.grid.map((r) => r.slice());
    this.cellMark.forEach((m, key) => {
      const [x, h] = key.split(",").map(Number);
      const r = this.H - 1 - h;
      if (r < 0 || r >= this.H || x < 0 || x >= this.W) throw new Error(`Zone ${this.name}: marker out of bounds at ${key}`);
      rows[r][x] = m;
    });
    const ents: Record<string, Ent | Ent[]> = {};
    for (const k of Object.keys(this.ents)) ents[k] = this.ents[k].length === 1 ? this.ents[k][0] : this.ents[k];
    return { key: this.key, name: this.name, map: rows.map((r) => r.join("")), ents, camTop: this.camTop };
  }
}

// ============================================================================
// Zone 1 — Sunrise Meadow (tutorial: walk, carry, toss, stack, partner toss, hug)
// ============================================================================
function sunriseMeadow(H: number): ZoneSpec {
  const z = new ZoneBuilder("meadow", "Sunrise Meadow", 124, H, H - 22);
  z.ground(0, 123, 4);
  z.fill(0, 1, 4, H, "#"); // left edge of the world (earth cliff)
  z.cp(6, 4, [3, 0]);
  z.decor(9, 4, "crater");
  z.sign(3, 4, "move", "walk and jump");
  // little hills
  z.ground(13, 15, 5);
  z.ground(17, 19, 6);
  z.fish(18, 8);
  z.decor(21, 4, "flowers");
  // 1) Toss the egg up a 3-tile ledge (a cat holding the egg only jumps 2)
  z.sign(23, 4, "toss", "too heavy to jump? toss it up!");
  z.ground(27, 45, 7);
  z.decor(31, 7, "bush");
  z.decor(37, 7, "flowers");
  // 2) Head-stack up a 4-tile wall, then drop the rope ladder
  z.sign(40, 7, "stack", "stand on a head to reach high");
  z.ground(46, 64, 11);
  z.ladder(44, 11, 2, ["ladder1"]);
  z.plate(48, 11, "ladder1", true);
  z.decor(52, 11, "tree");
  z.cp(56, 11);
  z.fish(61, 14);
  // 3) Partner toss to ring the bell → a bridge over the pit
  z.sign(59, 11, "tosscat", "lift your partner and toss them");
  z.ground(65, 73, 7);
  z.ground(65, 66, 9);
  z.bell(62, 16, "bell1");
  z.bridge(65, 11, 9, ["bell1"]);
  z.ground(74, 92, 11);
  z.decor(70, 7, "flowers");
  // 4) The shy snail: hug next to it and it hides in its hole
  z.sign(76, 11, "hug", "hold purr together to hug");
  z.hug(79, 11, 4, { ch: "snail" });
  z.fill(83, 86, 13, H, "%");
  z.clear(84, 84, 9, 11);
  z.door(84, 11, 1, 2, ["snail"], "snail", 0, 2);
  // photo spot: the sunrise bench
  z.hug(88, 11, 4, { photo: 0 });
  z.decor(89, 11, "bench");
  z.decor(91, 11, "sakura");
  // stroll down to the lantern
  z.ground(93, 96, 9);
  z.ground(97, 100, 7);
  z.ground(101, 123, 4);
  z.fish(99, 10);
  z.sign(104, 4, "mend", "cracked egg? hug next to it");
  z.cp(110, 4);
  z.decor(116, 4, "tree");
  z.decor(121, 4, "bush");
  return z.build();
}

// ============================================================================
// Zone 2 — Koi Creek (cable ferry, lily pads, pulley)
// ============================================================================
function koiCreek(H: number): ZoneSpec {
  const z = new ZoneBuilder("creek", "Koi Creek", 132, H, H - 22);
  z.ground(0, 131, 4);
  // 1) Cable ferry over a deep creek (swimming cats can only get out on the near side)
  z.sign(4, 4, "ferry", "one holds the switch, one rides");
  z.plate(9, 4, "ferry");
  z.ground(13, 13, 3);
  z.ground(14, 30, 1).fill(14, 30, 1, 2, "~");
  z.mover(15, 4, 3, [12, 0], ["ferry"], "raft", 14);
  z.fish(22, 7);
  z.plate(33, 4, "ferry");
  z.decor(37, 4, "reeds");
  z.cp(39, 4);
  // 2) Lily pads: they sink under a cat carrying the egg
  z.sign(42, 4, "lily", "pads sink under a cat with the egg");
  z.ground(45, 70, 1).fill(45, 70, 1, 3, "~");
  for (const x of [47, 51, 55, 59, 63, 67]) z.put(x, 3, { t: "lily", w: 2, depthPx: 16 });
  z.fish(57, 6);
  // 3) Pulley lift: the heavier side sinks (the egg counts!)
  z.sign(72, 4, "pulley", "heavier side sinks. the egg counts!");
  z.ground(74, 76, 1);
  z.step(76, 76, 3);
  z.put(74, 3, { t: "pulley", w: 2, dx: 6, range: 3, speed: 12 });
  z.ground(80, 81, 1);
  z.ladder(82, 10, 3, ["pulley"], 1);
  z.ground(83, 98, 10);
  z.plate(86, 10, "pulley", true);
  z.cp(91, 10);
  z.decor(96, 10, "tree");
  z.fish(97, 13);
  // down to the koi pond
  z.ground(99, 102, 8);
  z.ground(103, 106, 6);
  z.ground(107, 131, 4);
  z.hug(110, 4, 4, { photo: 1 });
  z.decor(111, 4, "pondview");
  z.cp(122, 4);
  z.decor(127, 4, "reeds");
  return z.build();
}

// ============================================================================
// Zone 3 — Yin-Yang Bamboo Grove (ink/paper tiles, rides, swap totems)
// ============================================================================
function bambooGrove(H: number): ZoneSpec {
  const z = new ZoneBuilder("grove", "Bamboo Grove", 134, H, H - 22);
  z.ground(0, 133, 4);
  // 1) Two paths: ink holds Melmel, paper holds Jaijai
  z.sign(3, 4, "ink", "dark holds melmel, pale holds jaijai");
  z.clear(8, 33, 0, H);
  for (const [a, b] of [[8, 11], [14, 17], [20, 23], [26, 29], [32, 33]]) z.fill(a, b, 3, 4, ")");
  for (const [a, b] of [[9, 12], [15, 18], [21, 24], [27, 33]]) z.fill(a, b, 6, 7, "(");
  z.fish(24, 10);
  z.cp(36, 4);
  // 2) Ride your partner across their colour
  z.sign(38, 4, "ride", "hop on your partner's head");
  z.clear(40, 52, 0, H);
  z.fill(40, 52, 3, 4, ")");
  z.clear(57, 69, 0, H);
  z.fill(57, 69, 3, 4, "(");
  z.decor(55, 4, "panda");
  z.fish(63, 7);
  // 3) Swap totems through colour tunnels
  z.sign(74, 4, "totem", "grab the totem to swap places");
  z.fill(80, 81, 4, H, "%").fill(80, 81, 4, 6, "(");
  z.put(85, 4, { t: "totem" });
  z.put(89, 4, { t: "totem" });
  z.fill(92, 93, 4, H, "%").fill(92, 93, 4, 6, ")");
  z.cp(97, 4);
  // 4) Twin stairs: each cat climbs their own colour to a switch
  z.sign(99, 4, "stairs", "each climbs their own colour");
  z.step(101, 102, 7, "(").step(104, 105, 10, "(").step(107, 108, 13, "(");
  z.plate(107, 13, "stA", true);
  z.step(113, 114, 7, ")").step(110, 111, 10, ")").step(113, 114, 13, ")");
  z.plate(113, 13, "stB", true);
  z.fill(116, 117, 8, H, "%");
  z.door(116, 4, 2, 4, ["stA", "stB"], "bamboo");
  // photo: panda shrine
  z.hug(121, 4, 4, { photo: 2 });
  z.decor(123, 4, "shrine");
  z.cp(129, 4);
  return z.build();
}

// ============================================================================
// Zone 4 — Breezy Ravine (seesaw, lift, wind relay, crumbling planks)
// ============================================================================
function breezyRavine(H: number): ZoneSpec {
  const z = new ZoneBuilder("ravine", "Breezy Ravine", 134, H, H - 24);
  z.ground(0, 133, 4);
  // 1) Seesaw launch up a 6-tile cliff; hold the switch to bring the lift
  z.sign(5, 4, "seesaw", "jump on the high end to launch");
  z.put(11, 4, { t: "seesaw", half: 2.5 });
  z.mover(14, 4, 2, [0, -6], ["lift1"], "lift", 10);
  z.ground(16, 25, 10);
  z.plate(19, 10, "lift1");
  z.decor(24, 10, "kite");
  // 2) Wind relay over the ravine
  z.sign(22, 10, "wind", "ride the breeze. hold the switch!");
  z.clear(26, 51, 0, H);
  z.wind(27, 3, 0, 14);
  z.fish(28, 13);
  z.fill(31, 35, 10, 12, "#");
  z.plate(33, 12, "wind2");
  z.wind(38, 3, 0, 17, ["wind2"]);
  z.fill(43, 47, 13, 15, "#");
  z.plate(45, 15, "wind2");
  z.ground(52, 57, 12);
  z.cp(54, 12);
  // 3) Crumbling planks
  z.sign(56, 12, "crumble", "wobbly planks! keep moving");
  z.clear(58, 77, 0, H);
  for (const x of [59, 63, 67, 71, 75]) z.put(x, 11, { t: "crumble", w: 2 });
  z.fish(69, 15);
  z.ground(78, 101, 12);
  z.cp(80, 12);
  // 4) Seesaw to the high ridge, then hold the breeze for your partner
  z.put(85, 12, { t: "seesaw", half: 2.5 });
  z.wind(88, 2, 12, 21, ["windH"]);
  z.ground(90, 111, 18);
  z.plate(93, 18, "windH");
  z.hug(100, 18, 4, { photo: 3 });
  z.decor(101, 18, "bench");
  z.decor(107, 18, "kite");
  z.ground(112, 114, 16);
  z.ground(115, 117, 14);
  z.ground(118, 120, 12);
  z.ground(121, 123, 10);
  z.ground(124, 126, 8);
  z.ground(127, 129, 6);
  z.ground(130, 133, 4);
  z.fish(117, 17);
  z.cp(131, 4);
  return z.build();
}

// ============================================================================
// Zone 5 — Firefly Caves (darkness, airlocks, lantern relay)
// ============================================================================
function fireflyCaves(H: number): ZoneSpec {
  const z = new ZoneBuilder("caves", "Firefly Caves", 140, H, H - 22);
  z.ground(0, 139, 4);
  // 1) Thorny tunnel
  z.sign(3, 4, "thorns", "thorns pop cats and crack eggs");
  for (const x0 of [11, 19]) {
    z.ground(x0, x0 + 2, 3);
    z.fill(x0, x0 + 2, 3, 4, "^");
  }
  z.put(15, 4, { t: "lantern" });
  z.fish(20, 8);
  // 2) Airlocks: hold the switch, then swap
  z.sign(24, 4, "airlock", "hold the switch for your partner");
  z.plate(26, 4, "d1");
  z.fill(30, 30, 7, H, "%");
  z.door(30, 4, 1, 3, ["d1"], "stone");
  z.plate(33, 4, "d1");
  // heavy airlock: a cat carrying the egg is heavy enough
  z.plate(37, 4, "d2", false, 2, 2);
  z.fill(42, 42, 7, H, "%");
  z.door(42, 4, 1, 3, ["d2"], "stone");
  z.plate(45, 4, "d2", false, 2, 1);
  z.cp(50, 4);
  // 3) Lantern relay: light four lanterns with the glowing egg
  z.sign(53, 4, "lantern", "bring the egg close to light lanterns");
  z.ground(58, 62, 8);
  z.put(60, 8, { t: "lantern", ch: "l1" });
  z.ground(66, 73, 3);
  z.fill(66, 73, 3, 4, "^");
  z.step(69, 70, 6);
  z.put(69, 8, { t: "lantern", ch: "l2" });
  z.fill(81, 82, 7, 15, "%");
  z.put(80, 10, { t: "lantern", ch: "l3" });
  z.ground(86, 95, 2).fill(86, 95, 2, 4, "~");
  z.ground(90, 90, 4, "%");
  z.put(90, 4, { t: "lantern", ch: "l4" });
  z.fish(91, 8);
  z.fill(100, 100, 8, H, "%");
  z.door(100, 4, 1, 4, ["l1", "l2", "l3", "l4"], "stone");
  z.cp(104, 4);
  // out into the moonlight
  z.put(109, 4, { t: "lantern" });
  z.hug(116, 4, 4, { photo: 4 });
  z.decor(118, 4, "fireflies");
  z.fish(126, 7);
  z.cp(134, 4);
  // cave ceiling (last, so ground() calls above don't carve it)
  for (let x = 6; x <= 107; x++) {
    const top = 15 + ((x * 7) % 5 === 0 ? -1 : 0);
    z.fill(x, x, top, H, "%");
  }
  return z.build();
}

// ============================================================================
// Zone 6 — Moon Temple Ascent (vertical, everything combined)
// ============================================================================
function templeAscent(H: number): ZoneSpec {
  const z = new ZoneBuilder("temple", "Moon Temple", 60, H, 0);
  z.ground(0, 59, 4, "&");
  z.fill(0, 1, 8, H, "&"); // left wall (entrance below)
  z.fill(58, 59, 4, 44, "&"); // right wall up to the roof
  for (const top of [14, 24, 34, 44]) z.fill(2, 57, top - 1, top, "&");
  z.cp(6, 4);

  // F1 (4 → 14): head-stack onto the ledge, drop the ladder, then the two-switch lift
  z.sign(10, 4, "stack", "stack up, then hold the lift");
  z.fill(40, 55, 4, 8, "&");
  z.ladder(38, 8, 2, ["t1ladder"]);
  z.plate(42, 8, "t1ladder", true);
  z.clear(52, 53, 13, 14);
  z.mover(52, 8, 2, [0, -6], ["t1lift"], "lift", 10);
  z.plate(47, 8, "t1lift");
  z.plate(45, 14, "t1lift");
  z.fish(30, 7);
  z.cp(40, 14);

  // F2 (14 → 24): pass the egg up the bamboo steps
  z.sign(36, 14, "relay", "climb and pass the egg up");
  z.step(30, 33, 17).step(25, 28, 20).step(19, 22, 22);
  z.clear(19, 24, 23, 24);
  z.fish(8, 17);
  z.cp(14, 24);

  // F3 (24 -> 34): seesaw launch to the ledge, hold the breeze
  z.sign(27, 24, "seesaw", "launch, then hold the breeze");
  z.put(31, 24, { t: "seesaw", half: 2.5 });
  z.fill(36, 46, 29, 30, "&");
  z.plate(40, 30, "t3wind");
  z.clear(48, 50, 33, 34);
  z.wind(48, 3, 24, 37, ["t3wind"]);
  z.fish(49, 28);
  z.cp(44, 34);

  // F4 (34 → 44): toss to the bell, the roof hatch opens
  z.sign(41, 34, "bell", "toss to the bell!");
  z.fill(16, 30, 34, 37, "&");
  z.step(31, 33, 36);
  z.bell(18, 42, "hatch");
  z.clear(10, 13, 43, 44);
  z.ladder(10, 44, 5, ["hatch"], 4);
  z.door(10, 43, 4, 1, ["hatch"], "temple", -4, 0);
  z.fish(23, 40);
  // roof: opening on the right into the finale
  z.clear(58, 59, 44, 50);
  z.cp(24, 44);
  z.decor(40, 44, "statue");
  return z.build();
}

// ============================================================================
// Finale — rooftop: Sir Caws-a-Lot, three bells, the Moon Nest
// ============================================================================
function rooftop(H: number): ZoneSpec {
  const z = new ZoneBuilder("summit", "Moon Nest", 66, H, H - 22);
  z.ground(0, 65, 44, "&");
  z.fill(0, 51, 43, 44, '"'); // soft moss roof: the egg never cracks up here
  z.zoneTrig(4, 44, 3, 4, "crowStart");
  z.put(2, 44, { t: "crow", x0: -2, x1: 48, top: -7, perch: [44, -3], start: "crowStart", defeat: "crowDone" });
  z.ground(46, 47, 47, "&");
  z.sign(8, 44, "crow", "toss each other to ring the bells");
  z.bell(12, 49, undefined, true);
  z.bell(25, 49, undefined, true);
  z.bell(38, 49, undefined, true);
  z.fill(52, 53, 49, H, "&");
  z.door(52, 44, 2, 5, ["crowDone"], "gate");
  z.ground(54, 65, 46, "&");
  z.ground(56, 63, 47, "&");
  z.put(59, 47, { t: "nest" });
  z.fish(30, 46);
  return z.build();
}

export const LEVEL_HEIGHT = 58;
let cached: LevelDef | null = null;

export function buildDemoLevel(): LevelDef {
  if (cached) return cached;
  const H = LEVEL_HEIGHT;
  cached = compileLevel([
    sunriseMeadow(H),
    koiCreek(H),
    bambooGrove(H),
    breezyRavine(H),
    fireflyCaves(H),
    templeAscent(H),
    rooftop(H),
  ]);
  return cached;
}
