import {
  ANIM_AIM,
  ANIM_BOOP,
  ANIM_BUBBLE,
  ANIM_CARRIED,
  ANIM_FALL,
  ANIM_HUG,
  ANIM_JUMP,
  ANIM_RUN,
  ANIM_SLEEP,
  ANIM_SPLAT,
  ANIM_SWIM,
  ANIM_VICTORY,
  BOOP_MAX_HOLD,
  CAT_H,
  CAT_THROW_VX,
  CAT_THROW_VY,
  CAT_W,
  EGG_CRACKED,
  EGG_GRAVITY,
  EGG_H,
  EGG_SHATTERED,
  EGG_THROW_VX,
  EGG_THROW_VY,
  EGG_W,
  EV2_CROW_BONK,
  EV2_CROW_CAW,
  EV2_CROW_DEFEAT,
  EV2_CROW_DIVE,
  EV2_CROW_SNATCH,
  EV2_CROW_STUN,
  EV2_EGG_DIZZY,
  EV2_TOSS_CAT,
  EV_BELL,
  EV_BOOP,
  EV_BUBBLE,
  EV_CATCH,
  EV_CHECKPOINT,
  EV_CRACK,
  EV_CRUMBLE,
  EV_DOOR,
  EV_EGG_HOP,
  EV_FISH,
  EV_HUG,
  EV_JUMP0,
  EV_JUMP1,
  EV_LAND0,
  EV_LAND1,
  EV_LANTERN,
  EV_MEND,
  EV_PHOTO,
  EV_PLATE_ON,
  EV_POP,
  EV_SEESAW,
  EV_SHATTER,
  EV_SPLASH,
  EV_SPLAT0,
  EV_SPLAT1,
  EV_SWAP,
  EV_THROW,
  EV_VICTORY,
  GRAVITY,
  HOLDER_CROW,
  HOLDER_NONE,
  SUB,
  T_EMPTY,
  T_PLAT,
  T_THORN,
  T_WATER,
  TILE_SIZE,
  type CatState,
  type LevelDef,
  type WorldState,
} from "@paws/sim";
import { Background } from "./background";
import { CELL, JAIJAI, MELMEL, bakeCatAtlas, bakeCatFace, type CatAnimName, type CatAtlas } from "./catArt";
import { bakeDecor, type DecorSprite } from "./decor";
import { EGG_CELL_H, EGG_CELL_W, bakeEggAtlas, type EggAtlas, type EggFace } from "./eggArt";
import { drawText, textWidth, wrapText } from "./font";
import {
  FloatTexts,
  P_BUBBLE,
  P_CONFETTI,
  P_DROP,
  P_DUST,
  P_FEATHER,
  P_FIREFLY,
  P_HEART,
  P_LEAF,
  P_NOTE,
  P_PETAL,
  P_SHARD,
  P_SPARK,
  P_STAR,
  P_WIND,
  Particles,
  Shake,
} from "./fx";
import { ctx2d, makeCanvas, pixCircle } from "./pix";
import { PropsRenderer } from "./props";
import { TerrainRenderer } from "./terrain";
import { THEMES } from "./theme";

const px = (v: number): number => Math.round(v / SUB);
const TS = TILE_SIZE;

export const CAT_NAMES = ["Melmel", "Jaijai"];
export const CAT_COLORS = ["#ffc23d", "#2cc5aa"]; // name-tag accents (eye / scarf)

const ANIM_SPEED: Partial<Record<CatAnimName, number>> = {
  idle: 14, run: 5, swim: 10, hug: 16, victory: 8, splat: 10, aim: 16, carried: 12, bubble: 20, boop: 7,
  sleep: 40, carryIdle: 16, carryRun: 6, dizzy: 10,
};

interface Bubble {
  text: string;
  x: number;
  y: number;
  life: number;
}

/**
 * Draws the world for one viewer. Holds all visual-only state (camera,
 * particles, egg squash, flashes) — never touches the simulation.
 */
export class Scene {
  readonly terrain: TerrainRenderer;
  readonly bg = new Background();
  readonly props: PropsRenderer;
  readonly fx = new Particles();
  readonly texts = new FloatTexts();
  readonly shake = new Shake();
  readonly cats: [CatAtlas, CatAtlas];
  readonly faces: [HTMLCanvasElement, HTMLCanvasElement];
  readonly egg: EggAtlas;
  private readonly decor: Record<string, DecorSprite>;
  private readonly light: HTMLCanvasElement;
  private dark: HTMLCanvasElement;
  private darkCtx: CanvasRenderingContext2D;

  camX = 0;
  camY = 0;
  private camInit = false;
  flash = 0;
  /** one-shot hook called with the frame (before the photo flash) */
  capture: ((c: HTMLCanvasElement) => void) | null = null;
  zoneIndex = -1;
  zoneChangedAt = 0;
  darkness = 0;
  reducedShake = false;
  private eggWasAir = false;
  private eggSquash = 0;
  private catSquash = [0, 0];
  private ambientT = 0;
  private emoteBubbles: (Bubble | null)[] = [null, null];
  private signBubble: { i: number; t: number } = { i: -1, t: 0 };
  /** sign hint bubbles (off on the title screen) */
  showSigns = true;

  constructor(private readonly level: LevelDef) {
    this.terrain = new TerrainRenderer(level);
    this.props = new PropsRenderer(level);
    this.cats = [bakeCatAtlas(MELMEL), bakeCatAtlas(JAIJAI)];
    this.faces = [bakeCatFace(MELMEL), bakeCatFace(JAIJAI)];
    this.egg = bakeEggAtlas();
    this.decor = bakeDecor();
    this.light = makeCanvas(32, 32);
    const l = ctx2d(this.light);
    const g = l.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(0.55, "rgba(0,0,0,0.75)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    l.fillStyle = g;
    l.fillRect(0, 0, 32, 32);
    this.dark = makeCanvas(160, 72);
    this.darkCtx = ctx2d(this.dark);
  }

  // --------------------------------------------------------------------------
  // Camera
  // --------------------------------------------------------------------------
  /** focus: 0/1 = this phone's cat (online), -1 = both (couch). */
  follow(w: WorldState, focus: number, W: number, H: number, snap = false): void {
    const c0 = w.cats[0];
    const c1 = w.cats[1];
    const cx = (c: CatState): number => px(c.x + (CAT_W >> 1));
    const cy = (c: CatState): number => px(c.y + (CAT_H >> 1));
    let tx: number;
    let ty: number;
    if (focus < 0) {
      tx = (cx(c0) + cx(c1)) / 2;
      ty = (cy(c0) + cy(c1)) / 2;
    } else {
      const me = w.cats[focus];
      const pa = w.cats[1 - focus];
      const dx = cx(pa) - cx(me);
      const dy = cy(pa) - cy(me);
      // lean toward the partner, but always keep our own cat comfortably in view
      const maxX = W / 2 - 56;
      const maxY = H / 2 - 50;
      tx = cx(me) + Math.max(-maxX, Math.min(maxX, dx * 0.5));
      ty = cy(me) + Math.max(-maxY, Math.min(maxY, dy * 0.5));
      tx += me.facing * 14;
    }
    let camTX = tx - W / 2;
    let camTY = ty - H * 0.56;
    const zoneTX = Math.max(0, Math.min(this.level.width - 1, Math.floor(tx / TS)));
    const zone = this.level.zones.find((z) => zoneTX >= z.x0T && zoneTX <= z.x1T) ?? this.level.zones[0];
    const top = zone.camTopT * TS;
    const bottom = zone.camBottomT * TS - H;
    camTY = Math.max(top, Math.min(bottom, camTY));
    camTX = Math.max(0, Math.min(this.level.width * TS - W, camTX));
    if (snap || !this.camInit) {
      this.camX = camTX;
      this.camY = camTY;
      this.camInit = true;
    } else {
      this.camX += (camTX - this.camX) * 0.12;
      const dyc = camTY - this.camY;
      this.camY += dyc * (Math.abs(dyc) > 60 ? 0.16 : 0.09);
    }
    if (zone.id !== this.zoneIndex) {
      this.zoneIndex = zone.id;
      this.zoneChangedAt = performance.now();
    }
  }

  // --------------------------------------------------------------------------
  // Events -> visuals
  // --------------------------------------------------------------------------
  onEvents(w: WorldState, ev: number, ev2: number, evFish: number, evPhoto: number, evBell: number): void {
    if (!ev && !ev2) return;
    const L = this.level;
    const feet = (s: number): [number, number] => {
      const c = w.cats[s];
      return [px(c.x + (CAT_W >> 1)), px(c.y + CAT_H)];
    };
    const mid = (s: number): [number, number] => {
      const c = w.cats[s];
      return [px(c.x + (CAT_W >> 1)), px(c.y + (CAT_H >> 1))];
    };
    const e = w.egg;
    const ex = px(e.x + (EGG_W >> 1));
    const ey = px(e.y + (EGG_H >> 1));
    const th = this.terrain.themeAt(Math.floor(ex / TS));

    for (let s = 0; s < 2; s++) {
      if (ev & (s === 0 ? EV_JUMP0 : EV_JUMP1)) {
        const [x, y] = feet(s);
        for (let k = 0; k < 4; k++) this.fx.spawn(P_DUST, x + (k - 1.5) * 3, y - 1, (k - 1.5) * 0.3, -0.2, 14, "#ffffff", 0, 2);
      }
      if (ev & (s === 0 ? EV_LAND0 : EV_LAND1)) {
        const [x, y] = feet(s);
        this.catSquash[s] = 6;
        for (let k = 0; k < 5; k++) this.fx.spawn(P_DUST, x, y - 1, (k - 2) * 0.5, -0.3 - Math.random() * 0.3, 16, th.dirtLight, 0.02, 2);
      }
      if (ev & (s === 0 ? EV_SPLAT0 : EV_SPLAT1)) {
        const [x, y] = feet(s);
        this.shake.add(3);
        this.fx.burst(P_STAR, x, y - 6, 7, 1.6, "#ffe066", 34, 0.05, 1);
        this.texts.add(["splat!", "oof!", "pancake!", "flat cat!"][(w.tick >> 3) & 3], x, y - 22, "#ffffff");
      }
    }
    if (ev & EV_THROW) this.fx.burst(P_SPARK, ex, ey, 5, 1.2, "#ffffff", 16, 0);
    if (ev2 & EV2_TOSS_CAT) {
      for (let s = 0; s < 2; s++) {
        if (w.cats[s].selfJump === 0 && w.cats[s].vy < 0 && !w.cats[s].grounded) {
          const [x, y] = mid(s);
          this.texts.add("wheee!", x, y - 18, "#bfeeff");
        }
      }
    }
    if (ev & EV_CATCH) {
      this.fx.burst(P_STAR, ex, ey, 6, 1.4, "#ffe066", 26, 0.03);
      this.texts.add(w.catches % 5 === 4 ? "great catch!" : "nice catch!", ex, ey - 16, "#ffe066");
    }
    if (ev & EV_CRACK) {
      this.shake.add(2.5);
      this.fx.burst(P_SHARD, ex, ey, 6, 1.4, "#fff6e0", 30, 0.12, 1);
      this.texts.add("crack!", ex, ey - 16, "#ffb0b0");
    }
    if (ev & EV_SHATTER) {
      this.shake.add(4);
      this.fx.burst(P_SHARD, ex, ey, 16, 2.2, "#fff6e0", 40, 0.14, 1.5);
      this.fx.burst(P_STAR, ex, ey, 6, 1.0, "#ffcf4d", 40, 0.02);
      this.texts.add("oh no!", ex, ey - 18, "#ff8fae", 1);
    }
    if (ev & EV_MEND) {
      this.fx.burst(P_HEART, ex, ey - 6, 8, 1.0, "#ff5d7a", 50, -0.02, 0.6);
      this.texts.add("all better!", ex, ey - 20, "#ff8fae");
    }
    if (ev & EV_HUG) {
      const [x0, y0] = mid(0);
      const [x1, y1] = mid(1);
      const x = (x0 + x1) / 2;
      const y = Math.min(y0, y1) - 8;
      this.fx.burst(P_HEART, x, y, 6, 0.8, "#ff5d7a", 55, -0.02, 0.8);
    }
    if (ev & EV_BOOP) {
      const [x0, y0] = mid(0);
      const [x1, y1] = mid(1);
      this.fx.spawn(P_HEART, (x0 + x1) / 2, Math.min(y0, y1) - 10, 0, -0.5, 40, "#ff8fae");
      this.texts.add("boop!", (x0 + x1) / 2, Math.min(y0, y1) - 20, "#ffd0e0");
    }
    if (ev & EV_CHECKPOINT) {
      const cp = L.checkpoints[w.checkpoint];
      if (cp && w.checkpoint > 0) {
        const x = px(cp.x) + 8;
        const y = px(cp.y) - 24;
        this.fx.burst(P_SPARK, x, y, 14, 1.6, "#ffcf4d", 40, 0.02);
        this.texts.add("lantern lit!", x, y - 14, "#ffe066");
      }
    }
    if (ev & EV_PLATE_ON) {
      // sparkle on every newly-pressed plate isn't tracked; puff at both cats' feet instead
    }
    if (ev & EV_DOOR) this.shake.add(1.2);
    if (ev & EV_SPLASH) {
      const spots: [number, number][] = [];
      for (let s = 0; s < 2; s++) if (w.cats[s].inWater) spots.push(feet(s));
      if (e.inWaterTicks > 0 && e.inWaterTicks < 4) spots.push([ex, ey]);
      if (spots.length === 0) spots.push(feet(0));
      for (const [x, y] of spots) {
        for (let k = 0; k < 9; k++) {
          this.fx.spawn(P_DROP, x, y - 4, (Math.random() - 0.5) * 2.4, -1.2 - Math.random() * 1.6, 30, k % 2 ? th.waterHi : "#ffffff", 0.12, 2);
        }
      }
    }
    if (ev & EV_BUBBLE) {
      for (let s = 0; s < 2; s++) if (w.cats[s].bubble) {
        const [x, y] = mid(s);
        this.fx.burst(P_BUBBLE, x, y, 5, 0.8, "#bfeeff", 30, -0.02);
      }
    }
    if (ev & EV_POP) {
      for (let s = 0; s < 2; s++) {
        const [x, y] = mid(s);
        if (w.cats[s].bubbleTicks > 0 || w.cats[s].bubble === 0) this.fx.burst(P_BUBBLE, x, y, 3, 1.2, "#ffffff", 16, 0);
      }
      this.texts.add("pop!", px(w.cats[0].x), px(w.cats[0].y) - 10, "#bfeeff");
    }
    if (ev & EV_FISH && evFish >= 0) {
      const f = L.fish[evFish];
      const x = px(f.x);
      const y = px(f.y);
      this.fx.burst(P_SPARK, x, y, 10, 1.4, "#ffcf4d", 30, 0.02);
      this.texts.add(`fish ${countBits(w.fishMask)}/${L.fish.length}`, x, y - 12, "#ffcf4d");
    }
    if (ev & EV_BELL && evBell >= 0) {
      const b = L.bells[evBell];
      const x = px(b.x);
      const y = px(b.y);
      for (let k = 0; k < 4; k++) this.fx.spawn(P_NOTE, x + (k - 1.5) * 6, y - 8, (k - 1.5) * 0.3, -0.7, 50, k % 2 ? "#ffe066" : "#ffffff", 0);
      this.texts.add("ding!", x, y - 22, "#ffe066");
    }
    if (ev & EV_SEESAW) this.shake.add(1);
    if (ev & EV_CRUMBLE) {
      for (let s = 0; s < 2; s++) {
        const [x, y] = feet(s);
        this.fx.spawn(P_DUST, x, y + 2, 0, 0.5, 20, "#c4ec80", 0.05, 2);
      }
    }
    if (ev & EV_SWAP) {
      for (let s = 0; s < 2; s++) {
        const [x, y] = mid(s);
        this.fx.burst(P_STAR, x, y, 8, 1.6, s === 0 ? "#ffc23d" : "#2cc5aa", 30, 0);
      }
      this.texts.add("swap!", ex, ey - 24, "#ffffff");
    }
    if (ev & EV_LANTERN) {
      this.fx.burst(P_SPARK, ex, ey - 10, 12, 1.4, "#ffd27a", 36, 0);
    }
    if (ev & EV_PHOTO && evPhoto >= 0) {
      this.flash = 1;
      this.texts.add("snap! ♥", ex, ey - 28, "#ffffff", 1, 90);
    }
    if (ev & EV_EGG_HOP) this.fx.spawn(P_DUST, ex, ey + 6, 0, -0.2, 14, "#ffffff", 0, 2);
    if (ev & EV_VICTORY) {
      for (let k = 0; k < 80; k++) {
        const cols = ["#ff5d7a", "#ffe066", "#2cc5aa", "#b48aff", "#ffffff", "#4fb8e8"];
        this.fx.spawn(P_CONFETTI, ex + (Math.random() - 0.5) * 60, ey - 40 - Math.random() * 30, (Math.random() - 0.5) * 3, -Math.random() * 3, 140, cols[k % cols.length], 0.05, 2);
      }
    }
    // crow
    const cr = w.crow;
    const crx = px(cr.x);
    const cry = px(cr.y);
    if (ev2 & EV2_CROW_CAW) this.texts.add("CAW!", crx, cry - 20, "#ffffff");
    if (ev2 & EV2_CROW_DIVE) this.texts.add("!", crx, cry - 18, "#ff5d7a", 2, 30);
    if (ev2 & EV2_CROW_STUN) {
      this.shake.add(2.5);
      this.fx.burst(P_FEATHER, crx, cry, 6, 1.2, "#3c3658", 60, 0.03);
      this.texts.add(cr.hp > 0 ? `bonk! (${cr.hp} left)` : "bonk!", crx, cry - 22, "#ffe066");
    }
    if (ev2 & EV2_CROW_SNATCH) this.texts.add("hey! my egg!", ex, ey - 18, "#ff8fae");
    if (ev2 & EV2_CROW_DEFEAT) {
      this.fx.burst(P_FEATHER, crx, cry, 14, 1.8, "#3c3658", 80, 0.03);
      this.texts.add("the crow flees!", crx, cry - 24, "#ffffff", 1, 100);
    }
    if (ev2 & EV2_CROW_BONK) this.fx.burst(P_STAR, crx, cry, 4, 1, "#ffffff", 20, 0);
    if (ev2 & EV2_EGG_DIZZY) this.fx.burst(P_STAR, ex, ey - 6, 4, 0.8, "#ffe066", 30, 0);
  }

  /** Emote speech bubble above a cat (visual only, not part of the sim). */
  emote(slot: number, text: string): void {
    this.emoteBubbles[slot] = { text, x: 0, y: 0, life: 150 };
  }

  // --------------------------------------------------------------------------
  // Per-frame update of visual-only state
  // --------------------------------------------------------------------------
  update(w: WorldState, W: number, H: number): void {
    this.fx.update();
    this.texts.update();
    this.shake.enabled = !this.reducedShake;
    this.shake.update();
    if (this.flash > 0) this.flash = Math.max(0, this.flash - 0.04);
    for (let s = 0; s < 2; s++) {
      if (this.catSquash[s] > 0) this.catSquash[s]--;
      const b = this.emoteBubbles[s];
      if (b && --b.life <= 0) this.emoteBubbles[s] = null;
    }
    // egg landing squash (visual only)
    const eAir = !w.egg.grounded && w.egg.holder === HOLDER_NONE;
    if (this.eggWasAir && !eAir && w.egg.holder === HOLDER_NONE) this.eggSquash = 6;
    this.eggWasAir = eAir;
    if (this.eggSquash > 0) this.eggSquash--;

    // darkness blend toward the current zone's value
    const ctx = Math.floor((this.camX + W / 2) / TS);
    let target = this.terrain.themeAt(ctx).dark;
    // fade near zone edges
    const z = this.level.zones.find((zz) => ctx >= zz.x0T && ctx <= zz.x1T);
    if (z && target > 0) {
      const edge = Math.min(ctx - z.x0T, z.x1T - ctx);
      if (edge < 8) target *= Math.max(0.25, edge / 8);
    }
    this.darkness += (target - this.darkness) * 0.05;

    // ambient particles
    this.ambientT++;
    const th = this.terrain.themeAt(ctx);
    const rx = this.camX + Math.random() * W;
    const ry = this.camY + Math.random() * H;
    switch (th.particles) {
      case "petals":
        if (this.ambientT % 14 === 0) this.fx.spawn(P_PETAL, this.camX + W + 4, this.camY + Math.random() * H * 0.7, -0.5 - Math.random() * 0.4, 0.2, 400, Math.random() < 0.5 ? "#ffc0d8" : "#ffffff", 0.004, 2);
        break;
      case "leaves":
        if (this.ambientT % 18 === 0) this.fx.spawn(P_LEAF, rx, this.camY - 4, -0.2, 0.3, 400, Math.random() < 0.5 ? "#8fc95a" : "#c4ec80", 0.004, 2);
        break;
      case "dust":
        if (this.ambientT % 10 === 0) this.fx.spawn(P_DUST, this.camX - 4, ry, 1.2 + Math.random(), -0.1, 300, "rgba(255,230,180,0.8)", 0, 1);
        break;
      case "fireflies":
        if (this.ambientT % 20 === 0 && this.fx.count < 200) this.fx.spawn(P_FIREFLY, rx, ry, 0, -0.05, 260, "#e8ff9a", 0, 1);
        break;
      case "sparkles":
        if (this.ambientT % 16 === 0) this.fx.spawn(P_STAR, rx, ry, 0, -0.1, 50, "rgba(255,255,230,0.9)", 0, 1);
        break;
    }
    // wind streaks
    if (this.ambientT % 3 === 0) {
      for (const wz of this.level.winds) {
        let on = true;
        for (const n of wz.need) if (!w.signals[n]) on = false;
        if (!on) continue;
        const x = px(wz.x);
        if (x + px(wz.w) < this.camX || x > this.camX + W) continue;
        this.fx.spawn(P_WIND, x + Math.random() * px(wz.w), px(wz.y + wz.h), 0, -2.6 - Math.random(), Math.min(80, px(wz.h) / 3), "#ffffff", 0, 1 + ((Math.random() * 3) | 0));
      }
    }
  }

  // --------------------------------------------------------------------------
  // Draw
  // --------------------------------------------------------------------------
  draw(ctx: CanvasRenderingContext2D, w: WorldState, W: number, H: number, time: number, localSlot: number): void {
    const camX = Math.round(this.camX) + this.shake.x;
    const camY = Math.round(this.camY) + this.shake.y;
    const L = this.level;

    // background with crossfade at zone borders
    const ctile = Math.floor((camX + W / 2) / TS);
    const zi = L.zones.findIndex((z) => ctile >= z.x0T && ctile <= z.x1T);
    const zone = L.zones[Math.max(0, zi)];
    const key = zone.key;
    const levelH = L.height * TS;
    this.bg.draw(ctx, W, camX, camY, levelH, key, 1, time);
    const toNext = zone.x1T - ctile;
    const fromPrev = ctile - zone.x0T;
    if (toNext < 10 && zi + 1 < L.zones.length) {
      this.bg.draw(ctx, W, camX, camY, levelH, L.zones[zi + 1].key, (10 - toNext) / 20, time);
    } else if (fromPrev < 10 && zi > 0) {
      this.bg.draw(ctx, W, camX, camY, levelH, L.zones[zi - 1].key, (10 - fromPrev) / 20, time);
    }

    // decor behind
    this.drawDecor(ctx, camX, camY, W, time, false);
    this.props.drawBehind(ctx, w, camX, camY, time);
    this.terrain.draw(ctx, camX, camY, W, H);
    this.props.drawFront(ctx, w, camX, camY, time, W);
    this.props.drawSigns(ctx, camX, camY, W);

    // aim arcs (under the cats)
    for (let s = 0; s < 2; s++) if (w.cats[s].anim === ANIM_AIM) this.drawAimArc(ctx, w, s, camX, camY);

    // egg (behind a carrying cat looks wrong; draw after cats if held)
    const eggHeld = w.egg.holder === 0 || w.egg.holder === 1;
    if (!eggHeld) this.drawEgg(ctx, w, camX, camY, time);
    // carried cat drawn last so it sits on top
    const order = w.cats[0].carriedBy !== HOLDER_NONE ? [1, 0] : [0, 1];
    for (const s of order) this.drawCat(ctx, w, s, camX, camY, time);
    if (eggHeld) this.drawEgg(ctx, w, camX, camY, time);
    this.drawCrow(ctx, w, camX, camY, time);

    // water on top (cats look submerged)
    this.drawWater(ctx, camX, camY, W, H, time);
    this.drawDecor(ctx, camX, camY, W, time, true);

    this.fx.draw(ctx, camX, camY, W, H);

    // caves darkness
    if (this.darkness > 0.02) this.drawDarkness(ctx, w, camX, camY, W, H);

    if (this.capture) {
      this.capture(ctx.canvas);
      this.capture = null;
    }
    if (this.showSigns) this.drawSignBubble(ctx, w, camX, camY, W);
    this.drawEmoteBubbles(ctx, w, camX, camY);
    this.texts.draw(ctx, camX, camY);
    if (localSlot >= 0) this.drawPartnerArrow(ctx, w, 1 - localSlot, camX, camY, W, H);

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${(this.flash * 0.85).toFixed(2)})`;
      ctx.fillRect(0, 0, W, H);
    }
    // theme ambient tint
    const th = THEMES[key];
    if (th.ambient && th.ambientAlpha > 0) {
      ctx.globalAlpha = th.ambientAlpha;
      ctx.fillStyle = th.ambient;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  private drawDecor(ctx: CanvasRenderingContext2D, camX: number, camY: number, W: number, time: number, front: boolean): void {
    for (const d of this.level.decor) {
      const spr = this.decor[d.kind];
      if (!spr || spr.front !== front) continue;
      const fw = spr.c.width / spr.frames;
      const x = px(d.x) - camX - (fw >> 1);
      if (x > W || x + fw < 0) continue;
      const y = px(d.y) - camY - spr.c.height;
      const f = spr.frames > 1 ? Math.floor(time / (d.kind === "waterfall" ? 90 : 500)) % spr.frames : 0;
      ctx.drawImage(spr.c, f * fw, 0, fw, spr.c.height, x, y, fw, spr.c.height);
      if (d.kind === "fireflies" && Math.random() < 0.04) {
        this.fx.spawn(P_FIREFLY, px(d.x) + (Math.random() - 0.5) * 30, px(d.y) - 10 - Math.random() * 20, 0, -0.1, 200, "#e8ff9a", 0, 1);
      }
    }
  }

  private drawWater(ctx: CanvasRenderingContext2D, camX: number, camY: number, W: number, H: number, time: number): void {
    const tx0 = Math.max(0, Math.floor(camX / TS));
    const tx1 = Math.min(this.level.width - 1, Math.floor((camX + W) / TS));
    const ty0 = Math.max(0, Math.floor(camY / TS));
    const ty1 = Math.min(this.level.height - 1, Math.floor((camY + H) / TS));
    const tiles = this.level.tiles;
    const lw = this.level.width;
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (tiles[ty * lw + tx] !== T_WATER) continue;
        const th = this.terrain.themeAt(tx);
        const x = tx * TS - camX;
        const y = ty * TS - camY;
        const surface = ty === 0 || tiles[(ty - 1) * lw + tx] !== T_WATER;
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = surface ? th.water : th.waterDeep;
        ctx.fillRect(x, y + (surface ? 3 : 0), TS, surface ? TS - 3 : TS);
        if (!surface) {
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = th.waterHi;
          const sh = Math.floor(time / 160 + tx * 3 + ty * 5) % 16;
          ctx.fillRect(x + sh, y + ((tx * 7) & 15), 3, 1);
        }
        ctx.globalAlpha = 1;
        if (surface) {
          ctx.fillStyle = th.waterHi;
          for (let i = 0; i < TS; i += 2) {
            const wy = Math.round(Math.sin((tx * TS + i) * 0.25 + time * 0.004) * 1.2);
            ctx.fillRect(x + i, y + 3 + wy, 2, 1);
          }
          ctx.fillStyle = "rgba(255,255,255,0.6)";
          if (((tx + (time >> 9)) & 3) === 0) ctx.fillRect(x + 5, y + 6, 4, 1);
        }
      }
    }
  }

  private catAnimName(w: WorldState, s: number, c: CatState): CatAnimName {
    const carrying = w.egg.holder === s || c.carrying !== HOLDER_NONE;
    switch (c.anim) {
      case ANIM_RUN:
        return carrying ? "carryRun" : "run";
      case ANIM_JUMP:
        return carrying ? "carryJump" : "jump";
      case ANIM_FALL:
        return carrying ? "carryJump" : "fall";
      case ANIM_SWIM:
        return "swim";
      case ANIM_HUG:
        return "hug";
      case ANIM_VICTORY:
        return "victory";
      case ANIM_SPLAT:
        return "splat";
      case ANIM_AIM:
        return "aim";
      case ANIM_CARRIED:
        return "carried";
      case ANIM_BUBBLE:
        return "bubble";
      case ANIM_BOOP:
        return "boop";
      case ANIM_SLEEP:
        return "sleep";
      default: {
        if (carrying) return "carryIdle";
        const e = w.egg;
        if (e.state === EGG_SHATTERED) return "sad";
        if ((w.tick + s * 97) % 220 < 7) return "blink";
        return "idle";
      }
    }
  }

  private drawCat(ctx: CanvasRenderingContext2D, w: WorldState, s: number, camX: number, camY: number, time: number): void {
    const c = w.cats[s];
    const atlas = this.cats[s];
    const name = this.catAnimName(w, s, c);
    const n = atlas.frames[name];
    const sp = ANIM_SPEED[name] ?? 8;
    const f = n > 1 ? Math.floor((name === "idle" || name === "sleep" ? w.tick : c.animTick) / sp) % n : 0;
    const col = atlas.index[name] + f;
    const row = c.facing < 0 ? 1 : 0;
    const x = px(c.x + (CAT_W >> 1)) - camX - (CELL >> 1);
    const y = px(c.y + CAT_H) - camY - CELL + 1;
    // soft shadow when grounded
    if (c.grounded && !c.inWater) {
      ctx.fillStyle = "rgba(20,12,40,0.25)";
      ctx.fillRect(x + 6, y + CELL - 1, 12, 1);
    }
    const sq = this.catSquash[s];
    if (sq > 0 && name !== "splat") {
      const k = sq / 6;
      const dw = Math.round(CELL * (1 + 0.18 * k));
      const dh = Math.round(CELL * (1 - 0.16 * k));
      ctx.drawImage(atlas.canvas, col * CELL, row * CELL, CELL, CELL, x - ((dw - CELL) >> 1), y + (CELL - dh), dw, dh);
    } else {
      ctx.drawImage(atlas.canvas, col * CELL, row * CELL, CELL, CELL, x, y, CELL, CELL);
    }
    if (c.bubble) {
      const r = 13 + (((time >> 8) & 1) ? 1 : 0);
      const cx = x + 12;
      const cy = y + 14;
      ctx.globalAlpha = 0.35;
      pixCircle(ctx, cx, cy, r, "#bfeeff");
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx - 7, cy - 9, 3, 2);
      ctx.fillRect(cx - 8, cy - 7, 1, 2);
      ctx.globalAlpha = 1;
    }
    // purr-hold charge: a heart filling up
    if (c.purrHold > BOOP_MAX_HOLD && c.anim !== ANIM_HUG) {
      const k = Math.min(1, (c.purrHold - BOOP_MAX_HOLD) / 20);
      ctx.globalAlpha = 0.5 + k * 0.5;
      this.miniHeart(ctx, x + 12, y - 2 - Math.round(k * 3), k > 0.99 ? "#ff5d7a" : "#ffb0c8");
      ctx.globalAlpha = 1;
    }
    if (c.anim === ANIM_SPLAT) {
      const a = time * 0.01;
      for (let k = 0; k < 3; k++) {
        const sx = x + 12 + Math.round(Math.cos(a + k * 2.1) * 7);
        const sy = y + 14 + Math.round(Math.sin(a + k * 2.1) * 2);
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(sx, sy - 1, 1, 3);
        ctx.fillRect(sx - 1, sy, 3, 1);
      }
    }
  }

  private miniHeart(ctx: CanvasRenderingContext2D, x: number, y: number, col: string): void {
    ctx.fillStyle = "#2b2238";
    ctx.fillRect(x - 3, y - 2, 7, 4);
    ctx.fillRect(x - 2, y + 2, 5, 1);
    ctx.fillRect(x - 1, y + 3, 3, 1);
    ctx.fillStyle = col;
    ctx.fillRect(x - 2, y - 1, 2, 2);
    ctx.fillRect(x + 1, y - 1, 2, 2);
    ctx.fillRect(x - 2, y + 1, 5, 1);
    ctx.fillRect(x - 1, y + 2, 3, 1);
  }

  private eggFace(w: WorldState): EggFace {
    const e = w.egg;
    if (w.completed) return "sparkle";
    if (e.holder === HOLDER_CROW) return "scared";
    if (e.dizzy > 0) return "dizzy";
    if (w.hugMend > 0) return "love";
    if (e.airborne) return "wee";
    if (e.inWaterTicks > 0) return "scared";
    if (e.holder === 0 || e.holder === 1) {
      const both = w.cats[0].hugging && w.cats[1].hugging;
      if (both) return "love";
      return e.state === EGG_CRACKED ? "calm" : "happy";
    }
    if (e.aloneTicks > 420) return "teary";
    if (e.aloneTicks > 240) return "sulk";
    if (e.state === EGG_CRACKED) return (w.tick >> 6) % 3 === 0 ? "teary" : "calm";
    if ((w.tick % 260) < 8) return "sleepy";
    return "calm";
  }

  private drawEgg(ctx: CanvasRenderingContext2D, w: WorldState, camX: number, camY: number, time: number): void {
    const e = w.egg;
    if (e.state === EGG_SHATTERED) return;
    const x = px(e.x + (EGG_W >> 1)) - camX;
    const y = px(e.y + EGG_H) - camY;
    const face = this.eggFace(w);
    const col = this.egg.faceIndex[face];
    const row = this.eggSquash > 2 ? 2 : e.state === EGG_CRACKED ? 1 : 0;
    let wob = 0;
    if (e.dizzy > 0 || (e.aloneTicks > 240 && e.grounded)) wob = Math.round(Math.sin(e.wobble * 0.3));
    const bob = e.holder === HOLDER_NONE && e.grounded ? 0 : Math.round(Math.sin(time * 0.01));
    // glow halo
    ctx.globalAlpha = 0.5 + Math.sin(time * 0.004) * 0.15;
    ctx.drawImage(this.egg.glow, x - 16, y - 24, 32, 32);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.egg.canvas, col * EGG_CELL_W, row * EGG_CELL_H, EGG_CELL_W, EGG_CELL_H, x - (EGG_CELL_W >> 1) + wob, y - EGG_CELL_H + bob + 1, EGG_CELL_W, EGG_CELL_H);
    if (e.dizzy > 0) {
      const a = time * 0.012;
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(x + Math.round(Math.cos(a + k * 2.1) * 7), y - 17 + Math.round(Math.sin(a + k * 2.1) * 2), 2, 2);
      }
    }
    // lonely egg: little "?" so players notice it waiting
    if (e.aloneTicks > 300 && e.holder === HOLDER_NONE && ((time >> 9) & 1) === 0) {
      drawText(ctx, e.aloneTicks > 520 ? "!" : "?", x, y - 26, "#ffffff", { align: "center", outline: 1 });
    }
  }

  private drawCrow(ctx: CanvasRenderingContext2D, w: WorldState, camX: number, camY: number, time: number): void {
    const cr = w.crow;
    const def = this.level.crow;
    if (!def) return;
    if (cr.mode === 0 && cr.x === 0) return;
    const x = px(cr.x) - camX;
    const y = px(cr.y) - camY;
    if (x < -40 || x > 700 || y < -40 || y > 320) return;
    let frame = this.props.crowFrame(cr.mode, time);
    if (cr.mode === 0) frame = 0; // dormant on its perch
    const row = cr.facing < 0 ? 1 : 0;
    // telegraph shake before a dive
    const jx = cr.mode === 2 ? (((time >> 5) & 1) ? 1 : -1) : 0;
    ctx.drawImage(this.props.crow, frame * 32, row * 24, 32, 24, x - 16 + jx, y - 12, 32, 24);
    if (cr.mode === 2) drawText(ctx, "!", x, y - 26, "#ff5d7a", { align: "center", scale: 2, outline: 1 });
    if (cr.mode === 5) {
      const a = time * 0.01;
      for (let k = 0; k < 3; k++) {
        const sx = x + Math.round(Math.cos(a + k * 2.1) * 10);
        const sy = y - 14 + Math.round(Math.sin(a + k * 2.1) * 3);
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(sx, sy - 1, 1, 3);
        ctx.fillRect(sx - 1, sy, 3, 1);
      }
    }
    if (cr.mode === 0 && ((time >> 10) & 1) === 0) drawText(ctx, "z", x + 10, y - 20, "#ffffff", { outline: 1 });
    // hp pips while fighting
    if (cr.mode >= 1 && cr.mode <= 6) {
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = "#2b2238";
        ctx.fillRect(x - 9 + k * 7, y - 22, 5, 4);
        ctx.fillStyle = k < cr.hp ? "#e8435a" : "#5a5080";
        ctx.fillRect(x - 8 + k * 7, y - 21, 3, 2);
      }
    }
  }

  private drawAimArc(ctx: CanvasRenderingContext2D, w: WorldState, s: number, camX: number, camY: number): void {
    const c = w.cats[s];
    const tossCat = c.carrying !== HOLDER_NONE;
    if (!tossCat && w.egg.holder !== s) return;
    const a = c.aimAngle;
    const vx = (tossCat ? CAT_THROW_VX[a] : EGG_THROW_VX[a]) * c.facing;
    let vy = tossCat ? CAT_THROW_VY[a] : EGG_THROW_VY[a];
    const g = tossCat ? GRAVITY : EGG_GRAVITY;
    let x = c.x + (CAT_W >> 1);
    let y = c.y - 8 * SUB;
    const colA = s === 0 ? "#ffc23d" : "#2cc5aa";
    for (let t = 0; t < 90; t++) {
      x += vx;
      y += vy;
      vy += g;
      if (vy > 60) vy = 60;
      const tx = Math.floor(x / (TS * SUB));
      const ty = Math.floor(y / (TS * SUB));
      const tile = this.terrain.tile(tx, ty);
      if (tile !== T_EMPTY && tile !== T_WATER && tile !== T_PLAT && tile !== T_THORN) {
        if (vy > 0 || tile !== T_PLAT) break;
      }
      if (t % 4 === 0) {
        const sx = px(x) - camX;
        const sy = px(y) - camY;
        ctx.fillStyle = "#2b2238";
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
        ctx.fillStyle = t % 8 === 0 ? "#ffffff" : colA;
        ctx.fillRect(sx, sy, 1, 1);
      }
    }
  }

  private drawDarkness(ctx: CanvasRenderingContext2D, w: WorldState, camX: number, camY: number, W: number, H: number): void {
    const dw = Math.ceil(W / 4);
    const dh = Math.ceil(H / 4);
    if (this.dark.width !== dw || this.dark.height !== dh) {
      this.dark.width = dw;
      this.dark.height = dh;
      this.darkCtx = ctx2d(this.dark);
    }
    const d = this.darkCtx;
    d.globalCompositeOperation = "source-over";
    d.clearRect(0, 0, dw, dh);
    d.fillStyle = `rgba(6,4,18,${this.darkness.toFixed(3)})`;
    d.fillRect(0, 0, dw, dh);
    d.globalCompositeOperation = "destination-out";
    const hole = (wx: number, wy: number, r: number): void => {
      const x = (wx - camX) / 4;
      const y = (wy - camY) / 4;
      const rr = r / 4;
      if (x + rr < 0 || y + rr < 0 || x - rr > dw || y - rr > dh) return;
      d.drawImage(this.light, x - rr, y - rr, rr * 2, rr * 2);
    };
    const e = w.egg;
    if (e.state !== EGG_SHATTERED) hole(px(e.x + (EGG_W >> 1)), px(e.y + (EGG_H >> 1)), 92 + Math.sin(performance.now() * 0.004) * 4);
    for (let s = 0; s < 2; s++) {
      const c = w.cats[s];
      hole(px(c.x + (CAT_W >> 1)), px(c.y + (CAT_H >> 1)), 68);
    }
    const L = this.level;
    for (let i = 0; i < L.lanterns.length; i++) {
      if (w.lanterns[i].lit) hole(px(L.lanterns[i].x), px(L.lanterns[i].y) - 14, 110);
    }
    for (let i = 0; i < L.checkpoints.length; i++) {
      if (w.checkpoint >= i) hole(px(L.checkpoints[i].x) + 8, px(L.checkpoints[i].y) - 24, 64);
    }
    for (let i = 0; i < L.fish.length; i++) {
      if (!((w.fishMask >>> i) & 1)) hole(px(L.fish[i].x), px(L.fish[i].y), 22);
    }
    for (const dc of L.decor) if (dc.kind === "fireflies") hole(px(dc.x), px(dc.y) - 16, 60);
    d.globalCompositeOperation = "source-over";
    const prev = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.dark, 0, 0, dw * 4, dh * 4);
    ctx.imageSmoothingEnabled = prev;
  }

  private drawSignBubble(ctx: CanvasRenderingContext2D, w: WorldState, camX: number, camY: number, W: number): void {
    // show the sign text when any cat stands near it
    let best = -1;
    let bestD = 44;
    const signs = this.level.signs;
    for (let i = 0; i < signs.length; i++) {
      const sx = px(signs[i].x);
      const sy = px(signs[i].y);
      for (let s = 0; s < 2; s++) {
        const c = w.cats[s];
        const dx = Math.abs(px(c.x + (CAT_W >> 1)) - sx);
        const dy = Math.abs(px(c.y + CAT_H) - sy);
        if (dy < 40 && dx < bestD) {
          bestD = dx;
          best = i;
        }
      }
    }
    if (best !== this.signBubble.i) {
      if (best >= 0) this.signBubble = { i: best, t: 0 };
      else if (this.signBubble.t > 0) this.signBubble.t = Math.min(this.signBubble.t, 8) - 1;
      if (best < 0 && this.signBubble.t <= 0) this.signBubble.i = -1;
    } else if (best >= 0) this.signBubble.t = Math.min(12, this.signBubble.t + 1);
    const i = this.signBubble.i;
    if (i < 0) return;
    const sgn = signs[i];
    const k = Math.min(1, this.signBubble.t / 8);
    if (k <= 0) return;
    const lines = wrapText(sgn.text, 120);
    const bw = Math.max(...lines.map((l) => textWidth(l))) + 12;
    const bh = lines.length * 9 + 7;
    let bx = px(sgn.x) - camX - (bw >> 1);
    bx = Math.max(4, Math.min(W - bw - 4, bx));
    const by = px(sgn.y) - camY - 36 - bh - Math.round((1 - k) * 6);
    ctx.globalAlpha = k;
    ctx.fillStyle = "#2b2238";
    ctx.fillRect(bx - 1, by, bw + 2, bh);
    ctx.fillRect(bx, by - 1, bw, bh + 2);
    ctx.fillStyle = "#fff8ec";
    ctx.fillRect(bx, by, bw, bh);
    const tipX = Math.max(bx + 4, Math.min(bx + bw - 6, px(sgn.x) - camX - 2));
    ctx.fillStyle = "#2b2238";
    ctx.fillRect(tipX - 1, by + bh, 6, 2);
    ctx.fillRect(tipX, by + bh + 2, 4, 2);
    ctx.fillStyle = "#fff8ec";
    ctx.fillRect(tipX, by + bh - 1, 4, 2);
    ctx.fillRect(tipX + 1, by + bh + 1, 2, 2);
    lines.forEach((l, j) => drawText(ctx, l, bx + (bw >> 1), by + 4 + j * 9, "#3a2d4a", { align: "center", shadow: null }));
    ctx.globalAlpha = 1;
  }

  private drawEmoteBubbles(ctx: CanvasRenderingContext2D, w: WorldState, camX: number, camY: number): void {
    for (let s = 0; s < 2; s++) {
      const b = this.emoteBubbles[s];
      if (!b) continue;
      const c = w.cats[s];
      const x = px(c.x + (CAT_W >> 1)) - camX;
      const y = px(c.y) - camY - 22;
      const pop = b.life > 140 ? (150 - b.life) / 10 : 1;
      const tw = textWidth(b.text) + 10;
      ctx.globalAlpha = Math.min(1, b.life / 20);
      ctx.fillStyle = "#2b2238";
      ctx.fillRect(x - (tw >> 1) - 1, y - 6, tw + 2, 14);
      ctx.fillStyle = s === 0 ? "#3a3458" : "#ffffff";
      ctx.fillRect(x - (tw >> 1), y - 5, tw, 12);
      ctx.fillStyle = "#2b2238";
      ctx.fillRect(x - 2, y + 8, 4, 2);
      drawText(ctx, b.text, x, y - 2 + Math.round((1 - pop) * 3), s === 0 ? "#ffe066" : "#3a2d4a", { align: "center", shadow: null });
      ctx.globalAlpha = 1;
    }
  }

  private drawPartnerArrow(ctx: CanvasRenderingContext2D, w: WorldState, s: number, camX: number, camY: number, W: number, H: number): void {
    const c = w.cats[s];
    const x = px(c.x + (CAT_W >> 1)) - camX;
    const y = px(c.y + (CAT_H >> 1)) - camY;
    if (x > -4 && x < W + 4 && y > -4 && y < H + 4) return;
    const ax = Math.max(14, Math.min(W - 14, x));
    const ay = Math.max(24, Math.min(H - 30, y));
    pixCircle(ctx, ax, ay, 10, "#2b2238");
    pixCircle(ctx, ax, ay, 9, s === 0 ? "#3a3458" : "#f7f3fb");
    ctx.drawImage(this.faces[s], ax - 8, ay - 8);
    // pointer nub
    ctx.fillStyle = "#2b2238";
    const nx = x < 0 ? ax - 12 : x > W ? ax + 10 : ax - 1;
    const ny = y < 0 ? ay - 12 : y > H ? ay + 10 : ay - 1;
    ctx.fillRect(nx, ny, 3, 3);
  }
}

function countBits(n: number): number {
  let c = 0;
  for (let v = n >>> 0; v; v &= v - 1) c++;
  return c;
}

export { countBits };
