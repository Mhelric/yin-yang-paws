import { Grid, ctx2d, makeCanvas } from "./pix";

/** The star egg: 14x16 cells, expressive face, crack overlay, chick for the ending. */

export const EGG_CELL_W = 14;
export const EGG_CELL_H = 16;

const PAL = [
  "",
  "#3a2d4a", // 1 outline
  "#fff6e0", // 2 shell
  "#f2dfb4", // 3 shell shade
  "#ffffff", // 4 highlight
  "#ffcf4d", // 5 star spots gold
  "#2b2238", // 6 eye
  "#ff8fae", // 7 blush / mouth pink
  "#7fd4ff", // 8 tear
  "#ff5d7a", // 9 heart
  "#c48a3a", // 10 crack
];

export type EggFace =
  | "calm"
  | "happy"
  | "scared"
  | "sparkle"
  | "dizzy"
  | "sulk"
  | "teary"
  | "love"
  | "sleepy"
  | "wee";

export const EGG_FACES: EggFace[] = ["calm", "happy", "scared", "sparkle", "dizzy", "sulk", "teary", "love", "sleepy", "wee"];

function drawEgg(g: Grid, face: EggFace, cracked: boolean, squash: number): void {
  g.clear();
  const top = 1 + Math.max(0, squash);
  const h = 14 - Math.max(0, squash);
  const w = 12 + (squash > 0 ? 1 : 0);
  const x0 = squash > 0 ? 0 : 1;
  // egg shape: narrower top
  for (let y = 0; y < h; y++) {
    const t = y / (h - 1);
    const half = (w / 2) * Math.sqrt(1 - Math.pow((t - 0.62) / 0.62, 2)) * (t < 0.62 ? 0.86 + 0.14 * (t / 0.62) : 1);
    const cx = x0 + w / 2;
    for (let x = Math.round(cx - half); x < Math.round(cx + half); x++) g.set(x, top + y, 2);
  }
  // shading right/bottom, highlight top-left
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 14; x++) {
      if (g.get(x, y) !== 2) continue;
      if (g.get(x + 1, y) === 0 || g.get(x, y + 1) === 0) g.set(x, y, 3);
    }
  }
  g.over(4, top + 3, 4);
  g.over(4, top + 4, 4);
  g.over(5, top + 2, 4);
  // gold star spots
  g.over(9, top + 3, 5);
  g.over(3, top + 10, 5);
  g.over(10, top + 10, 5);

  const ey = top + 7;
  const lx = 4;
  const rx = 8;
  switch (face) {
    case "calm":
      g.set(lx, ey, 6);
      g.set(rx, ey, 6);
      g.set(6, ey + 2, 7);
      break;
    case "happy":
      g.set(lx - 1, ey + 1, 6); g.set(lx, ey, 6); g.set(lx + 1, ey + 1, 6);
      g.set(rx - 1, ey + 1, 6); g.set(rx, ey, 6); g.set(rx + 1, ey + 1, 6);
      g.set(6, ey + 2, 7);
      g.set(3, ey + 2, 7); g.set(10, ey + 2, 7);
      break;
    case "scared":
      g.rect(lx - 1, ey - 1, 2, 2, 6); g.set(lx - 1, ey - 1, 4);
      g.rect(rx, ey - 1, 2, 2, 6); g.set(rx, ey - 1, 4);
      g.rect(6, ey + 2, 2, 2, 6);
      g.set(11, ey - 2, 8);
      break;
    case "wee":
      g.set(lx, ey - 1, 6); g.set(lx - 1, ey, 6); g.set(lx, ey + 1, 6);
      g.set(rx, ey - 1, 6); g.set(rx + 1, ey, 6); g.set(rx, ey + 1, 6);
      g.rect(5, ey + 2, 3, 2, 6); g.set(6, ey + 3, 7);
      break;
    case "sparkle":
      for (const x of [lx, rx]) {
        g.set(x, ey - 1, 5); g.set(x - 1, ey, 5); g.set(x, ey, 4); g.set(x + 1, ey, 5); g.set(x, ey + 1, 5);
      }
      g.rect(5, ey + 2, 3, 1, 6); g.set(6, ey + 3, 7);
      break;
    case "dizzy":
      for (const x of [lx, rx]) {
        g.set(x - 1, ey - 1, 6); g.set(x, ey, 6); g.set(x + 1, ey + 1, 6);
        g.set(x + 1, ey - 1, 6); g.set(x - 1, ey + 1, 6);
      }
      g.set(5, ey + 3, 6); g.set(6, ey + 2, 6); g.set(7, ey + 3, 6);
      break;
    case "sulk":
      g.rect(lx - 1, ey, 2, 1, 6);
      g.rect(rx, ey, 2, 1, 6);
      g.set(lx - 1, ey - 2, 6); g.set(lx, ey - 1, 6);
      g.set(rx + 1, ey - 2, 6); g.set(rx, ey - 1, 6);
      g.rect(5, ey + 3, 3, 1, 6);
      break;
    case "teary":
      g.set(lx, ey, 6); g.set(rx, ey, 6);
      g.set(lx, ey + 1, 8); g.set(lx, ey + 2, 8);
      g.set(rx, ey + 1, 8); g.set(rx, ey + 3, 8);
      g.set(5, ey + 3, 6); g.set(6, ey + 2, 6); g.set(7, ey + 3, 6);
      break;
    case "love":
      for (const x of [lx - 1, rx]) {
        g.set(x, ey - 1, 9); g.set(x + 1, ey - 1, 9); g.set(x, ey, 9); g.set(x + 1, ey, 9);
      }
      g.set(6, ey + 2, 7);
      g.set(3, ey + 2, 7); g.set(10, ey + 2, 7);
      break;
    case "sleepy":
      g.rect(lx - 1, ey + 1, 2, 1, 6);
      g.rect(rx, ey + 1, 2, 1, 6);
      g.set(6, ey + 3, 7);
      break;
  }
  if (cracked) {
    // zig-zag crack across the shell
    const cy = top + 4;
    const pts = [[2, cy + 1], [4, cy - 1], [6, cy + 1], [8, cy - 1], [10, cy + 1], [11, cy]];
    for (let i = 0; i < pts.length - 1; i++) g.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 10);
    for (const [x, y] of pts) if (g.get(x, y) === 0) g.set(x, y, 0);
    g.set(7, cy + 2, 10);
  }
  g.outline(1);
}

export interface EggAtlas {
  canvas: HTMLCanvasElement; // columns: faces; rows: [intact, cracked, squashed]
  faceIndex: Record<EggFace, number>;
  glow: HTMLCanvasElement;
  shards: HTMLCanvasElement;
  chick: HTMLCanvasElement; // 3 frames 16x16: peek, pop, happy
}

export function bakeEggAtlas(): EggAtlas {
  const cols = EGG_FACES.length;
  const canvas = makeCanvas(cols * EGG_CELL_W, EGG_CELL_H * 3);
  const ctx = ctx2d(canvas);
  const g = new Grid(EGG_CELL_W, EGG_CELL_H);
  const faceIndex = {} as Record<EggFace, number>;
  EGG_FACES.forEach((f, i) => {
    faceIndex[f] = i;
    drawEgg(g, f, false, 0);
    g.bake(ctx, i * EGG_CELL_W, 0, PAL);
    drawEgg(g, f, true, 0);
    g.bake(ctx, i * EGG_CELL_W, EGG_CELL_H, PAL);
    drawEgg(g, f, false, 2);
    g.bake(ctx, i * EGG_CELL_W, EGG_CELL_H * 2, PAL);
  });

  // soft glow sprite (used additively in the caves and for the lantern light)
  const glow = makeCanvas(64, 64);
  const gx = ctx2d(glow);
  const grad = gx.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,236,170,0.55)");
  grad.addColorStop(0.4, "rgba(255,214,120,0.22)");
  grad.addColorStop(1, "rgba(255,200,100,0)");
  gx.fillStyle = grad;
  gx.fillRect(0, 0, 64, 64);

  // shell shards (4 pieces in a strip, 6x6 each)
  const shards = makeCanvas(24, 6);
  const sx = ctx2d(shards);
  const sg = new Grid(6, 6);
  const shapes = [
    [[1, 1], [4, 1], [4, 3], [2, 4]],
    [[0, 2], [3, 0], [5, 3], [2, 5]],
    [[1, 0], [5, 2], [3, 5]],
    [[0, 1], [5, 1], [2, 4]],
  ];
  shapes.forEach((pts, i) => {
    sg.clear();
    for (let a = 0; a < pts.length; a++) {
      const b = (a + 1) % pts.length;
      sg.line(pts[a][0], pts[a][1], pts[b][0], pts[b][1], 2);
    }
    sg.rect(2, 2, 2, 2, 3);
    sg.bake(sx, i * 6, 0, PAL);
  });

  // star chick (16x16 x 3)
  const chick = makeCanvas(48, 16);
  const cx = ctx2d(chick);
  const cg = new Grid(16, 16);
  const CP = ["", "#3a2d4a", "#ffe066", "#ffc233", "#ffffff", "#ff8a3d", "#2b2238", "#ff8fae", "", "", "#fff6e0"];
  for (let f = 0; f < 3; f++) {
    cg.clear();
    const by = f === 1 ? -2 : 0;
    cg.ellipse(3, 5 + by, 10, 10, 2);
    // star tuft
    cg.set(8, 2 + by, 3); cg.set(7, 3 + by, 3); cg.set(8, 3 + by, 3); cg.set(9, 3 + by, 3); cg.set(8, 4 + by, 3);
    // wings
    cg.set(2, 10 + by, 3); cg.set(13, 10 + by, 3);
    if (f === 2) { cg.set(1, 8 + by, 3); cg.set(14, 8 + by, 3); }
    // eyes
    if (f === 2) {
      cg.set(5, 9 + by, 6); cg.set(6, 8 + by, 6); cg.set(7, 9 + by, 6);
      cg.set(9, 9 + by, 6); cg.set(10, 8 + by, 6); cg.set(11, 9 + by, 6);
    } else {
      cg.rect(6, 8 + by, 1, 2, 6); cg.rect(10, 8 + by, 1, 2, 6);
      cg.set(6, 8 + by, 4); cg.set(10, 8 + by, 4);
    }
    cg.set(8, 11 + by, 5); cg.set(7, 11 + by, 5);
    cg.set(4, 11 + by, 7); cg.set(12, 11 + by, 7);
    // shell bottom
    cg.rect(3, 13, 10, 3, 10);
    for (let x = 3; x < 13; x += 2) cg.set(x, 12, 10);
    cg.outline(1);
    cg.bake(cx, f * 16, 0, CP);
  }

  return { canvas, faceIndex, glow, shards, chick };
}
