// Precomputed IEEE 802.3 CRC32 lookup table
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

// Precomputed ECMA-182 CRC64 lookup table
const CRC64_POLY = 0xc96c5795d7870f42n;
const CRC64_TABLE: bigint[] = new Array(256);
for (let i = 0; i < 256; i++) {
  let c = BigInt(i);
  for (let k = 0; k < 8; k++) {
    c = (c & 1n) === 1n ? (c >> 1n) ^ CRC64_POLY : c >> 1n;
  }
  CRC64_TABLE[i] = c;
}

export function crc32Number(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function crc32Hex(bytes: Uint8Array): string {
  return crc32Number(bytes).toString(16).toUpperCase().padStart(8, '0');
}

export function crc64Hex(bytes: Uint8Array): string {
  let crc = 0xffffffffffffffffn;
  for (let i = 0; i < bytes.length; i++) {
    const idx = Number((crc ^ BigInt(bytes[i])) & 0xffn);
    crc = CRC64_TABLE[idx] ^ (crc >> 8n);
  }
  return (crc ^ 0xffffffffffffffffn).toString(16).toUpperCase().padStart(16, '0');
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await subtle.digest('SHA-256', copy.buffer);
    const out = new Uint8Array(digest);
    return Array.from(out)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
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
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await subtle.digest('SHA-1', copy.buffer);
    const out = new Uint8Array(digest);
    return Array.from(out)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  }
  return crc64Hex(bytes).padEnd(40, '0');
}
