import { DurableObject } from "cloudflare:workers";
import {
  AuthoritySim,
  ByteReader,
  ByteWriter,
  C_EMOTE,
  C_INPUT,
  C_LOBBY,
  C_PAUSE,
  C_PING,
  C_RESYNC,
  ERR_FULL,
  ERR_VERSION,
  LOBBY_READY,
  LOBBY_SWAP,
  LOBBY_UNREADY,
  PROTOCOL_VERSION,
  S_EMOTE,
  S_PONG,
  buildDemoLevel,
  createWorldState,
  decodeClientInput,
  decodeEmote,
  decodePingTime,
  encodeCheck,
  encodeEmote,
  encodeError,
  encodeLobby,
  encodePeer,
  encodePing,
  encodeServerInput,
  encodeStart,
  encodeWelcome,
  readWorld,
  resetToCheckpoint,
  writeWorld,
  type EmoteMsg,
  type InputBatch,
  type LevelDef,
} from "@paws/sim";

interface Player {
  ws: WebSocket;
  slot: 0 | 1;
  token: number;
}

function secureToken(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] === 0 ? 1 : buf[0];
}

/**
 * One couple room. Non-hibernating WebSockets keep the authoritative rollback
 * simulation in memory while the two phones are connected; progress (the full
 * world at the last lantern) is saved to SQLite so a room can be resumed later.
 */
export class RoomDurableObject extends DurableObject<Env> {
  private readonly level: LevelDef = buildDemoLevel();
  private auth = new AuthoritySim(this.level);
  private players: (Player | null)[] = [null, null];
  private tokens: [number, number] = [0, 0];
  private readonly gapResyncAt: [number, number] = [0, 0];
  private ready = 0;
  private paused = 0;
  private phase = 0; // 0 lobby, 1 playing
  private savedCheckpoint = -1;
  private readonly batch: InputBatch = { slot: 0, start: 0, inputs: [], adv: 0 };
  private readonly emote: EmoteMsg = { slot: 0, emote: 0, x: 0, y: 0 };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_v2 (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          token0 INTEGER NOT NULL,
          token1 INTEGER NOT NULL,
          world BLOB,
          updated_at INTEGER NOT NULL
        )
      `);
      const rows = this.ctx.storage.sql
        .exec<{ token0: number; token1: number; world: ArrayBuffer | null }>(
          "SELECT token0, token1, world FROM room_v2 WHERE id = 1",
        )
        .toArray();
      if (rows.length > 0) {
        this.tokens[0] = rows[0].token0 >>> 0;
        this.tokens[1] = rows[0].token1 >>> 0;
        if (rows[0].world) {
          const w = createWorldState(this.level);
          if (readWorld(w, new ByteReader(new Uint8Array(rows[0].world)))) {
            if (!w.completed) resetToCheckpoint(w, this.level);
            this.auth.reset(w);
            this.savedCheckpoint = w.checkpoint;
          }
        }
      }
    });
    this.auth.onCheck = (frame, sum) => this.broadcast(encodeCheck(frame, sum));
  }

  private persist(): void {
    const wr = new ByteWriter(512);
    writeWorld(this.auth.world, wr);
    this.ctx.storage.sql.exec(
      `INSERT INTO room_v2 (id, token0, token1, world, updated_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET token0 = excluded.token0, token1 = excluded.token1,
         world = excluded.world, updated_at = excluded.updated_at`,
      this.tokens[0],
      this.tokens[1],
      wr.copy().buffer,
      Date.now(),
    );
    this.savedCheckpoint = this.auth.world.checkpoint;
  }

  private connectedMask(): number {
    return (this.players[0] ? 1 : 0) | (this.players[1] ? 2 : 0);
  }

  private send(p: Player | null, data: Uint8Array): void {
    if (!p) return;
    try {
      p.ws.send(data);
    } catch {
      // closing
    }
  }

  private broadcast(data: Uint8Array): void {
    this.send(this.players[0], data);
    this.send(this.players[1], data);
  }

  private sendLobby(): void {
    for (const p of this.players) {
      if (!p) continue;
      this.send(p, encodeLobby({
        connected: this.connectedMask(),
        ready: this.ready,
        yourSlot: p.slot,
        checkpoint: Math.max(0, this.auth.world.checkpoint),
      }));
    }
    this.broadcast(encodePeer(this.connectedMask(), this.paused));
  }

  private sendStart(p: Player): void {
    const a = this.auth;
    this.send(p, encodeStart(p.slot, a.world, a.logs[0], a.logs[0].length, a.logs[1], a.logs[1].length));
  }

  public override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return Response.json({
        connected: this.connectedMask(),
        phase: this.phase,
        checkpoint: this.auth.world.checkpoint,
      });
    }
    const url = new URL(request.url);
    const reqToken = Number(url.searchParams.get("token") ?? "0") >>> 0;
    const version = Number(url.searchParams.get("v") ?? "0");
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    if (version !== PROTOCOL_VERSION) {
      server.send(encodeError(ERR_VERSION));
      server.close(1008, "Version mismatch");
      return new Response(null, { status: 101, webSocket: client });
    }

    // Slot: reclaim by token, else first free slot
    let slot: 0 | 1 | -1 = -1;
    if (reqToken !== 0) {
      if (this.tokens[0] === reqToken) slot = 0;
      else if (this.tokens[1] === reqToken) slot = 1;
    }
    if (slot === -1) {
      if (!this.players[0]) slot = 0;
      else if (!this.players[1]) slot = 1;
    }
    if (slot === -1) {
      server.send(encodeError(ERR_FULL));
      server.close(1008, "Room full");
      return new Response(null, { status: 101, webSocket: client });
    }
    const old = this.players[slot];
    if (old) {
      try {
        old.ws.close(1000, "Replaced");
      } catch {
        // ignore
      }
    }
    const token = this.tokens[slot] === reqToken && reqToken !== 0 ? reqToken : secureToken();
    this.tokens[slot] = token;
    const player: Player = { ws: server, slot, token };
    this.players[slot] = player;
    this.paused &= ~(1 << slot);

    // Newer runtimes deliver binary frames as Blob unless asked for ArrayBuffers.
    try {
      (server as unknown as { binaryType: string }).binaryType = "arraybuffer";
    } catch {
      // older runtime: already ArrayBuffer
    }
    let chain: Promise<void> = Promise.resolve();
    server.addEventListener("message", (ev) => {
      const data = ev.data as unknown;
      if (typeof data === "string") return;
      if (data instanceof ArrayBuffer) {
        this.onMessage(player, new Uint8Array(data));
      } else if (data && typeof (data as Blob).arrayBuffer === "function") {
        // keep message order while converting
        chain = chain
          .then(async () => this.onMessage(player, new Uint8Array(await (data as Blob).arrayBuffer())))
          .catch((e) => console.log(JSON.stringify({ event: "msg_error", error: String(e) })));
      }
    });
    const onGone = (): void => this.onClose(player);
    server.addEventListener("close", onGone);
    server.addEventListener("error", onGone);

    this.send(player, encodeWelcome({ version: PROTOCOL_VERSION, slot, token, phase: this.phase }));
    if (this.phase === 1) {
      this.sendStart(player);
    } else {
      this.ready &= ~(1 << slot);
    }
    this.sendLobby();
    this.persist();
    await this.ctx.storage.setAlarm(Date.now() + 6 * 60 * 60_000);
    console.log(JSON.stringify({ event: "joined", slot, phase: this.phase }));
    return new Response(null, { status: 101, webSocket: client });
  }

  private onMessage(p: Player, buf: Uint8Array): void {
    if (this.players[p.slot] !== p || buf.length === 0) return;
    const op = buf[0];
    if (op === C_INPUT) {
      if (this.phase !== 1) return;
      if (!decodeClientInput(buf, this.batch)) return;
      const n = this.batch.inputs.length;
      const ok = this.auth.addInputs(p.slot, this.batch.start, this.batch.inputs, n);
      if (!ok) {
        // Inputs skipped ahead (lost on an old socket): resync this client once;
        // its later in-flight batches will gap too and are ignored until the
        // client re-sends from our head (or a few seconds pass).
        const now = Date.now();
        if (now - this.gapResyncAt[p.slot] > 3000) {
          this.gapResyncAt[p.slot] = now;
          this.sendStart(p);
        }
        return;
      }
      this.gapResyncAt[p.slot] = 0;
      const other = this.players[1 - p.slot];
      this.send(other, encodeServerInput(p.slot, this.batch.start, this.batch.inputs, n, this.batch.adv));
      if (this.auth.world.checkpoint !== this.savedCheckpoint || (this.auth.world.completed && this.auth.events !== 0)) {
        this.persist();
      }
    } else if (op === C_LOBBY) {
      const action = buf[1];
      if (this.phase !== 0) return;
      if (action === LOBBY_READY) this.ready |= 1 << p.slot;
      else if (action === LOBBY_UNREADY) this.ready &= ~(1 << p.slot);
      else if (action === LOBBY_SWAP) this.swapSlots();
      if ((this.ready & 3) === 3 && this.connectedMask() === 3) {
        this.phase = 1;
        const w = this.auth.world;
        this.auth.reset(w);
        for (const pl of this.players) if (pl) this.sendStart(pl);
        console.log(JSON.stringify({ event: "start", checkpoint: w.checkpoint }));
      }
      this.sendLobby();
    } else if (op === C_EMOTE) {
      if (decodeEmote(buf, this.emote)) {
        this.emote.slot = p.slot;
        this.broadcast(encodeEmote(S_EMOTE, this.emote));
      }
    } else if (op === C_PAUSE) {
      if (buf[1]) this.paused |= 1 << p.slot;
      else this.paused &= ~(1 << p.slot);
      this.broadcast(encodePeer(this.connectedMask(), this.paused));
    } else if (op === C_RESYNC) {
      if (this.phase === 1) this.sendStart(p);
    } else if (op === C_PING) {
      this.send(p, encodePing(S_PONG, decodePingTime(buf)));
    }
  }

  private swapSlots(): void {
    const a = this.players[0];
    const b = this.players[1];
    this.players = [b, a];
    this.tokens = [this.tokens[1], this.tokens[0]];
    this.ready = 0;
    for (let s = 0; s < 2; s++) {
      const p = this.players[s];
      if (!p) continue;
      p.slot = s as 0 | 1;
      this.send(p, encodeWelcome({ version: PROTOCOL_VERSION, slot: p.slot, token: p.token, phase: this.phase }));
    }
    this.persist();
  }

  private onClose(p: Player): void {
    if (this.players[p.slot] !== p) return;
    this.players[p.slot] = null;
    this.ready &= ~(1 << p.slot);
    this.paused &= ~(1 << p.slot);
    console.log(JSON.stringify({ event: "left", slot: p.slot }));
    if (!this.players[0] && !this.players[1]) {
      // Both gone: rewind to the last lantern and go back to the lobby
      const w = this.auth.world;
      if (!w.completed) resetToCheckpoint(w, this.level);
      this.auth.reset(w);
      this.phase = 0;
      this.persist();
    }
    this.sendLobby();
  }

  public override async alarm(): Promise<void> {
    if (!this.players[0] && !this.players[1]) {
      // Keep saved progress for a week; then clean up
      const rows = this.ctx.storage.sql
        .exec<{ updated_at: number }>("SELECT updated_at FROM room_v2 WHERE id = 1")
        .toArray();
      if (rows.length && Date.now() - rows[0].updated_at > 7 * 24 * 60 * 60_000) {
        this.ctx.storage.sql.exec("DELETE FROM room_v2");
        return;
      }
    }
    await this.ctx.storage.setAlarm(Date.now() + 6 * 60 * 60_000);
  }
}
