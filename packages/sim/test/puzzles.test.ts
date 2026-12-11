import { describe, expect, it } from "vitest";
import {
  BTN_ACTION,
  BTN_DOWN,
  BTN_JUMP,
  BTN_LEFT,
  BTN_PURR,
  BTN_RIGHT,
  BTN_UP,
  CAT_H,
  EGG_H,
  HOLDER_NONE,
  SUB,
  TILE_SUB,
  buildDemoLevel,
  createWorldState,
  stepWorld,
  type WorldState,
} from "../src/index";

/**
 * Scripted solvability checks for the puzzles whose numbers are tight.
 * Each test places the cats near a puzzle and plays it with simple inputs.
 */
const L = buildDemoLevel();
const zone = (name: string) => L.zones.find((z) => z.name === name)!;
const X = (zn: string, x: number) => (zone(zn).x0T + x) * TILE_SUB;
const FY = (h: number) => (L.height - h) * TILE_SUB;
const feetH = (w: WorldState, s: number) => L.height - (w.cats[s].y + CAT_H) / TILE_SUB;
const tileX = (zn: string, px: number) => px / TILE_SUB - zone(zn).x0T;

function seesawNear(zn: string, x: number): number {
  let best = 0;
  for (let i = 0; i < L.seesaws.length; i++) {
    if (Math.abs(L.seesaws[i].x - X(zn, x)) < Math.abs(L.seesaws[best].x - X(zn, x))) best = i;
  }
  return best;
}
function fresh(): WorldState {
  const w = createWorldState(L);
  w.egg.x = 0;
  w.egg.y = 0;
  w.egg.holder = HOLDER_NONE;
  return w;
}
function place(w: WorldState, s: number, zn: string, x: number, h: number) {
  const c = w.cats[s];
  c.x = X(zn, x) + 2 * SUB;
  c.y = FY(h) - CAT_H;
  c.vx = 0;
  c.vy = 0;
  c.airTopY = c.y;
}
function placeEgg(w: WorldState, zn: string, x: number, h: number) {
  w.egg.x = X(zn, x) + 3 * SUB;
  w.egg.y = FY(h) - EGG_H;
  w.egg.vx = 0;
  w.egg.vy = 0;
  w.egg.holder = HOLDER_NONE;
  w.egg.topY = w.egg.y;
}
function run(w: WorldState, n: number, f: (t: number) => [number, number] = () => [0, 0]) {
  for (let t = 0; t < n; t++) {
    const [a, b] = f(t);
    stepWorld(w, L, a, b);
  }
}
/** walk a cat toward a tile x (zone-local), jumping when blocked */
function walk(w: WorldState, s: number, zn: string, x: number, other = 0, maxT = 600) {
  const target = X(zn, x) + 2 * SUB;
  for (let t = 0; t < maxT; t++) {
    const c = w.cats[s];
    const dx = target - c.x;
    if (Math.abs(dx) < 3 * SUB && c.grounded) return;
    let b = dx > 0 ? BTN_RIGHT : BTN_LEFT;
    if (c.grounded && Math.abs(c.vx) < 4 && t % 20 > 8) b |= BTN_JUMP;
    stepWorld(w, L, s === 0 ? b : other, s === 1 ? b : other);
  }
}

describe("puzzle solvability", () => {
  it("meadow: partner toss rings the bell", () => {
    const w = fresh();
    place(w, 0, "Sunrise Meadow", 62, 11);
    place(w, 1, "Sunrise Meadow", 62.6, 11);
    run(w, 20);
    run(w, 2, () => [BTN_ACTION, 0]);
    run(w, 2);
    expect(w.cats[0].carrying).toBe(1);
    run(w, 2, () => [BTN_ACTION | BTN_UP, 0]);
    run(w, 2, () => [BTN_UP, 0]);
    run(w, 80, () => [0, BTN_JUMP]);
    const ch = L.channels.indexOf("bell1");
    expect(w.latched[ch]).toBe(1);
  });

  it("ravine: seesaw launches a cat onto the 6-tile cliff", () => {
    const w = fresh();
    const zn = "Breezy Ravine";
    w.seesaws[seesawNear(zn, 11)].tilt = 1; // right end down
    place(w, 1, zn, 13, 4.4);
    place(w, 0, zn, 6, 4);
    run(w, 30);
    expect(w.cats[1].groundRef).toBeGreaterThan(0);
    // cat 0 runs right and jumps onto the raised left end
    let launched = false;
    for (let t = 0; t < 200; t++) {
      const c0 = w.cats[0];
      const in0 = c0.x < X(zn, 9) ? BTN_RIGHT | (t > 4 && t < 30 ? BTN_JUMP : 0) : 0;
      const in1 = w.cats[1].vy < -40 || !w.cats[1].grounded ? BTN_RIGHT | BTN_JUMP : 0;
      stepWorld(w, L, in0, in1);
      if (w.cats[1].vy < -80) launched = true;
    }
    expect(launched).toBe(true);
    console.log("ravine seesaw: cat1 feet at h", feetH(w, 1).toFixed(2), "x", tileX(zn, w.cats[1].x).toFixed(1));
    expect(feetH(w, 1)).toBeCloseTo(10, 1);
  });

  it("temple F3: seesaw launch lands on the floating ledge", () => {
    const w = fresh();
    const zn = "Moon Temple";
    w.seesaws[seesawNear(zn, 31)].tilt = 1;
    place(w, 1, zn, 33, 24.4);
    place(w, 0, zn, 26, 24);
    run(w, 30);
    for (let t = 0; t < 220; t++) {
      const c0 = w.cats[0];
      const in0 = c0.x < X(zn, 29) ? BTN_RIGHT | (t > 4 && t < 30 ? BTN_JUMP : 0) : 0;
      const in1 = !w.cats[1].grounded ? BTN_RIGHT | BTN_JUMP : 0;
      stepWorld(w, L, in0, in1);
    }
    console.log("temple seesaw: cat1 feet at h", feetH(w, 1).toFixed(2), "x", tileX(zn, w.cats[1].x).toFixed(1));
    expect(feetH(w, 1)).toBeCloseTo(30, 1);
    expect(tileX(zn, w.cats[1].x)).toBeGreaterThan(35);
  });

  it("creek: pulley lifts the lighter cat to the high ledge", () => {
    const w = fresh();
    const zn = "Koi Creek";
    place(w, 0, zn, 74.3, 4);
    place(w, 1, zn, 80.3, 4);
    placeEgg(w, zn, 74.3, 4);
    run(w, 10);
    run(w, 2, () => [BTN_ACTION, 0]);
    run(w, 120);
    console.log("pulley: cat1 feet at h", feetH(w, 1).toFixed(2), "cat0", feetH(w, 0).toFixed(2));
    expect(feetH(w, 1)).toBeCloseTo(7, 1);
    run(w, 40, () => [0, BTN_RIGHT | BTN_JUMP]);
    run(w, 30, () => [0, BTN_RIGHT]);
    expect(feetH(w, 1)).toBeCloseTo(10, 1);
  });

  it("caves: an egg thrown straight up lights the wall lantern", () => {
    const w = fresh();
    const zn = "Firefly Caves";
    place(w, 0, zn, 79.6, 4);
    place(w, 1, zn, 70, 4);
    placeEgg(w, zn, 79.6, 4);
    run(w, 10);
    run(w, 2, () => [BTN_ACTION, 0]);
    run(w, 4);
    run(w, 2, () => [BTN_ACTION | BTN_UP, 0]);
    run(w, 2, () => [BTN_UP, 0]);
    run(w, 90);
    const li = L.lanterns.findIndex((l) => l.ch === L.channels.indexOf("l3"));
    expect(w.lanterns[li].lit).toBe(1);
  });

  it("finale: a tossed cat reaches the crow bells", () => {
    const w = fresh();
    const zn = "Moon Nest";
    w.crow.mode = 1;
    w.crow.timer = 999;
    place(w, 0, zn, 12, 44);
    place(w, 1, zn, 12.6, 44);
    run(w, 20);
    run(w, 2, () => [BTN_ACTION, 0]);
    run(w, 2);
    run(w, 2, () => [BTN_ACTION | BTN_UP, 0]);
    run(w, 2, () => [BTN_UP, 0]);
    run(w, 80, () => [0, BTN_JUMP]);
    expect(w.crow.hp).toBe(2);
    expect(w.crow.mode).toBe(5);
  });

  it("meadow: hugging next to the snail opens the way", () => {
    const w = fresh();
    const zn = "Sunrise Meadow";
    place(w, 0, zn, 80, 11);
    place(w, 1, zn, 81, 11);
    run(w, 20);
    run(w, 60, () => [BTN_PURR, BTN_PURR]);
    expect(w.latched[L.channels.indexOf("snail")]).toBe(1);
    run(w, 60);
    walk(w, 0, zn, 88);
    expect(tileX(zn, w.cats[0].x)).toBeGreaterThan(87);
  });

  it("lily pads: a cat carrying the egg gets wet after a while", () => {
    const w = fresh();
    const zn = "Koi Creek";
    place(w, 0, zn, 47.3, 4);
    placeEgg(w, zn, 47.3, 4);
    place(w, 1, zn, 40, 4);
    run(w, 4);
    run(w, 2, () => [BTN_ACTION, 0]);
    let wetAt = -1;
    for (let t = 0; t < 200 && wetAt < 0; t++) {
      stepWorld(w, L, 0, 0);
      if (w.cats[0].inWater) wetAt = t;
    }
    console.log("lily: wet after", wetAt, "ticks");
    expect(wetAt).toBeGreaterThan(30);
  });

  it("ravine: wind carries a cat from the cliff to the first island", () => {
    const w = fresh();
    const zn = "Breezy Ravine";
    place(w, 0, zn, 24, 10);
    place(w, 1, zn, 18, 10);
    run(w, 10);
    for (let t = 0; t < 400; t++) {
      const c = w.cats[0];
      const h = feetH(w, 0);
      const goRight = c.x < X(zn, 28) || h > 12.5;
      stepWorld(w, L, goRight ? BTN_RIGHT : 0, 0);
      if (c.grounded && tileX(zn, c.x) > 30) break;
    }
    console.log("wind: cat0 at", tileX(zn, w.cats[0].x).toFixed(1), "h", feetH(w, 0).toFixed(2), "bubble", w.cats[0].bubble);
    expect(w.cats[0].bubble).toBe(0);
    expect(feetH(w, 0)).toBeCloseTo(12, 1);
  });
});

void BTN_DOWN;
