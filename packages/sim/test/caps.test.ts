import { describe, it } from "vitest";
import { BTN_ACTION, BTN_JUMP, BTN_RIGHT, BTN_UP, SUB, compileLevel, createWorldState, stepWorld, type ZoneSpec } from "../src/index";

const map = (w: number) => {
  const rows: string[] = [];
  for (let r = 0; r < 14; r++) rows.push("%" + ".".repeat(w - 2) + "%");
  rows.push("#".repeat(w));
  rows.push("#".repeat(w));
  return rows;
};
const zone: ZoneSpec = { key: "meadow", name: "caps", map: map(60), ents: {} };
zone.map[13] = "%...A" + zone.map[13].slice(5);
zone.ents = { A: { t: "cp" } };
const level = compileLevel([zone]);

function settle(w: ReturnType<typeof createWorldState>) {
  for (let i = 0; i < 40; i++) stepWorld(w, level, 0, 0);
}

describe("capabilities", () => {
  it("prints movement capabilities", () => {
    const out: Record<string, number> = {};
    // solo jump height
    let w = createWorldState(level);
    settle(w);
    let y0 = w.cats[0].y, minY = y0;
    for (let i = 0; i < 80; i++) { stepWorld(w, level, BTN_JUMP, 0); minY = Math.min(minY, w.cats[0].y); }
    out.soloJumpPx = (y0 - minY) / SUB;
    // carry jump
    w = createWorldState(level); settle(w);
    // move egg to cat0
    w.egg.x = w.cats[0].x; w.egg.y = w.cats[0].y;
    stepWorld(w, level, BTN_ACTION, 0); stepWorld(w, level, 0, 0);
    out.holder = w.egg.holder;
    y0 = w.cats[0].y; minY = y0;
    for (let i = 0; i < 80; i++) { stepWorld(w, level, BTN_JUMP, 0); minY = Math.min(minY, w.cats[0].y); }
    out.carryJumpPx = (y0 - minY) / SUB;
    // running jump distance
    w = createWorldState(level); settle(w);
    for (let i = 0; i < 40; i++) stepWorld(w, level, BTN_RIGHT, 0);
    const x0 = w.cats[0].x; const gy = w.cats[0].y;
    let landed = false;
    for (let i = 0; i < 120 && !landed; i++) { stepWorld(w, level, BTN_RIGHT | (i < 40 ? BTN_JUMP : 0), 0); if (i > 3 && w.cats[0].grounded) landed = true; }
    out.runJumpPx = (w.cats[0].x - x0) / SUB; void gy;
    // carry running jump
    w = createWorldState(level); settle(w);
    w.egg.x = w.cats[0].x; w.egg.y = w.cats[0].y;
    stepWorld(w, level, BTN_ACTION, 0); stepWorld(w, level, 0, 0);
    for (let i = 0; i < 40; i++) stepWorld(w, level, BTN_RIGHT, 0);
    const cx0 = w.cats[0].x; landed = false;
    for (let i = 0; i < 120 && !landed; i++) { stepWorld(w, level, BTN_RIGHT | (i < 40 ? BTN_JUMP : 0), 0); if (i > 3 && w.cats[0].grounded) landed = true; }
    out.carryRunJumpPx = (w.cats[0].x - cx0) / SUB;
    // stack jump: cat1 on cat0 head
    w = createWorldState(level); settle(w);
    w.cats[1].x = w.cats[0].x; w.cats[1].y = w.cats[0].y - 20 * SUB;
    for (let i = 0; i < 30; i++) stepWorld(w, level, 0, 0);
    out.onCat = w.cats[1].onCat;
    y0 = w.cats[0].y; minY = w.cats[1].y;
    for (let i = 0; i < 80; i++) { stepWorld(w, level, 0, BTN_JUMP); minY = Math.min(minY, w.cats[1].y); }
    out.stackJumpPx = (y0 - minY) / SUB;
    // partner toss straight up (cat0 lifts cat1)
    w = createWorldState(level); settle(w);
    w.cats[1].x = w.cats[0].x + 8 * SUB; w.cats[1].y = w.cats[0].y;
    stepWorld(w, level, BTN_ACTION, 0);
    out.carrying = w.cats[0].carrying;
    stepWorld(w, level, 0, 0);
    stepWorld(w, level, BTN_ACTION | BTN_UP, 0);
    stepWorld(w, level, BTN_UP, 0);
    y0 = w.cats[0].y; minY = w.cats[1].y;
    for (let i = 0; i < 80; i++) { stepWorld(w, level, 0, BTN_JUMP); minY = Math.min(minY, w.cats[1].y); }
    out.tossUpPx = (y0 - minY) / SUB;
    // egg toss straight up
    w = createWorldState(level); settle(w);
    w.egg.x = w.cats[0].x; w.egg.y = w.cats[0].y;
    stepWorld(w, level, BTN_ACTION, 0); stepWorld(w, level, 0, 0);
    stepWorld(w, level, BTN_ACTION | BTN_UP, 0); stepWorld(w, level, BTN_UP, 0);
    y0 = w.cats[0].y + 14 * SUB; minY = w.egg.y + 12 * SUB;
    for (let i = 0; i < 80; i++) { stepWorld(w, level, 0, 0); minY = Math.min(minY, w.egg.y + 12 * SUB); }
    out.eggUpBottomAboveFeetPx = (y0 - minY) / SUB;
    // egg default throw distance (flat)
    w = createWorldState(level); settle(w);
    w.egg.x = w.cats[0].x; w.egg.y = w.cats[0].y;
    stepWorld(w, level, BTN_ACTION, 0); stepWorld(w, level, 0, 0);
    const ex0 = w.cats[0].x;
    stepWorld(w, level, BTN_ACTION, 0); stepWorld(w, level, 0, 0);
    for (let i = 0; i < 120 && !w.egg.grounded; i++) stepWorld(w, level, 0, 0);
    out.eggThrowDistPx = (w.egg.x - ex0) / SUB;
    out.eggStateAfter = w.egg.state;
    console.log(JSON.stringify(out, null, 1));
  });
});
