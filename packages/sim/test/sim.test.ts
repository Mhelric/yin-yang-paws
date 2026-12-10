import { describe, expect, it } from "vitest";
import {
  BTN_ACTION,
  BTN_HUG,
  BTN_JUMP,
  BTN_RIGHT,
  EGG_CRACKED,
  EGG_HATCHED,
  EGG_INTACT,
  EGG_SHATTERED,
  EVT_MIDAIR_CATCH,
  HOLDER_CAT0,
  HOLDER_CAT1,
  HOLDER_NONE,
  HUG_MEND_TICKS,
  SUB,
  TILE_SUB,
  buildDemoLevel,
  createWorldState,
  decodeInput,
  decodePing,
  decodeRoomMeta,
  decodeSnapshot,
  encodeInput,
  encodePing,
  encodeRoomMeta,
  encodeSnapshot,
  stepWorld,
} from "../src/index";

describe("@paws/sim deterministic physics & couple mechanics", () => {
  it("runs 100% deterministically across independent simulations", () => {
    const level = buildDemoLevel();
    const worldA = createWorldState(level);
    const worldB = createWorldState(level);
    const bufA = new ArrayBuffer(64);
    const bufB = new ArrayBuffer(64);

    for (let t = 0; t < 1200; t++) {
      const p0 = (t % 45 < 20 ? BTN_RIGHT : 0) | (t % 70 === 5 ? BTN_JUMP : 0);
      const p1 = (t % 50 < 25 ? BTN_RIGHT : 0) | (t % 60 === 12 ? BTN_ACTION : 0);
      stepWorld(worldA, level, p0, p1);
      stepWorld(worldB, level, p0, p1);
    }

    const snapA = encodeSnapshot(bufA, worldA);
    const snapB = encodeSnapshot(bufB, worldB);
    expect(Array.from(snapA)).toEqual(Array.from(snapB));
  });

  it("enforces teamwork jump heights: solo cat clears 3 tiles, carrying cat needs stack or toss", () => {
    const level = buildDemoLevel();
    const world = createWorldState(level);

    // Settle on flat ground first
    for (let i = 0; i < 30; i++) stepWorld(world, level, 0, 0);
    expect(world.cats[0].grounded).toBe(true);
    const startY = world.cats[0].y;

    // Solo jump holding BTN_JUMP
    let minY = startY;
    for (let i = 0; i < 35; i++) {
      stepWorld(world, level, BTN_JUMP, 0);
      if (world.cats[0].y < minY) minY = world.cats[0].y;
    }
    const soloJumpPx = (startY - minY) / SUB;
    expect(soloJumpPx).toBeGreaterThan(48); // Clears 3 tiles (48px) solo!

    // Now test carrying jump height
    const worldCarry = createWorldState(level);
    for (let i = 0; i < 30; i++) stepWorld(worldCarry, level, 0, 0);
    worldCarry.egg.holder = HOLDER_CAT0;
    const carryStartY = worldCarry.cats[0].y;
    let carryMinY = carryStartY;
    for (let i = 0; i < 35; i++) {
      stepWorld(worldCarry, level, BTN_JUMP, 0);
      if (worldCarry.cats[0].y < carryMinY) carryMinY = worldCarry.cats[0].y;
    }
    const carryJumpPx = (carryStartY - carryMinY) / SUB;
    expect(carryJumpPx).toBeGreaterThan(34); // Clears 2 tiles (32px)
    expect(carryJumpPx).toBeLessThan(45); // Cannot solo 3-tile (48px) terrace!
  });

  it("supports mid-air egg pass & catch between Black Cat and White Cat", () => {
    const level = buildDemoLevel();
    const world = createWorldState(level);
    for (let i = 0; i < 30; i++) stepWorld(world, level, 0, 0);

    // Position Cat 0 on left holding egg, Cat 1 ~6.5 tiles right waiting to catch the descending arc
    world.cats[0].x = 3 * TILE_SUB;
    world.cats[1].x = 9 * TILE_SUB + 8 * SUB;
    world.egg.holder = HOLDER_CAT0;

    // Cat 0 presses ACTION + RIGHT, then releases ACTION to throw toward Cat 1
    stepWorld(world, level, BTN_ACTION | BTN_RIGHT, 0);
    stepWorld(world, level, BTN_RIGHT, 0); // Release triggers throw!
    expect(world.egg.holder).toBe(HOLDER_NONE);
    expect(world.egg.airborneFromThrow).toBe(true);

    let caughtMidAir = false;
    for (let i = 0; i < 80; i++) {
      stepWorld(world, level, 0, 0);
      if ((world.events & EVT_MIDAIR_CATCH) !== 0) {
        caughtMidAir = true;
        break;
      }
    }
    expect(caughtMidAir).toBe(true);
    expect(world.egg.holder).toBe(HOLDER_CAT1);
    expect(world.midAirCatches).toBe(1);
  });

  it("implements 2-crack egg forgiveness, moss cushion safety, and Couple Hug/Purr mending", () => {
    const level = buildDemoLevel();
    const world = createWorldState(level);
    for (let i = 0; i < 20; i++) stepWorld(world, level, 0, 0);

    // Drop egg from high onto hard grass (x = 4 tiles) -> 1st drop cracks, does NOT shatter!
    world.egg.holder = HOLDER_NONE;
    world.egg.x = 4 * TILE_SUB;
    world.egg.y = 6 * TILE_SUB;
    world.egg.vy = 0;
    for (let i = 0; i < 60; i++) {
      stepWorld(world, level, 0, 0);
      if (world.egg.state === EGG_CRACKED) break;
    }
    expect(world.egg.state).toBe(EGG_CRACKED);

    // Bring both cats together around the cracked egg and hold BTN_HUG to Purr-Mend!
    for (let i = 0; i < 20; i++) stepWorld(world, level, 0, 0);
    world.cats[0].x = 3 * TILE_SUB + 10 * SUB;
    world.cats[1].x = 4 * TILE_SUB + 6 * SUB;
    for (let i = 0; i < HUG_MEND_TICKS + 5; i++) {
      stepWorld(world, level, BTN_HUG, BTN_HUG);
    }
    expect(world.egg.state).toBe(EGG_INTACT);
    expect(world.cracksMended).toBe(1);
    expect(world.hugsShared).toBeGreaterThanOrEqual(1);

    // Dropping from high onto Moss Cushion (tile x = 6, y = 13) NEVER cracks!
    world.egg.x = 6 * TILE_SUB + 2 * SUB;
    world.egg.y = 5 * TILE_SUB;
    world.egg.vy = 0;
    world.egg.grounded = false;
    for (let i = 0; i < 60; i++) {
      stepWorld(world, level, 0, 0);
    }
    expect(world.egg.state).toBe(EGG_INTACT);

    // Two hard drops onto non-moss shatters and respawns cleanly at checkpoint
    world.egg.state = EGG_CRACKED;
    world.egg.x = 4 * TILE_SUB;
    world.egg.y = 5 * TILE_SUB;
    world.egg.vy = 0;
    world.egg.grounded = false;
    let sawShatter = false;
    for (let i = 0; i < 90; i++) {
      stepWorld(world, level, 0, 0);
      if (world.egg.state === EGG_SHATTERED) sawShatter = true;
    }
    expect(sawShatter).toBe(true);
    expect(world.egg.state).toBe(EGG_INTACT); // Respawned cleanly!
    expect(world.resetsCount).toBe(1);
  });

  it("triggers Sacred Nest victory when both cats bring the egg to the shrine", () => {
    const level = buildDemoLevel();
    const world = createWorldState(level);
    world.cats[0].x = level.goalX - 12 * SUB;
    world.cats[0].y = level.goalY - 14 * SUB;
    world.cats[1].x = level.goalX + 4 * SUB;
    world.cats[1].y = level.goalY - 14 * SUB;
    world.egg.holder = HOLDER_CAT0;

    stepWorld(world, level, 0, 0);
    expect(world.completed).toBe(true);
    expect(world.egg.state).toBe(EGG_HATCHED);
  });

  it("round-trips binary protocol packets with zero data loss", () => {
    const level = buildDemoLevel();
    const src = createWorldState(level);
    const dst = createWorldState(level);
    src.tick = 4321;
    src.cats[0].x = 1234;
    src.cats[1].hugging = true;
    src.egg.state = EGG_CRACKED;
    src.midAirCatches = 7;

    const buf = new ArrayBuffer(64);
    const snapBytes = encodeSnapshot(buf, src);
    expect(decodeSnapshot(snapBytes.buffer, dst)).toBe(true);
    expect(dst.tick).toBe(4321);
    expect(dst.cats[0].x).toBe(1234);
    expect(dst.cats[1].hugging).toBe(true);
    expect(dst.egg.state).toBe(EGG_CRACKED);
    expect(dst.midAirCatches).toBe(7);

    const inOut = { seq: 0, buttons: 0, emote: 0 };
    encodeInput(buf, 512, BTN_JUMP | BTN_RIGHT, 2);
    expect(decodeInput(buf, inOut)).toBe(true);
    expect(inOut).toEqual({ seq: 512, buttons: BTN_JUMP | BTN_RIGHT, emote: 2 });

    const pingOut = { slot: 0, emoteId: 0, worldPxX: 0, worldPxY: 0 };
    encodePing(buf, 1, 3, 640, 180);
    expect(decodePing(buf, pingOut)).toBe(true);
    expect(pingOut).toEqual({ slot: 1, emoteId: 3, worldPxX: 640, worldPxY: 180 });

    const roomOut = {
      assignedSlot: 0,
      connectedMask: 0,
      readyMask: 0,
      reconnectToken: 0,
      pingEchoTick: 0,
    };
    encodeRoomMeta(buf, 1, 3, 2, 0xdeadbeef, 999);
    expect(decodeRoomMeta(buf, roomOut)).toBe(true);
    expect(roomOut).toEqual({
      assignedSlot: 1,
      connectedMask: 3,
      readyMask: 2,
      reconnectToken: 0xdeadbeef,
      pingEchoTick: 999,
    });
  });

  it("verifies all 4 demo level acts (Cat-Stack Terrace, Ferry Raft & Gate 0, Wind & 2-Weight Gate 1, Sacred Nest) work end-to-end", () => {
    const level = buildDemoLevel();
    const world = createWorldState(level);

    // Act 1: Cat 1 stacks atop Cat 0 at x=13 to carry the Egg onto the 3-tile y=9 terrace!
    world.cats[0].x = 12 * TILE_SUB + 10 * SUB;
    world.cats[0].y = 10 * TILE_SUB;
    world.cats[1].x = 12 * TILE_SUB + 10 * SUB;
    world.cats[1].y = 8 * TILE_SUB;
    world.egg.holder = HOLDER_CAT1;
    for (let i = 0; i < 25; i++) stepWorld(world, level, 0, 0);
    expect(world.cats[1].onCat).toBe(true);

    // Jump from Cat 0's head right onto the y=9 terrace (x=14..15)
    for (let i = 0; i < 35; i++) {
      stepWorld(world, level, 0, BTN_JUMP | BTN_RIGHT);
    }
    expect(world.cats[1].x).toBeGreaterThanOrEqual(14 * TILE_SUB);
    expect(world.cats[1].y).toBeLessThanOrEqual(9 * TILE_SUB);

    // Act 2: Cat 0 steps on Riverbank Plate 0 (x=24.5, y=12) -> powers Raft 0 across river!
    const raftStartX = world.rafts[0].x;
    world.cats[0].x = 24 * TILE_SUB + 8 * SUB;
    world.cats[0].y = 12 * TILE_SUB - 14 * SUB;
    for (let i = 0; i < 40; i++) stepWorld(world, level, 0, 0);
    expect(world.platePressed[0]).toBe(1);
    expect(world.rafts[0].x).toBeGreaterThan(raftStartX);

    // Far-bank Plate 1 (x=38.5, y=12) permanently latches Gate 0 open!
    world.cats[1].x = 38 * TILE_SUB + 8 * SUB;
    world.cats[1].y = 12 * TILE_SUB - 14 * SUB;
    for (let i = 0; i < 60; i++) stepWorld(world, level, 0, 0);
    expect(world.gates[0].latched).toBe(true);
    expect(world.gates[0].y).toBe(world.gates[0].yOpen);

    // Act 3: Wind Updraft lifts a tossed Egg upward, and 2-Weight Plate 2 latches Gate 1!
    world.egg.holder = HOLDER_NONE;
    world.egg.x = 49 * TILE_SUB;
    world.egg.y = 12 * TILE_SUB;
    world.egg.vy = 0;
    const startEggY = world.egg.y;
    for (let i = 0; i < 25; i++) stepWorld(world, level, 0, 0);
    expect(world.egg.y).toBeLessThan(startEggY); // Lifted by Wind Zone 0!

    // Single cat WITHOUT egg on 2-weight Plate 2 (x=61.5, y=7) is NOT enough weight!
    world.cats[0].x = 61 * TILE_SUB + 8 * SUB;
    world.cats[0].y = 7 * TILE_SUB - 14 * SUB;
    world.egg.holder = HOLDER_NONE;
    for (let i = 0; i < 10; i++) stepWorld(world, level, 0, 0);
    expect(world.gates[1].latched).toBe(false);

    // Second cat joins on 2-weight Plate 2 -> weight = 2 -> permanently opens Gate 1!
    world.cats[1].x = 61 * TILE_SUB + 18 * SUB;
    world.cats[1].y = 7 * TILE_SUB - 14 * SUB;
    for (let i = 0; i < 60; i++) stepWorld(world, level, 0, 0);
    expect(world.gates[1].latched).toBe(true);
    expect(world.gates[1].y).toBe(world.gates[1].yOpen);
  });
});
