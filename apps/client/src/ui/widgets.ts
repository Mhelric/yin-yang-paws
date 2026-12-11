import { drawText, textWidth } from "../render/font";

/** Tiny immediate-mode widget kit: panels and buttons with touch + nav focus. */

export const INK = "#2b2238";
export const CREAM = "#fff8ec";
export const CREAM_DARK = "#e8d8c4";
export const PINK = "#ff8fae";
export const PINK_DARK = "#d9587e";
export const TEAL = "#2cc5aa";
export const TEAL_DARK = "#1d8f7c";
export const GOLD = "#ffcf4d";
export const GOLD_DARK = "#d39a2a";
export const PLUM = "#6a4f8a";

export function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill = CREAM, shade = CREAM_DARK): void {
  x = Math.round(x);
  y = Math.round(y);
  // drop shadow
  ctx.fillStyle = "rgba(20,10,40,0.35)";
  ctx.fillRect(x + 2, y + 3, w, h);
  // outline with notched corners
  ctx.fillStyle = INK;
  ctx.fillRect(x + 2, y, w - 4, h);
  ctx.fillRect(x, y + 2, w, h - 4);
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = shade;
  ctx.fillRect(x + 2, y + 1, w - 4, h - 2);
  ctx.fillRect(x + 1, y + 2, w - 2, h - 4);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 2, y + 1, w - 4, h - 4);
  ctx.fillRect(x + 1, y + 2, w - 2, h - 6);
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.fillRect(x + 3, y + 2, w - 6, 1);
}

export interface Button {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color?: "pink" | "teal" | "gold" | "cream" | "plum";
  icon?: HTMLCanvasElement;
  disabled?: boolean;
  small?: boolean;
}

const COLORS: Record<string, [string, string, string]> = {
  pink: [PINK, PINK_DARK, "#ffffff"],
  teal: [TEAL, TEAL_DARK, "#ffffff"],
  gold: [GOLD, GOLD_DARK, INK],
  cream: [CREAM, CREAM_DARK, INK],
  plum: ["#8a6fb0", PLUM, "#ffffff"],
};

export function drawButton(ctx: CanvasRenderingContext2D, b: Button, focused: boolean, pressed: boolean, t: number): void {
  const [fill, shade, text] = COLORS[b.color ?? "cream"];
  const press = pressed ? 2 : 0;
  const bob = focused && !pressed ? Math.round(Math.sin(t * 0.008) * 0.6) : 0;
  const x = Math.round(b.x);
  const y = Math.round(b.y) + press + bob;
  ctx.globalAlpha = b.disabled ? 0.5 : 1;
  // base (3D lip)
  ctx.fillStyle = "rgba(20,10,40,0.35)";
  if (!pressed) ctx.fillRect(x + 1, y + 3, b.w, b.h);
  ctx.fillStyle = INK;
  ctx.fillRect(x + 1, y, b.w - 2, b.h + (pressed ? 0 : 2));
  ctx.fillRect(x, y + 1, b.w, b.h - 2 + (pressed ? 0 : 2));
  ctx.fillStyle = shade;
  ctx.fillRect(x + 1, y + 1, b.w - 2, b.h - 2 + (pressed ? 0 : 2));
  ctx.fillStyle = fill;
  ctx.fillRect(x + 1, y + 1, b.w - 2, b.h - 3);
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.fillRect(x + 2, y + 2, b.w - 4, 1);
  if (focused) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x - 2, y + 2, 1, b.h - 4);
    ctx.fillRect(x + b.w + 1, y + 2, 1, b.h - 4);
    // little paw pointer
    const px = x - 9;
    const py = y + (b.h >> 1) - 2;
    ctx.fillStyle = INK;
    ctx.fillRect(px - 1, py - 1, 6, 6);
    ctx.fillStyle = GOLD;
    ctx.fillRect(px, py + 1, 4, 3);
    ctx.fillRect(px, py - 1 + 1, 1, 1);
    ctx.fillRect(px + 3, py, 1, 1);
  }
  const scale = b.small ? 1 : 1;
  let tx = x + (b.w >> 1);
  const ty = y + ((b.h - 3 - 7) >> 1) + 1;
  if (b.icon) {
    const iw = b.icon.width;
    const total = iw + 4 + textWidth(b.label, scale);
    const ix = x + ((b.w - total) >> 1);
    ctx.drawImage(b.icon, ix, y + ((b.h - 3 - b.icon.height) >> 1) + 1);
    tx = ix + iw + 4 + (textWidth(b.label, scale) >> 1);
  }
  drawText(ctx, b.label, tx, ty, text, { align: "center", scale, shadow: text === "#ffffff" ? "rgba(20,10,40,0.5)" : null, outline: 0 });
  ctx.globalAlpha = 1;
}

export function hit(b: { x: number; y: number; w: number; h: number }, x: number, y: number, slack = 3): boolean {
  return x >= b.x - slack && x <= b.x + b.w + slack && y >= b.y - slack && y <= b.y + b.h + slack;
}

/** Horizontal slider (0..1). Returns its rect for hit tests. */
export function drawSlider(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, v: number, focused: boolean): void {
  ctx.fillStyle = INK;
  ctx.fillRect(x, y + 3, w, 6);
  ctx.fillStyle = CREAM_DARK;
  ctx.fillRect(x + 1, y + 4, w - 2, 4);
  ctx.fillStyle = TEAL;
  ctx.fillRect(x + 1, y + 4, Math.round((w - 2) * v), 4);
  const kx = x + Math.round((w - 2) * v);
  ctx.fillStyle = INK;
  ctx.fillRect(kx - 4, y, 9, 12);
  ctx.fillStyle = focused ? GOLD : CREAM;
  ctx.fillRect(kx - 3, y + 1, 7, 10);
}

export function toggle(ctx: CanvasRenderingContext2D, x: number, y: number, on: boolean, focused: boolean): void {
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, 24, 12);
  ctx.fillStyle = on ? TEAL : CREAM_DARK;
  ctx.fillRect(x + 1, y + 1, 22, 10);
  ctx.fillStyle = INK;
  ctx.fillRect(on ? x + 12 : x + 1, y + 1, 11, 10);
  ctx.fillStyle = focused ? GOLD : CREAM;
  ctx.fillRect(on ? x + 13 : x + 2, y + 2, 9, 8);
}
