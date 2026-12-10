import {
  HOLDER_NONE,
  OP_C2S_INPUT,
  OP_PING_EMOTE,
  OP_RESTART_LEVEL,
  OP_ROOM_STATE,
  OP_S2C_SNAPSHOT,
} from "./constants";
import type { WorldState } from "./types";

/**
 * Zero-GC Binary Protocol over WebSocket ArrayBuffers:
 *  - C2S_INPUT      (6 bytes):  [u8 op, u16 tickSeq, u8 buttons, u8 emote, u8 reserved]
 *  - S2C_SNAPSHOT   (48 bytes): [u8 op, u32 tick,
 *                                2 x Cat(i16 x, i16 y, i8 vx, i8 vy, u8 flags, u8 carryFlags),
 *                                Egg(i16 x, i16 y, i8 vx, i8 vy, u8 state, u8 holder),
 *                                i16 raft0X, i16 gate0Y, i16 gate1Y, u8 plateMask, u8 cp,
 *                                u16 catches, u16 hugs, u8 mended, u8 completed, u16 events]
 *  - PING_EMOTE     (7 bytes):  [u8 op, u8 slot, u8 emoteId, i16 worldPxX, i16 worldPxY]
 *  - ROOM_STATE     (10 bytes): [u8 op, u8 assignedSlot, u8 connectedMask, u8 readyMask, u32 reconnectToken, u16 pingEchoTick]
 *  - RESTART_LEVEL  (2 bytes):  [u8 op, u8 fullReset]
 */

export const PACKET_INPUT_SIZE = 6;
export const PACKET_SNAPSHOT_SIZE = 48;
export const PACKET_PING_SIZE = 7;
export const PACKET_ROOM_SIZE = 10;
export const PACKET_RESTART_SIZE = 2;

export interface DecodedInput {
  seq: number;
  buttons: number;
  emote: number;
}

export interface DecodedPing {
  slot: number;
  emoteId: number;
  worldPxX: number;
  worldPxY: number;
}

export interface DecodedRoomMeta {
  assignedSlot: number;
  connectedMask: number;
  readyMask: number;
  reconnectToken: number;
  pingEchoTick: number;
}

function clampI8(v: number): number {
  return v < -127 ? -127 : v > 127 ? 127 : v | 0;
}

function clampI16(v: number): number {
  return v < -32767 ? -32767 : v > 32767 ? 32767 : v | 0;
}

export function encodeInput(
  outBuf: ArrayBuffer,
  seq: number,
  buttons: number,
  emote = 0,
): Uint8Array {
  const dv = new DataView(outBuf, 0, PACKET_INPUT_SIZE);
  dv.setUint8(0, OP_C2S_INPUT);
  dv.setUint16(1, seq & 0xffff, true);
  dv.setUint8(3, buttons & 0xff);
  dv.setUint8(4, emote & 0xff);
  dv.setUint8(5, (buttons ^ (seq & 0xff)) & 0xff);
  return new Uint8Array(outBuf, 0, PACKET_INPUT_SIZE);
}

export function decodeInput(buf: ArrayBufferLike, out: DecodedInput): boolean {
  if (buf.byteLength < PACKET_INPUT_SIZE) return false;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== OP_C2S_INPUT) return false;
  out.seq = dv.getUint16(1, true);
  out.buttons = dv.getUint8(3);
  out.emote = dv.getUint8(4);
  return true;
}

export function encodeSnapshot(outBuf: ArrayBuffer, state: WorldState): Uint8Array {
  const dv = new DataView(outBuf, 0, PACKET_SNAPSHOT_SIZE);
  dv.setUint8(0, OP_S2C_SNAPSHOT);
  dv.setUint32(1, state.tick >>> 0, true);

  let offset = 5;
  for (let i = 0; i < 2; i++) {
    const c = state.cats[i];
    dv.setInt16(offset, clampI16(c.x), true);
    dv.setInt16(offset + 2, clampI16(c.y), true);
    dv.setInt8(offset + 4, clampI8(c.vx));
    dv.setInt8(offset + 5, clampI8(c.vy));
    const flags =
      (c.facing === 1 ? 1 : 0) |
      (c.grounded ? 2 : 0) |
      (c.inWater ? 4 : 0) |
      (c.onCat ? 8 : 0) |
      (c.hugging ? 16 : 0) |
      ((c.anim & 0x07) << 5);
    const carryFlags =
      ((c.carriedBy === HOLDER_NONE ? 3 : c.carriedBy) & 0x03) |
      (((c.carryingCat === HOLDER_NONE ? 3 : c.carryingCat) & 0x03) << 2) |
      ((c.actionHoldTicks > 15 ? 15 : c.actionHoldTicks) << 4);
    dv.setUint8(offset + 6, flags);
    dv.setUint8(offset + 7, carryFlags);
    offset += 8;
  }

  // Egg (offset = 21..29)
  const e = state.egg;
  dv.setInt16(21, clampI16(e.x), true);
  dv.setInt16(23, clampI16(e.y), true);
  dv.setInt8(25, clampI8(e.vx));
  dv.setInt8(26, clampI8(e.vy));
  dv.setUint8(27, (e.state & 0x07) | (e.grounded ? 8 : 0) | (e.airborneFromThrow ? 16 : 0));
  dv.setUint8(28, e.holder & 0xff);

  // Dynamic World Props (offset = 29..47)
  dv.setInt16(29, clampI16(state.rafts[0]?.x ?? 0), true);
  dv.setInt16(31, clampI16(state.gates[0]?.y ?? 0), true);
  dv.setInt16(33, clampI16(state.gates[1]?.y ?? 0), true);

  let plateMask = 0;
  for (let i = 0; i < state.platePressed.length; i++) {
    if (state.platePressed[i]) plateMask |= 1 << i;
  }
  const latchMask =
    ((state.gates[0]?.latched ? 1 : 0) << 4) |
    ((state.gates[1]?.latched ? 1 : 0) << 5);
  dv.setUint8(35, plateMask | latchMask);
  dv.setUint8(36, state.activeCheckpoint & 0xff);

  dv.setUint16(37, state.midAirCatches & 0xffff, true);
  dv.setUint16(39, state.hugsShared & 0xffff, true);
  dv.setUint8(41, state.cracksMended & 0xff);
  dv.setUint8(
    42,
    (state.completed ? 1 : 0) | ((Math.min(127, state.hugMendProgress) & 0x7f) << 1),
  );
  dv.setUint16(43, state.events & 0xffff, true);
  dv.setUint16(45, state.resetsCount & 0xffff, true);
  dv.setUint8(47, e.shatterTimer & 0xff);

  return new Uint8Array(outBuf, 0, PACKET_SNAPSHOT_SIZE);
}

export function decodeSnapshot(buf: ArrayBufferLike, target: WorldState): boolean {
  if (buf.byteLength < PACKET_SNAPSHOT_SIZE) return false;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== OP_S2C_SNAPSHOT) return false;

  target.tick = dv.getUint32(1, true);
  let offset = 5;
  for (let i = 0; i < 2; i++) {
    const c = target.cats[i];
    c.x = dv.getInt16(offset, true);
    c.y = dv.getInt16(offset + 2, true);
    c.vx = dv.getInt8(offset + 4);
    c.vy = dv.getInt8(offset + 5);
    const flags = dv.getUint8(offset + 6);
    const carryFlags = dv.getUint8(offset + 7);
    c.facing = (flags & 1) !== 0 ? 1 : -1;
    c.grounded = (flags & 2) !== 0;
    c.inWater = (flags & 4) !== 0;
    c.onCat = (flags & 8) !== 0;
    c.hugging = (flags & 16) !== 0;
    c.anim = (flags >> 5) & 0x07;

    const cb = carryFlags & 0x03;
    const cc = (carryFlags >> 2) & 0x03;
    c.carriedBy = cb === 3 ? HOLDER_NONE : cb;
    c.carryingCat = cc === 3 ? HOLDER_NONE : cc;
    c.actionHoldTicks = (carryFlags >> 4) & 0x0f;
    offset += 8;
  }

  const e = target.egg;
  e.x = dv.getInt16(21, true);
  e.y = dv.getInt16(23, true);
  e.vx = dv.getInt8(25);
  e.vy = dv.getInt8(26);
  const eFlags = dv.getUint8(27);
  e.state = eFlags & 0x07;
  e.grounded = (eFlags & 8) !== 0;
  e.airborneFromThrow = (eFlags & 16) !== 0;
  e.holder = dv.getUint8(28);

  if (target.rafts[0]) target.rafts[0].x = dv.getInt16(29, true);
  if (target.gates[0]) target.gates[0].y = dv.getInt16(31, true);
  if (target.gates[1]) target.gates[1].y = dv.getInt16(33, true);

  const mask = dv.getUint8(35);
  for (let i = 0; i < target.platePressed.length; i++) {
    target.platePressed[i] = (mask & (1 << i)) !== 0 ? 1 : 0;
  }
  if (target.gates[0]) target.gates[0].latched = (mask & (1 << 4)) !== 0;
  if (target.gates[1]) target.gates[1].latched = (mask & (1 << 5)) !== 0;

  target.activeCheckpoint = dv.getUint8(36);
  target.midAirCatches = dv.getUint16(37, true);
  target.hugsShared = dv.getUint16(39, true);
  target.cracksMended = dv.getUint8(41);

  const compMend = dv.getUint8(42);
  const wasCompleted = target.completed;
  target.completed = (compMend & 1) !== 0;
  if (target.completed && !wasCompleted) {
    target.completionTick = target.tick;
  }
  target.hugMendProgress = (compMend >> 1) & 0x7f;
  target.events = dv.getUint16(43, true);
  target.resetsCount = dv.getUint16(45, true);
  e.shatterTimer = dv.getUint8(47);

  return true;
}

export function encodePing(
  outBuf: ArrayBuffer,
  slot: number,
  emoteId: number,
  worldPxX: number,
  worldPxY: number,
): Uint8Array {
  const dv = new DataView(outBuf, 0, PACKET_PING_SIZE);
  dv.setUint8(0, OP_PING_EMOTE);
  dv.setUint8(1, slot & 0xff);
  dv.setUint8(2, emoteId & 0xff);
  dv.setInt16(3, clampI16(worldPxX), true);
  dv.setInt16(5, clampI16(worldPxY), true);
  return new Uint8Array(outBuf, 0, PACKET_PING_SIZE);
}

export function decodePing(buf: ArrayBufferLike, out: DecodedPing): boolean {
  if (buf.byteLength < PACKET_PING_SIZE) return false;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== OP_PING_EMOTE) return false;
  out.slot = dv.getUint8(1);
  out.emoteId = dv.getUint8(2);
  out.worldPxX = dv.getInt16(3, true);
  out.worldPxY = dv.getInt16(5, true);
  return true;
}

export function encodeRoomMeta(
  outBuf: ArrayBuffer,
  assignedSlot: number,
  connectedMask: number,
  readyMask: number,
  reconnectToken: number,
  pingEchoTick: number,
): Uint8Array {
  const dv = new DataView(outBuf, 0, PACKET_ROOM_SIZE);
  dv.setUint8(0, OP_ROOM_STATE);
  dv.setUint8(1, assignedSlot & 0xff);
  dv.setUint8(2, connectedMask & 0xff);
  dv.setUint8(3, readyMask & 0xff);
  dv.setUint32(4, reconnectToken >>> 0, true);
  dv.setUint16(8, pingEchoTick & 0xffff, true);
  return new Uint8Array(outBuf, 0, PACKET_ROOM_SIZE);
}

export function decodeRoomMeta(buf: ArrayBufferLike, out: DecodedRoomMeta): boolean {
  if (buf.byteLength < PACKET_ROOM_SIZE) return false;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== OP_ROOM_STATE) return false;
  out.assignedSlot = dv.getUint8(1);
  out.connectedMask = dv.getUint8(2);
  out.readyMask = dv.getUint8(3);
  out.reconnectToken = dv.getUint32(4, true);
  out.pingEchoTick = dv.getUint16(8, true);
  return true;
}

export function encodeRestart(outBuf: ArrayBuffer, fullReset: boolean): Uint8Array {
  const dv = new DataView(outBuf, 0, PACKET_RESTART_SIZE);
  dv.setUint8(0, OP_RESTART_LEVEL);
  dv.setUint8(1, fullReset ? 1 : 0);
  return new Uint8Array(outBuf, 0, PACKET_RESTART_SIZE);
}
