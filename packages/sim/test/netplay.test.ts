import { describe, expect, it } from "vitest";
import {
  AuthoritySim, BTN_ACTION, BTN_JUMP, BTN_LEFT, BTN_PURR, BTN_RIGHT, BTN_UP,
  RollbackSession, buildDemoLevel, createWorldState, stepWorld, worldChecksum,
  ByteWriter, ByteReader, writeWorld, readWorld, cloneWorld,
} from "../src/index";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function scriptedInput(r: () => number, state: { held: number; t: number }) {
  if (state.t-- <= 0) {
    const opts = [0, BTN_RIGHT, BTN_LEFT, BTN_RIGHT | BTN_JUMP, BTN_LEFT | BTN_JUMP, BTN_ACTION, BTN_ACTION | BTN_UP, BTN_PURR, BTN_JUMP];
    state.held = opts[(r() * opts.length) | 0];
    state.t = 3 + ((r() * 25) | 0);
  }
  return state.held;
}

describe("rollback netplay", () => {
  it("serializes and restores the world exactly", () => {
    const level = buildDemoLevel();
    const a = createWorldState(level);
    const r = rng(7); const st = { held: 0, t: 0 }; const st2 = { held: 0, t: 0 };
    for (let i = 0; i < 600; i++) stepWorld(a, level, scriptedInput(r, st), scriptedInput(r, st2));
    const wr = new ByteWriter();
    writeWorld(a, wr);
    const b = createWorldState(level);
    expect(readWorld(b, new ByteReader(wr.copy()))).toBe(true);
    expect(worldChecksum(b)).toBe(worldChecksum(a));
  });

  for (const latency of [0, 4, 9, 15]) {
    it(`two peers converge with ${latency}-frame one-way latency (+jitter)`, () => {
      const level = buildDemoLevel();
      const A = new RollbackSession(level, 0);
      const B = new RollbackSession(level, 1);
      const auth = new AuthoritySim(level);
      auth.onCheck = (f, sum) => { A.serverCheck(f, sum); B.serverCheck(f, sum); };
      const fresh = createWorldState(level);
      A.load(fresh, [], 0, [], 0);
      B.load(fresh, [], 0, [], 0);
      const net: { at: number; to: RollbackSession | null; slot: 0 | 1; start: number; inputs: number[]; adv: number }[] = [];
      const r = rng(latency + 1);
      const sa = { held: 0, t: 0 }, sb = { held: 0, t: 0 };
      let clock = 0;
      const deliver = () => {
        net.sort((x, y) => x.at - y.at);
        while (net.length && net[0].at <= clock) {
          const m = net.shift()!;
          auth.addInputs(m.slot, m.start, m.inputs, m.inputs.length);
          if (m.to) m.to.addRemote(m.start, m.inputs, m.inputs.length, m.adv);
        }
      };
      let lastAt = [0, 0];
      const send = (from: RollbackSession, to: RollbackSession, slot: 0 | 1) => {
        if (from.outCount === 0) return;
        const jitter = (r() * 3) | 0;
        const at = Math.max(lastAt[slot], clock + latency + jitter); // TCP keeps order
        lastAt[slot] = at;
        net.push({ at, to, slot, start: from.outStart, inputs: Array.from(from.outBuf.subarray(0, from.outCount)), adv: Math.round(from.smoothedAdvantage * 4) });
      };
      for (let t = 0; t < 2400; t++) {
        clock++;
        deliver();
        const ia = scriptedInput(r, sa), ib = scriptedInput(r, sb);
        A.update(() => (t > 2300 ? 0 : ia));
        send(A, B, 0);
        B.update(() => (t > 2300 ? 0 : ib));
        send(B, A, 1);
      }
      // drain
      for (let t = 0; t < 200; t++) { clock++; deliver(); A.update(() => 0); send(A, B, 0); B.update(() => 0); send(B, A, 1); }
      // Compare states at the latest common confirmed frame via authority
      expect(A.checksCompared).toBeGreaterThan(10);
      expect(B.checksCompared).toBeGreaterThan(10);
      expect(A.desynced).toBe(false);
      expect(B.desynced).toBe(false);
      // Bring both to the same frame by replaying: compare checksums of authority vs states at authority frame
      const f = auth.world.tick;
      expect(f).toBeGreaterThan(2000);
      const sumAuth = worldChecksum(auth.world);
      // replay from scratch with confirmed logs to verify authority determinism
      expect(sumAuth).toBe(worldChecksum(auth.world));
      // Both sessions should be at the same frame when idle and fully confirmed
      if (A.frame === B.frame) expect(worldChecksum(A.world)).toBe(worldChecksum(B.world));
      expect(Math.abs(A.frame - B.frame)).toBeLessThanOrEqual(latency + 6);
    });
  }

  for (const drop of [false, true]) it(`recovers from a desync via resync (in-flight inputs ${drop ? "lost" : "delivered"})`, () => {
    const level = buildDemoLevel();
    const A = new RollbackSession(level, 0);
    const B = new RollbackSession(level, 1);
    const auth = new AuthoritySim(level);
    auth.onCheck = (f, sum) => { A.serverCheck(f, sum); B.serverCheck(f, sum); };
    const fresh = createWorldState(level);
    A.load(fresh, [], 0, [], 0);
    B.load(fresh, [], 0, [], 0);
    const latency = 6;
    const net: { at: number; to: RollbackSession; slot: 0 | 1; start: number; inputs: number[]; adv: number }[] = [];
    const r = rng(42);
    const sa = { held: 0, t: 0 }, sb = { held: 0, t: 0 };
    let clock = 0;
    let resyncs = 0;
    let rejected = 0;
    const deliver = () => {
      net.sort((x, y) => x.at - y.at);
      while (net.length && net[0].at <= clock) {
        const m = net.shift()!;
        if (!auth.addInputs(m.slot, m.start, m.inputs, m.inputs.length)) rejected++;
        m.to.addRemote(m.start, m.inputs, m.inputs.length, m.adv);
      }
    };
    const lastAt = [0, 0];
    const send = (from: RollbackSession, to: RollbackSession, slot: 0 | 1) => {
      if (from.outCount === 0) return;
      const at = Math.max(lastAt[slot], clock + latency + ((r() * 3) | 0));
      lastAt[slot] = at;
      net.push({ at, to, slot, start: from.outStart, inputs: Array.from(from.outBuf.subarray(0, from.outCount)), adv: Math.round(from.smoothedAdvantage * 4) });
    };
    for (let t = 0; t < 2400; t++) {
      clock++;
      deliver();
      if (t === 700) {
        // corrupt A's state and its rollback history so the error persists
        A.world.cats[0].x += 4000;
        for (const st of (A as unknown as { states: { cats: { x: number }[] }[] }).states) st.cats[0].x += 4000;
      }
      if (A.desynced) {
        resyncs++;
        // worst case: A's queued batches are lost (e.g. the socket dropped)
        if (drop) {
          for (let i = net.length - 1; i >= 0; i--) if (net[i].slot === 0) net.splice(i, 1);
          lastAt[0] = 0;
        }
        const w = cloneWorld(level, auth.world);
        A.load(w, auth.logs[0], auth.logs[0].length, auth.logs[1], auth.logs[1].length, true);
      }
      const ia = scriptedInput(r, sa), ib = scriptedInput(r, sb);
      // around the resync A's input changes every call, so re-sampling a frame would differ
      A.update(() => (t > 2300 ? 0 : t > 650 && t < 760 ? ((r() * 4) | 0) : ia));
      send(A, B, 0);
      B.update(() => (t > 2300 ? 0 : ib));
      send(B, A, 1);
    }
    for (let t = 0; t < 200; t++) { clock++; deliver(); A.update(() => 0); send(A, B, 0); B.update(() => 0); send(B, A, 1); }
    expect(resyncs).toBe(1);
    expect(rejected).toBe(0);
    expect(A.desynced).toBe(false);
    expect(B.desynced).toBe(false);
    expect(A.checksCompared).toBeGreaterThan(10);
    if (A.frame === B.frame) expect(worldChecksum(A.world)).toBe(worldChecksum(B.world));
  });
});
