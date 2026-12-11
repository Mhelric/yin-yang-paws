import { stepWorld } from "./physics";
import type { LevelDef, WorldState } from "./types";
import { copyWorldState, createWorldState, worldChecksum } from "./world";

export const RING = 256; // frames of history kept (must exceed max rollback + input delay)
export const CHECK_EVERY = 120;

/**
 * Two-player rollback session (GGPO-style), transport-agnostic.
 *
 * - The local player's input is applied `inputDelay` frames in the future and
 *   sent to the peer immediately.
 * - The peer's missing inputs are predicted (repeat last known). When the real
 *   inputs arrive and differ, the session rewinds to the first wrong frame and
 *   re-simulates up to the present.
 * - Never runs more than `maxRollback` frames ahead of the peer's inputs.
 */
export class RollbackSession {
  readonly world: WorldState;
  private readonly states: WorldState[] = [];
  private readonly local = new Uint16Array(RING);
  private readonly remote = new Uint16Array(RING);
  private readonly used = new Uint16Array(RING);
  private readonly emitted = new Int32Array(RING);
  private readonly emitted2 = new Int32Array(RING);
  private readonly checks = new Map<number, number>();
  private readonly pendingServerChecks = new Map<number, number>();

  frame = 0; // next frame to simulate (== world.tick)
  localHead = 0; // next local frame without an input
  remoteHead = 0; // next remote frame without an input
  confirmed = 0; // all inputs known for frames < confirmed
  private rollbackFrom = -1;
  private advLocalAvg = 0;
  private advRemote = 0;
  private skipBudget = 0;
  private resendUntil = 0;

  /** set when a checksum mismatched (caller should request a resync) */
  desynced = false;
  checksCompared = 0;
  rollbacksThisTick = 0;
  totalRollbackFrames = 0;
  /** new (not yet reported) events produced during the last update() */
  events = 0;
  events2 = 0;
  evFish = -1;
  evPhoto = -1;
  evBell = -1;

  /** outgoing local inputs to send: [startFrame, ...inputs] */
  outStart = 0;
  outCount = 0;
  readonly outBuf = new Uint16Array(64);

  constructor(
    private readonly level: LevelDef,
    public localSlot: 0 | 1,
    public inputDelay = 2,
    public maxRollback = 14,
  ) {
    this.world = createWorldState(level);
    for (let i = 0; i < RING; i++) this.states.push(createWorldState(level));
  }

  /**
   * Load an authoritative state (start / resync / reconnect).
   * `resendLocal`: local inputs we already generated beyond the server's copy
   * are re-sent with their ORIGINAL values (never re-sampled): if they were
   * still in flight the server ignores the duplicates, if they were lost
   * (old socket, rejected batch) this fills the gap.
   */
  load(
    state: WorldState,
    localInputs: ArrayLike<number>,
    nLocal: number,
    remoteInputs: ArrayLike<number>,
    nRemote: number,
    resendLocal = false,
  ): void {
    const prevLocalHead = this.localHead;
    copyWorldState(state, this.world);
    this.frame = state.tick;
    for (let i = 0; i < nLocal; i++) this.local[(this.frame + i) % RING] = localInputs[i];
    for (let i = 0; i < nRemote; i++) this.remote[(this.frame + i) % RING] = remoteInputs[i];
    this.localHead = this.frame + nLocal;
    this.resendUntil = 0;
    if (resendLocal && prevLocalHead > this.localHead && prevLocalHead - this.frame < RING - 32) {
      this.resendUntil = prevLocalHead;
    }
    this.remoteHead = this.frame + nRemote;
    this.confirmed = this.frame;
    this.rollbackFrom = -1;
    this.checks.clear();
    this.pendingServerChecks.clear();
    this.desynced = false;
    this.advLocalAvg = 0;
    this.advRemote = 0;
    copyWorldState(this.world, this.states[this.frame % RING]);
    this.emitted.fill(0);
    this.emitted2.fill(0);
    this.outCount = 0;
  }

  /** Feed peer inputs (contiguous, in order thanks to TCP). */
  addRemote(start: number, inputs: ArrayLike<number>, count: number, adv: number): void {
    this.advRemote = adv / 4;
    for (let i = 0; i < count; i++) {
      const f = start + i;
      if (f < this.remoteHead) continue; // duplicate
      if (f > this.remoteHead) {
        // gap (should not happen over TCP) — ignore until resync
        this.desynced = true;
        return;
      }
      const v = inputs[i];
      this.remote[f % RING] = v;
      if (f < this.frame && this.used[f % RING] !== v) {
        if (this.rollbackFrom < 0 || f < this.rollbackFrom) this.rollbackFrom = f;
      }
      this.remoteHead = f + 1;
    }
  }

  private predictRemote(f: number): number {
    if (f < this.remoteHead) return this.remote[f % RING];
    if (this.remoteHead === 0) return 0;
    // predict held buttons, but never repeat one-shot commands
    return this.remote[(this.remoteHead - 1) % RING] & 0x00ff;
  }

  private simulate(f: number): void {
    const li = this.local[f % RING];
    const ri = this.predictRemote(f);
    this.used[f % RING] = ri;
    copyWorldState(this.world, this.states[f % RING]);
    const in0 = this.localSlot === 0 ? li : ri;
    const in1 = this.localSlot === 0 ? ri : li;
    stepWorld(this.world, this.level, in0, in1);
    // Event de-duplication across re-simulations
    const ev = this.world.events;
    const ev2 = this.world.events2;
    const newEv = ev & ~this.emitted[f % RING];
    const newEv2 = ev2 & ~this.emitted2[f % RING];
    this.emitted[f % RING] |= ev;
    this.emitted2[f % RING] |= ev2;
    this.events |= newEv;
    this.events2 |= newEv2;
    if (newEv !== 0) {
      if (this.world.evFish >= 0) this.evFish = this.world.evFish;
      if (this.world.evPhoto >= 0) this.evPhoto = this.world.evPhoto;
      if (this.world.evBell >= 0) this.evBell = this.world.evBell;
    }
  }

  /** True when the peer is too far behind and we must wait for their inputs. */
  get stalled(): boolean {
    return this.frame - this.remoteHead >= this.maxRollback;
  }

  /** Frames we are ahead of the peer's inputs (higher = peer is laggy or slower). */
  get localAdvantage(): number {
    return this.frame - this.remoteHead;
  }

  get smoothedAdvantage(): number {
    return this.advLocalAvg;
  }

  /**
   * Advance by (at most) one frame.
   * `sampleLocal` returns this tick's local 16-bit input.
   * Returns true if a frame was simulated.
   */
  update(sampleLocal: () => number, allowTimeSync = true): boolean {
    this.events = 0;
    this.events2 = 0;
    this.evFish = -1;
    this.evPhoto = -1;
    this.evBell = -1;
    this.rollbacksThisTick = 0;
    this.outCount = 0;

    // 1. Roll back & re-simulate if a prediction was wrong
    if (this.rollbackFrom >= 0 && this.rollbackFrom < this.frame) {
      const from = this.rollbackFrom;
      copyWorldState(this.states[from % RING], this.world);
      for (let f = from; f < this.frame; f++) this.simulate(f);
      this.rollbacksThisTick = this.frame - from;
      this.totalRollbackFrames += this.frame - from;
    }
    this.rollbackFrom = -1;
    this.updateConfirmed();

    // 1b. After a resync, re-send already-generated local inputs (same values)
    this.outStart = this.localHead;
    while (this.localHead < this.resendUntil && this.outCount < this.outBuf.length) {
      this.outBuf[this.outCount++] = this.local[this.localHead % RING];
      this.localHead++;
    }
    if (this.localHead >= this.resendUntil) this.resendUntil = 0;

    // 2. Time sync: if we are clearly ahead of the peer, idle a frame so they catch up
    const adv = this.frame - this.remoteHead;
    this.advLocalAvg = this.advLocalAvg * 0.9 + adv * 0.1;
    if (allowTimeSync) {
      const diff = this.advLocalAvg - this.advRemote;
      if (diff > 2 && this.skipBudget <= 0) {
        this.skipBudget = 30; // at most one idle frame every half second
        return false;
      }
      if (this.skipBudget > 0) this.skipBudget--;
    }

    if (this.stalled) return false;

    // 3. Generate local input(s) for frame + inputDelay
    const target = this.frame + this.inputDelay;
    if (this.localHead <= target && this.resendUntil === 0) {
      const v = sampleLocal() & 0xffff;
      if (this.outCount === 0) this.outStart = this.localHead;
      while (this.localHead <= target) {
        this.local[this.localHead % RING] = v;
        if (this.outCount < this.outBuf.length) this.outBuf[this.outCount++] = v;
        this.localHead++;
      }
    }
    if (this.frame >= this.localHead) return false; // no local input yet

    // 4. Simulate the frame
    this.simulate(this.frame);
    this.frame++;
    this.updateConfirmed();
    return true;
  }

  private updateConfirmed(): void {
    let c = Math.min(this.remoteHead, this.localHead, this.frame);
    if (c > this.confirmed) {
      for (let f = this.confirmed + 1; f <= c; f++) {
        if (f % CHECK_EVERY === 0) {
          const st = f === this.frame ? this.world : this.states[f % RING];
          if (st.tick === f) {
            const sum = worldChecksum(st);
            this.checks.set(f, sum);
            const server = this.pendingServerChecks.get(f);
            if (server !== undefined) {
              this.checksCompared++;
              if (server !== sum) this.desynced = true;
              this.pendingServerChecks.delete(f);
            }
          }
        }
      }
      this.confirmed = c;
      if (this.checks.size > 16) {
        const first = this.checks.keys().next().value as number;
        this.checks.delete(first);
      }
    } else {
      c = this.confirmed;
    }
  }

  /** Compare with the authority's checksum for a confirmed frame. */
  serverCheck(frame: number, sum: number): void {
    const mine = this.checks.get(frame);
    if (mine === undefined) {
      if (frame >= this.confirmed) this.pendingServerChecks.set(frame, sum);
      if (this.pendingServerChecks.size > 8) {
        const first = this.pendingServerChecks.keys().next().value as number;
        this.pendingServerChecks.delete(first);
      }
      return;
    }
    this.checksCompared++;
    if (mine !== sum) this.desynced = true;
  }
}

/**
 * Server-side authority: stores both players' inputs, steps the confirmed
 * simulation, and produces checksums and resync snapshots.
 */
export class AuthoritySim {
  readonly world: WorldState;
  readonly logs: [number[], number[]] = [[], []]; // inputs for frames >= world.tick
  readonly heads: [number, number] = [0, 0]; // next frame without input per slot
  onCheck: ((frame: number, sum: number) => void) | null = null;
  events = 0;

  constructor(private readonly level: LevelDef, checkpoint = 0) {
    this.world = createWorldState(level, checkpoint);
    this.heads[0] = this.world.tick;
    this.heads[1] = this.world.tick;
  }

  reset(world: WorldState): void {
    copyWorldState(world, this.world);
    this.logs[0].length = 0;
    this.logs[1].length = 0;
    this.heads[0] = world.tick;
    this.heads[1] = world.tick;
  }

  /** Returns false if the batch is not contiguous (client must resync). */
  addInputs(slot: 0 | 1, start: number, inputs: ArrayLike<number>, count: number): boolean {
    for (let i = 0; i < count; i++) {
      const f = start + i;
      if (f < this.heads[slot]) continue;
      if (f > this.heads[slot]) return false;
      this.logs[slot].push(inputs[i]);
      this.heads[slot]++;
    }
    this.advance();
    return true;
  }

  private advance(): void {
    this.events = 0;
    while (this.logs[0].length > 0 && this.logs[1].length > 0) {
      const a = this.logs[0].shift() as number;
      const b = this.logs[1].shift() as number;
      stepWorld(this.world, this.level, a, b);
      this.events |= this.world.events;
      if (this.world.tick % CHECK_EVERY === 0 && this.onCheck) {
        this.onCheck(this.world.tick, worldChecksum(this.world));
      }
    }
  }

  /** Pad a disconnected/missing slot with neutral inputs so the other can continue (not used in normal play). */
  get confirmedFrame(): number {
    return this.world.tick;
  }
}
