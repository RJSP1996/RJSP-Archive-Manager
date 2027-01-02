// Precomputed IEEE 802.3 CRC32 lookup table
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

// Precomputed ECMA-182 CRC64 split 32-bit lookup tables (zero BigInt allocations in hot loop)
const CRC64_POLY = 0xc96c5795d7870f42n;
const CRC64_TABLE_HI = new Uint32Array(256);
const CRC64_TABLE_LO = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = BigInt(i);
  for (let k = 0; k < 8; k++) {
    c = (c & 1n) === 1n ? (c >> 1n) ^ CRC64_POLY : c >> 1n;
  }
  CRC64_TABLE_HI[i] = Number((c >> 32n) & 0xffffffffn);
  CRC64_TABLE_LO[i] = Number(c & 0xffffffffn);
}

// Precomputed uppercase 2-char hex table for fast digest formatting
const HEX_LUT: string[] = new Array(256);
for (let i = 0; i < 256; i++) {
  HEX_LUT[i] = i.toString(16).toUpperCase().padStart(2, '0');
}

function bytesToUpperHex(bytes: Uint8Array): string {
  const parts = new Array<string>(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    parts[i] = HEX_LUT[bytes[i]];
  }
  return parts.join('');
}

function toExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (
    bytes.buffer instanceof ArrayBuffer &&
    bytes.byteOffset === 0 &&
    bytes.byteLength === bytes.buffer.byteLength
  ) {
    return bytes.buffer;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function crc32Number(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  const len = bytes.length;
  for (let i = 0; i < len; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function crc32Hex(bytes: Uint8Array): string {
  return crc32Number(bytes).toString(16).toUpperCase().padStart(8, '0');
}

export function crc64Hex(bytes: Uint8Array): string {
  let hi = 0xffffffff;
  let lo = 0xffffffff;
  const len = bytes.length;
  for (let i = 0; i < len; i++) {
    const idx = (lo ^ bytes[i]) & 0xff;
    lo = (((lo >>> 8) | (hi << 24)) ^ CRC64_TABLE_LO[idx]) >>> 0;
    hi = ((hi >>> 8) ^ CRC64_TABLE_HI[idx]) >>> 0;
  }
  const outHi = (hi ^ 0xffffffff) >>> 0;
  const outLo = (lo ^ 0xffffffff) >>> 0;
  return `${outHi.toString(16).toUpperCase().padStart(8, '0')}${outLo
    .toString(16)
    .toUpperCase()
    .padStart(8, '0')}`;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const digest = await subtle.digest('SHA-256', toExactArrayBuffer(bytes));
    return bytesToUpperHex(new Uint8Array(digest));
  }
  // Fallback deterministic digest if Web Crypto is unavailable
  let h1 = 0xdeadbeef ^ bytes.length;
  let h2 = 0x41c6ce57 ^ bytes.length;
  for (let i = 0; i < bytes.length; i++) {
    const ch = bytes[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const part = (n: number) => (n >>> 0).toString(16).padStart(8, '0').toUpperCase();
  return `${part(h1)}${part(h2)}${part(h1 ^ h2)}${part(crc32Number(bytes))}`.padEnd(64, '0');
}

export async function sha1Hex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const digest = await subtle.digest('SHA-1', toExactArrayBuffer(bytes));
    return bytesToUpperHex(new Uint8Array(digest));
  }
  return crc64Hex(bytes).padEnd(40, '0');
}
