import {
  SUB,
  TILE_SUB,
  T_BRICK,
  T_EARTH,
  T_EMPTY,
  T_INK,
  T_MOSS,
  T_PAPER,
  T_PLAT,
  T_STONE,
  T_THORN,
  T_WATER,
  T_WOOD,
} from "./constants";
import type { DoorSkin, LevelDef, ZoneTheme } from "./types";

/**
 * ASCII zone compiler.
 *
 * Tiles:   '#' ground   '%' stone   '&' brick   '$' wood   '=' one-way bamboo
 *          '~' water    '^' thorns  '"' moss    '(' ink (Melmel only)   ')' paper (Jaijai only)
 *          '.' or ' ' empty
 * Markers: any letter or digit. The marker cell is empty; entities listed in the
 *          zone's `ents` table under that character are anchored at that cell.
 *
 * Zones are placed left-to-right and bottom-aligned in one global grid.
 */

export type Ent =
  | { t: "cp"; egg?: [number, number]; spread?: number; order?: number }
  | { t: "plate"; w?: number; weight?: number; ch: string; latch?: boolean }
  | { t: "zone"; w: number; h: number; who?: 0 | 1 | 2; ch: string; latch?: boolean }
  | { t: "hug"; w: number; h: number; ch?: string; photo?: number }
  | { t: "bell"; ch?: string; crow?: boolean }
  | { t: "door"; w: number; h: number; dx?: number; dy?: number; speed?: number; need: string[]; skin?: DoorSkin }
  | { t: "ladder" | "bridge"; w?: number; rows: number; gap?: number; need: string[] }
  | { t: "mover"; w: number; to: [number, number]; speed?: number; mode?: 0 | 1; need?: string[]; pause?: number; skin?: "raft" | "lift" | "cloud"; hPx?: number; dyPx?: number }
  | { t: "pulley"; w?: number; dx: number; range?: number; speed?: number }
  | { t: "lily"; w?: number; depthPx?: number }
  | { t: "crumble"; w?: number }
  | { t: "seesaw"; half?: number }
  | { t: "totem" }
  | { t: "lantern"; ch?: string }
  | { t: "fish" }
  | { t: "sign"; icon: string; text: string }
  | { t: "decor"; kind: string; dxPx?: number; dyPx?: number }
  | { t: "wind"; w: number; h: number; need?: string[]; dxPx?: number }
  | { t: "crow"; x0: number; x1: number; top: number; perch: [number, number]; start: string; defeat: string }
  | { t: "nest" };

export interface ZoneSpec {
  key: ZoneTheme;
  name: string;
  map: string[];
  ents: Record<string, Ent | Ent[]>;
  /** optional camera clamp rows (relative to zone map top) */
  camTop?: number;
}

const TILE_CHARS: Record<string, number> = {
  "#": T_EARTH,
  "%": T_STONE,
  "&": T_BRICK,
  $: T_WOOD,
  "=": T_PLAT,
  "~": T_WATER,
  "^": T_THORN,
  '"': T_MOSS,
  "(": T_INK,
  ")": T_PAPER,
  ".": T_EMPTY,
  " ": T_EMPTY,
};

const T = TILE_SUB;
const PX = SUB;

export function compileLevel(zones: ZoneSpec[], opts: { padTop?: number } = {}): LevelDef {
  const cpOrder: number[] = [];
  const padTop = opts.padTop ?? 0;
  let width = 0;
  let maxRows = 0;
  for (const z of zones) {
    const w = z.map[0].length;
    for (let r = 0; r < z.map.length; r++) {
      if (z.map[r].length !== w) {
        throw new Error(`Zone "${z.name}" row ${r} has width ${z.map[r].length}, expected ${w}`);
      }
    }
    width += w;
    if (z.map.length > maxRows) maxRows = z.map.length;
  }
  const height = maxRows + padTop;
  const tiles = new Uint8Array(width * height);

  const level: LevelDef = {
    width,
    height,
    tiles,
    zones: [],
    channels: [],
    checkpoints: [],
    winds: [],
    plates: [],
    triggers: [],
    hugZones: [],
    bells: [],
    doors: [],
    bridges: [],
    movers: [],
    pulleys: [],
    sinks: [],
    crumbles: [],
    seesaws: [],
    totems: [],
    lanterns: [],
    fish: [],
    signs: [],
    decor: [],
    crow: null,
    nestX: 0,
    nestY: 0,
    photoCount: 0,
  };

  const ch = (name: string | undefined): number => {
    if (!name) return -1;
    let i = level.channels.indexOf(name);
    if (i < 0) {
      i = level.channels.length;
      level.channels.push(name);
    }
    return i;
  };
  const chs = (names: string[] | undefined): number[] => (names ?? []).map((n) => ch(n));

  let x0 = 0;
  const pendingCrowBells: number[] = [];
  for (let zi = 0; zi < zones.length; zi++) {
    const z = zones[zi];
    const zw = z.map[0].length;
    const yOff = height - z.map.length;
    level.zones.push({
      id: zi,
      key: z.key,
      name: z.name,
      x0T: x0,
      x1T: x0 + zw - 1,
      camTopT: yOff + (z.camTop ?? 0),
      camBottomT: height,
    });
    const markers: { c: string; tx: number; ty: number }[] = [];
    for (let r = 0; r < z.map.length; r++) {
      const row = z.map[r];
      for (let c = 0; c < zw; c++) {
        const chr = row[c];
        const t = TILE_CHARS[chr];
        const gx = x0 + c;
        const gy = yOff + r;
        if (t !== undefined) {
          tiles[gy * width + gx] = t;
        } else if (/[A-Za-z0-9]/.test(chr)) {
          markers.push({ c: chr, tx: gx, ty: gy });
        } else {
          throw new Error(`Zone "${z.name}": unknown map char '${chr}' at ${c},${r}`);
        }
      }
    }
    const seen = new Set<string>();
    const cpStart = level.checkpoints.length;
    cpOrder.length = 0;
    for (const m of markers) {
      if (seen.has(m.c)) throw new Error(`Zone "${z.name}": marker '${m.c}' used twice`);
      seen.add(m.c);
      const spec = z.ents[m.c];
      if (!spec) throw new Error(`Zone "${z.name}": marker '${m.c}' has no entity`);
      const list = Array.isArray(spec) ? spec : [spec];
      for (const e of list) placeEnt(e, m.tx, m.ty);
    }
    // checkpoints follow declaration order (journey order), not map-row order
    const zoneCps = level.checkpoints.splice(cpStart).map((c, i) => ({ c, o: cpOrder[i] }));
    zoneCps.sort((a, b) => a.o - b.o);
    for (const z2 of zoneCps) level.checkpoints.push(z2.c);
    for (const key of Object.keys(z.ents)) {
      if (!seen.has(key)) throw new Error(`Zone "${z.name}": entity '${key}' has no marker in the map`);
    }
    x0 += zw;
  }

  function placeEnt(e: Ent, tx: number, ty: number): void {
    const x = tx * T;
    const y = ty * T;
    const groundY = (ty + 1) * T; // top of the cell below the marker
    switch (e.t) {
      case "cp": {
        const spread = (e.spread ?? 1.5) * T;
        const cx = x + 8 * PX;
        const egg = e.egg ?? [0, 0];
        cpOrder.push(e.order ?? level.checkpoints.length);
        level.checkpoints.push({
          x: cx,
          y: groundY,
          spawn0X: cx - spread - 6 * PX,
          spawn0Y: groundY - 14 * PX,
          spawn1X: cx + spread - 6 * PX,
          spawn1Y: groundY - 14 * PX,
          eggX: cx - 5 * PX + egg[0] * T,
          eggY: groundY - 12 * PX + egg[1] * T,
        });
        break;
      }
      case "plate":
        level.plates.push({ x, y: groundY, w: (e.w ?? 2) * T, weight: e.weight ?? 1, ch: ch(e.ch), latch: e.latch ?? false });
        break;
      case "zone":
        level.triggers.push({ x, y, w: e.w * T, h: e.h * T, who: e.who ?? 0, ch: ch(e.ch), latch: e.latch ?? true });
        break;
      case "hug":
        level.hugZones.push({ x, y, w: e.w * T, h: e.h * T, ch: ch(e.ch), photo: e.photo ?? -1 });
        if (e.photo !== undefined && e.photo + 1 > level.photoCount) level.photoCount = e.photo + 1;
        break;
      case "bell": {
        const idx = level.bells.length;
        level.bells.push({ x: x + 8 * PX, y: y + 8 * PX, ch: ch(e.ch) });
        if (e.crow) pendingCrowBells.push(idx);
        break;
      }
      case "door":
        level.doors.push({
          x, y, w: e.w * T, h: e.h * T,
          dx: (e.dx ?? 0) * T, dy: (e.dy ?? -e.h) * T,
          speed: e.speed ?? 16, need: chs(e.need), skin: e.skin ?? "stone",
        });
        break;
      case "ladder":
      case "bridge":
        level.bridges.push({
          x, y, w: (e.w ?? 1) * T, rows: e.rows, gap: (e.gap ?? 2) * T,
          need: chs(e.need), skin: e.t,
        });
        break;
      case "mover": {
        const h = (e.hPx ?? 6) * PX;
        const yy = y + (e.dyPx ?? 0) * PX;
        level.movers.push({
          x, y: yy, w: e.w * T, h,
          x2: x + e.to[0] * T, y2: yy + e.to[1] * T,
          speed: e.speed ?? 16, mode: e.mode ?? 0, need: chs(e.need), pause: e.pause ?? 40,
          skin: e.skin ?? "raft",
        });
        break;
      }
      case "pulley":
        level.pulleys.push({
          lx: x, rx: x + e.dx * T, y, w: (e.w ?? 2) * T,
          range: (e.range ?? 3) * T, speed: e.speed ?? 12,
        });
        break;
      case "lily":
        level.sinks.push({ x, y: y + 12 * PX, w: (e.w ?? 2) * T, depth: (e.depthPx ?? 14) * PX });
        break;
      case "crumble":
        level.crumbles.push({ x, y, w: (e.w ?? 2) * T });
        break;
      case "seesaw":
        level.seesaws.push({ x: x + 8 * PX, y: groundY - 10 * PX, half: (e.half ?? 2.5) * T });
        break;
      case "totem":
        level.totems.push({ x: x + 8 * PX, y: groundY });
        break;
      case "lantern":
        level.lanterns.push({ x: x + 8 * PX, y: groundY, ch: ch(e.ch) });
        break;
      case "fish":
        level.fish.push({ x: x + 8 * PX, y: y + 8 * PX });
        break;
      case "sign":
        level.signs.push({ x: x + 8 * PX, y: groundY, icon: e.icon, text: e.text });
        break;
      case "decor":
        level.decor.push({ x: x + 8 * PX + (e.dxPx ?? 0) * PX, y: groundY + (e.dyPx ?? 0) * PX, kind: e.kind });
        break;
      case "wind":
        level.winds.push({ x: x + (e.dxPx ?? 0) * PX, y, w: e.w * T, h: e.h * T, need: chs(e.need) });
        break;
      case "crow":
        level.crow = {
          arenaX0: e.x0 * T + x,
          arenaX1: e.x1 * T + x,
          arenaTop: y + e.top * T,
          groundY,
          perchX: x + e.perch[0] * T,
          perchY: y + e.perch[1] * T,
          startCh: ch(e.start),
          defeatCh: ch(e.defeat),
          bells: [],
        };
        break;
      case "nest":
        level.nestX = x + 8 * PX;
        level.nestY = groundY;
        break;
    }
  }

  if (level.crow) level.crow.bells = pendingCrowBells;
  if (level.checkpoints.length === 0) throw new Error("Level has no checkpoints");
  if (level.channels.length > 250) throw new Error("Too many channels");
  return level;
}
