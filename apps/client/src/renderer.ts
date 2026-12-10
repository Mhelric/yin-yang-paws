import {
  AIM_HOLD_THRESHOLD,
  ANIM_FALL,
  ANIM_HUG,
  ANIM_JUMP,
  ANIM_RUN,
  BTN_ACTION,
  BTN_JUMP,
  BTN_LEFT,
  BTN_RIGHT,
  CAT_H_PX,
  CAT_W_PX,
  EGG_CRACKED,
  EGG_GRAVITY,
  EGG_HATCHED,
  EGG_INTACT,
  EGG_SHATTERED,
  EMOTE_CATCH,
  EMOTE_HEART,
  EMOTE_HERE,
  EMOTE_PANIC,
  GRAVITY,
  HOLDER_NONE,
  HUG_MEND_TICKS,
  SUB,
  THROW_CAT_UP_VY,
  THROW_CAT_VX,
  THROW_CAT_VY,
  THROW_EGG_UP_VY,
  THROW_EGG_VX,
  THROW_EGG_VY,
  TILE_SIZE,
  VIEW_H,
  VIEW_W,
  type CatState,
  type LevelDef,
  type WorldState,
} from "@paws/sim";
import { drawPixelText } from "./font";
import {
  HUD_BTN_ACTION,
  HUD_BTN_JUMP,
  HUD_BTN_LEFT,
  HUD_BTN_RIGHT,
  TOP_BTN_CATCH,
  TOP_BTN_HERE,
  TOP_BTN_HUG,
  TOP_BTN_MENU,
  TOP_BTN_MUTE,
  TOP_BTN_PANIC,
  TOP_BTN_SWAP,
  type TouchZone,
} from "./input";
import type { WorldPingMarker } from "./net";
import type { ParticlePool } from "./particles";
import type { BakedAssets } from "./sprites";

export type ScreenMode = "title" | "join_keypad" | "playing";

export interface UiButtonRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  sublabel?: string;
  accent: string;
}

export const TITLE_BUTTONS: UiButtonRect[] = [
  {
    id: "create_online",
    x: 46,
    y: 86,
    w: 228,
    h: 24,
    label: "CREATE COUPLE ROOM (ONLINE)",
    sublabel: "GET 4-LETTER CODE & SHARE LINK",
    accent: "#74c69d",
  },
  {
    id: "open_join",
    x: 46,
    y: 114,
    w: 110,
    h: 24,
    label: "JOIN CODE",
    sublabel: "ENTER 4 LETTERS",
    accent: "#4cc9f0",
  },
  {
    id: "play_local",
    x: 164,
    y: 114,
    w: 110,
    h: 24,
    label: "COUCH / SOLO",
    sublabel: "1 DEVICE DEMO",
    accent: "#ffd166",
  },
];

// Crisp in-canvas keypad (no Android soft-keyboard viewport squish on Galaxy J2 Pro!)
export const KEYPAD_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class GameRenderer {
  public camX = 0;
  public camY = 0;

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly assets: BakedAssets,
    private readonly level: LevelDef,
  ) {
    this.ctx.imageSmoothingEnabled = false;
  }

  public updateCamera(state: WorldState, focusSlot: 0 | 1, snap = false): void {
    const me = state.cats[focusSlot];
    const partner = state.cats[1 - focusSlot];
    const mePxX = me.x / SUB + 6;
    const mePxY = me.y / SUB + 7;
    const pPxX = partner.x / SUB + 6;
    const pPxY = partner.y / SUB + 7;

    // Bias gently 25% toward partner when close, otherwise keep local cat centered!
    let focusX = mePxX;
    let focusY = mePxY;
    if (Math.abs(pPxX - mePxX) < 180) {
      focusX = mePxX * 0.72 + pPxX * 0.28;
      focusY = mePxY * 0.75 + pPxY * 0.25;
    }

    const maxCamX = this.level.width * TILE_SIZE - VIEW_W;
    const maxCamY = this.level.height * TILE_SIZE - VIEW_H;
    const targetX = Math.max(0, Math.min(maxCamX, focusX - VIEW_W * 0.5));
    const targetY = Math.max(0, Math.min(maxCamY, focusY - VIEW_H * 0.54));

    if (snap) {
      this.camX = targetX;
      this.camY = targetY;
    } else {
      this.camX += (targetX - this.camX) * 0.16;
      this.camY += (targetY - this.camY) * 0.16;
    }
  }

  public renderTitleScreen(animTick: number, statusBanner: string): void {
    const ctx = this.ctx;
    ctx.drawImage(this.assets.skyBackdrop, 0, 0);

    // Cozy dark glass card
    this.drawPixelPanel(24, 12, 272, 156, "#111625", "#3d5a80");

    // Animated Yin & Yang Cats + Glowing Egg centerpiece
    const bob0 = ((animTick >> 4) & 1) === 0 ? 0 : 1;
    const bob1 = (((animTick + 12) >> 4) & 1) === 0 ? 0 : 1;
    ctx.drawImage(this.assets.cats[0][1], bob0 * 16, 0, 16, 16, 122, 48, 16, 16);
    ctx.drawImage(this.assets.eggSheet, 0, 0, 16, 16, 152, 47 - (bob0 & 1), 16, 16);
    ctx.drawImage(this.assets.cats[1][0], bob1 * 16, 0, 16, 16, 182, 48, 16, 16);

    // Floating heart above Egg
    const heartY = 39 + Math.round(Math.sin(animTick * 0.08) * 2);
    drawPixelText(ctx, "♥", 160, heartY, "#ff758f", 1, "#0b0c14", "center");

    drawPixelText(ctx, "YIN & YANG PAWS", 160, 20, "#fff8f0", 2, "#0b0c14", "center");
    drawPixelText(
      ctx,
      "WHISPERING BAMBOO CREEK • 2P CO-OP",
      160,
      68,
      "#95d5b2",
      1,
      "#0b0c14",
      "center",
    );

    for (let i = 0; i < TITLE_BUTTONS.length; i++) {
      const b = TITLE_BUTTONS[i];
      this.drawPixelPanel(b.x, b.y, b.w, b.h, "#1b2438", b.accent);
      drawPixelText(ctx, b.label, b.x + (b.w >> 1), b.y + 5, "#fff8f0", 1, "#0b0c14", "center");
      if (b.sublabel) {
        drawPixelText(
          ctx,
          b.sublabel,
          b.x + (b.w >> 1),
          b.y + 14,
          b.accent,
          1,
          "#0b0c14",
          "center",
        );
      }
    }

    const footer =
      statusBanner || "60 FPS ONLINE • GALAXY J2 PRO READY";
    drawPixelText(ctx, footer, 160, 148, "#ffd166", 1, "#0b0c14", "center");
  }

  public renderJoinKeypad(enteredCode: string, errorMsg: string): void {
    const ctx = this.ctx;
    ctx.drawImage(this.assets.skyBackdrop, 0, 0);
    this.drawPixelPanel(20, 10, 280, 160, "#111625", "#4cc9f0");

    drawPixelText(ctx, "ENTER 4-LETTER COUPLE CODE", 160, 18, "#fff8f0", 1, "#0b0c14", "center");

    // 4 Code Slots
    for (let i = 0; i < 4; i++) {
      const sx = 104 + i * 29;
      const ch = enteredCode[i] ?? "_";
      const active = i === enteredCode.length;
      this.drawPixelPanel(sx, 30, 24, 22, "#0b0c14", active ? "#ffd166" : "#4cc9f0");
      drawPixelText(ctx, ch, sx + 12, 35, "#ffd166", 2, null, "center");
    }

    // 8x4 Grid of Crisp Pixel Keys (x: 32..288, y: 58..134)
    for (let i = 0; i < KEYPAD_CHARS.length; i++) {
      const col = i % 8;
      const row = (i / 8) | 0;
      const kx = 32 + col * 32;
      const ky = 58 + row * 19;
      this.drawPixelPanel(kx, ky, 29, 17, "#1e293b", "#475569");
      drawPixelText(ctx, KEYPAD_CHARS[i], kx + 15, ky + 5, "#fff8f0", 1, "#0b0c14", "center");
    }

    // Bottom Actions: BACK, DEL, JOIN!
    this.drawPixelPanel(32, 140, 68, 20, "#1e293b", "#94a3b8");
    drawPixelText(ctx, "◀ BACK", 66, 146, "#cbd5e1", 1, "#0b0c14", "center");

    this.drawPixelPanel(108, 140, 68, 20, "#3b1c2c", "#ff758f");
    drawPixelText(ctx, "DEL", 142, 146, "#ffccd5", 1, "#0b0c14", "center");

    const canJoin = enteredCode.length === 4;
    this.drawPixelPanel(
      184,
      140,
      104,
      20,
      canJoin ? "#1b4332" : "#1e293b",
      canJoin ? "#74c69d" : "#475569",
    );
    drawPixelText(
      ctx,
      "JOIN ROOM ▶",
      236,
      146,
      canJoin ? "#fff8f0" : "#64748b",
      1,
      "#0b0c14",
      "center",
    );

    if (errorMsg) {
      drawPixelText(ctx, errorMsg, 160, 163, "#ff758f", 1, "#0b0c14", "center");
    }
  }

  public renderGameplay(
    state: WorldState,
    focusSlot: 0 | 1,
    isOnline: boolean,
    roomCode: string,
    connectedMask: number,
    showTouchHud: boolean,
    touchMask: number,
    muted: boolean,
    particles: ParticlePool,
    pings: WorldPingMarker[],
    copiedToastTicks: number,
    fps: number,
  ): void {
    const ctx = this.ctx;
    const cx = Math.round(this.camX);
    const cy = Math.round(this.camY);

    // 1. Sky Backdrop (1 blit)
    ctx.drawImage(this.assets.skyBackdrop, 0, 0);

    // 2. Animated Wind Updraft Columns (behind terrain & cats)
    this.renderWindZones(cx, cy, state.tick);

    // 3. Entire Pre-Baked Level Terrain in ONE drawImage source-rect blit!
    ctx.drawImage(
      this.assets.levelStaticCanvas,
      cx,
      cy,
      VIEW_W,
      VIEW_H,
      0,
      0,
      VIEW_W,
      VIEW_H,
    );

    // 4. Animated Water Surface Sparkles
    this.renderWaterSparkles(cx, cy, state.tick);

    // 5. Checkpoints (Paper Lantern Shrines), Pressure Plates, Rafts & Gates
    this.renderWorldProps(state, cx, cy);

    // 6. Proximity Signpost Hints
    this.renderNearbySignpost(state, focusSlot, cx, cy);

    // 7. Dotted Throw Trajectory Arc Preview (when holding Grab/Throw >= AIM_HOLD_THRESHOLD)
    this.renderAimArc(state, focusSlot, cx, cy);

    // 8. Black Cat & White Cat
    this.renderCat(state, 0, cx, cy);
    this.renderCat(state, 1, cx, cy);

    // 9. Starlight Egg & Purr-Mend Heart Progress Bar
    this.renderEgg(state, cx, cy);

    // 10. Particles & Popups
    particles.render(ctx, cx, cy);

    // 11. World Emote Pings
    this.renderPings(pings, cx, cy, state.tick);

    // 12. Off-Screen Partner & Egg Edge Indicators
    this.renderOffscreenPointers(state, focusSlot, cx, cy, state.tick);

    // 13. Top Couple Status HUD & Invite Banner
    this.renderTopHud(
      state,
      focusSlot,
      isOnline,
      roomCode,
      connectedMask,
      muted,
      copiedToastTicks,
      fps,
    );

    // 14. Multi-Touch 4-Button Arcade Overlay (on mobile / touch screens)
    if (showTouchHud && !state.completed) {
      this.renderTouchControls(state, focusSlot, touchMask);
    }

    // 15. Sacred Shrine Hatching Victory Scorecard Overlay
    if (state.completed) {
      this.renderVictoryOverlay(state);
    }
  }

  private renderWindZones(cx: number, cy: number, tick: number): void {
    const ctx = this.ctx;
    for (let i = 0; i < this.level.windZones.length; i++) {
      const wz = this.level.windZones[i];
      const sx = (wz.x / SUB - cx) | 0;
      const sy = (wz.y / SUB - cy) | 0;
      const sw = (wz.w / SUB) | 0;
      const sh = (wz.h / SUB) | 0;
      if (sx + sw < 0 || sx > VIEW_W) continue;

      ctx.fillStyle = "rgba(183, 228, 199, 0.14)";
      ctx.fillRect(sx, sy, sw, sh);

      // Rising pixel wind ribbons
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      for (let s = 0; s < 7; s++) {
        const rx = sx + 5 + ((s * 11) % Math.max(8, sw - 8));
        const cycle = (sh - ((tick * 2 + s * 23) % sh)) | 0;
        ctx.fillRect(rx, sy + cycle, 1, 7);
      }
    }
  }

  private renderWaterSparkles(cx: number, cy: number, tick: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = "#caf0f8";
    // Creek (tiles 27..36, y=13) & Waterfall Pool (tiles 69..75, y=13)
    const spans: [number, number][] = [
      [27, 36],
      [69, 75],
    ];
    for (let s = 0; s < spans.length; s++) {
      for (let tx = spans[s][0]; tx <= spans[s][1]; tx++) {
        const px = tx * 16 - cx + (((tick >> 2) + tx * 5) % 12);
        const py = 13 * 16 + 2 - cy;
        if (px >= -4 && px <= VIEW_W) {
          ctx.fillRect(px, py, 3, 1);
        }
      }
    }
  }

  private renderWorldProps(state: WorldState, cx: number, cy: number): void {
    const ctx = this.ctx;

    // Paper Lantern Checkpoints
    for (let i = 0; i < this.level.checkpoints.length; i++) {
      const cp = this.level.checkpoints[i];
      const px = cp.tileX * 16 - cx;
      const py = cp.tileY * 16 - cy;
      if (px < -20 || px > VIEW_W + 20) continue;
      const lit = i <= state.activeCheckpoint;

      // Stone post & lantern roof
      ctx.fillStyle = "#2b2d42";
      ctx.fillRect(px + 6, py + 4, 4, 12);
      ctx.fillRect(px + 3, py - 5, 10, 9);
      ctx.fillRect(px + 1, py - 6, 14, 2);

      // Lantern core (warm golden flame when lit!)
      ctx.fillStyle = lit ? "#ffd166" : "#4a5759";
      ctx.fillRect(px + 5, py - 3, 6, 5);
      if (lit) {
        ctx.fillStyle = "#fffbeb";
        ctx.fillRect(px + 7, py - 2, 2, 3);
        // Orbiting firefly!
        const fx = px + 8 + Math.round(Math.cos(state.tick * 0.08 + i) * 8);
        const fy = py - 4 + Math.round(Math.sin(state.tick * 0.11 + i) * 4);
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(fx, fy, 2, 2);
      }
    }

    // Pressure Plates
    for (let i = 0; i < this.level.plates.length; i++) {
      const p = this.level.plates[i];
      const pressed = state.platePressed[i] === 1;
      const px = (p.x / SUB - cx) | 0;
      const py = (p.y / SUB - cy) | 0;
      const pw = (p.w / SUB) | 0;
      const offset = pressed ? 1 : 0;

      ctx.fillStyle = "#1d1e2c";
      ctx.fillRect(px, py - 3 + offset, pw, 3 - offset + 1);
      ctx.fillStyle = pressed ? "#72efdd" : p.requiredWeight === 2 ? "#ffd166" : "#ff8fab";
      ctx.fillRect(px + 2, py - 2 + offset, pw - 4, 2);

      if (p.requiredWeight === 2 && !pressed) {
        drawPixelText(ctx, "2X", px + (pw >> 1), py - 11, "#ffd166", 1, "#0b0c14", "center");
      }
    }

    // Bamboo Ferry Rafts
    for (let i = 0; i < state.rafts.length; i++) {
      const r = state.rafts[i];
      const rx = (r.x / SUB - cx) | 0;
      const ry = (r.y / SUB - cy) | 0;
      const rw = (r.w / SUB) | 0;
      const rh = (r.h / SUB) | 0;

      ctx.fillStyle = "#2d3a24";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.fillStyle = "#95d5b2";
      ctx.fillRect(rx + 1, ry + 1, rw - 2, 3);
      ctx.fillStyle = "#52b788";
      ctx.fillRect(rx + 1, ry + 4, rw - 2, 3);
      // Rope knots
      ctx.fillStyle = "#e0a96d";
      ctx.fillRect(rx + 5, ry, 3, rh);
      ctx.fillRect(rx + rw - 8, ry, 3, rh);
    }

    // Ancient Stone Floodgates
    for (let i = 0; i < state.gates.length; i++) {
      const g = state.gates[i];
      const gx = (g.x / SUB - cx) | 0;
      const gy = (g.y / SUB - cy) | 0;
      const gw = (g.w / SUB) | 0;
      const gh = (g.h / SUB) | 0;

      ctx.fillStyle = "#1d242b";
      ctx.fillRect(gx, gy, gw, gh);
      ctx.fillStyle = "#4a5759";
      ctx.fillRect(gx + 2, gy + 2, gw - 4, gh - 4);
      // Glowing rune seal in center
      ctx.fillStyle = g.latched ? "#72efdd" : "#ff758f";
      ctx.fillRect(gx + (gw >> 1) - 2, gy + (gh >> 1) - 4, 4, 8);
    }
  }

  private renderNearbySignpost(
    state: WorldState,
    focusSlot: 0 | 1,
    cx: number,
    cy: number,
  ): void {
    const meX = state.cats[focusSlot].x / SUB;
    const meY = state.cats[focusSlot].y / SUB;
    for (let i = 0; i < this.level.signposts.length; i++) {
      const sp = this.level.signposts[i];
      const sx = sp.tileX * 16 + 8;
      const sy = sp.tileY * 16;
      if (Math.abs(meX - sx) < 42 && Math.abs(meY - sy) < 36) {
        const bx = Math.max(70, Math.min(VIEW_W - 70, (sx - cx) | 0));
        const by = Math.max(22, (sy - cy - 26) | 0);
        this.drawPixelPanel(bx - 66, by, 132, 21, "rgba(17, 22, 37, 0.92)", "#c99764");
        drawPixelText(this.ctx, sp.lines[0], bx, by + 3, "#fff8f0", 1, "#0b0c14", "center");
        drawPixelText(this.ctx, sp.lines[1], bx, by + 12, "#ffd166", 1, "#0b0c14", "center");
        break;
      }
    }
  }

  private renderAimArc(
    state: WorldState,
    focusSlot: 0 | 1,
    cx: number,
    cy: number,
  ): void {
    const cat = state.cats[focusSlot];
    const holdingEgg = state.egg.holder === focusSlot;
    const holdingCat = cat.carryingCat !== HOLDER_NONE;
    if ((!holdingEgg && !holdingCat) || cat.actionHoldTicks < AIM_HOLD_THRESHOLD) {
      return;
    }

    const btns = cat.prevButtons;
    const dir = (btns & BTN_LEFT) !== 0 ? -1 : (btns & BTN_RIGHT) !== 0 ? 1 : 0;
    let simX = cat.x + 2 * SUB;
    let simY = cat.y - 10 * SUB;
    let vx =
      dir === 0
        ? cat.vx >> 1
        : dir * (holdingEgg ? THROW_EGG_VX : THROW_CAT_VX) + (cat.vx >> 2);
    let vy =
      dir === 0
        ? holdingEgg
          ? THROW_EGG_UP_VY
          : THROW_CAT_UP_VY
        : holdingEgg
          ? THROW_EGG_VY
          : THROW_CAT_VY;
    const grav = holdingEgg ? EGG_GRAVITY : GRAVITY;

    this.ctx.fillStyle = "#ffd166";
    for (let step = 1; step <= 28; step++) {
      vy += grav;
      simX += vx;
      simY += vy;
      if (step % 3 === 0) {
        const px = (simX / SUB - cx + 4) | 0;
        const py = (simY / SUB - cy + 4) | 0;
        this.ctx.fillRect(px, py, 2, 2);
      }
    }
  }

  private renderCat(state: WorldState, slot: 0 | 1, cx: number, cy: number): void {
    const cat: CatState = state.cats[slot];
    const dirIdx = cat.facing === 1 ? 1 : 0;
    const strip = this.assets.cats[slot][dirIdx];

    let frame = 0;
    const isCarrying = state.egg.holder === slot || cat.carryingCat !== HOLDER_NONE;
    if (cat.hugging || cat.anim === ANIM_HUG) {
      frame = 7;
    } else if (isCarrying) {
      frame = 6;
    } else if (cat.anim === ANIM_JUMP) {
      frame = 4;
    } else if (cat.anim === ANIM_FALL) {
      frame = 5;
    } else if (cat.anim === ANIM_RUN) {
      frame = ((cat.animTick >> 2) & 1) === 0 ? 2 : 3;
    } else {
      frame = ((cat.animTick >> 4) & 1) === 0 ? 0 : 1;
    }

    // Align 16x16 sprite over 12x14 hitbox
    const px = Math.round(cat.x / SUB) - 2 - cx;
    const py = Math.round(cat.y / SUB) - 2 - cy;
    this.ctx.drawImage(strip, frame * 16, 0, 16, 16, px, py, 16, 16);

    // Subtle P1 / P2 indicator pip above head when both cats overlap closely
    const pipColor = slot === 0 ? "#ffd166" : "#4cc9f0";
    this.ctx.fillStyle = pipColor;
    this.ctx.fillRect(px + 7, py - 3, 2, 2);
  }

  private renderEgg(state: WorldState, cx: number, cy: number): void {
    const egg = state.egg;
    let frame = 0;
    if (egg.state === EGG_CRACKED) frame = 1;
    else if (egg.state === EGG_SHATTERED) frame = 2;
    else if (egg.state === EGG_HATCHED) frame = 3;

    let wobbleX = 0;
    if (egg.state === EGG_CRACKED && (egg.wobbleTick & 4) !== 0) {
      wobbleX = ((egg.wobbleTick >> 1) & 1) === 0 ? -1 : 1;
    }

    const px = Math.round(egg.x / SUB) - 3 - cx + wobbleX;
    const py = Math.round(egg.y / SUB) - 4 - cy;

    // Soft starlight aura pulse behind intact/hatched egg
    if (egg.state === EGG_INTACT || egg.state === EGG_HATCHED) {
      this.ctx.fillStyle = "rgba(255, 209, 102, 0.22)";
      this.ctx.fillRect(px + 3, py + 4, 10, 10);
    } else if (egg.state === EGG_CRACKED) {
      this.ctx.fillStyle = "rgba(255, 117, 143, 0.28)";
      this.ctx.fillRect(px + 2, py + 3, 12, 12);
    }

    this.ctx.drawImage(this.assets.eggSheet, frame * 16, 0, 16, 16, px, py, 16, 16);

    // Purr-Mend Progress Bar above hugging couple!
    if (state.hugMendProgress > 0 && egg.state === EGG_CRACKED) {
      const ratio = Math.min(1, state.hugMendProgress / HUG_MEND_TICKS);
      const bx = px - 2;
      const by = py - 7;
      this.ctx.fillStyle = "#0b0c14";
      this.ctx.fillRect(bx, by, 20, 4);
      this.ctx.fillStyle = "#ff758f";
      this.ctx.fillRect(bx + 1, by + 1, Math.round(18 * ratio), 2);
    }
  }

  private renderPings(
    pings: WorldPingMarker[],
    cx: number,
    cy: number,
    tick: number,
  ): void {
    for (let i = 0; i < pings.length; i++) {
      const p = pings[i];
      if (!p.active) continue;
      const sx = Math.max(18, Math.min(VIEW_W - 18, (p.worldPxX - cx) | 0));
      const sy = Math.max(22, Math.min(VIEW_H - 22, (p.worldPxY - cy - 18) | 0));
      const bob = Math.round(Math.sin(tick * 0.2) * 2);

      let label = "HERE!";
      let color = "#72efdd";
      if (p.emoteId === EMOTE_CATCH) {
        label = "CATCH!";
        color = "#ffd166";
      } else if (p.emoteId === EMOTE_HEART) {
        label = "♥ PURR ♥";
        color = "#ff8fab";
      } else if (p.emoteId === EMOTE_PANIC) {
        label = "MEOW!!";
        color = "#ff4d6d";
      } else if (p.emoteId === EMOTE_HERE) {
        label = "LOOK ▼";
        color = "#4cc9f0";
      }

      drawPixelText(this.ctx, label, sx, sy + bob, color, 1, "#0b0c14", "center");
    }
  }

  private renderOffscreenPointers(
    state: WorldState,
    focusSlot: 0 | 1,
    cx: number,
    cy: number,
    tick: number,
  ): void {
    const partner = state.cats[1 - focusSlot];
    const px = partner.x / SUB + 6 - cx;
    const py = partner.y / SUB + 7 - cy;
    if (px < -4 || px > VIEW_W + 4 || py < -4 || py > VIEW_H + 4) {
      const bx = Math.max(22, Math.min(VIEW_W - 22, px | 0));
      const by = Math.max(22, Math.min(VIEW_H - 16, py | 0));
      const tag = focusSlot === 0 ? "YANG ▶" : "◀ YIN";
      drawPixelText(this.ctx, tag, bx, by, "#4cc9f0", 1, "#0b0c14", "center");
    }

    if (state.egg.holder === HOLDER_NONE) {
      const ex = state.egg.x / SUB + 5 - cx;
      const ey = state.egg.y / SUB + 6 - cy;
      if (ex < -4 || ex > VIEW_W + 4 || ey < -4 || ey > VIEW_H + 4) {
        const bx = Math.max(20, Math.min(VIEW_W - 20, ex | 0));
        const by = Math.max(22, Math.min(VIEW_H - 16, ey | 0));
        if ((tick & 8) === 0) {
          drawPixelText(this.ctx, "★EGG", bx, by, "#ffd166", 1, "#0b0c14", "center");
        }
      }
    }
  }

  private renderTopHud(
    state: WorldState,
    focusSlot: 0 | 1,
    isOnline: boolean,
    roomCode: string,
    connectedMask: number,
    muted: boolean,
    copiedToastTicks: number,
    fps: number,
  ): void {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(11, 12, 20, 0.76)";
    ctx.fillRect(0, 0, VIEW_W, 18);

    // Left: Egg Integrity + Lantern Checkpoint Progress (guaranteed zero overlap with HERE button!)
    const eggTxt =
      state.egg.state === EGG_CRACKED
        ? "CRACK!"
        : state.egg.state === EGG_SHATTERED
          ? "OOPS!"
          : "EGG:♥♥";
    const eggCol = state.egg.state === EGG_CRACKED ? "#ff758f" : "#ffd166";
    drawPixelText(ctx, eggTxt, 4, 5, eggCol, 1, null, "left");
    drawPixelText(
      ctx,
      `CP:${state.activeCheckpoint + 1}/${this.level.checkpoints.length}`,
      52,
      5,
      "#95d5b2",
      1,
      null,
      "left",
    );

    // Center Expressive Emote Pills
    this.drawMiniBtn(TOP_BTN_HERE, "#4cc9f0");
    this.drawMiniBtn(TOP_BTN_CATCH, "#ffd166");
    this.drawMiniBtn(TOP_BTN_HUG, "#ff8fab");
    this.drawMiniBtn(TOP_BTN_PANIC, "#ff4d6d");

    if (!isOnline) {
      const catLabel = focusSlot === 0 ? "YIN" : "YANG";
      this.drawMiniBtn({ ...TOP_BTN_SWAP, label: catLabel }, "#ffd166");
    } else {
      // Room Code Pill (tap to copy invite link!)
      const bothHere = (connectedMask & 3) === 3;
      this.drawPixelPanel(218, 3, 62, 13, "#1b2438", bothHere ? "#74c69d" : "#ffd166");
      drawPixelText(
        ctx,
        bothHere ? `${roomCode} 2/2` : `${roomCode} 1/2`,
        249,
        6,
        bothHere ? "#74c69d" : "#ffd166",
        1,
        null,
        "center",
      );
    }

    this.drawMiniBtn(
      { ...TOP_BTN_MUTE, label: muted ? "X" : "♪" },
      muted ? "#64748b" : "#95d5b2",
    );
    this.drawMiniBtn(TOP_BTN_MENU, "#cbd5e1");

    // Waiting for Partner Invite Banner (when online with 1/2 cats!)
    if (isOnline && (connectedMask & 3) !== 3) {
      this.drawPixelPanel(32, 22, 256, 22, "rgba(17, 22, 37, 0.92)", "#ffd166");
      const msg =
        copiedToastTicks > 0
          ? "INVITE LINK COPIED! SEND TO PARTNER ♥"
          : `CODE: ${roomCode} • TAP HERE TO COPY LINK`;
      drawPixelText(ctx, msg, 160, 26, "#ffd166", 1, "#0b0c14", "center");
      drawPixelText(
        ctx,
        `YOU ARE ${focusSlot === 0 ? "BLACK CAT (YIN)" : "WHITE CAT (YANG)"}`,
        160,
        35,
        "#72efdd",
        1,
        "#0b0c14",
        "center",
      );
    } else if (copiedToastTicks > 0) {
      this.drawPixelPanel(70, 22, 180, 14, "rgba(27, 67, 50, 0.94)", "#74c69d");
      drawPixelText(ctx, "INVITE LINK COPIED! ♥", 160, 26, "#fff8f0", 1, "#0b0c14", "center");
    }

    // Tiny unobtrusive FPS readout in bottom-center for J2 Pro verification
    if (fps > 0 && fps < 55) {
      drawPixelText(ctx, `${fps}FPS`, 160, 171, "#94a3b8", 1, "#0b0c14", "center");
    }
  }

  private drawMiniBtn(z: TouchZone, color: string): void {
    this.drawPixelPanel(z.x, z.y, z.w, z.h, "#182032", color);
    drawPixelText(
      this.ctx,
      z.label,
      z.x + (z.w >> 1),
      z.y + 3,
      color,
      1,
      null,
      "center",
    );
  }

  private renderTouchControls(
    state: WorldState,
    focusSlot: 0 | 1,
    touchMask: number,
  ): void {
    const me = state.cats[focusSlot];
    const carrying = state.egg.holder === focusSlot || me.carryingCat !== HOLDER_NONE;
    const actionLabel = carrying
      ? me.actionHoldTicks >= AIM_HOLD_THRESHOLD
        ? "AIM!"
        : "TOSS"
      : "GRAB";

    this.drawArcadeTouchPad(HUD_BTN_LEFT, (touchMask & BTN_LEFT) !== 0, "#cbd5e1");
    this.drawArcadeTouchPad(HUD_BTN_RIGHT, (touchMask & BTN_RIGHT) !== 0, "#cbd5e1");
    this.drawArcadeTouchPad(
      { ...HUD_BTN_ACTION, label: actionLabel },
      (touchMask & BTN_ACTION) !== 0,
      "#ffd166",
    );
    this.drawArcadeTouchPad(HUD_BTN_JUMP, (touchMask & BTN_JUMP) !== 0, "#74c69d");
  }

  private drawArcadeTouchPad(z: TouchZone, pressed: boolean, accent: string): void {
    const bg = pressed ? "rgba(61, 90, 128, 0.72)" : "rgba(17, 22, 37, 0.36)";
    const border = pressed ? "#ffffff" : accent;
    this.drawPixelPanel(z.x, z.y + (pressed ? 1 : 0), z.w, z.h, bg, border);
    drawPixelText(
      this.ctx,
      z.label,
      z.x + (z.w >> 1),
      z.y + (z.h >> 1) - 3 + (pressed ? 1 : 0),
      pressed ? "#ffffff" : accent,
      1,
      "#0b0c14",
      "center",
    );
  }

  private renderVictoryOverlay(state: WorldState): void {
    const ctx = this.ctx;
    this.drawPixelPanel(36, 26, 248, 128, "rgba(17, 22, 37, 0.94)", "#ffd166");

    drawPixelText(ctx, "★ SACRED NEST REACHED! ★", 160, 35, "#ffd166", 1, "#0b0c14", "center");
    drawPixelText(
      ctx,
      "THE STARLIGHT CHICK ADORES YOU BOTH ♥",
      160,
      47,
      "#ff8fab",
      1,
      "#0b0c14",
      "center",
    );

    const secs = Math.max(1, Math.round(state.completionTick / 60));
    const mins = (secs / 60) | 0;
    const rem = secs % 60;
    const timeStr = `${mins}:${rem < 10 ? "0" : ""}${rem}`;

    drawPixelText(ctx, `EXPEDITION TIME: ${timeStr}`, 160, 65, "#fff8f0", 1, "#0b0c14", "center");
    drawPixelText(
      ctx,
      `MID-AIR CATCHES: ${state.midAirCatches} ★`,
      160,
      78,
      "#72efdd",
      1,
      "#0b0c14",
      "center",
    );
    drawPixelText(
      ctx,
      `PURR HUGS: ${state.hugsShared} ♥   MENDED: ${state.cracksMended}`,
      160,
      91,
      "#ffafcc",
      1,
      "#0b0c14",
      "center",
    );
    drawPixelText(
      ctx,
      `EGG SHATTERS: ${state.resetsCount}`,
      160,
      104,
      "#cbd5e1",
      1,
      "#0b0c14",
      "center",
    );

    // Play Again & Lobby Buttons
    this.drawPixelPanel(54, 122, 102, 22, "#1b4332", "#74c69d");
    drawPixelText(ctx, "PLAY AGAIN ↺", 105, 130, "#fff8f0", 1, "#0b0c14", "center");

    this.drawPixelPanel(164, 122, 102, 22, "#1e293b", "#4cc9f0");
    drawPixelText(ctx, "TITLE MENU", 215, 130, "#fff8f0", 1, "#0b0c14", "center");
  }

  private drawPixelPanel(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    border: string,
  ): void {
    const ctx = this.ctx;
    ctx.fillStyle = border;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  }
}

export { CAT_W_PX, CAT_H_PX };
