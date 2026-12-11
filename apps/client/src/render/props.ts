import { SEESAW_LIFT, SUB, type LevelDef, type WorldState } from "@paws/sim";
import { Grid, ctx2d, makeCanvas, pixCircle } from "./pix";
import { BAMBOO, TEMPLE_BRICK, WOOD } from "./theme";

const px = (v: number): number => Math.round(v / SUB);

// ----------------------------------------------------------------------------
// Pictogram icons for signs (16x16)
// ----------------------------------------------------------------------------
const ICON_PAL = ["", "#2b2238", "#2b2740", "#f7f3fb", "#fff6e0", "#ff5d7a", "#ffc23d", "#2cc5aa", "#8fc95a", "#4fb8e8", "#b07a48", "#e8435a"];

function miniCat(g: Grid, x: number, y: number, dark: boolean): void {
  const c = dark ? 2 : 3;
  g.rect(x, y + 1, 5, 4, c);
  g.set(x, y, c);
  g.set(x + 4, y, c);
  g.set(x + 1, y + 2, dark ? 6 : 9);
  g.set(x + 3, y + 2, dark ? 6 : 9);
}

function miniEgg(g: Grid, x: number, y: number): void {
  g.rect(x + 1, y, 2, 1, 4);
  g.rect(x, y + 1, 4, 3, 4);
  g.rect(x + 1, y + 4, 2, 1, 4);
}

function arrow(g: Grid, x0: number, y0: number, x1: number, y1: number): void {
  g.line(x0, y0, x1, y1, 6);
}

function makeIcon(name: string): HTMLCanvasElement {
  const g = new Grid(16, 16);
  switch (name) {
    case "move":
      miniCat(g, 2, 8, true);
      miniCat(g, 9, 8, false);
      g.line(1, 4, 5, 4, 6); g.set(2, 3, 6); g.set(2, 5, 6);
      g.line(10, 4, 14, 4, 6); g.set(13, 3, 6); g.set(13, 5, 6);
      break;
    case "toss":
    case "relay":
      miniCat(g, 1, 10, true);
      miniEgg(g, 9, 1);
      arrow(g, 4, 8, 8, 4);
      g.rect(10, 9, 5, 6, 10);
      break;
    case "stack":
      miniCat(g, 5, 10, true);
      miniCat(g, 5, 4, false);
      g.set(8, 1, 6); g.set(7, 2, 6); g.set(9, 2, 6);
      break;
    case "tosscat":
    case "bell":
    case "crow":
      miniCat(g, 1, 10, true);
      miniCat(g, 8, 2, false);
      arrow(g, 4, 9, 8, 6);
      g.rect(13, 9, 2, 3, 6); g.set(12, 12, 6); g.set(15, 12, 6);
      break;
    case "hug":
    case "mend":
      miniCat(g, 1, 9, true);
      miniCat(g, 10, 9, false);
      g.set(7, 3, 5); g.set(9, 3, 5); g.rect(6, 4, 5, 2, 5); g.rect(7, 6, 3, 1, 5); g.set(8, 7, 5);
      if (name === "mend") miniEgg(g, 6, 9);
      break;
    case "ferry":
      g.rect(2, 10, 12, 3, 10);
      g.line(0, 3, 15, 3, 1);
      g.line(4, 4, 3, 9, 1); g.line(11, 4, 12, 9, 1);
      g.rect(0, 13, 16, 3, 9);
      miniCat(g, 6, 5, false);
      break;
    case "lily":
      g.rect(0, 12, 16, 4, 9);
      g.rect(1, 10, 6, 2, 8); g.rect(9, 10, 6, 2, 8);
      miniCat(g, 9, 4, true); miniEgg(g, 10, 0);
      break;
    case "pulley":
      pixCircleGrid(g, 8, 2, 2, 10);
      g.line(3, 3, 3, 12, 1); g.line(12, 3, 12, 8, 1);
      g.rect(1, 12, 5, 2, 10); g.rect(10, 8, 5, 2, 10);
      miniEgg(g, 2, 7); miniCat(g, 10, 3, false);
      break;
    case "ink":
      g.rect(0, 10, 7, 4, 2); g.rect(9, 10, 7, 4, 3);
      miniCat(g, 1, 4, true); miniCat(g, 10, 4, false);
      break;
    case "ride":
      miniCat(g, 5, 10, false); miniCat(g, 5, 4, true);
      g.rect(0, 15, 16, 1, 3);
      break;
    case "totem":
      g.rect(7, 4, 2, 12, 10);
      pixCircleGrid(g, 8, 4, 3, 3);
      g.rect(6, 3, 2, 3, 2);
      break;
    case "stairs":
      g.rect(0, 13, 4, 2, 2); g.rect(4, 9, 4, 2, 2); g.rect(8, 13, 4, 2, 3); g.rect(12, 9, 4, 2, 3);
      miniCat(g, 4, 3, true); miniCat(g, 11, 3, false);
      break;
    case "seesaw":
      g.line(1, 12, 14, 7, 10); g.line(1, 13, 14, 8, 10);
      g.set(7, 11, 1); g.rect(6, 12, 3, 3, 1);
      miniCat(g, 11, 1, false); miniCat(g, 0, 7, true);
      break;
    case "wind":
      for (const x of [3, 7, 11]) { g.line(x, 15, x, 3, 9); g.set(x - 1, 4, 9); g.set(x + 1, 4, 9); }
      miniCat(g, 5, 0, false);
      break;
    case "crumble":
      g.rect(1, 9, 6, 2, 10); g.rect(9, 11, 6, 2, 10);
      g.set(10, 14, 10); g.set(13, 15, 10);
      miniCat(g, 2, 3, true);
      break;
    case "thorns":
      for (let x = 1; x < 16; x += 3) { g.line(x, 15, x + 1, 10, 1); g.set(x + 1, 9, 3); }
      miniEgg(g, 6, 2); g.set(9, 1, 11);
      break;
    case "airlock":
      g.rect(7, 2, 2, 12, 1);
      g.rect(1, 13, 4, 2, 6); g.rect(11, 13, 4, 2, 6);
      miniCat(g, 1, 7, true); miniCat(g, 10, 7, false);
      break;
    case "lantern":
      g.rect(5, 4, 6, 7, 11); g.rect(6, 5, 4, 5, 6); g.rect(7, 2, 2, 2, 1); g.rect(6, 11, 4, 2, 1);
      miniEgg(g, 11, 10);
      break;
    default:
      miniEgg(g, 6, 5);
  }
  g.outline(1);
  const c = makeCanvas(16, 16);
  g.bake(ctx2d(c), 0, 0, ICON_PAL);
  return c;
}

function pixCircleGrid(g: Grid, cx: number, cy: number, r: number, c: number): void {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r) g.set(cx + x, cy + y, c);
}

// ----------------------------------------------------------------------------
// Crow frames (32x24): perch, flap up, flap down, dive, stunned
// ----------------------------------------------------------------------------
const CROW_PAL = ["", "#0c0a14", "#26223a", "#3c3658", "#5a5080", "#ffc23d", "#ffffff", "#e8435a", "#8a7ab0"];

function makeCrow(): HTMLCanvasElement {
  const c = makeCanvas(32 * 5, 24 * 2);
  const ctx = ctx2d(c);
  const g = new Grid(32, 24);
  for (let f = 0; f < 5; f++) {
    g.clear();
    const dive = f === 3;
    // body (round & vain)
    g.ellipse(8, 7, 17, 13, 2);
    g.ellipse(10, 9, 11, 8, 3); // chest sheen
    // head
    g.ellipse(19, 3, 10, 9, 2);
    // crest feathers
    g.set(22, 2, 2); g.set(23, 1, 2); g.set(24, 0, 3); g.set(21, 1, 3);
    // beak
    g.rect(28, 7, 3, 2, 5); g.set(31, 8, 5); g.rect(28, 9, 2, 1, 5);
    // eye (smug)
    if (f === 4) {
      g.set(24, 6, 6); g.set(25, 7, 6); g.set(25, 6, 6); g.set(24, 7, 6);
    } else {
      g.rect(24, 5, 3, 3, 6); g.set(25, 6, 1); g.rect(24, 5, 3, 1, 2);
    }
    // blush
    g.set(23, 9, 7);
    // tail feathers (3, shown by hp at runtime via overlay)
    g.line(8, 13, 2, 16, 2); g.line(8, 14, 3, 18, 2); g.line(9, 15, 5, 20, 2);
    // feet
    if (!dive) { g.rect(13, 20, 1, 3, 5); g.rect(17, 20, 1, 3, 5); g.set(12, 23, 5); g.set(16, 23, 5); g.set(18, 23, 5); }
    // wings
    if (f === 0 || f === 4) {
      g.ellipse(9, 9, 11, 8, 4);
    } else if (f === 1) {
      g.line(12, 9, 4, 0, 4); g.line(13, 9, 6, 0, 4); g.line(14, 10, 9, 1, 4); g.rect(5, 0, 6, 2, 4);
    } else if (f === 2) {
      g.line(12, 12, 3, 21, 4); g.line(13, 12, 6, 22, 4); g.line(14, 12, 9, 22, 4);
    } else if (f === 3) {
      g.line(12, 9, 2, 5, 4); g.line(12, 10, 3, 8, 4); g.line(12, 11, 4, 11, 4);
    }
    g.outline(1);
    g.bake(ctx, f * 32, 0, CROW_PAL);
    g.bake(ctx, f * 32, 24, CROW_PAL, true);
  }
  return c;
}

/** Renders level props in two passes: behind terrain (doors) and in front. */
export class PropsRenderer {
  private readonly icons = new Map<string, HTMLCanvasElement>();
  readonly crow: HTMLCanvasElement;
  private readonly fish: HTMLCanvasElement;
  private readonly snail: HTMLCanvasElement;
  private readonly glowC: HTMLCanvasElement;

  constructor(private readonly level: LevelDef) {
    this.crow = makeCrow();
    this.glowC = makeCanvas(32, 32);
    const gc = ctx2d(this.glowC);
    const gg = gc.createRadialGradient(16, 16, 0, 16, 16, 16);
    gg.addColorStop(0, "rgba(255,220,140,0.55)");
    gg.addColorStop(0.5, "rgba(255,210,120,0.2)");
    gg.addColorStop(1, "rgba(255,200,100,0)");
    gc.fillStyle = gg;
    gc.fillRect(0, 0, 32, 32);
    this.fish = makeCanvas(12, 8);
    const f = ctx2d(this.fish);
    f.fillStyle = "#7a4a10";
    f.fillRect(1, 2, 8, 4);
    f.fillRect(0, 3, 1, 2);
    f.fillRect(9, 1, 3, 6);
    f.fillStyle = "#ffc23d";
    f.fillRect(1, 3, 7, 2);
    f.fillRect(2, 2, 5, 1);
    f.fillRect(10, 2, 1, 4);
    f.fillStyle = "#fff3a0";
    f.fillRect(3, 3, 3, 1);
    f.fillStyle = "#2b2238";
    f.fillRect(2, 3, 1, 1);
    // snail (16x32 door: shell + body), drawn as a 2-tile tall stack
    this.snail = makeCanvas(16, 32);
    const s = ctx2d(this.snail);
    pixCircle(s, 8, 17, 7, "#3a2d4a");
    pixCircle(s, 8, 17, 6, "#f0a060");
    pixCircle(s, 8, 17, 3, "#c86a3a");
    pixCircle(s, 8, 17, 1, "#f8c890");
    s.fillStyle = "#3a2d4a";
    s.fillRect(0, 24, 16, 8);
    s.fillStyle = "#b8e0a8";
    s.fillRect(1, 25, 14, 6);
    s.fillStyle = "#3a2d4a";
    s.fillRect(12, 6, 1, 6);
    s.fillRect(15, 7, 1, 5);
    s.fillStyle = "#b8e0a8";
    s.fillRect(11, 4, 3, 3);
    s.fillRect(14, 5, 2, 3);
    s.fillStyle = "#2b2238";
    s.fillRect(12, 5, 1, 1);
    s.fillRect(14, 6, 1, 1);
  }

  icon(name: string): HTMLCanvasElement {
    let c = this.icons.get(name);
    if (!c) {
      c = makeIcon(name);
      this.icons.set(name, c);
    }
    return c;
  }

  /** Doors are drawn before terrain so they can slide "into" walls and holes. */
  drawBehind(ctx: CanvasRenderingContext2D, w: WorldState, camX: number, camY: number, time: number): void {
    const L = this.level;
    for (let i = 0; i < L.doors.length; i++) {
      const d = L.doors[i];
      const s = w.doors[i];
      const x = px(d.x + s.ox) - camX;
      const y = px(d.y + s.oy) - camY;
      const dw = px(d.w);
      const dh = px(d.h);
      if (x > 640 || y > 300 || x + dw < -20 || y + dh < -20) continue;
      this.door(ctx, d.skin, x, y, dw, dh, s.open, time);
    }
  }

  private door(ctx: CanvasRenderingContext2D, skin: string, x: number, y: number, w: number, h: number, open: number, time: number): void {
    switch (skin) {
      case "snail": {
        ctx.drawImage(this.snail, x, y);
        if (!open && Math.floor(time / 900) % 3 === 0) {
          // sad little "..." bubble
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x - 10, y - 8, 12, 7);
          ctx.fillStyle = "#3a2d4a";
          ctx.fillRect(x - 8, y - 5, 1, 1);
          ctx.fillRect(x - 5, y - 5, 1, 1);
          ctx.fillRect(x - 2, y - 5, 1, 1);
        }
        break;
      }
      case "temple":
      case "gate": {
        ctx.fillStyle = TEMPLE_BRICK.mortar;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = TEMPLE_BRICK.red;
        ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
        ctx.fillStyle = TEMPLE_BRICK.gold;
        for (let yy = y + 4; yy < y + h - 2; yy += 8) ctx.fillRect(x + 2, yy, w - 4, 1);
        ctx.fillRect(x + (w >> 1) - 1, y + 2, 2, h - 4);
        if (skin === "gate") {
          pixCircle(ctx, x + (w >> 1), y + (h >> 1), 5, TEMPLE_BRICK.gold);
          pixCircle(ctx, x + (w >> 1), y + (h >> 1), 3, "#2b2740");
          ctx.fillStyle = "#f7f3fb";
          ctx.fillRect(x + (w >> 1), y + (h >> 1) - 3, 3, 6);
        }
        break;
      }
      case "bamboo": {
        ctx.fillStyle = BAMBOO.node;
        ctx.fillRect(x, y, w, h);
        for (let xx = x + 1; xx < x + w - 1; xx += 4) {
          ctx.fillStyle = BAMBOO.base;
          ctx.fillRect(xx, y, 3, h);
          ctx.fillStyle = BAMBOO.light;
          ctx.fillRect(xx, y, 1, h);
          ctx.fillStyle = BAMBOO.node;
          for (let yy = y + 6; yy < y + h; yy += 12) ctx.fillRect(xx, yy, 3, 1);
        }
        ctx.fillStyle = "#d8b878";
        ctx.fillRect(x, y + 8, w, 2);
        ctx.fillRect(x, y + h - 10, w, 2);
        break;
      }
      default: {
        // carved stone slab with a moon glyph
        ctx.fillStyle = "#3a3250";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "#7c7098";
        ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
        ctx.fillStyle = "#9a90b8";
        ctx.fillRect(x + 1, y + 1, w - 2, 1);
        ctx.fillStyle = open ? "#ffe9a0" : "#5a5070";
        const cy = y + (h >> 1);
        ctx.fillRect(x + (w >> 1) - 2, cy - 3, 4, 6);
        ctx.fillStyle = "#7c7098";
        ctx.fillRect(x + (w >> 1), cy - 2, 3, 4);
      }
    }
  }

  drawFront(ctx: CanvasRenderingContext2D, w: WorldState, camX: number, camY: number, time: number, vw: number): void {
    const L = this.level;
    const vis = (x: number, ww: number): boolean => x + ww > -32 && x < vw + 32;

    // wind columns (tint only; streak particles come from the scene)
    for (const z of L.winds) {
      let on = true;
      for (const n of z.need) if (!w.signals[n]) on = false;
      const x = px(z.x) - camX;
      if (!vis(x, px(z.w))) continue;
      const y = px(z.y) - camY;
      ctx.fillStyle = on ? "rgba(220,245,255,0.10)" : "rgba(220,245,255,0.03)";
      ctx.fillRect(x, y, px(z.w), px(z.h));
      if (on) {
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        const phase = (time * 0.12) % 24;
        for (let yy = y + px(z.h) - phase; yy > y; yy -= 24) {
          ctx.fillRect(x + 3, Math.round(yy), 1, 6);
          ctx.fillRect(x + px(z.w) - 4, Math.round(yy + 10), 1, 5);
        }
      }
      // vent at the bottom
      ctx.fillStyle = "#5a5070";
      ctx.fillRect(x, y + px(z.h) - 3, px(z.w), 3);
      ctx.fillStyle = on ? "#bfeeff" : "#7c7098";
      for (let xx = x + 2; xx < x + px(z.w) - 1; xx += 4) ctx.fillRect(xx, y + px(z.h) - 3, 2, 1);
    }

    // pressure plates
    for (let i = 0; i < L.plates.length; i++) {
      const p = L.plates[i];
      const x = px(p.x) - camX;
      if (!vis(x, px(p.w))) continue;
      const y = px(p.y) - camY;
      const pressed = w.plates[i] === 1;
      const lit = pressed || (p.latch && w.latched[p.ch] === 1);
      const pw = px(p.w);
      ctx.fillStyle = "#3a3250";
      ctx.fillRect(x + 1, y - (pressed ? 2 : 4), pw - 2, pressed ? 2 : 4);
      ctx.fillStyle = "#8a84a8";
      ctx.fillRect(x + 2, y - (pressed ? 2 : 4), pw - 4, 2);
      ctx.fillStyle = lit ? "#ffe066" : p.weight > 1 ? "#e8435a" : "#5a5070";
      ctx.fillRect(x + (pw >> 1) - 3, y - (pressed ? 2 : 4), 6, 1);
      if (p.weight > 1) {
        // two dots = needs two weights
        ctx.fillStyle = lit ? "#ffe066" : "#e8435a";
        ctx.fillRect(x + 3, y - (pressed ? 2 : 4), 1, 1);
        ctx.fillRect(x + pw - 4, y - (pressed ? 2 : 4), 1, 1);
      }
      if (lit) this.glow(ctx, x + (pw >> 1), y - 4, pw * 0.8, 0.8);
    }

    // ladders & bridges
    for (let i = 0; i < L.bridges.length; i++) {
      const b = L.bridges[i];
      const ext = w.bridges[i].ext;
      const x = px(b.x) - camX;
      const bw = px(b.w);
      if (!vis(x, bw)) continue;
      const y = px(b.y) - camY;
      if (b.skin === "ladder") {
        const shown = ext / 16;
        if (shown <= 0) {
          // rolled-up ladder at the top
          ctx.fillStyle = WOOD.dark;
          ctx.fillRect(x + 1, y - 3, bw - 2, 3);
          continue;
        }
        const bottom = y + Math.min(b.rows, shown) * px(b.gap);
        ctx.fillStyle = "#c8a070";
        ctx.fillRect(x + 1, y - 2, 1, bottom - y);
        ctx.fillRect(x + bw - 2, y - 2, 1, bottom - y);
        for (let r = 0; r < b.rows; r++) {
          if (ext < (r + 1) * 16) break;
          const ry = y + r * px(b.gap);
          ctx.fillStyle = WOOD.dark;
          ctx.fillRect(x, ry, bw, 4);
          ctx.fillStyle = WOOD.light;
          ctx.fillRect(x, ry, bw, 1);
          // mid rung
          ctx.fillStyle = WOOD.base;
          ctx.fillRect(x + 1, ry + (px(b.gap) >> 1), bw - 2, 2);
        }
      } else {
        const frac = Math.min(1, ext / (b.rows * 16));
        const shownW = Math.round(bw * frac);
        for (let xx = 0; xx < shownW; xx += 4) {
          ctx.fillStyle = WOOD.dark;
          ctx.fillRect(x + xx, y, 4, 5);
          ctx.fillStyle = WOOD.base;
          ctx.fillRect(x + xx, y, 3, 4);
          ctx.fillStyle = WOOD.light;
          ctx.fillRect(x + xx, y, 3, 1);
        }
        if (frac > 0) {
          ctx.fillStyle = "#c8a070";
          ctx.fillRect(x, y - 6, shownW, 1);
          for (let xx = 0; xx < shownW; xx += 16) ctx.fillRect(x + xx, y - 6, 1, 6);
        }
      }
    }

    // movers
    for (let i = 0; i < L.movers.length; i++) {
      const m = L.movers[i];
      const s = w.movers[i];
      const x = px(s.x) - camX;
      const mw = px(m.w);
      if (!vis(x, mw) && !vis(px(m.x2) - camX, mw)) continue;
      const y = px(s.y) - camY;
      if (m.skin === "raft") {
        // cable from A to B overhead
        const cy = px(Math.min(m.y, m.y2)) - camY - 30;
        ctx.fillStyle = "#3a2d4a";
        ctx.fillRect(px(m.x) - camX - 8, cy, px(m.x2 - m.x) + mw + 16, 1);
        ctx.fillStyle = "#5a4a6a";
        ctx.fillRect(px(m.x) - camX - 10, cy - 2, 3, 30 + 6);
        ctx.fillRect(px(m.x2) - camX + mw + 7, cy - 2, 3, 30 + 6);
        // hanger
        ctx.fillStyle = "#c8a070";
        ctx.fillRect(x + 3, cy, 1, y - cy);
        ctx.fillRect(x + mw - 4, cy, 1, y - cy);
        pixCircle(ctx, x + (mw >> 1), cy, 2, "#8a7ab0");
        for (let xx = 0; xx < mw; xx += 6) {
          ctx.fillStyle = WOOD.dark;
          ctx.fillRect(x + xx, y, 6, 6);
          ctx.fillStyle = WOOD.base;
          ctx.fillRect(x + xx, y, 5, 5);
          ctx.fillStyle = WOOD.light;
          ctx.fillRect(x + xx, y, 5, 1);
        }
      } else if (m.skin === "lift") {
        ctx.fillStyle = "#5a5070";
        ctx.fillRect(x + 2, y - 400, 1, 400);
        ctx.fillRect(x + mw - 3, y - 400, 1, 400);
        ctx.fillStyle = TEMPLE_BRICK.mortar;
        ctx.fillRect(x, y, mw, 6);
        ctx.fillStyle = TEMPLE_BRICK.gold;
        ctx.fillRect(x, y, mw, 2);
        ctx.fillStyle = TEMPLE_BRICK.red;
        ctx.fillRect(x + 1, y + 2, mw - 2, 3);
      } else {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x, y, mw, 5);
      }
    }

    // pulleys
    for (let i = 0; i < L.pulleys.length; i++) {
      const p = L.pulleys[i];
      const s = w.pulleys[i];
      const lx = px(p.lx) - camX;
      const rx = px(p.rx) - camX;
      const pw = px(p.w);
      if (!vis(lx, rx - lx + pw)) continue;
      const ly = px(p.y + s.t) - camY;
      const ry = px(p.y - s.t) - camY;
      const wheelY = px(p.y) - camY - 88;
      const wl = lx + (pw >> 1);
      const wr = rx + (pw >> 1);
      // beam
      ctx.fillStyle = WOOD.dark;
      ctx.fillRect(wl - 6, wheelY - 6, wr - wl + 12, 4);
      ctx.fillRect(wl - 8, wheelY - 6, 3, 100);
      // wheels
      const rot = Math.floor(s.t / 64) & 1;
      for (const wx of [wl, wr]) {
        pixCircle(ctx, wx, wheelY, 4, "#3a2d4a");
        pixCircle(ctx, wx, wheelY, 3, WOOD.base);
        ctx.fillStyle = "#3a2d4a";
        ctx.fillRect(wx - (rot ? 0 : 2), wheelY - (rot ? 2 : 0), rot ? 1 : 5, rot ? 5 : 1);
      }
      ctx.fillStyle = "#d8b878";
      ctx.fillRect(wl, wheelY - 4, wr - wl, 1);
      ctx.fillRect(wl - 4, wheelY, 1, ly - wheelY);
      ctx.fillRect(wl + 3, wheelY, 1, ly - wheelY);
      ctx.fillRect(wr - 4, wheelY, 1, ry - wheelY);
      ctx.fillRect(wr + 3, wheelY, 1, ry - wheelY);
      for (const [xx, yy] of [[lx, ly], [rx, ry]]) {
        ctx.fillStyle = WOOD.dark;
        ctx.fillRect(xx, yy, pw, 6);
        ctx.fillStyle = WOOD.base;
        ctx.fillRect(xx + 1, yy, pw - 2, 4);
        ctx.fillStyle = WOOD.light;
        ctx.fillRect(xx + 1, yy, pw - 2, 1);
      }
    }

    // lily pads
    for (let i = 0; i < L.sinks.length; i++) {
      const p = L.sinks[i];
      const s = w.sinks[i];
      const x = px(p.x) - camX;
      const pw = px(p.w);
      if (!vis(x, pw)) continue;
      const y = px(p.y + s.d) - camY;
      ctx.fillStyle = "#2f7a45";
      ctx.fillRect(x + 1, y + 1, pw - 2, 4);
      ctx.fillRect(x + 3, y + 5, pw - 6, 1);
      ctx.fillStyle = "#5fc25a";
      ctx.fillRect(x + 2, y, pw - 4, 3);
      ctx.fillStyle = "#9be36b";
      ctx.fillRect(x + 4, y, pw - 10, 1);
      ctx.fillStyle = "#2f7a45";
      ctx.fillRect(x + (pw >> 1), y, 1, 3);
      if (i % 2 === 0) {
        ctx.fillStyle = "#ff9fc0";
        ctx.fillRect(x + pw - 7, y - 2, 3, 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x + pw - 6, y - 3, 1, 1);
      }
      if (s.d > 0) {
        ctx.fillStyle = "rgba(191,238,255,0.7)";
        ctx.fillRect(x - 1, y + 3, 1, 1);
        ctx.fillRect(x + pw, y + 3, 1, 1);
      }
    }

    // crumbling planks
    for (let i = 0; i < L.crumbles.length; i++) {
      const p = L.crumbles[i];
      const s = w.crumbles[i];
      let x = px(p.x) - camX;
      const pw = px(p.w);
      if (!vis(x, pw)) continue;
      let y = px(p.y) - camY;
      let alpha = 1;
      if (s.phase === 1) {
        x += (time >> 5) & 1 ? 1 : -1;
      } else if (s.phase === 2) {
        const fallT = 200 - s.timer;
        if (fallT < 30) {
          y += Math.round(fallT * fallT * 0.12);
          alpha = 1 - fallT / 30;
        } else if (s.timer < 30) {
          alpha = (30 - s.timer) / 60;
        } else continue;
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = BAMBOO.node;
      ctx.fillRect(x, y, pw, 6);
      ctx.fillStyle = s.phase === 1 ? "#d8c070" : BAMBOO.base;
      ctx.fillRect(x + 1, y + 1, pw - 2, 3);
      ctx.fillStyle = BAMBOO.light;
      ctx.fillRect(x + 1, y + 1, pw - 2, 1);
      ctx.fillStyle = "#7a5032";
      ctx.fillRect(x + (pw >> 1) - 1, y + 1, 1, 4);
      ctx.fillRect(x + (pw >> 1) + 2, y + 2, 1, 3);
      ctx.globalAlpha = 1;
    }

    // seesaws
    for (let i = 0; i < L.seesaws.length; i++) {
      const p = L.seesaws[i];
      const s = w.seesaws[i];
      const cx = px(p.x) - camX;
      if (!vis(cx - 48, 96)) continue;
      const cy = px(p.y) - camY;
      const half = px(p.half);
      const lift = px(SEESAW_LIFT);
      const ly = cy + (s.tilt < 0 ? lift : -lift);
      const ry = cy + (s.tilt > 0 ? lift : -lift);
      // pivot
      ctx.fillStyle = "#3a2d4a";
      ctx.fillRect(cx - 5, cy + 2, 10, 9);
      ctx.fillStyle = "#7c7098";
      ctx.fillRect(cx - 4, cy + 3, 8, 7);
      ctx.fillStyle = "#9a90b8";
      ctx.fillRect(cx - 2, cy + 1, 4, 2);
      // plank (thick line)
      const x0 = cx - half;
      const x1 = cx + half;
      for (let t = 0; t <= 1; t += 1 / (half * 2)) {
        const xx = Math.round(x0 + (x1 - x0) * t);
        const yy = Math.round(ly + (ry - ly) * t);
        ctx.fillStyle = WOOD.dark;
        ctx.fillRect(xx, yy, 1, 5);
        ctx.fillStyle = WOOD.base;
        ctx.fillRect(xx, yy, 1, 3);
        ctx.fillStyle = WOOD.light;
        ctx.fillRect(xx, yy, 1, 1);
      }
      // end pads
      ctx.fillStyle = "#e8435a";
      ctx.fillRect(x0, ly - 1, 4, 2);
      ctx.fillRect(x1 - 4, ry - 1, 4, 2);
    }

    // swap totems
    for (let i = 0; i < L.totems.length; i++) {
      const t = L.totems[i];
      const s = w.totems[i];
      const x = px(t.x) - camX;
      if (!vis(x - 8, 16)) continue;
      const y = px(t.y) - camY;
      ctx.fillStyle = "#3a2d4a";
      ctx.fillRect(x - 3, y - 26, 6, 26);
      ctx.fillStyle = WOOD.base;
      ctx.fillRect(x - 2, y - 26, 4, 26);
      ctx.fillStyle = WOOD.light;
      ctx.fillRect(x - 2, y - 26, 1, 26);
      ctx.fillStyle = "#e8435a";
      ctx.fillRect(x - 3, y - 14, 6, 2);
      // yin-yang disc (spins after use)
      const r = 7;
      const cy = y - 32;
      pixCircle(ctx, x, cy, r + 1, "#2b2238");
      pixCircle(ctx, x, cy, r, "#f7f3fb");
      const flip = s.cool > 0 && ((s.cool >> 2) & 1) === 1;
      ctx.fillStyle = "#2b2740";
      for (let yy = -r; yy <= r; yy++) {
        for (let xx = -r; xx <= r; xx++) {
          if (xx * xx + yy * yy > r * r + r) continue;
          const left = flip ? xx > 0 : xx < 0;
          const upper = Math.pow(xx, 2) + Math.pow(yy + r / 2, 2) <= (r / 2) * (r / 2) + 1;
          const lower = Math.pow(xx, 2) + Math.pow(yy - r / 2, 2) <= (r / 2) * (r / 2) + 1;
          if ((left && !upper) || lower) ctx.fillRect(x + xx, cy + yy, 1, 1);
        }
      }
      ctx.fillStyle = "#f7f3fb";
      ctx.fillRect(x, cy + 3, 1, 1);
      ctx.fillStyle = "#2b2740";
      ctx.fillRect(x, cy - 4, 1, 1);
      if (s.cool > 0) this.glow(ctx, x, cy, r + 8);
    }

    // bells
    for (let i = 0; i < L.bells.length; i++) {
      const b = L.bells[i];
      const s = w.bells[i];
      const x = px(b.x) - camX;
      if (!vis(x - 10, 20)) continue;
      const y = px(b.y) - camY;
      const swing = s.ring > 0 ? Math.round(Math.sin(s.ring * 0.5) * (s.ring / 12)) : 0;
      const isCrow = L.crow !== null && L.crow.bells.indexOf(i) >= 0;
      // hanger post
      ctx.fillStyle = WOOD.dark;
      ctx.fillRect(x - 9, y - 14, 18, 3);
      ctx.fillStyle = "#c8a070";
      ctx.fillRect(x, y - 11, 1, 4);
      const gold = s.rung ? "#ffe066" : isCrow ? "#d89a40" : "#c88a3a";
      const bx = x + swing;
      ctx.fillStyle = "#3a2d4a";
      ctx.fillRect(bx - 5, y - 7, 11, 13);
      ctx.fillStyle = gold;
      ctx.fillRect(bx - 4, y - 6, 9, 11);
      ctx.fillRect(bx - 5, y + 3, 11, 2);
      ctx.fillStyle = "#fff3c0";
      ctx.fillRect(bx - 3, y - 5, 2, 6);
      ctx.fillStyle = "#3a2d4a";
      ctx.fillRect(bx, y + 5, 1, 2);
      if (!s.rung && Math.floor(time / 400) % 2 === 0) {
        // hint sparkle
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(bx + 6, y - 9, 1, 3);
        ctx.fillRect(bx + 5, y - 8, 3, 1);
      }
    }

    // lanterns (cave relay + decorative)
    for (let i = 0; i < L.lanterns.length; i++) {
      const l = L.lanterns[i];
      const lit = w.lanterns[i].lit === 1;
      const x = px(l.x) - camX;
      if (!vis(x - 10, 20)) continue;
      const y = px(l.y) - camY;
      this.stoneLantern(ctx, x, y, lit, time, l.ch >= 0);
    }

    // checkpoint shrines
    for (let i = 0; i < L.checkpoints.length; i++) {
      const cp = L.checkpoints[i];
      const x = px(cp.x) - camX;
      if (!vis(x - 12, 24)) continue;
      const y = px(cp.y) - camY;
      const lit = w.checkpoint >= i;
      ctx.fillStyle = "#3a2d4a";
      ctx.fillRect(x - 1, y - 30, 3, 30);
      ctx.fillStyle = "#8a5a3a";
      ctx.fillRect(x, y - 30, 1, 30);
      ctx.fillStyle = "#3a2d4a";
      ctx.fillRect(x - 6, y - 32, 13, 2);
      // paper lantern
      const sway = Math.round(Math.sin(time * 0.002 + i) * 1);
      ctx.fillStyle = "#3a2d4a";
      ctx.fillRect(x + 3 + sway, y - 30, 9, 12);
      ctx.fillStyle = lit ? (w.checkpoint === i ? "#ffcf4d" : "#f0a050") : "#a08a8a";
      ctx.fillRect(x + 4 + sway, y - 29, 7, 10);
      ctx.fillStyle = lit ? "#fff3c0" : "#c0b0b0";
      ctx.fillRect(x + 5 + sway, y - 27, 2, 6);
      ctx.fillStyle = "#e8435a";
      ctx.fillRect(x + 4 + sway, y - 29, 7, 1);
      ctx.fillRect(x + 4 + sway, y - 20, 7, 1);
      if (lit) this.glow(ctx, x + 8 + sway, y - 24, 18, w.checkpoint === i ? 1 : 0.6);
    }

    // golden fish
    for (let i = 0; i < L.fish.length; i++) {
      if ((w.fishMask >>> i) & 1) continue;
      const f = L.fish[i];
      const x = px(f.x) - camX;
      if (!vis(x - 8, 16)) continue;
      const y = px(f.y) - camY + Math.round(Math.sin(time * 0.004 + i) * 2);
      ctx.drawImage(this.fish, x - 6, y - 4);
      if (Math.floor(time / 250 + i) % 4 === 0) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x + 4, y - 6, 1, 3);
        ctx.fillRect(x + 3, y - 5, 3, 1);
      }
    }

    // photo spots (camera marker until the photo is taken)
    for (const z of L.hugZones) {
      if (z.photo < 0 || (w.photos >>> z.photo) & 1) continue;
      const x = px(z.x + (z.w >> 1)) - camX;
      if (!vis(x - 10, 20)) continue;
      const y = px(z.y + z.h) - camY;
      const bob = Math.round(Math.sin(time * 0.004) * 1.5);
      ctx.fillStyle = "#3a2d4a";
      ctx.fillRect(x - 6, y - 26 + bob, 12, 9);
      ctx.fillStyle = "#f7f3fb";
      ctx.fillRect(x - 5, y - 25 + bob, 10, 7);
      pixCircle(ctx, x, y - 22 + bob, 2, "#3a2d4a");
      ctx.fillStyle = "#ff5d7a";
      ctx.fillRect(x + 3, y - 25 + bob, 1, 1);
      ctx.fillStyle = "rgba(255,255,255,0.15)";
      ctx.fillRect(px(z.x) - camX, y - 2, px(z.w), 2);
    }

    // nest
    if (L.nestX > 0) {
      const x = px(L.nestX) - camX;
      if (vis(x - 30, 60)) {
        const y = px(L.nestY) - camY;
        this.glow(ctx, x, y - 10, 40, 0.7 + Math.sin(time * 0.003) * 0.2);
        ctx.fillStyle = "#5a3a22";
        ctx.fillRect(x - 20, y - 8, 40, 8);
        ctx.fillStyle = "#8a5a32";
        for (let k = 0; k < 9; k++) ctx.fillRect(x - 20 + k * 5, y - 9 + (k % 2), 6, 2);
        ctx.fillStyle = "#c08a50";
        for (let k = 0; k < 7; k++) ctx.fillRect(x - 17 + k * 5, y - 5 + (k % 2), 4, 1);
        ctx.fillStyle = "#fff3c0";
        ctx.fillRect(x - 12, y - 10, 24, 2);
      }
    }
  }

  /** soft round glow centred at (x, y) */
  glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha = 1): void {
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * alpha;
    ctx.drawImage(this.glowC, Math.round(x - r), Math.round(y - r), r * 2, r * 2);
    ctx.globalAlpha = a;
  }

  stoneLantern(ctx: CanvasRenderingContext2D, x: number, y: number, lit: boolean, time: number, important: boolean): void {
    ctx.fillStyle = "#3a3250";
    ctx.fillRect(x - 6, y - 4, 12, 4);
    ctx.fillRect(x - 2, y - 10, 4, 6);
    ctx.fillRect(x - 6, y - 18, 12, 8);
    ctx.fillRect(x - 8, y - 21, 16, 3);
    ctx.fillRect(x - 1, y - 24, 2, 3);
    ctx.fillStyle = "#7c7098";
    ctx.fillRect(x - 5, y - 3, 10, 2);
    ctx.fillRect(x - 7, y - 20, 14, 1);
    ctx.fillStyle = lit ? "#ffd27a" : important ? "#4a4060" : "#2a2440";
    ctx.fillRect(x - 4, y - 16, 8, 5);
    if (lit) {
      const f = (time >> 7) & 1;
      ctx.fillStyle = "#fff3c0";
      ctx.fillRect(x - 1, y - 16 + f, 2, 3);
      this.glow(ctx, x, y - 14, 22 + f);
    } else if (important) {
      ctx.fillStyle = "#6a5a8a";
      ctx.fillRect(x - 1, y - 14, 2, 1);
    }
  }

  /** Signs: wooden board with pictogram; returns screen pos for a speech bubble. */
  drawSigns(ctx: CanvasRenderingContext2D, camX: number, camY: number, vw: number): void {
    for (const s of this.level.signs) {
      const x = px(s.x) - camX;
      if (x < -20 || x > vw + 20) continue;
      const y = px(s.y) - camY;
      ctx.fillStyle = "#3a2d4a";
      ctx.fillRect(x - 1, y - 10, 3, 10);
      ctx.fillStyle = WOOD.dark;
      ctx.fillRect(x - 11, y - 30, 22, 21);
      ctx.fillStyle = "#e8d0a0";
      ctx.fillRect(x - 10, y - 29, 20, 19);
      ctx.drawImage(this.icon(s.icon), x - 8, y - 28);
    }
  }

  /** Crow sprite frame index for its mode */
  crowFrame(mode: number, time: number): number {
    if (mode === 5) return 4;
    if (mode === 3) return 3;
    if (mode === 0) return 0;
    return ((time >> 7) & 1) === 0 ? 1 : 2;
  }
}
