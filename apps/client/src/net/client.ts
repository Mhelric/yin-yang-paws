import {
  C_EMOTE,
  C_PING,
  ERR_FULL,
  ERR_VERSION,
  LOBBY_READY,
  LOBBY_SWAP,
  LOBBY_UNREADY,
  PROTOCOL_VERSION,
  S_CHECK,
  S_EMOTE,
  S_ERROR,
  S_INPUT,
  S_LOBBY,
  S_PEER,
  S_PONG,
  S_START,
  S_WELCOME,
  createWorldState,
  decodeCheck,
  decodeEmote,
  decodeLobby,
  decodePingTime,
  decodeServerInput,
  decodeStart,
  decodeWelcome,
  encodeClientInput,
  encodeClientLobby,
  encodeClientPause,
  encodeEmote,
  encodePing,
  encodeResyncRequest,
  type EmoteMsg,
  type InputBatch,
  type LevelDef,
  type LobbyMsg,
  type StartMsg,
  type WelcomeMsg,
  type WorldState,
} from "@paws/sim";

const DEFAULT_PROD_WS_ORIGIN = "wss://yin-yang-paws.lovey-chat-archives.workers.dev";

export const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(): string {
  const arr = new Uint8Array(4);
  crypto.getRandomValues(arr);
  let code = "";
  for (let i = 0; i < 4; i++) code += ROOM_ALPHABET[arr[i] % ROOM_ALPHABET.length];
  return code;
}

export function isRoomCode(s: string): boolean {
  return /^[A-Z2-9]{4}$/.test(s);
}

function resolveWsOrigin(): string {
  const envOrigin = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_WS_ORIGIN;
  if (envOrigin) return envOrigin.replace(/\/$/, "");
  const host = window.location.hostname;
  const local = host === "localhost" || host === "127.0.0.1" || host.endsWith(".workers.dev") || /^192\.168\.|^10\./.test(host);
  if (local) {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}`;
  }
  return DEFAULT_PROD_WS_ORIGIN;
}

export type NetStatus = "idle" | "connecting" | "open" | "reconnecting" | "full" | "version" | "closed";

export interface NetEvents {
  onWelcome?: (m: WelcomeMsg) => void;
  onLobby?: (m: LobbyMsg) => void;
  onStart?: (world: WorldState, m: StartMsg) => void;
  onInput?: (b: InputBatch) => void;
  onCheck?: (frame: number, sum: number) => void;
  onEmote?: (m: EmoteMsg) => void;
  onPeer?: (connected: number, paused: number) => void;
  onStatus?: (s: NetStatus) => void;
}

/**
 * WebSocket room connection with automatic reconnect (keeps the slot by
 * token, so a phone that sleeps for a moment rejoins seamlessly).
 */
export class NetClient {
  status: NetStatus = "idle";
  rtt = 0;
  slot = -1;
  private ws: WebSocket | null = null;
  private wantOpen = false;
  private retry = 0;
  private retryTimer = 0;
  private pingTimer = 0;
  private readonly startWorld: WorldState;
  private readonly startMsg: StartMsg = { slot: 0, frame: 0, inputs0: [], inputs1: [] };
  private readonly batch: InputBatch = { slot: 0, start: 0, inputs: [], adv: 0 };
  private readonly welcome: WelcomeMsg = { version: 0, slot: 0, token: 0, phase: 0 };
  private readonly lobby: LobbyMsg = { connected: 0, ready: 0, yourSlot: 0, checkpoint: 0 };
  private readonly emoteMsg: EmoteMsg = { slot: 0, emote: 0, x: 0, y: 0 };
  lastMessageAt = 0;
  /** number of S_START messages received on the current socket */
  startsOnSocket = 0;

  constructor(level: LevelDef, readonly room: string, private readonly ev: NetEvents) {
    this.startWorld = createWorldState(level);
  }

  private tokenKey(): string {
    // the dev split harness runs two peers in one browser: keep their tokens apart
    const peer = new URLSearchParams(location.search).get("peer") ?? "";
    return `paws.token.${this.room}${peer}`;
  }

  connect(): void {
    this.wantOpen = true;
    this.open();
  }

  private setStatus(s: NetStatus): void {
    this.status = s;
    this.ev.onStatus?.(s);
  }

  private open(): void {
    if (!this.wantOpen) return;
    const token = Number(localStorage.getItem(this.tokenKey()) ?? "0") >>> 0;
    const url = `${resolveWsOrigin()}/ws/${this.room}?v=${PROTOCOL_VERSION}&token=${token}`;
    this.setStatus(this.retry > 0 ? "reconnecting" : "connecting");
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.scheduleRetry();
      return;
    }
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.startsOnSocket = 0;
      this.setStatus("open");
      this.lastMessageAt = performance.now();
      window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => this.ping(), 2000);
      this.ping();
    };
    ws.onmessage = (e) => {
      if (typeof e.data === "string") return;
      this.lastMessageAt = performance.now();
      this.handle(new Uint8Array(e.data as ArrayBuffer));
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      window.clearInterval(this.pingTimer);
      if (this.status === "full" || this.status === "version") return;
      if (this.wantOpen) this.scheduleRetry();
      else this.setStatus("closed");
    };
    ws.onerror = () => {
      // onclose follows
    };
  }

  private scheduleRetry(): void {
    this.setStatus("reconnecting");
    this.retry++;
    const delay = Math.min(4000, 300 * this.retry);
    window.clearTimeout(this.retryTimer);
    this.retryTimer = window.setTimeout(() => this.open(), delay);
  }

  /** Force a reconnect (e.g. after the page was hidden for a while). */
  kick(): void {
    if (!this.wantOpen) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && performance.now() - this.lastMessageAt < 6000) return;
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
    this.ws = null;
    this.retry = 0;
    this.open();
  }

  close(): void {
    this.wantOpen = false;
    window.clearTimeout(this.retryTimer);
    window.clearInterval(this.pingTimer);
    try {
      this.ws?.close(1000, "bye");
    } catch {
      // ignore
    }
    this.ws = null;
    this.setStatus("closed");
  }

  private send(data: Uint8Array): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(data);
  }

  sendInputs(start: number, inputs: ArrayLike<number>, count: number, adv: number): void {
    this.send(encodeClientInput(start, inputs, count, adv));
  }
  ready(on: boolean): void {
    this.send(encodeClientLobby(on ? LOBBY_READY : LOBBY_UNREADY));
  }
  swap(): void {
    this.send(encodeClientLobby(LOBBY_SWAP));
  }
  pause(on: boolean): void {
    this.send(encodeClientPause(on));
  }
  resync(): void {
    this.send(encodeResyncRequest());
  }
  emote(emote: number, x: number, y: number): void {
    this.send(encodeEmote(C_EMOTE, { slot: this.slot, emote, x: Math.max(0, x | 0), y: Math.max(0, y | 0) }));
  }
  private ping(): void {
    this.send(encodePing(C_PING, (performance.now() | 0) >>> 0));
    // dead-connection watchdog (mobile networks drop silently)
    if (performance.now() - this.lastMessageAt > 8000) this.kick();
  }

  private handle(buf: Uint8Array): void {
    const op = buf[0];
    switch (op) {
      case S_WELCOME:
        if (decodeWelcome(buf, this.welcome)) {
          this.slot = this.welcome.slot;
          localStorage.setItem(this.tokenKey(), String(this.welcome.token >>> 0));
          this.ev.onWelcome?.(this.welcome);
        }
        break;
      case S_LOBBY:
        if (decodeLobby(buf, this.lobby)) this.ev.onLobby?.(this.lobby);
        break;
      case S_START:
        if (decodeStart(buf, this.startWorld, this.startMsg)) {
          this.slot = this.startMsg.slot;
          this.startsOnSocket++;
          this.ev.onStart?.(this.startWorld, this.startMsg);
        }
        break;
      case S_INPUT:
        if (decodeServerInput(buf, this.batch)) this.ev.onInput?.(this.batch);
        break;
      case S_CHECK: {
        const c = decodeCheck(buf);
        if (c) this.ev.onCheck?.(c.frame, c.sum);
        break;
      }
      case S_EMOTE:
        if (decodeEmote(buf, this.emoteMsg)) this.ev.onEmote?.(this.emoteMsg);
        break;
      case S_PEER:
        this.ev.onPeer?.(buf[1] ?? 0, buf[2] ?? 0);
        break;
      case S_PONG: {
        const t = decodePingTime(buf);
        const now = (performance.now() | 0) >>> 0;
        const r = (now - t) >>> 0;
        if (r < 10000) this.rtt = this.rtt === 0 ? r : this.rtt * 0.7 + r * 0.3;
        break;
      }
      case S_ERROR:
        if (buf[1] === ERR_FULL) {
          this.wantOpen = false;
          this.setStatus("full");
        } else if (buf[1] === ERR_VERSION) {
          this.wantOpen = false;
          this.setStatus("version");
        }
        break;
    }
  }
}
