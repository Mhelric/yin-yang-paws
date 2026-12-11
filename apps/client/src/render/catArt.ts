import { Grid, ctx2d, makeCanvas } from "./pix";

/**
 * Procedural chibi cat rig. Every animation frame is described by a Pose and
 * rasterized once into an atlas (per cat, both facings). 24x24 cells, feet on
 * row 23, the sim's 12x14 hitbox is centered horizontally.
 */

// palette indices
const O = 1; // outline
const B = 2; // body
const S = 3; // shade
const HI = 4; // highlight
const EYE = 5;
const SHINE = 6;
const PINK = 7;
const SC = 8; // scarf
const SCS = 9; // scarf shade
const BELLY = 10;
const PUPIL = 11;
const BLUSH = 12;

export interface CatPalette {
  name: string;
  colors: string[];
}

export const MELMEL: CatPalette = {
  name: "Melmel",
  colors: [
    "",
    "#0e0b16", // outline
    "#2b2740", // body
    "#1c1929", // shade
    "#4a4566", // highlight
    "#ffc23d", // eye (amber)
    "#fff7d6", // shine
    "#ef8fa6", // pink
    "#e8435a", // scarf red
    "#a82640", // scarf shade
    "#3d3856", // belly
    "#2a1a08", // pupil
    "#ff7d9b", // blush
  ],
};

export const JAIJAI: CatPalette = {
  name: "Jaijai",
  colors: [
    "",
    "#3b3352", // outline
    "#f7f3fb", // body
    "#d3cbe3", // shade
    "#ffffff", // highlight
    "#47a7ee", // eye (blue)
    "#ffffff", // shine
    "#f49ab0", // pink
    "#2cc5aa", // scarf teal
    "#1a8a78", // scarf shade
    "#fffdf6", // belly
    "#0f2747", // pupil
    "#ff9fb6", // blush
  ],
};

export type EyeState = "open" | "closed" | "happy" | "wide" | "dizzy" | "sleep" | "squint";

export interface Pose {
  bx: number; // body offset x
  by: number; // body offset y (+ = down)
  bw: number; // body width
  bh: number; // body height
  hx: number; // head offset x
  hy: number; // head offset y
  ears: number; // 0 up, 1 back, 2 flat
  tail: number; // tail angle param -2..2 (0 = up curl)
  tailWag: number; // tip offset
  legs: [number, number, number, number]; // per-leg lift (front-near, front-far, back-near, back-far)
  legX: [number, number, number, number]; // per-leg x shift
  eyes: EyeState;
  mouth: 0 | 1 | 2; // 0 none, 1 ":3", 2 open
  arms: 0 | 1 | 2; // 0 normal legs, 1 front paws up (carry), 2 paw forward (boop)
  blush: boolean;
  flat?: boolean; // pancake
  curl?: boolean; // ball (bubble / sleep)
  swim?: boolean;
}

const base: Pose = {
  bx: 0, by: 0, bw: 12, bh: 8, hx: 0, hy: 0, ears: 0, tail: 0, tailWag: 0,
  legs: [0, 0, 0, 0], legX: [0, 0, 0, 0], eyes: "open", mouth: 0, arms: 0, blush: false,
};

function pose(p: Partial<Pose>): Pose {
  return { ...base, ...p, legs: p.legs ?? [0, 0, 0, 0], legX: p.legX ?? [0, 0, 0, 0] };
}

function drawCat(g: Grid, p: Pose): void {
  g.clear();
  if (p.flat) {
    drawPancake(g, p);
    return;
  }
  if (p.curl) {
    drawCurl(g, p);
    return;
  }
  const groundY = 24;
  const bodyBottom = groundY - 3 + p.by;
  const bx0 = 5 + p.bx;
  const by0 = bodyBottom - p.bh;

  // --- tail (behind body) ---
  const tx0 = bx0 + 1;
  const ty0 = by0 + 3;
  const tailPts: [number, number][] = [];
  const ang = p.tail;
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    let x = tx0 - 2 - t * (3 - ang * 1.2) - (ang < 0 ? t * 2 : 0);
    let y = ty0 - t * (6 + ang * 1.5);
    x += Math.sin(t * Math.PI) * (ang > 0 ? -1 : 0.5);
    if (i >= 5) x += p.tailWag * (i - 4) * 0.5;
    if (ang <= -2) {
      // tail straight out back
      x = tx0 - 2 - t * 6;
      y = ty0 + t * 1;
    }
    tailPts.push([Math.round(x), Math.round(y)]);
  }
  for (let i = 0; i < tailPts.length - 1; i++) {
    const [x0, y0] = tailPts[i];
    const [x1, y1] = tailPts[i + 1];
    g.line(x0, y0, x1, y1, B);
    g.line(x0 + 1, y0, x1 + 1, y1, B);
  }
  const tip = tailPts[tailPts.length - 1];
  g.set(tip[0], tip[1], HI);

  // --- far legs (behind) ---
  const legY = bodyBottom - 1;
  const drawLeg = (x: number, lift: number, shade: number): void => {
    const h = Math.max(1, 3 - lift);
    g.rect(x, legY - lift, 2, h + 1, shade);
  };
  if (p.arms !== 1) drawLeg(bx0 + 9 + p.legX[1], p.legs[1], S);
  drawLeg(bx0 + 3 + p.legX[3], p.legs[3], S);

  // --- body ---
  g.ellipse(bx0, by0, p.bw, p.bh, B);
  // belly
  for (let x = bx0 + 3; x < bx0 + p.bw - 2; x++) g.over(x, bodyBottom - 1, BELLY);
  for (let x = bx0 + 4; x < bx0 + p.bw - 3; x++) g.over(x, bodyBottom - 2, BELLY);
  // back highlight
  for (let x = bx0 + 3; x < bx0 + p.bw - 4; x++) g.over(x, by0 + 1, HI);

  // --- near legs ---
  if (p.arms === 0) drawLeg(bx0 + 8 + p.legX[0], p.legs[0], B);
  drawLeg(bx0 + 1 + p.legX[2], p.legs[2], B);
  // paws
  for (const [lx, lift] of [[bx0 + 1 + p.legX[2], p.legs[2]], [bx0 + 8 + p.legX[0], p.arms === 0 ? p.legs[0] : -99]] as const) {
    if (lift === -99) continue;
    const py = legY - lift + Math.max(1, 3 - lift);
    g.set(lx, py, HI);
    g.set(lx + 1, py, HI);
  }

  // --- head ---
  const hx0 = bx0 + 7 + p.hx;
  const hy0 = by0 - 6 + p.hy;
  const hw = 10;
  const hh = 9;
  // ears
  const earTip = (ex: number, dir: number): void => {
    if (p.ears === 2) {
      g.rect(ex - 1, hy0 + 1, 3, 1, B);
      g.set(ex + dir, hy0 + 1, B);
      return;
    }
    const back = p.ears === 1 ? -1 : 0;
    g.set(ex + back, hy0 - 2, B);
    g.rect(ex - 1 + back, hy0 - 1, 3, 1, B);
    g.rect(ex - 1, hy0, 4, 2, B);
    g.set(ex + back, hy0 - 1, PINK);
    g.set(ex, hy0, PINK);
  };
  earTip(hx0 + 2, -1);
  earTip(hx0 + 6, 1);
  g.ellipse(hx0, hy0, hw, hh, B);
  // cheek fluff
  g.set(hx0 + hw, hy0 + 5, B);
  g.set(hx0 - 1, hy0 + 5, B);
  // highlight on head
  g.over(hx0 + 3, hy0 + 1, HI);
  g.over(hx0 + 4, hy0 + 1, HI);
  g.over(hx0 + 5, hy0 + 1, HI);

  // eyes
  const ey = hy0 + 4;
  const e1 = hx0 + 3;
  const e2 = hx0 + 7;
  const eye = (x: number): void => {
    switch (p.eyes) {
      case "open":
        g.set(x, ey, EYE);
        g.set(x, ey + 1, PUPIL);
        g.set(x + 1, ey, SHINE);
        g.set(x + 1, ey + 1, EYE);
        break;
      case "wide":
        g.rect(x, ey - 1, 2, 3, EYE);
        g.set(x, ey, PUPIL);
        g.set(x + 1, ey - 1, SHINE);
        break;
      case "closed":
      case "sleep":
        g.set(x, ey + 1, O);
        g.set(x + 1, ey + 1, O);
        break;
      case "happy":
        g.set(x, ey + 1, O);
        g.set(x + 1, ey, O);
        g.set(x + 2, ey + 1, O);
        break;
      case "squint":
        g.set(x, ey, O);
        g.set(x + 1, ey + 1, O);
        break;
      case "dizzy":
        g.set(x, ey, O);
        g.set(x + 1, ey + 1, O);
        g.set(x + 1, ey, O);
        g.set(x, ey + 1, O);
        break;
    }
  };
  eye(e1);
  eye(e2);
  // nose + mouth
  g.set(hx0 + 9, hy0 + 5, PINK);
  if (p.mouth === 1) {
    g.set(hx0 + 8, hy0 + 7, O);
    g.set(hx0 + 9, hy0 + 6, O);
  } else if (p.mouth === 2) {
    g.set(hx0 + 8, hy0 + 6, O);
    g.set(hx0 + 8, hy0 + 7, PINK);
    g.set(hx0 + 9, hy0 + 7, O);
  }
  if (p.blush) {
    g.over(hx0 + 2, hy0 + 6, BLUSH);
    g.over(hx0 + 7, hy0 + 6, BLUSH);
  }

  // scarf: a neat collar under the chin with a little fluttering tail
  const sy = hy0 + hh - 1;
  for (let x = hx0 + 1; x <= hx0 + 6; x++) {
    if (g.get(x, sy) !== 0) g.set(x, sy, SC);
    if (g.get(x, sy + 1) !== 0) g.set(x, sy + 1, x === hx0 + 3 ? SCS : SC);
  }
  const flutter = p.tailWag > 0 ? 1 : 0;
  g.set(hx0, sy + 1, SC);
  g.set(hx0 - 1, sy + 1 + flutter, SC);
  g.set(hx0 - 1, sy + 2 + flutter, SCS);

  // front paws up (carrying) or forward (boop)
  if (p.arms === 1) {
    g.rect(hx0 + 1, hy0 - 1, 2, 3, B);
    g.rect(hx0 + 6, hy0 - 1, 2, 3, B);
    g.set(hx0 + 1, hy0 - 2, HI);
    g.set(hx0 + 6, hy0 - 2, HI);
  } else if (p.arms === 2) {
    g.rect(hx0 + 8, sy + 2, 4, 2, B);
    g.set(hx0 + 12, sy + 2, HI);
    g.set(hx0 + 12, sy + 3, PINK);
  }

  if (p.swim) {
    // cut everything below the waterline (drawn by the water overlay)
    for (let y = bodyBottom - 3; y < 24; y++) for (let x = 0; x < 24; x++) g.set(x, y, 0);
  }

  g.outline(O);
  // shade bottom-left edges of the body
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      if (g.get(x, y) === B && g.get(x, y + 1) === O && y > by0 + 2) g.set(x, y, S);
    }
  }
}

function drawPancake(g: Grid, p: Pose): void {
  const y = 20;
  g.ellipse(2, y, 20, 4, B);
  g.rect(3, y + 3, 18, 1, B);
  // head blob
  g.ellipse(13 + p.hx, y - 3, 9, 6, B);
  g.set(15 + p.hx, y - 3, B);
  g.set(19 + p.hx, y - 3, B);
  // squished eyes
  g.set(15 + p.hx, y, O);
  g.set(16 + p.hx, y, O);
  g.set(18 + p.hx, y, O);
  g.set(19 + p.hx, y, O);
  g.set(21 + p.hx, y + 1, PINK);
  // scarf
  g.rect(11, y + 1, 4, 1, SC);
  g.line(1, y + 1, 3, y - 1, B);
  g.outline(O);
}

function drawCurl(g: Grid, p: Pose): void {
  g.ellipse(5, 13 + p.by, 14, 10, B);
  // ears
  g.set(14, 12 + p.by, B);
  g.set(17, 12 + p.by, B);
  g.rect(13, 13 + p.by, 6, 1, B);
  // tail wrap
  g.line(6, 21 + p.by, 14, 21 + p.by, HI);
  // closed eyes
  if (p.eyes === "wide") {
    g.set(14, 16 + p.by, EYE);
    g.set(17, 16 + p.by, EYE);
  } else {
    g.set(13, 16 + p.by, O);
    g.set(14, 16 + p.by, O);
    g.set(16, 16 + p.by, O);
    g.set(17, 16 + p.by, O);
  }
  g.set(18, 18 + p.by, PINK);
  g.rect(10, 19 + p.by, 4, 1, SC);
  g.outline(O);
}

// ----------------------------------------------------------------------------
// Animation table
// ----------------------------------------------------------------------------
export const CAT_ANIMS = {
  idle: [
    pose({ tail: 0, tailWag: 0 }),
    pose({ tail: 0, tailWag: 1, by: 0 }),
    pose({ tail: 0, tailWag: 1, bh: 8, hy: 1 }),
    pose({ tail: 0, tailWag: 0, hy: 1 }),
  ],
  blink: [pose({ eyes: "closed" })],
  run: [
    pose({ legs: [1, 0, 0, 1], legX: [1, -1, -1, 1], tail: -1, by: -1, ears: 1 }),
    pose({ legs: [2, 0, 0, 2], legX: [2, -1, -1, 1], tail: -1, by: -1, ears: 1, tailWag: 1 }),
    pose({ legs: [0, 0, 0, 0], legX: [1, 1, 1, -1], tail: -1, by: 0, ears: 1 }),
    pose({ legs: [0, 1, 1, 0], legX: [-1, 1, 1, -1], tail: -1, by: -1, ears: 1 }),
    pose({ legs: [0, 2, 2, 0], legX: [-1, 2, 2, -1], tail: -1, by: -1, ears: 1, tailWag: 1 }),
    pose({ legs: [0, 0, 0, 0], legX: [-1, -1, -1, 1], tail: -1, by: 0, ears: 1 }),
  ],
  jump: [pose({ legs: [2, 2, 0, 0], legX: [1, 1, -2, -2], tail: 1, by: -1, bh: 9, hy: -1, mouth: 2 })],
  fall: [pose({ legs: [0, 0, 1, 1], legX: [2, 2, -1, -1], tail: 2, ears: 1, eyes: "wide" })],
  swim: [
    pose({ swim: true, ears: 1, tail: -2, hy: 1 }),
    pose({ swim: true, ears: 1, tail: -2, hy: 0, tailWag: 1 }),
  ],
  hug: [
    pose({ arms: 2, eyes: "happy", blush: true, mouth: 1, tail: 0, tailWag: 1 }),
    pose({ arms: 2, eyes: "happy", blush: true, mouth: 1, tail: 0, hy: 1 }),
  ],
  victory: [
    pose({ arms: 1, eyes: "happy", mouth: 2, by: -2, legs: [1, 1, 1, 1], tail: 1 }),
    pose({ arms: 1, eyes: "happy", mouth: 2, by: -4, legs: [2, 2, 2, 2], tail: 1, tailWag: 1 }),
    pose({ arms: 1, eyes: "happy", mouth: 1, by: -2, legs: [1, 1, 1, 1], tail: 1 }),
    pose({ arms: 0, eyes: "happy", mouth: 1, by: 0, tail: 0 }),
  ],
  splat: [pose({ flat: true }), pose({ flat: true, hx: 1 })],
  aim: [
    pose({ arms: 1, by: 1, bh: 7, legs: [0, 0, 0, 0], legX: [1, 1, -1, -1], tail: 1, eyes: "squint", ears: 1 }),
    pose({ arms: 1, by: 1, bh: 7, legs: [0, 0, 0, 0], legX: [1, 1, -1, -1], tail: 1, eyes: "squint", ears: 1, tailWag: 1 }),
  ],
  carried: [
    pose({ legs: [2, 2, 2, 2], tail: 2, eyes: "happy", mouth: 1, by: -1 }),
    pose({ legs: [1, 1, 1, 1], tail: 2, eyes: "happy", mouth: 1, by: -1, tailWag: 1 }),
  ],
  bubble: [pose({ curl: true, eyes: "wide" }), pose({ curl: true, eyes: "wide", by: 1 })],
  boop: [pose({ arms: 2, eyes: "happy", mouth: 1 }), pose({ arms: 2, eyes: "happy", mouth: 1, bx: 1 })],
  sleep: [pose({ curl: true, eyes: "sleep" }), pose({ curl: true, eyes: "sleep", by: 1 })],
  carryIdle: [pose({ arms: 1, tail: 0 }), pose({ arms: 1, tail: 0, hy: 1, tailWag: 1 })],
  carryRun: [
    pose({ arms: 1, legs: [0, 0, 0, 1], legX: [0, 0, -1, 1], tail: -1, by: -1 }),
    pose({ arms: 1, legs: [0, 0, 0, 0], legX: [0, 0, 1, -1], tail: -1, by: 0, tailWag: 1 }),
    pose({ arms: 1, legs: [0, 0, 1, 0], legX: [0, 0, 1, -1], tail: -1, by: -1 }),
    pose({ arms: 1, legs: [0, 0, 0, 0], legX: [0, 0, -1, 1], tail: -1, by: 0 }),
  ],
  carryJump: [pose({ arms: 1, legs: [0, 0, 1, 1], tail: 1, by: -1, mouth: 2 })],
  sad: [pose({ ears: 2, eyes: "closed", tail: -2, hy: 1 })],
  dizzy: [pose({ eyes: "dizzy", ears: 1, mouth: 2 }), pose({ eyes: "dizzy", ears: 1, mouth: 2, hx: 1 })],
  sit: [pose({ by: 0, bw: 10, bh: 9, bx: 2, legs: [0, 0, 0, 0], legX: [-1, -1, 0, 0], tail: 1, eyes: "happy", mouth: 1 })],
} satisfies Record<string, Pose[]>;

export type CatAnimName = keyof typeof CAT_ANIMS;

export interface CatAtlas {
  canvas: HTMLCanvasElement;
  index: Record<CatAnimName, number>; // first frame column
  frames: Record<CatAnimName, number>;
}

export const CELL = 24;

export function bakeCatAtlas(pal: CatPalette): CatAtlas {
  const names = Object.keys(CAT_ANIMS) as CatAnimName[];
  let total = 0;
  const index = {} as Record<CatAnimName, number>;
  const frames = {} as Record<CatAnimName, number>;
  for (const n of names) {
    index[n] = total;
    frames[n] = CAT_ANIMS[n].length;
    total += CAT_ANIMS[n].length;
  }
  const canvas = makeCanvas(total * CELL, CELL * 2);
  const ctx = ctx2d(canvas);
  const g = new Grid(CELL, CELL);
  for (const n of names) {
    CAT_ANIMS[n].forEach((p, i) => {
      drawCat(g, p);
      g.bake(ctx, (index[n] + i) * CELL, 0, pal.colors, false);
      g.bake(ctx, (index[n] + i) * CELL, CELL, pal.colors, true);
    });
  }
  return { canvas, index, frames };
}

/** Small round face icon for HUD / lobby (16x16) */
export function bakeCatFace(pal: CatPalette, size = 16): HTMLCanvasElement {
  const g = new Grid(size, size);
  const c = makeCanvas(size, size);
  const ctx = ctx2d(c);
  g.ellipse(2, 4, 12, 11, B);
  g.set(3, 3, B);
  g.rect(3, 2, 2, 2, B);
  g.rect(11, 2, 2, 2, B);
  g.set(12, 3, B);
  g.set(4, 3, PINK);
  g.set(11, 3, PINK);
  g.set(5, 8, EYE);
  g.set(5, 9, PUPIL);
  g.set(10, 8, EYE);
  g.set(10, 9, PUPIL);
  g.set(6, 8, SHINE);
  g.set(11, 8, SHINE);
  g.set(7, 10, PINK);
  g.set(8, 10, PINK);
  g.set(7, 11, O);
  g.set(8, 11, O);
  g.over(3, 11, BLUSH);
  g.over(12, 11, BLUSH);
  g.rect(4, 14, 8, 1, SC);
  g.outline(O);
  g.bake(ctx, 0, 0, pal.colors);
  return c;
}
