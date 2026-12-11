import type { WorldState } from "./types";
import { loadWorldInts, visitWorldInts } from "./world";

/** Growable byte writer with zig-zag varints (allocation only when growing). */
export class ByteWriter {
  buf: Uint8Array;
  len = 0;
  constructor(cap = 512) {
    this.buf = new Uint8Array(cap);
  }
  reset(): void {
    this.len = 0;
  }
  private ensure(n: number): void {
    if (this.len + n <= this.buf.length) return;
    let cap = this.buf.length * 2;
    while (cap < this.len + n) cap *= 2;
    const nb = new Uint8Array(cap);
    nb.set(this.buf.subarray(0, this.len));
    this.buf = nb;
  }
  u8(v: number): void {
    this.ensure(1);
    this.buf[this.len++] = v & 0xff;
  }
  u16(v: number): void {
    this.ensure(2);
    this.buf[this.len++] = v & 0xff;
    this.buf[this.len++] = (v >>> 8) & 0xff;
  }
  u32(v: number): void {
    this.ensure(4);
    this.buf[this.len++] = v & 0xff;
    this.buf[this.len++] = (v >>> 8) & 0xff;
    this.buf[this.len++] = (v >>> 16) & 0xff;
    this.buf[this.len++] = (v >>> 24) & 0xff;
  }
  /** zig-zag varint for signed integers within +-2^31 (and unsigned up to 2^32) */
  varint(v: number): void {
    this.ensure(6);
    // zig-zag using arithmetic (safe beyond int32 for u32 values)
    let z = v >= 0 ? v * 2 : -v * 2 - 1;
    while (z >= 0x80) {
      this.buf[this.len++] = (z % 0x80) | 0x80;
      z = Math.floor(z / 0x80);
    }
    this.buf[this.len++] = z;
  }
  str(s: string): void {
    const n = Math.min(s.length, 255);
    this.u8(n);
    for (let i = 0; i < n; i++) this.u8(s.charCodeAt(i) & 0x7f);
  }
  bytes(): Uint8Array {
    return this.buf.subarray(0, this.len);
  }
  copy(): Uint8Array {
    return this.buf.slice(0, this.len);
  }
}

export class ByteReader {
  pos = 0;
  ok = true;
  constructor(public buf: Uint8Array) {}
  get remaining(): number {
    return this.buf.length - this.pos;
  }
  u8(): number {
    if (this.pos >= this.buf.length) {
      this.ok = false;
      return 0;
    }
    return this.buf[this.pos++];
  }
  u16(): number {
    return this.u8() | (this.u8() << 8);
  }
  u32(): number {
    return (this.u8() | (this.u8() << 8) | (this.u8() << 16) | (this.u8() << 24)) >>> 0;
  }
  varint(): number {
    let z = 0;
    let mul = 1;
    for (let i = 0; i < 6; i++) {
      const b = this.u8();
      z += (b & 0x7f) * mul;
      if ((b & 0x80) === 0) break;
      mul *= 0x80;
    }
    return z % 2 === 0 ? z / 2 : -(z + 1) / 2;
  }
  str(): string {
    const n = this.u8();
    let s = "";
    for (let i = 0; i < n; i++) s += String.fromCharCode(this.u8());
    return s;
  }
}

export function writeWorld(w: WorldState, out: ByteWriter): void {
  visitWorldInts(w, (v) => out.varint(v));
}

export function readWorld(w: WorldState, r: ByteReader): boolean {
  loadWorldInts(w, () => r.varint());
  return r.ok;
}
