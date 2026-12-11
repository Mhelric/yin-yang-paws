import { describe, expect, it } from "vitest";
import { buildDemoLevel, createWorldState, stepWorld, SUB, TILE_SUB } from "../src/index";

describe("demo level", () => {
  it("compiles with sane content", () => {
    const L = buildDemoLevel();
    console.log(
      JSON.stringify({
        w: L.width,
        h: L.height,
        zones: L.zones.map((z) => `${z.name}:${z.x0T}-${z.x1T}`),
        cps: L.checkpoints.length,
        channels: L.channels,
        fish: L.fish.length,
        photos: L.photoCount,
        crowBells: L.crow?.bells,
      }),
    );
    expect(L.checkpoints.length).toBeGreaterThan(12);
    expect(L.fish.length).toBeLessThanOrEqual(32);
    expect(L.photoCount).toBe(5);
    expect(L.crow?.bells.length).toBe(3);
  });

  it("every checkpoint spawns cats and egg safely on the ground", () => {
    const L = buildDemoLevel();
    for (let i = 0; i < L.checkpoints.length; i++) {
      const w = createWorldState(L, i);
      for (let t = 0; t < 90; t++) stepWorld(w, L, 0, 0);
      const ok =
        w.cats[0].grounded === 1 && w.cats[1].grounded === 1 && !w.cats[0].bubble && !w.cats[1].bubble && w.egg.state === 0 && w.egg.grounded === 1;
      if (!ok) {
        console.log(
          "cp",
          i,
          (L.checkpoints[i].x / TILE_SUB).toFixed(1),
          w.cats.map((c) => [c.grounded, c.bubble, (c.x / SUB) | 0, (c.y / SUB) | 0]),
          w.egg.state,
          w.egg.grounded,
        );
      }
      expect(ok).toBe(true);
    }
  });

  it("checkpoints are in journey order", () => {
    const L = buildDemoLevel();
    for (let i = 1; i < L.checkpoints.length; i++) {
      const a = L.checkpoints[i - 1];
      const b = L.checkpoints[i];
      const forward = b.x > a.x || b.y < a.y; // rightward, or upward in the temple
      if (!forward) console.log("checkpoint order", i, a.x / TILE_SUB, b.x / TILE_SUB);
      expect(forward).toBe(true);
    }
  });
});
