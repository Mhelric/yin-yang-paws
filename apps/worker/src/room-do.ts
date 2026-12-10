import { DurableObject } from "cloudflare:workers";
import {
  OP_C2S_INPUT,
  OP_PING_EMOTE,
  OP_RESTART_LEVEL,
  SERVER_BROADCAST_EVERY,
  SIM_HZ,
  buildDemoLevel,
  createWorldState,
  decodeInput,
  decodePing,
  encodePing,
  encodeRoomMeta,
  encodeSnapshot,
  resetToCheckpoint,
  stepWorld,
  type DecodedInput,
  type DecodedPing,
  type LevelDef,
  type WorldState,
} from "@paws/sim";

interface SocketAttachment {
  slot: 0 | 1;
  token: number;
}

function generateSecureToken(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] === 0 ? 1 : buf[0];
}

export class RoomDurableObject extends DurableObject<Env> {
  private readonly level: LevelDef = buildDemoLevel();
  private world: WorldState = createWorldState(this.level);
  private readonly txBuf = new ArrayBuffer(64);
  private readonly rxInput: DecodedInput = { seq: 0, buttons: 0, emote: 0 };
  private readonly rxPing: DecodedPing = {
    slot: 0,
    emoteId: 0,
    worldPxX: 0,
    worldPxY: 0,
  };

  private readonly latestButtons: [number, number] = [0, 0];
  private readonly latestSeq: [number, number] = [0, 0];
  private readonly slotTokens: [number, number] = [0, 0];
  private readonly slotDisconnectAt: [number, number] = [0, 0];
  private loopTimer: ReturnType<typeof setInterval> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_meta (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          token0 INTEGER NOT NULL,
          token1 INTEGER NOT NULL,
          checkpoint INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        )
      `);
      const rows = this.ctx.storage.sql
        .exec<{ token0: number; token1: number; checkpoint: number }>(
          "SELECT token0, token1, checkpoint FROM room_meta WHERE id = 1",
        )
        .toArray();
      if (rows.length > 0) {
        this.slotTokens[0] = rows[0].token0 >>> 0;
        this.slotTokens[1] = rows[0].token1 >>> 0;
        this.world.activeCheckpoint = rows[0].checkpoint;
        if (rows[0].checkpoint > 0) {
          resetToCheckpoint(this.world, this.level);
          this.world.resetsCount = 0;
        }
      }
    });
  }

  private persistMeta(): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO room_meta (id, token0, token1, checkpoint, updated_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         token0 = excluded.token0,
         token1 = excluded.token1,
         checkpoint = excluded.checkpoint,
         updated_at = excluded.updated_at`,
      this.slotTokens[0],
      this.slotTokens[1],
      this.world.activeCheckpoint,
      Date.now(),
    );
  }

  private getSocketForSlot(slot: 0 | 1): WebSocket | null {
    const sockets = this.ctx.getWebSockets();
    for (let i = 0; i < sockets.length; i++) {
      const att = sockets[i].deserializeAttachment() as SocketAttachment | null;
      if (att && att.slot === slot) {
        return sockets[i];
      }
    }
    return null;
  }

  private getConnectedMask(): number {
    let mask = 0;
    if (this.getSocketForSlot(0)) mask |= 1;
    if (this.getSocketForSlot(1)) mask |= 2;
    return mask;
  }

  private assignSlot(requestedToken: number): 0 | 1 | null {
    const now = Date.now();
    // 1. Reclaim exact slot via reconnect token!
    if (requestedToken !== 0) {
      for (const s of [0, 1] as const) {
        if (this.slotTokens[s] === requestedToken) {
          const existing = this.getSocketForSlot(s);
          if (existing) {
            try {
              existing.close(1000, "Replaced by reconnect");
            } catch {
              // ignore already closed
            }
          }
          return s;
        }
      }
    }

    // 2. First open slot (respecting 45s reconnect grace window if token exists, unless other slot also open)
    for (const s of [0, 1] as const) {
      if (!this.getSocketForSlot(s)) {
        const withinGrace =
          this.slotTokens[s] !== 0 &&
          this.slotDisconnectAt[s] > 0 &&
          now - this.slotDisconnectAt[s] < 45_000;
        if (!withinGrace) {
          return s;
        }
      }
    }

    // 3. If an open slot was only held by grace period and someone explicitly joins with code, allow takeover
    for (const s of [0, 1] as const) {
      if (!this.getSocketForSlot(s)) {
        return s;
      }
    }

    return null;
  }

  public override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return Response.json({
        connectedMask: this.getConnectedMask(),
        activeCheckpoint: this.world.activeCheckpoint,
        completed: this.world.completed,
      });
    }

    const url = new URL(request.url);
    const reqToken = Number(url.searchParams.get("token") ?? "0") >>> 0;
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    const slot = this.assignSlot(reqToken);
    if (slot === null) {
      server.accept();
      const fullPkt = encodeRoomMeta(this.txBuf, 255, 3, 0, 0, 0);
      server.send(fullPkt.slice());
      server.close(1008, "Room full");
      return new Response(null, { status: 101, webSocket: client });
    }

    const token =
      reqToken !== 0 && this.slotTokens[slot] === reqToken
        ? reqToken
        : generateSecureToken();
    this.slotTokens[slot] = token;
    this.slotDisconnectAt[slot] = 0;
    this.persistMeta();

    const attachment: SocketAttachment = { slot, token };
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(attachment);

    console.log(
      JSON.stringify({
        event: "player_joined",
        slot,
        connectedMask: this.getConnectedMask(),
      }),
    );

    this.broadcastRoomMeta();
    // Send immediate initial world snapshot
    const snap = encodeSnapshot(this.txBuf, this.world);
    server.send(snap.slice());

    this.ensureSimLoop();
    await this.ctx.storage.setAlarm(Date.now() + 30 * 60_000);

    return new Response(null, { status: 101, webSocket: client });
  }

  private broadcastRoomMeta(): void {
    const mask = this.getConnectedMask();
    const sockets = this.ctx.getWebSockets();
    for (let i = 0; i < sockets.length; i++) {
      const ws = sockets[i];
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (!att) continue;
      const pkt = encodeRoomMeta(
        this.txBuf,
        att.slot,
        mask,
        mask,
        att.token,
        this.latestSeq[att.slot],
      );
      try {
        ws.send(pkt.slice());
      } catch {
        // socket closing
      }
    }
  }

  private ensureSimLoop(): void {
    if (this.loopTimer !== null) return;
    const intervalMs = Math.round((1000 / SIM_HZ) * SERVER_BROADCAST_EVERY); // 50ms = 20Hz

    this.loopTimer = setInterval(() => {
      const sockets = this.ctx.getWebSockets();
      if (sockets.length === 0) {
        if (this.loopTimer !== null) {
          clearInterval(this.loopTimer);
          this.loopTimer = null;
        }
        return;
      }

      const prevCp = this.world.activeCheckpoint;
      let batchEvents = 0;
      for (let s = 0; s < SERVER_BROADCAST_EVERY; s++) {
        stepWorld(
          this.world,
          this.level,
          this.latestButtons[0],
          this.latestButtons[1],
        );
        batchEvents |= this.world.events;
      }
      this.world.events = batchEvents;

      if (this.world.activeCheckpoint !== prevCp) {
        this.persistMeta();
      }

      const snap = encodeSnapshot(this.txBuf, this.world);
      const copy = snap.slice();
      for (let i = 0; i < sockets.length; i++) {
        try {
          sockets[i].send(copy);
        } catch {
          // ignore closed socket
        }
      }
    }, intervalMs);
  }

  public override async webSocketMessage(
    ws: WebSocket,
    message: ArrayBuffer | string,
  ): Promise<void> {
    if (typeof message === "string" || message.byteLength < 1) return;
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att) return;

    this.ensureSimLoop();
    const op = new DataView(message).getUint8(0);

    if (op === OP_C2S_INPUT) {
      if (decodeInput(message, this.rxInput)) {
        this.latestButtons[att.slot] = this.rxInput.buttons;
        this.latestSeq[att.slot] = this.rxInput.seq;
      }
    } else if (op === OP_PING_EMOTE) {
      if (decodePing(message, this.rxPing)) {
        const pkt = encodePing(
          this.txBuf,
          att.slot,
          this.rxPing.emoteId,
          this.rxPing.worldPxX,
          this.rxPing.worldPxY,
        );
        const copy = pkt.slice();
        const sockets = this.ctx.getWebSockets();
        for (let i = 0; i < sockets.length; i++) {
          try {
            sockets[i].send(copy);
          } catch {
            // ignore
          }
        }
      }
    } else if (op === OP_RESTART_LEVEL) {
      this.world = createWorldState(this.level);
      this.persistMeta();
      console.log(JSON.stringify({ event: "room_restarted", bySlot: att.slot }));
    }
  }

  public override async webSocketClose(ws: WebSocket): Promise<void> {
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (att) {
      this.latestButtons[att.slot] = 0;
      this.slotDisconnectAt[att.slot] = Date.now();
      console.log(JSON.stringify({ event: "player_disconnected", slot: att.slot }));
    }
    try {
      ws.close(1000, "Closed");
    } catch {
      // ignore
    }
    this.broadcastRoomMeta();
    if (this.ctx.getWebSockets().length === 0 && this.loopTimer !== null) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  public override async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  public override async alarm(): Promise<void> {
    if (this.ctx.getWebSockets().length === 0) {
      if (this.loopTimer !== null) {
        clearInterval(this.loopTimer);
        this.loopTimer = null;
      }
      this.ctx.storage.sql.exec("DELETE FROM room_meta");
      this.world = createWorldState(this.level);
      this.slotTokens[0] = 0;
      this.slotTokens[1] = 0;
      console.log(JSON.stringify({ event: "idle_room_cleaned" }));
    } else {
      await this.ctx.storage.setAlarm(Date.now() + 30 * 60_000);
    }
  }
}
