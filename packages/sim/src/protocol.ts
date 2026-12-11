import { ByteReader, ByteWriter, readWorld, writeWorld } from "./serialize";
import type { WorldState } from "./types";

/**
 * Protocol v2 (binary WebSocket messages).
 *
 * The game uses ROLLBACK netcode: both phones run the same deterministic sim
 * and only exchange inputs. The Durable Object relays inputs, keeps the
 * authoritative confirmed simulation (for reconnects & desync checks), and runs
 * the lobby.
 */
export const PROTOCOL_VERSION = 2;

// Client -> Server
export const C_INPUT = 0x10;
export const C_LOBBY = 0x11; // ready / swap cats
export const C_EMOTE = 0x12;
export const C_PAUSE = 0x13;
export const C_RESYNC = 0x14;
export const C_PING = 0x15;

// Server -> Client
export const S_WELCOME = 0x20;
export const S_LOBBY = 0x21;
export const S_START = 0x22;
export const S_INPUT = 0x23;
export const S_CHECK = 0x24;
export const S_EMOTE = 0x25;
export const S_PEER = 0x26;
export const S_PONG = 0x27;
export const S_ERROR = 0x28;

export const LOBBY_READY = 1;
export const LOBBY_UNREADY = 2;
export const LOBBY_SWAP = 3;

export const ERR_FULL = 1;
export const ERR_VERSION = 2;

const w = new ByteWriter(1024);

// ----------------------------------------------------------------------------
// Inputs
// ----------------------------------------------------------------------------
export interface InputBatch {
  slot: number;
  start: number; // first frame number
  inputs: number[]; // 16-bit input words
  adv: number; // sender's smoothed frame advantage (x4, clamped to i8)
}

export function encodeClientInput(start: number, inputs: ArrayLike<number>, count: number, adv: number): Uint8Array {
  w.reset();
  w.u8(C_INPUT);
  w.u32(start);
  w.u8(count);
  for (let i = 0; i < count; i++) w.u16(inputs[i]);
  w.u8(adv & 0xff);
  return w.copy();
}

export function decodeClientInput(buf: Uint8Array, out: InputBatch): boolean {
  const r = new ByteReader(buf);
  if (r.u8() !== C_INPUT) return false;
  out.start = r.u32();
  const n = r.u8();
  out.inputs.length = 0;
  for (let i = 0; i < n; i++) out.inputs.push(r.u16());
  const a = r.u8();
  out.adv = a > 127 ? a - 256 : a;
  return r.ok;
}

export function encodeServerInput(slot: number, start: number, inputs: ArrayLike<number>, count: number, adv: number): Uint8Array {
  w.reset();
  w.u8(S_INPUT);
  w.u8(slot);
  w.u32(start);
  w.u8(count);
  for (let i = 0; i < count; i++) w.u16(inputs[i]);
  w.u8(adv & 0xff);
  return w.copy();
}

export function decodeServerInput(buf: Uint8Array, out: InputBatch): boolean {
  const r = new ByteReader(buf);
  if (r.u8() !== S_INPUT) return false;
  out.slot = r.u8();
  out.start = r.u32();
  const n = r.u8();
  out.inputs.length = 0;
  for (let i = 0; i < n; i++) out.inputs.push(r.u16());
  const a = r.u8();
  out.adv = a > 127 ? a - 256 : a;
  return r.ok;
}

// ----------------------------------------------------------------------------
// Lobby / presence
// ----------------------------------------------------------------------------
export interface WelcomeMsg {
  version: number;
  slot: number;
  token: number;
  phase: number; // 0 lobby, 1 playing
}

export function encodeWelcome(m: WelcomeMsg): Uint8Array {
  w.reset();
  w.u8(S_WELCOME);
  w.u8(m.version);
  w.u8(m.slot);
  w.u32(m.token);
  w.u8(m.phase);
  return w.copy();
}

export function decodeWelcome(buf: Uint8Array, out: WelcomeMsg): boolean {
  const r = new ByteReader(buf);
  if (r.u8() !== S_WELCOME) return false;
  out.version = r.u8();
  out.slot = r.u8();
  out.token = r.u32();
  out.phase = r.u8();
  return r.ok;
}

export interface LobbyMsg {
  connected: number; // bitmask by slot
  ready: number; // bitmask by slot
  yourSlot: number;
  checkpoint: number; // saved progress (lantern index)
}

export function encodeLobby(m: LobbyMsg): Uint8Array {
  w.reset();
  w.u8(S_LOBBY);
  w.u8(m.connected);
  w.u8(m.ready);
  w.u8(m.yourSlot);
  w.u8(m.checkpoint);
  return w.copy();
}

export function decodeLobby(buf: Uint8Array, out: LobbyMsg): boolean {
  const r = new ByteReader(buf);
  if (r.u8() !== S_LOBBY) return false;
  out.connected = r.u8();
  out.ready = r.u8();
  out.yourSlot = r.u8();
  out.checkpoint = r.u8();
  return r.ok;
}

export function encodeClientLobby(action: number): Uint8Array {
  return new Uint8Array([C_LOBBY, action & 0xff]);
}

export function encodePeer(connected: number, paused: number): Uint8Array {
  return new Uint8Array([S_PEER, connected & 0xff, paused & 0xff]);
}

export function encodeClientPause(paused: boolean): Uint8Array {
  return new Uint8Array([C_PAUSE, paused ? 1 : 0]);
}

export function encodeResyncRequest(): Uint8Array {
  return new Uint8Array([C_RESYNC]);
}

export function encodeError(code: number): Uint8Array {
  return new Uint8Array([S_ERROR, code & 0xff]);
}

// ----------------------------------------------------------------------------
// Start / resync: full world state at a frame + pending inputs for both slots
// ----------------------------------------------------------------------------
export interface StartMsg {
  slot: number;
  frame: number;
  inputs0: number[];
  inputs1: number[];
}

export function encodeStart(slot: number, world: WorldState, inputs0: ArrayLike<number>, n0: number, inputs1: ArrayLike<number>, n1: number): Uint8Array {
  w.reset();
  w.u8(S_START);
  w.u8(slot);
  w.u32(world.tick);
  w.u16(n0);
  for (let i = 0; i < n0; i++) w.u16(inputs0[i]);
  w.u16(n1);
  for (let i = 0; i < n1; i++) w.u16(inputs1[i]);
  writeWorld(world, w);
  return w.copy();
}

export function decodeStart(buf: Uint8Array, world: WorldState, out: StartMsg): boolean {
  const r = new ByteReader(buf);
  if (r.u8() !== S_START) return false;
  out.slot = r.u8();
  out.frame = r.u32();
  const n0 = r.u16();
  out.inputs0.length = 0;
  for (let i = 0; i < n0; i++) out.inputs0.push(r.u16());
  const n1 = r.u16();
  out.inputs1.length = 0;
  for (let i = 0; i < n1; i++) out.inputs1.push(r.u16());
  readWorld(world, r);
  return r.ok && world.tick === out.frame;
}

// ----------------------------------------------------------------------------
// Checksums, emotes, ping
// ----------------------------------------------------------------------------
export function encodeCheck(frame: number, sum: number): Uint8Array {
  w.reset();
  w.u8(S_CHECK);
  w.u32(frame);
  w.u32(sum);
  return w.copy();
}

export function decodeCheck(buf: Uint8Array): { frame: number; sum: number } | null {
  const r = new ByteReader(buf);
  if (r.u8() !== S_CHECK) return null;
  const frame = r.u32();
  const sum = r.u32();
  return r.ok ? { frame, sum } : null;
}

export interface EmoteMsg {
  slot: number;
  emote: number;
  x: number; // world pixels
  y: number;
}

export function encodeEmote(op: number, m: EmoteMsg): Uint8Array {
  w.reset();
  w.u8(op);
  w.u8(m.slot);
  w.u8(m.emote);
  w.u16(m.x);
  w.u16(m.y);
  return w.copy();
}

export function decodeEmote(buf: Uint8Array, out: EmoteMsg): boolean {
  const r = new ByteReader(buf);
  r.u8();
  out.slot = r.u8();
  out.emote = r.u8();
  out.x = r.u16();
  out.y = r.u16();
  return r.ok;
}

export function encodePing(op: number, t: number): Uint8Array {
  w.reset();
  w.u8(op);
  w.u32(t >>> 0);
  return w.copy();
}

export function decodePingTime(buf: Uint8Array): number {
  const r = new ByteReader(buf);
  r.u8();
  return r.u32();
}

export function opOf(buf: Uint8Array): number {
  return buf.length > 0 ? buf[0] : 0;
}
