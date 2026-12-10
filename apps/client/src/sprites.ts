import {
  EGG_CRACKED,
  EGG_HATCHED,
  EGG_INTACT,
  EGG_SHATTERED,
  TILE_BAMBOO_PLAT,
  TILE_EARTH,
  TILE_GRASS_TOP,
  TILE_MOSS_CUSHION,
  TILE_SIZE,
  TILE_SPIKE,
  TILE_STONE,
  TILE_WATER_DEEP,
  TILE_WATER_TOP,
  VIEW_H,
  VIEW_W,
  type LevelDef,
} from "@paws/sim";

/**
 * Handcrafted 16x16 Pixel-Art Sprite & Tile Pre-Baker.
 * All sprites & static level tiles are pre-rendered ONCE at startup into tiny offscreen canvases
 * so runtime rendering on Samsung Galaxy J2 Pro uses fast hardware Canvas blits with zero GC!
 *
 * Cat Frame Indices (8 frames per direction):
 *  0: Idle 0
 *  1: Idle 1 (bob)
 *  2: Run 0 (stride out)
 *  3: Run 1 (tuck bounce)
 *  4: Jump (ears back, paws up)
 *  5: Fall (paws spread)
 *  6: Carry (paws raised holding egg/partner!)
 *  7: Hug / Purr (happy ^ ^ eyes, rosy blush, arms out!)
 */

export interface BakedAssets {
  // [catId 0=Black, 1=White][dir 0=Left, 1=Right] -> 128x16 strip (8 frames of 16x16)
  cats: [[HTMLCanvasElement, HTMLCanvasElement], [HTMLCanvasElement, HTMLCanvasElement]];
  // 4 frames of 16x16: Intact, Cracked, Shattered, Hatched Star-Chick!
  eggSheet: HTMLCanvasElement;
  // Pre-baked static terrain layer for the entire 84x18 level (1344x288 px = ~1.5 MB RGBA once!)
  levelStaticCanvas: HTMLCanvasElement;
  // Pre-baked 320x180 twilight bamboo sky backdrop (1 single blit to clear screen!)
  skyBackdrop: HTMLCanvasElement;
}

// Palette Legend for 16x16 Cat Pixel Grids:
// '.' = transparent
// 'O' = crisp 1px dark outline
// 'B' = primary fur body
// 'H' = soft rim/ear highlight
// 'S' = soft lower shade
// 'E' = bright eye color
// 'P' = inner ear / cute nose / cheek blush
// 'W' = eye sparkle / whisker accent

const CAT_FRAMES_RIGHT: string[][] = [
  // Frame 0: Idle 0 (perky ears, upright curled tail, bright eyes)
  [
    "....OO....OO....",
    "...OBHO..OHBO...",
    "...OBPOOOOOOBO..",
    "..OBHHHHHHHHBO..",
    "..OBBBEWWBEBBBO.",
    "..OBBBBBPBBBBBO.",
    "...OBBBBBBBBBO..",
    "..OOOBBBBBBBBO..",
    ".OBHOOBBBBBBSO..",
    ".OBO.OBBBBBBSO..",
    ".OBO.OBBBBBBSO..",
    "..OO.OBBBBBBSO..",
    ".....OBBBOOBBO..",
    ".....OSSO..OSSO.",
  ],
  // Frame 1: Idle 1 (gentle breathing squash + tail flick)
  [
    "................",
    "....OO....OO....",
    "...OBHO..OHBO...",
    "...OBPOOOOOOBO..",
    "..OBHHHHHHHHBO..",
    "..OBBBEWWBEBBBO.",
    "..OBBBBBPBBBBBO.",
    ".OO.OBBBBBBBBO..",
    "OBHO.OBBBBBBSO..",
    "OBO..OBBBBBBSO..",
    ".OO..OBBBBBBSO..",
    "....OBBBBBBBBSO.",
    ".....OBBBOOBBO..",
    ".....OSSO..OSSO.",
  ],
  // Frame 2: Run 0 (full stretch stride!)
  [
    "....OO....OO....",
    "...OBHO..OHBO...",
    "...OBPOOOOOOBO..",
    "..OBHHHHHHHHBO..",
    "..OBBBEWWBEBBBO.",
    "..OBBBBBPBBBBBO.",
    "OO.OBBBBBBBBBO..",
    "OBHOBBBBBBBBSO..",
    ".OOOBBBBBBBBSO..",
    "...OBBBBBBBBSOO.",
    "...OBBBO.OBBBOHO",
    "..OBBO....OSSO..",
    "..OSSO..........",
    "................",
  ],
  // Frame 3: Run 1 (mid-air bounce tuck)
  [
    "................",
    "....OO....OO....",
    "...OBHO..OHBO...",
    "...OBPOOOOOOBO..",
    "..OBHHHHHHHHBO..",
    "..OBBBEWWBEBBBO.",
    "..OBBBBBPBBBBBO.",
    ".OO.OBBBBBBBBO..",
    "OBHOOBBBBBBBBSO.",
    ".OO.OBBBBBBBBSO.",
    ".....OBBBBBBSO..",
    ".....OBBOOBBO...",
    "......OO..OO....",
    "................",
  ],
  // Frame 4: Jump (reaching upward, tail streaming down)
  [
    "...OO.....OO....",
    "..OBHO...OHBO...",
    "..OBPOOOOOOBO...",
    "..OBHHHHHHHHBO..",
    "..OBBBEWWBEBBBO.",
    "..OBBBBBPBBBBBO.",
    "...OBBBBBBBBBOOO",
    "...OBBBBBBBBOHBO",
    "..OOOBBBBBBSO.OO",
    ".OBO.OBBBBBSO...",
    "..OO.OBBBOOBO...",
    ".....OBBO.OSSO..",
    ".....OSSO.......",
    "................",
  ],
  // Frame 5: Fall (paws spread wide for balance, tail high!)
  [
    ".OO.OO....OO....",
    "OBHOBHO..OHBO...",
    "OBOOBPOOOOOOBO..",
    ".OOOBHHHHHHHHBO.",
    "...OBBBEWWBEBBBO",
    "...OBBBBBPBBBBBO",
    "..OOOBBBBBBBBOOO",
    ".OBHOBBBBBBBBOHO",
    "..OO.OBBBBBBSOO.",
    ".....OBBBBBBSO..",
    "....OBBO..OBBO..",
    "....OSSO..OSSO..",
    "................",
    "................",
  ],
  // Frame 6: Carry (both front paws raised overhead supporting Egg or Partner!)
  [
    "..OO........OO..",
    ".OBHO.OO..OOOHBO",
    "..OO.OBHOOHBOOO.",
    ".....OBPOOOOBO..",
    "....OBHHHHHHHBO.",
    "....OBBEWWBEBBO.",
    "...OOBBBBPBBBBO.",
    "..OBHOBBBBBBBBO.",
    "..OBO.OBBBBBBSO.",
    "...OO.OBBBBBBSO.",
    "......OBBBBBBSO.",
    "......OBBBOOBBO.",
    "......OSSO.OSSO.",
    "................",
  ],
  // Frame 7: Couple Hug / Purr (happy crescent eyes, rosy cheeks, reaching paws forward!)
  [
    "....OO....OO....",
    "...OBHO..OHBO...",
    "...OBPOOOOOOBO..",
    "..OBHHHHHHHHBO..",
    "..OBBBOOOOBOBBO.",
    "..OBBPBBBBBPBBO.",
    "...OBBBBBBBBBOOO",
    "..OOOBBBBBBBBHBO",
    ".OBHOOBBBBBBBBOO",
    "..OO.OBBBBBBSO..",
    ".....OBBBBBBSO..",
    ".....OBBBBBBSO..",
    ".....OBBBOOBBO..",
    ".....OSSO..OSSO.",
  ],
];

const BLACK_CAT_PALETTE: Record<string, string> = {
  O: "#0b0c14",
  B: "#212438",
  H: "#3d4366",
  S: "#151726",
  E: "#ffd166", // Bright warm amber eyes
  W: "#fffbeb",
  P: "#ff8fab", // Cute pink nose & blush
};

const WHITE_CAT_PALETTE: Record<string, string> = {
  O: "#222034",
  B: "#fff8f0",
  H: "#ffffff",
  S: "#dfd3c3",
  E: "#38bdf8", // Bright sky-blue eyes
  W: "#1d3557",
  P: "#ff758f", // Rosy ears & blush
};

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function bakeCatStrip(
  palette: Record<string, string>,
  flipX: boolean,
): HTMLCanvasElement {
  const canvas = makeCanvas(16 * CAT_FRAMES_RIGHT.length, 16);
  const ctx = canvas.getContext("2d")!;

  for (let f = 0; f < CAT_FRAMES_RIGHT.length; f++) {
    const grid = CAT_FRAMES_RIGHT[f];
    const ox = f * 16;
    const oy = 2; // Align feet cleanly to bottom of 16x16 cell (row 15)
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      for (let c = 0; c < 16; c++) {
        const key = row[c];
        if (!key || key === ".") continue;
        const color = palette[key];
        if (!color) continue;
        ctx.fillStyle = color;
        const px = flipX ? ox + (15 - c) : ox + c;
        ctx.fillRect(px, oy + r, 1, 1);
      }
    }
  }
  return canvas;
}

const EGG_GRIDS: string[][] = [
  // 0: EGG_INTACT (Glowing Starlight Egg)
  [
    "......OOOO......",
    "....OOWWWWOO....",
    "...OWWYYYYWWO...",
    "..OWWYGGGGYWWO..",
    "..OWYGGWWGGYWO..",
    ".OWWYGGGGGGYWWO.",
    ".OWWWYYYYYYWWWO.",
    ".OWWWWWWWWWWWWO.",
    ".OSSSSSSSSSSSSO.",
    "..OSSSSSSSSSSO..",
    "...OOSSSSSSOO...",
    ".....OOOOOO.....",
  ],
  // 1: EGG_CRACKED (Zig-zag crack + amber panic tint!)
  [
    "......OOOO......",
    "....OOWWWWOO....",
    "...OWWYOYYWWO...",
    "..OWWYGOOGYWWO..",
    "..OWYGOOWGGYWO..",
    ".OWWYGOOOGGYWWO.",
    ".OWWWYOOYYYWWWO.",
    ".OWWWWOOOWWWWWO.",
    ".OSSSSSOSSSSSSO.",
    "..OSSSSSSSSSSO..",
    "...OOSSSSSSOO...",
    ".....OOOOOO.....",
  ],
  // 2: EGG_SHATTERED (Bursting shell shards)
  [
    "..OO........OO..",
    ".OWWO..OO..OWWO.",
    "..OO..OGGO..OO..",
    "......OGGO......",
    "OO..........OO..",
    "OWO..OO..OO.OWO.",
    ".OO.OSSO.OSO.OO.",
    ".....OO...OO....",
    "..OO........OO..",
    ".OSSO......OSSO.",
    "..OO........OO..",
    "................",
  ],
  // 3: EGG_HATCHED (Golden Star-Chick peeking out of shell with tiny wings!)
  [
    ".....OO..OO.....",
    "....OYYYYYYO....",
    "...OYYYYYYYYO...",
    "..OYYBOYYOBYYO..",
    ".OOYYYYRRYYYYOO.",
    "OYYYYYYYYYYYYYYO",
    ".OOOWOWWWOWOWOO.",
    "..OWOWWWWWOWWO..",
    "..OSSSSSSSSSSO..",
    "...OOSSSSSSOO...",
    ".....OOOOOO.....",
    "................",
  ],
];

const EGG_PALETTE: Record<string, string> = {
  O: "#1d1e2c",
  W: "#fffcf2",
  S: "#e6ccb2",
  Y: "#ffd166",
  G: "#72efdd",
  B: "#1d1e2c",
  R: "#ff758f",
};

function bakeEggSheet(): HTMLCanvasElement {
  const canvas = makeCanvas(16 * 4, 16);
  const ctx = canvas.getContext("2d")!;
  for (let f = 0; f < 4; f++) {
    const grid = EGG_GRIDS[f];
    const ox = f * 16;
    const oy = 4;
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      for (let c = 0; c < 16; c++) {
        const k = row[c];
        if (!k || k === ".") continue;
        ctx.fillStyle = EGG_PALETTE[k];
        ctx.fillRect(ox + c, oy + r, 1, 1);
      }
    }
  }
  return canvas;
}

function bakeSkyBackdrop(): HTMLCanvasElement {
  const canvas = makeCanvas(VIEW_W, VIEW_H);
  const ctx = canvas.getContext("2d")!;

  // Banded pixel-art dusk-to-bamboo-mist sky (crisp stepped bands, zero muddy gradients!)
  const bands: [number, string][] = [
    [0, "#16213e"],
    [24, "#1f305e"],
    [52, "#2c497f"],
    [82, "#3d6cb9"],
    [110, "#649dad"],
    [136, "#95c6b0"],
    [158, "#cbe4c4"],
  ];
  for (let i = 0; i < bands.length; i++) {
    const y0 = bands[i][0];
    const y1 = i + 1 < bands.length ? bands[i + 1][0] : VIEW_H;
    ctx.fillStyle = bands[i][1];
    ctx.fillRect(0, y0, VIEW_W, y1 - y0);
  }

  // Pixel Moon & Twinkling Stars in upper sky
  ctx.fillStyle = "#fff9db";
  ctx.fillRect(262, 18, 16, 16);
  ctx.fillRect(260, 20, 20, 12);
  ctx.fillRect(264, 16, 12, 20);
  ctx.fillStyle = "#ffe066";
  ctx.fillRect(265, 21, 3, 3);
  ctx.fillRect(271, 26, 4, 3);

  const stars = [
    [22, 14],
    [58, 28],
    [94, 12],
    [138, 22],
    [176, 15],
    [214, 32],
    [300, 14],
    [40, 44],
    [155, 42],
  ];
  ctx.fillStyle = "#fff3bf";
  for (let i = 0; i < stars.length; i++) {
    ctx.fillRect(stars[i][0], stars[i][1], 1, 1);
    if (i % 3 === 0) {
      ctx.fillRect(stars[i][0] - 1, stars[i][1], 3, 1);
      ctx.fillRect(stars[i][0], stars[i][1] - 1, 1, 3);
    }
  }

  // Distant Mountain Silhouettes
  ctx.fillStyle = "#2b4c65";
  for (let x = 0; x < VIEW_W; x++) {
    const h1 = Math.sin(x * 0.025) * 18 + Math.cos(x * 0.06) * 8 + 122;
    ctx.fillRect(x, h1 | 0, 1, VIEW_H - (h1 | 0));
  }
  ctx.fillStyle = "#23404a";
  for (let x = 0; x < VIEW_W; x++) {
    const h2 = Math.cos(x * 0.032 + 1.2) * 14 + Math.sin(x * 0.08) * 5 + 140;
    ctx.fillRect(x, h2 | 0, 1, VIEW_H - (h2 | 0));
  }

  return canvas;
}

function hash2D(x: number, y: number): number {
  let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  n = (n ^ (n >>> 13)) * 1274126177;
  return (n ^ (n >>> 16)) >>> 0;
}

function bakeLevelStaticCanvas(level: LevelDef): HTMLCanvasElement {
  const canvas = makeCanvas(level.width * TILE_SIZE, level.height * TILE_SIZE);
  const ctx = canvas.getContext("2d")!;

  // 1. Background decorative bamboo stalks behind platforms for lush depth!
  for (let tx = 2; tx < level.width - 2; tx += 3) {
    const h = hash2D(tx, 77);
    if ((h & 3) === 0) continue;
    const bx = tx * TILE_SIZE + (h % 7);
    ctx.fillStyle = (h & 1) === 0 ? "rgba(45, 106, 79, 0.38)" : "rgba(64, 145, 108, 0.32)";
    ctx.fillRect(bx, 24, 3, level.height * TILE_SIZE - 24);
    // Bamboo joints & tiny leaves
    ctx.fillStyle = "rgba(183, 228, 199, 0.32)";
    for (let by = 32; by < level.height * TILE_SIZE; by += 18) {
      ctx.fillRect(bx - 1, by, 5, 1);
      if (((by + tx) & 1) === 0) {
        ctx.fillRect(bx + 3, by - 2, 4, 2);
        ctx.fillRect(bx - 4, by + 2, 4, 2);
      }
    }
  }

  // 2. Crisp 16x16 Tiles
  for (let ty = 0; ty < level.height; ty++) {
    for (let tx = 0; tx < level.width; tx++) {
      const t = level.tiles[ty * level.width + tx];
      if (t === 0) continue;
      const px = tx * TILE_SIZE;
      const py = ty * TILE_SIZE;
      const h = hash2D(tx, ty);

      if (t === TILE_GRASS_TOP) {
        // Rich soil base
        ctx.fillStyle = "#5c3a21";
        ctx.fillRect(px, py, 16, 16);
        ctx.fillStyle = "#422815";
        ctx.fillRect(px + (h % 9), py + 9 + (h % 4), 3, 2);
        ctx.fillRect(px + ((h >> 3) % 11), py + 12, 2, 2);
        // Dark border top
        ctx.fillStyle = "#1b4332";
        ctx.fillRect(px, py, 16, 1);
        // Lush emerald grass cap + overhanging tufts
        ctx.fillStyle = "#40916c";
        ctx.fillRect(px, py + 1, 16, 5);
        ctx.fillStyle = "#74c69d";
        ctx.fillRect(px, py + 1, 16, 2);
        for (let gx = 0; gx < 16; gx += 4) {
          const drop = ((h >> gx) & 1) + 1;
          ctx.fillStyle = "#40916c";
          ctx.fillRect(px + gx, py + 6, 3, drop);
        }
        // Occasional tiny pixel wildflower on top!
        if ((h % 5) === 0) {
          ctx.fillStyle = (h & 8) !== 0 ? "#ffd166" : "#ffafcc";
          ctx.fillRect(px + 4 + (h % 7), py - 2, 2, 2);
        }
      } else if (t === TILE_EARTH) {
        ctx.fillStyle = "#4a2e1b";
        ctx.fillRect(px, py, 16, 16);
        ctx.fillStyle = "#3b2314";
        ctx.fillRect(px + (h % 10), py + ((h >> 2) % 10), 4, 3);
        ctx.fillStyle = "#6c462c";
        ctx.fillRect(px + ((h >> 4) % 12), py + ((h >> 6) % 12), 2, 2);
      } else if (t === TILE_STONE) {
        ctx.fillStyle = "#3d4852";
        ctx.fillRect(px, py, 16, 16);
        ctx.fillStyle = "#22292f";
        ctx.fillRect(px, py, 16, 1);
        ctx.fillRect(px, py + 8, 16, 1);
        ctx.fillRect(px + 8, py, 1, 8);
        ctx.fillRect(px + 3, py + 8, 1, 8);
        ctx.fillStyle = "#5c6b73";
        ctx.fillRect(px + 1, py + 1, 6, 2);
        ctx.fillRect(px + 5, py + 9, 8, 2);
      } else if (t === TILE_BAMBOO_PLAT) {
        // One-way woven bamboo bridge plank (6px thick at top of tile)
        ctx.fillStyle = "#1b4332";
        ctx.fillRect(px, py, 16, 6);
        ctx.fillStyle = "#74c69d";
        ctx.fillRect(px, py + 1, 16, 2);
        ctx.fillStyle = "#52b788";
        ctx.fillRect(px, py + 3, 16, 2);
        // Rope lashings
        ctx.fillStyle = "#e0a96d";
        ctx.fillRect(px + 3, py, 2, 6);
        ctx.fillRect(px + 11, py, 2, 6);
      } else if (t === TILE_MOSS_CUSHION) {
        // Springy Velvet Moss & Blossom Cushion (safe egg landing pad!)
        ctx.fillStyle = "#5c3a21";
        ctx.fillRect(px, py + 6, 16, 10);
        ctx.fillStyle = "#1b4332";
        ctx.fillRect(px, py - 1, 16, 8);
        ctx.fillStyle = "#52b788";
        ctx.fillRect(px + 1, py, 14, 6);
        ctx.fillStyle = "#b7e4c7";
        ctx.fillRect(px + 2, py, 12, 2);
        // Pink sakura cushion stitches so players instantly spot safe egg pads!
        ctx.fillStyle = "#ff8fab";
        ctx.fillRect(px + 3, py + 2, 2, 2);
        ctx.fillRect(px + 10, py + 3, 2, 2);
      } else if (t === TILE_SPIKE) {
        // Crimson thorny brambles
        ctx.fillStyle = "#2b0912";
        ctx.fillRect(px, py + 11, 16, 5);
        for (let sx = 0; sx < 16; sx += 4) {
          ctx.fillStyle = "#9d0208";
          ctx.fillRect(px + sx + 1, py + 5, 2, 8);
          ctx.fillStyle = "#ff4d6d";
          ctx.fillRect(px + sx + 1, py + 3, 2, 3);
        }
      } else if (t === TILE_WATER_DEEP) {
        ctx.fillStyle = "rgba(20, 95, 138, 0.78)";
        ctx.fillRect(px, py, 16, 16);
      } else if (t === TILE_WATER_TOP) {
        ctx.fillStyle = "rgba(34, 139, 184, 0.72)";
        ctx.fillRect(px, py + 3, 16, 13);
        ctx.fillStyle = "#90e0ef";
        ctx.fillRect(px, py + 2, 16, 2);
      }
    }
  }

  // 3. Wooden Signposts baked into background
  for (let i = 0; i < level.signposts.length; i++) {
    const sp = level.signposts[i];
    const px = sp.tileX * TILE_SIZE;
    const py = sp.tileY * TILE_SIZE;
    ctx.fillStyle = "#3b2314";
    ctx.fillRect(px + 7, py + 6, 3, 10);
    ctx.fillRect(px + 1, py, 14, 8);
    ctx.fillStyle = "#c99764";
    ctx.fillRect(px + 2, py + 1, 12, 6);
    ctx.fillStyle = "#5c3a21";
    ctx.fillRect(px + 4, py + 3, 8, 1);
    ctx.fillRect(px + 4, py + 5, 6, 1);
  }

  // 4. Sacred Moonlit Shrine Torii Arch & Golden Nest at Goal!
  const gx = (level.goalX >> 4) - 20;
  const gy = (level.goalY >> 4) - 40;
  // Crimson-vermilion Torii pillars
  ctx.fillStyle = "#370617";
  ctx.fillRect(gx + 3, gy + 6, 6, 34);
  ctx.fillRect(gx + 31, gy + 6, 6, 34);
  ctx.fillRect(gx - 2, gy + 2, 44, 6);
  ctx.fillRect(gx + 1, gy + 11, 38, 4);
  ctx.fillStyle = "#e63946";
  ctx.fillRect(gx + 4, gy + 6, 4, 34);
  ctx.fillRect(gx + 32, gy + 6, 4, 34);
  ctx.fillRect(gx - 1, gy + 3, 42, 4);
  ctx.fillRect(gx + 2, gy + 12, 36, 2);
  // Golden Yin-Yang plaque & woven golden nest
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(gx + 17, gy + 6, 6, 6);
  ctx.fillStyle = "#9c6644";
  ctx.fillRect(gx + 11, gy + 35, 18, 5);
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(gx + 13, gy + 34, 14, 3);

  return canvas;
}

export function bakeAllAssets(level: LevelDef): BakedAssets {
  const blackRight = bakeCatStrip(BLACK_CAT_PALETTE, false);
  const blackLeft = bakeCatStrip(BLACK_CAT_PALETTE, true);
  const whiteRight = bakeCatStrip(WHITE_CAT_PALETTE, false);
  const whiteLeft = bakeCatStrip(WHITE_CAT_PALETTE, true);

  return {
    cats: [
      [blackLeft, blackRight],
      [whiteLeft, whiteRight],
    ],
    eggSheet: bakeEggSheet(),
    levelStaticCanvas: bakeLevelStaticCanvas(level),
    skyBackdrop: bakeSkyBackdrop(),
  };
}

export { EGG_INTACT, EGG_CRACKED, EGG_SHATTERED, EGG_HATCHED };
