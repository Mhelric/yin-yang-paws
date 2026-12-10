import {
  HOLDER_NONE,
  OP_PING_EMOTE,
  OP_ROOM_STATE,
  OP_S2C_SNAPSHOT,
  SUB,
  createWorldState,
  decodePing,
  decodeRoomMeta,
  decodeSnapshot,
  encodeInput,
  encodePing,
  encodeRestart,
  type DecodedPing,
  type DecodedRoomMeta,
  type LevelDef,
  type WorldState,
} from "@paws/sim";

const DEFAULT_PROD_WS_ORIGIN = "wss://yin-yang-paws.lovey-chat-archives.workers.dev";

function resolveWsOrigin(): string {
  const envOrigin = (import.meta as unknown as { env?: Record<string, string | undefined> })
    .env?.VITE_WS_ORIGIN;
  if (envOrigin) {
    return envOrigin.replace(/\/$/, "");
  }
  const host = window.location.hostname;
  const isSameOriginWorkerOrLocal =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".workers.dev");
  if (isSameOriginWorkerOrLocal) {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}`;
  }
  return DEFAULT_PROD_WS_ORIGIN;
}

export interface WorldPingMarker {
  active: boolean;
  slot: number;
  emoteId: number;
  worldPxX: number;
  worldPxY: number;
  timer: number;
}

export class OnlineRoomClient {
  private ws: WebSocket | null = null;
  private readonly txBuf = new ArrayBuffer(64);
  private readonly authWorld: WorldState;
  private readonly decodedPing: DecodedPing = {
    slot: 0,
    emoteId: 0,
    worldPxX: 0,
    worldPxY: 0,
  };
  private readonly decodedMeta: DecodedRoomMeta = {
    assignedSlot: 0,
    connectedMask: 0,
    readyMask: 0,
    reconnectToken: 0,
    pingEchoTick: 0,
  };

  public roomCode = "";
  public mySlot: 0 | 1 = 0;
  public connectedMask = 0; // bit 0 = Black Cat, bit 1 = White Cat
  public isConnected = false;
  public isConnecting = false;
  public errorMsg = "";
  private reconnectToken = 0;
  private reconnectTimer: number | null = null;
  private manualClose = false;
  private inputSeq = 0;

  public onAuthoritativeEvents: ((events: number, state: WorldState) => void) | null = null;
  public onPingReceived: ((ping: WorldPingMarker) => void) | null = null;

  constructor(level: LevelDef) {
    this.authWorld = createWorldState(level);
  }

  public connect(roomCode: string): void {
    this.disconnect();
    this.manualClose = false;
    this.roomCode = roomCode.toUpperCase().trim();
    this.errorMsg = "";
    this.isConnecting = true;

    const savedToken = sessionStorage.getItem(`paws_tok_${this.roomCode}`);
    this.reconnectToken = savedToken ? Number(savedToken) || 0 : 0;

    this.openSocket();
  }

  private openSocket(): void {
    if (this.manualClose || !this.roomCode) return;
    const url = `${resolveWsOrigin()}/ws/${encodeURIComponent(
      this.roomCode,
    )}?token=${this.reconnectToken}`;

    const ws = new WebSocket(url);
    ws.binaryType = "arraybuffer";
    this.ws = ws;

    ws.onopen = () => {
      this.isConnected = true;
      this.isConnecting = false;
      this.errorMsg = "";
    };

    ws.onmessage = (ev) => {
      if (!(ev.data instanceof ArrayBuffer)) return;
      const buf = ev.data;
      if (buf.byteLength < 1) return;
      const op = new DataView(buf).getUint8(0);

      if (op === OP_S2C_SNAPSHOT) {
        if (decodeSnapshot(buf, this.authWorld)) {
          this.hasFreshSnapshot = true;
        }
      } else if (op === OP_ROOM_STATE) {
        if (decodeRoomMeta(buf, this.decodedMeta)) {
          if (this.decodedMeta.assignedSlot === 255) {
            this.errorMsg = "ROOM IS FULL (2/2 CATS)!";
            this.disconnect();
            return;
          }
          this.mySlot = (this.decodedMeta.assignedSlot & 1) as 0 | 1;
          this.connectedMask = this.decodedMeta.connectedMask;
          if (this.decodedMeta.reconnectToken !== 0) {
            this.reconnectToken = this.decodedMeta.reconnectToken;
            sessionStorage.setItem(
              `paws_tok_${this.roomCode}`,
              String(this.reconnectToken),
            );
          }
        }
      } else if (op === OP_PING_EMOTE) {
        if (decodePing(buf, this.decodedPing) && this.onPingReceived) {
          this.onPingReceived({
            active: true,
            slot: this.decodedPing.slot,
            emoteId: this.decodedPing.emoteId,
            worldPxX: this.decodedPing.worldPxX,
            worldPxY: this.decodedPing.worldPxY,
            timer: 110,
          });
        }
      }
    };

    ws.onerror = () => {
      if (!this.isConnected) {
        this.errorMsg = "CONNECTING TO ROOM...";
      }
    };

    ws.onclose = () => {
      this.isConnected = false;
      this.ws = null;
      if (!this.manualClose && this.roomCode) {
        this.isConnecting = true;
        if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 1400);
      }
    };
  }

  private hasFreshSnapshot = false;

  public sendInput(buttons: number, emote = 0): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.inputSeq = (this.inputSeq + 1) & 0xffff;
    const pkt = encodeInput(this.txBuf, this.inputSeq, buttons, emote);
    this.ws.send(pkt);
  }

  public sendPing(emoteId: number, worldPxX: number, worldPxY: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const pkt = encodePing(this.txBuf, this.mySlot, emoteId, worldPxX, worldPxY);
    this.ws.send(pkt);
  }

  public sendRestart(fullReset: boolean): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const pkt = encodeRestart(this.txBuf, fullReset);
    this.ws.send(pkt);
  }

  /**
   * Reconciles local predicted WorldState smoothly against latest 20Hz authoritative snapshot.
   */
  public applyReconciliation(clientWorld: WorldState): void {
    if (!this.hasFreshSnapshot) return;
    this.hasFreshSnapshot = false;

    const auth = this.authWorld;
    clientWorld.tick = auth.tick;
    clientWorld.activeCheckpoint = auth.activeCheckpoint;
    clientWorld.midAirCatches = auth.midAirCatches;
    clientWorld.hugsShared = auth.hugsShared;
    clientWorld.cracksMended = auth.cracksMended;
    clientWorld.resetsCount = auth.resetsCount;
    clientWorld.hugMendProgress = auth.hugMendProgress;
    clientWorld.completed = auth.completed;
    if (auth.completed && clientWorld.completionTick === 0) {
      clientWorld.completionTick = auth.tick;
    }

    // World props (gates, rafts, plates) follow authority directly
    for (let i = 0; i < clientWorld.gates.length; i++) {
      clientWorld.gates[i].y = auth.gates[i].y;
      clientWorld.gates[i].latched = auth.gates[i].latched;
    }
    for (let i = 0; i < clientWorld.rafts.length; i++) {
      clientWorld.rafts[i].x = auth.rafts[i].x;
    }
    clientWorld.platePressed.set(auth.platePressed);

    // Local Cat: smooth error correction unless large teleport/respawn (>26 px)
    const me = clientWorld.cats[this.mySlot];
    const authMe = auth.cats[this.mySlot];
    const errX = authMe.x - me.x;
    const errY = authMe.y - me.y;
    if (Math.abs(errX) > 26 * SUB || Math.abs(errY) > 26 * SUB || authMe.carriedBy !== HOLDER_NONE) {
      me.x = authMe.x;
      me.y = authMe.y;
      me.vx = authMe.vx;
      me.vy = authMe.vy;
    } else {
      me.x += (errX * 3) >> 3;
      me.y += (errY * 3) >> 3;
    }
    me.carriedBy = authMe.carriedBy;
    me.carryingCat = authMe.carryingCat;
    me.hugging = authMe.hugging;
    me.onCat = authMe.onCat;

    // Partner Cat: crisp velocity-assisted blend
    const partnerIdx = 1 - this.mySlot;
    const pCat = clientWorld.cats[partnerIdx];
    const authP = auth.cats[partnerIdx];
    if (Math.abs(authP.x - pCat.x) > 36 * SUB || Math.abs(authP.y - pCat.y) > 36 * SUB) {
      pCat.x = authP.x;
      pCat.y = authP.y;
    } else {
      pCat.x += (authP.x - pCat.x) >> 1;
      pCat.y += (authP.y - pCat.y) >> 1;
    }
    pCat.vx = authP.vx;
    pCat.vy = authP.vy;
    pCat.facing = authP.facing;
    pCat.grounded = authP.grounded;
    pCat.inWater = authP.inWater;
    pCat.onCat = authP.onCat;
    pCat.carriedBy = authP.carriedBy;
    pCat.carryingCat = authP.carryingCat;
    pCat.hugging = authP.hugging;
    pCat.anim = authP.anim;
    pCat.actionHoldTicks = authP.actionHoldTicks;

    // Egg sync
    const ce = clientWorld.egg;
    const ae = auth.egg;
    ce.state = ae.state;
    ce.holder = ae.holder;
    ce.grounded = ae.grounded;
    ce.airborneFromThrow = ae.airborneFromThrow;
    ce.shatterTimer = ae.shatterTimer;
    if (ae.holder === HOLDER_NONE) {
      if (Math.abs(ae.x - ce.x) > 24 * SUB || Math.abs(ae.y - ce.y) > 24 * SUB) {
        ce.x = ae.x;
        ce.y = ae.y;
      } else {
        ce.x += (ae.x - ce.x) >> 1;
        ce.y += (ae.y - ce.y) >> 1;
      }
      ce.vx = ae.vx;
      ce.vy = ae.vy;
    }

    if (auth.events !== 0 && this.onAuthoritativeEvents) {
      this.onAuthoritativeEvents(auth.events, clientWorld);
    }
  }

  public disconnect(): void {
    this.manualClose = true;
    this.isConnected = false;
    this.isConnecting = false;
    this.connectedMask = 0;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
