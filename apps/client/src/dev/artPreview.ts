import { JAIJAI, MELMEL, bakeCatAtlas, bakeCatFace, CELL, CAT_ANIMS } from "../render/catArt";

const S = 4;
function show(c: HTMLCanvasElement, label: string, scale = S, bg = "#8fb3d9"): void {
  const t = document.createElement("div");
  t.textContent = label;
  document.body.appendChild(t);
  const big = document.createElement("canvas");
  big.width = c.width * scale;
  big.height = c.height * scale;
  const x = big.getContext("2d")!;
  x.fillStyle = bg;
  x.fillRect(0, 0, big.width, big.height);
  x.imageSmoothingEnabled = false;
  x.drawImage(c, 0, 0, big.width, big.height);
  document.body.appendChild(big);
}
for (const pal of [MELMEL, JAIJAI]) {
  const a = bakeCatAtlas(pal);
  show(a.canvas, `${pal.name} atlas (${Object.keys(CAT_ANIMS).join(", ")}) cell ${CELL}`, 3);
  show(bakeCatFace(pal), `${pal.name} face`, 4);
}
(window as unknown as { __artReady: boolean }).__artReady = true;
{
  const a = bakeCatAtlas(MELMEL);
  const b = bakeCatAtlas(JAIJAI);
  const crop = document.createElement("canvas");
  crop.width = CELL * 8;
  crop.height = CELL * 2;
  const x = crop.getContext("2d")!;
  const pick = ["idle", "run", "jump", "fall", "hug", "carryIdle", "aim", "bubble"] as const;
  pick.forEach((n, i) => {
    x.drawImage(a.canvas, a.index[n] * CELL, 0, CELL, CELL, i * CELL, 0, CELL, CELL);
    x.drawImage(b.canvas, b.index[n] * CELL, 0, CELL, CELL, i * CELL, CELL, CELL, CELL);
  });
  show(crop, "closeup: " + pick.join(" "), 8);
}
