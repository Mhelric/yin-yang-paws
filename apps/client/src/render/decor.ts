import { ctx2d, makeCanvas, pixCircle } from "./pix";

/** Baked decoration sprites, anchored bottom-center. */
export interface DecorSprite {
  c: HTMLCanvasElement;
  front: boolean; // drawn in front of the cats
  frames: number; // horizontal animation frames
}

function sprite(w: number, h: number, frames: number, draw: (x: CanvasRenderingContext2D, f: number, ox: number) => void, front = false): DecorSprite {
  const c = makeCanvas(w * frames, h);
  const x = ctx2d(c);
  for (let f = 0; f < frames; f++) draw(x, f, f * w);
  return { c, front, frames };
}

const OUT = "#2b2238";

export function bakeDecor(): Record<string, DecorSprite> {
  const d: Record<string, DecorSprite> = {};

  d.crater = sprite(40, 18, 1, (x) => {
    // the star egg's landing crater, with a little smoke wisp
    x.fillStyle = "#7a4632";
    x.fillRect(4, 12, 32, 6);
    x.fillStyle = "#5a3424";
    x.fillRect(8, 14, 24, 4);
    x.fillStyle = "#c98a5a";
    x.fillRect(2, 11, 6, 2);
    x.fillRect(32, 11, 6, 2);
    x.fillStyle = "#ffe066";
    x.fillRect(18, 13, 4, 2);
    x.fillStyle = "rgba(255,255,255,0.5)";
    x.fillRect(19, 6, 2, 2);
    x.fillRect(21, 2, 2, 2);
  });

  d.flowers = sprite(32, 12, 1, (x) => {
    const cols = ["#ff8fb6", "#ffe066", "#ffffff", "#b48aff"];
    for (let i = 0; i < 5; i++) {
      const fx = 3 + i * 6;
      const h = 5 + (i % 3) * 2;
      x.fillStyle = "#2f8a49";
      x.fillRect(fx, 12 - h, 1, h);
      x.fillStyle = cols[i % 4];
      x.fillRect(fx - 1, 12 - h - 1, 3, 1);
      x.fillRect(fx, 12 - h - 2, 1, 3);
      x.fillStyle = "#ffcf4d";
      x.fillRect(fx, 12 - h - 1, 1, 1);
    }
  });

  d.bush = sprite(36, 20, 1, (x) => {
    pixCircle(x, 10, 13, 8, OUT);
    pixCircle(x, 22, 10, 10, OUT);
    pixCircle(x, 30, 14, 6, OUT);
    pixCircle(x, 10, 13, 7, "#3f8f5c");
    pixCircle(x, 22, 10, 9, "#4fa868");
    pixCircle(x, 30, 14, 5, "#3f8f5c");
    pixCircle(x, 20, 8, 5, "#6fc27a");
    x.fillStyle = "#ff5d7a";
    x.fillRect(14, 9, 2, 2);
    x.fillRect(26, 13, 2, 2);
    x.fillRect(19, 15, 2, 2);
  });

  d.tree = sprite(56, 72, 1, (x) => {
    x.fillStyle = OUT;
    x.fillRect(24, 36, 9, 36);
    x.fillStyle = "#8a5a3a";
    x.fillRect(25, 36, 7, 36);
    x.fillStyle = "#a87048";
    x.fillRect(26, 36, 2, 36);
    x.fillStyle = "#7a4a2a";
    x.fillRect(20, 68, 17, 4);
    pixCircle(x, 28, 24, 22, OUT);
    pixCircle(x, 28, 24, 21, "#3f8f5c");
    pixCircle(x, 22, 18, 13, "#4fa868");
    pixCircle(x, 34, 28, 11, "#4fa868");
    pixCircle(x, 20, 14, 7, "#7ccf86");
    x.fillStyle = "#ffcf4d";
    x.fillRect(36, 18, 2, 2);
    x.fillRect(16, 30, 2, 2);
  });

  d.sakura = sprite(56, 72, 1, (x) => {
    x.fillStyle = OUT;
    x.fillRect(25, 34, 8, 38);
    x.fillStyle = "#6a3a3a";
    x.fillRect(26, 34, 6, 38);
    x.fillRect(16, 40, 10, 3);
    pixCircle(x, 28, 24, 22, OUT);
    pixCircle(x, 28, 24, 21, "#f2a0c0");
    pixCircle(x, 22, 18, 13, "#ffc0d8");
    pixCircle(x, 36, 28, 10, "#ffc0d8");
    pixCircle(x, 20, 14, 6, "#ffe4ee");
    x.fillStyle = "#ffffff";
    for (let i = 0; i < 9; i++) x.fillRect(12 + ((i * 17) % 32), 10 + ((i * 11) % 28), 1, 1);
  });

  d.bench = sprite(36, 16, 1, (x) => {
    x.fillStyle = OUT;
    x.fillRect(2, 6, 32, 4);
    x.fillRect(4, 10, 3, 6);
    x.fillRect(29, 10, 3, 6);
    x.fillRect(3, 0, 30, 3);
    x.fillStyle = "#b07a48";
    x.fillRect(3, 7, 30, 2);
    x.fillRect(4, 1, 28, 1);
    x.fillStyle = "#d49a60";
    x.fillRect(3, 7, 30, 1);
    x.fillStyle = "#7a5032";
    x.fillRect(6, 3, 2, 4);
    x.fillRect(28, 3, 2, 4);
  });

  d.reeds = sprite(28, 26, 2, (x, f, o) => {
    for (let i = 0; i < 6; i++) {
      const rx = o + 3 + i * 4;
      const h = 14 + ((i * 7) % 10);
      const sway = f === 1 && i % 2 === 0 ? 1 : 0;
      x.fillStyle = "#3f8f5c";
      x.fillRect(rx, 26 - h, 1, h);
      x.fillRect(rx + sway, 26 - h - 1, 1, 2);
      if (i % 2 === 0) {
        x.fillStyle = "#7a5032";
        x.fillRect(rx - 1 + sway, 26 - h - 6, 3, 6);
        x.fillStyle = "#a87048";
        x.fillRect(rx + sway, 26 - h - 5, 1, 4);
      }
    }
  }, true);

  d.waterfall = sprite(32, 96, 4, (x, f, o) => {
    x.fillStyle = "#2f7fc0";
    x.fillRect(o + 4, 0, 24, 96);
    x.fillStyle = "#4fb8e8";
    x.fillRect(o + 6, 0, 20, 96);
    x.fillStyle = "#bfeeff";
    for (let i = 0; i < 12; i++) {
      const sx = o + 7 + ((i * 5) % 18);
      const sy = (i * 23 + f * 8) % 96;
      x.fillRect(sx, sy, 1, 10);
    }
    x.fillStyle = "#ffffff";
    for (let i = 0; i < 6; i++) {
      pixCircle(x, o + 6 + i * 4, 92 - ((i + f) % 2) * 2, 3, "#ffffff");
    }
  });

  d.pondview = sprite(40, 30, 1, (x) => {
    // little stone lantern overlooking the pond
    x.fillStyle = OUT;
    x.fillRect(14, 26, 12, 4);
    x.fillRect(18, 14, 4, 12);
    x.fillRect(12, 8, 16, 6);
    x.fillRect(10, 4, 20, 4);
    x.fillRect(19, 0, 2, 4);
    x.fillStyle = "#9a90b8";
    x.fillRect(15, 27, 10, 2);
    x.fillRect(11, 5, 18, 2);
    x.fillStyle = "#ffd27a";
    x.fillRect(15, 9, 10, 4);
  });

  d.panda = sprite(28, 24, 2, (x, f, o) => {
    // a sleepy panda munching bamboo
    pixCircle(x, o + 14, 16, 9, OUT);
    pixCircle(x, o + 14, 16, 8, "#ffffff");
    pixCircle(x, o + 14, 8, 7, OUT);
    pixCircle(x, o + 14, 8, 6, "#ffffff");
    pixCircle(x, o + 9, 3, 2, OUT);
    pixCircle(x, o + 19, 3, 2, OUT);
    x.fillStyle = OUT;
    x.fillRect(o + 10, 7, 3, 3);
    x.fillRect(o + 16, 7, 3, 3);
    x.fillRect(o + 6, 14, 4, 8);
    x.fillRect(o + 18, 14, 4, 8);
    x.fillStyle = "#ffffff";
    if (f === 0) {
      x.fillRect(o + 11, 8, 1, 1);
      x.fillRect(o + 17, 8, 1, 1);
    }
    x.fillStyle = "#ff8fae";
    x.fillRect(o + 13, 11, 2, 1);
    x.fillStyle = "#8fc95a";
    x.fillRect(o + 20, 6 + f, 2, 12);
    x.fillStyle = "#c4ec80";
    x.fillRect(o + 22, 6 + f, 3, 2);
  });

  d.shrine = sprite(48, 44, 1, (x) => {
    // red torii gate
    x.fillStyle = OUT;
    x.fillRect(8, 8, 5, 36);
    x.fillRect(35, 8, 5, 36);
    x.fillRect(0, 2, 48, 6);
    x.fillRect(4, 13, 40, 4);
    x.fillStyle = "#e8435a";
    x.fillRect(9, 8, 3, 36);
    x.fillRect(36, 8, 3, 36);
    x.fillRect(1, 3, 46, 4);
    x.fillRect(5, 14, 38, 2);
    x.fillStyle = "#2b2740";
    x.fillRect(0, 2, 48, 1);
    x.fillStyle = "#ffcf4d";
    x.fillRect(21, 8, 6, 5);
  });

  d.kite = sprite(24, 64, 2, (x, f, o) => {
    // a fish-shaped kite on a string
    x.fillStyle = "#ffffff";
    for (let i = 0; i < 40; i++) x.fillRect(o + 12 + Math.round(Math.sin(i * 0.15 + f) * 2), 24 + i, 1, 1);
    x.fillStyle = OUT;
    x.fillRect(o + 4, 4 + f, 16, 14);
    x.fillStyle = "#e8435a";
    x.fillRect(o + 5, 5 + f, 14, 12);
    x.fillStyle = "#ffffff";
    x.fillRect(o + 7, 7 + f, 3, 3);
    x.fillStyle = OUT;
    x.fillRect(o + 8, 8 + f, 1, 1);
    x.fillStyle = "#ffcf4d";
    x.fillRect(o + 5, 13 + f, 14, 2);
    x.fillStyle = "#e8435a";
    x.fillRect(o + 9 + f, 18 + f, 2, 6);
  });

  d.fireflies = sprite(24, 12, 1, (x) => {
    // mossy log the fireflies like
    x.fillStyle = OUT;
    x.fillRect(0, 4, 24, 8);
    x.fillStyle = "#6a4a3a";
    x.fillRect(1, 5, 22, 6);
    x.fillStyle = "#6ae0d0";
    x.fillRect(3, 4, 8, 1);
    x.fillRect(15, 4, 5, 1);
  });

  d.statue = sprite(32, 44, 1, (x) => {
    // a stone cat statue holding a moon
    x.fillStyle = OUT;
    x.fillRect(4, 36, 24, 8);
    x.fillStyle = "#7c7098";
    x.fillRect(5, 37, 22, 6);
    pixCircle(x, 16, 24, 10, OUT);
    pixCircle(x, 16, 24, 9, "#9290b8");
    pixCircle(x, 16, 12, 7, OUT);
    pixCircle(x, 16, 12, 6, "#9290b8");
    x.fillStyle = OUT;
    x.fillRect(10, 3, 3, 4);
    x.fillRect(19, 3, 3, 4);
    x.fillRect(13, 11, 1, 2);
    x.fillRect(18, 11, 1, 2);
    pixCircle(x, 16, 24, 4, "#fff6c0");
    x.fillStyle = "#9290b8";
    x.fillRect(17, 21, 3, 5);
  });

  return d;
}
