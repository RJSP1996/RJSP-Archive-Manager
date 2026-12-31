import { crc32Hex } from './checksums';
import type { ArchiveEntry } from '../types/archive';

const BLOCK_SIZE = 512;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: false });

function writeString(buf: Uint8Array, offset: number, len: number, str: string): void {
  const bytes = encoder.encode(str);
  const count = Math.min(bytes.length, len);
  buf.set(bytes.subarray(0, count), offset);
}

function writeOctal(buf: Uint8Array, offset: number, len: number, val: number): void {
  const str = Math.max(0, Math.floor(val)).toString(8).padStart(len - 1, '0') + '\0';
  writeString(buf, offset, len, str);
}

function readString(buf: Uint8Array, offset: number, len: number): string {
  let end = offset;
  const max = offset + len;
  while (end < max && buf[end] !== 0) end++;
  return decoder.decode(buf.subarray(offset, end)).trim();
}

function readOctal(buf: Uint8Array, offset: number, len: number): number {
  const s = readString(buf, offset, len).replace(/\0/g, '').trim();
  if (!s) return 0;
  const parsed = parseInt(s, 8);
  return Number.isFinite(parsed) ? parsed : 0;
}

function computeHeaderChecksum(header: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < BLOCK_SIZE; i++) {
    sum += i >= 148 && i < 156 ? 32 : header[i];
  }
  return sum;
}

function createTarHeader(path: string, size: number, mtimeSec: number, typeFlag: string): Uint8Array {
  const header = new Uint8Array(BLOCK_SIZE);
  let name = path;
  let prefix = '';

  if (encoder.encode(path).length > 100 && typeFlag !== 'L') {
    const idx = path.lastIndexOf('/');
    if (idx > 0) {
      prefix = path.slice(0, idx);
      name = path.slice(idx + 1);
    }
  }

  writeString(header, 0, 100, name);
  writeOctal(header, 100, 8, typeFlag === '5' ? 0o755 : 0o644);
  writeOctal(header, 108, 8, 0);
  writeOctal(header, 116, 8, 0);
  writeOctal(header, 124, 12, size);
  writeOctal(header, 136, 12, mtimeSec);
  header.fill(32, 148, 156); // placeholder spaces for checksum
  header[156] = typeFlag.charCodeAt(0);
  writeString(header, 257, 6, 'ustar');
  writeString(header, 263, 2, '00');
  if (prefix) {
    writeString(header, 345, 155, prefix);
  }
  const chksum = computeHeaderChecksum(header);
  const chkStr = chksum.toString(8).padStart(6, '0') + '\0 ';
  writeString(header, 148, 8, chkStr);
  return header;
}

export interface TarInputFile {
  path: string;
  data: Uint8Array;
  isDirectory?: boolean;
  modified?: number;
}

export function createTarArchive(files: TarInputFile[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  for (const file of files) {
    const normPath = file.path.replace(/^\/+/, '').replace(/\\/g, '/');
    const isDir = Boolean(file.isDirectory) || normPath.endsWith('/');
    const finalPath = isDir ? (normPath.endsWith('/') ? normPath : `${normPath}/`) : normPath;
    const mtimeSec = Math.floor((file.modified ?? Date.now()) / 1000);
    const data = isDir ? new Uint8Array(0) : file.data;

    // Emit GNU LongLink header if path exceeds 100 bytes
    const encodedPath = encoder.encode(finalPath);
    if (encodedPath.length > 100) {
      const longData = new Uint8Array(encodedPath.length + 1);
      longData.set(encodedPath);
      chunks.push(createTarHeader('././@LongLink', longData.length, mtimeSec, 'L'));
      chunks.push(longData);
      const pad = (BLOCK_SIZE - (longData.length % BLOCK_SIZE)) % BLOCK_SIZE;
      if (pad > 0) chunks.push(new Uint8Array(pad));
    }

    chunks.push(createTarHeader(finalPath.slice(0, 100), data.length, mtimeSec, isDir ? '5' : '0'));
    if (data.length > 0) {
      chunks.push(data);
      const pad = (BLOCK_SIZE - (data.length % BLOCK_SIZE)) % BLOCK_SIZE;
      if (pad > 0) chunks.push(new Uint8Array(pad));
    }
  }
  // End-of-archive: two 512-byte zero blocks
  chunks.push(new Uint8Array(BLOCK_SIZE * 2));

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export function readTarArchive(bytes: Uint8Array): ArchiveEntry[] {
  const entries: ArchiveEntry[] = [];
  let offset = 0;
  let pendingLongName: string | null = null;

  while (offset + BLOCK_SIZE <= bytes.length) {
    const header = bytes.subarray(offset, offset + BLOCK_SIZE);
    // Check if zero block
    let allZero = true;
    for (let i = 0; i < BLOCK_SIZE; i++) {
      if (header[i] !== 0) {
        allZero = false;
        break;
      }
    }
    if (allZero) break;

    const rawName = readString(header, 0, 100);
    const size = readOctal(header, 124, 12);
    const mtimeSec = readOctal(header, 136, 12);
    const typeFlag = String.fromCharCode(header[156] || 48);
    const prefix = readString(header, 345, 155);
    offset += BLOCK_SIZE;

    if (offset + size > bytes.length) {
      break;
    }

    const dataSlice = bytes.slice(offset, offset + size);
    const paddedSize = Math.ceil(size / BLOCK_SIZE) * BLOCK_SIZE;
    offset += paddedSize;

    if (typeFlag === 'L') {
      pendingLongName = decoder.decode(dataSlice).replace(/\0+$/, '');
      continue;
    }

    let fullPath = pendingLongName ?? (prefix ? `${prefix}/${rawName}` : rawName);
    pendingLongName = null;
    fullPath = fullPath.replace(/^\/+/, '').replace(/\\/g, '/');
    if (!fullPath) continue;

    const isDirectory = typeFlag === '5' || fullPath.endsWith('/');
    const cleanPath = isDirectory ? fullPath.replace(/\/+$/, '') : fullPath;
    if (!cleanPath) continue;

    const parts = cleanPath.split('/');
    const name = parts[parts.length - 1];
    const extIdx = name.lastIndexOf('.');
    const type = isDirectory
      ? 'File folder'
      : extIdx >= 0
      ? `${name.slice(extIdx + 1).toUpperCase()} File`
      : 'File';

    entries.push({
      id: `tar:${cleanPath}`,
      path: cleanPath,
      name,
      isDirectory,
      size: isDirectory ? 0 : dataSlice.length,
      packedSize: isDirectory ? 0 : dataSlice.length,
      type,
      modified: mtimeSec > 0 ? mtimeSec * 1000 : Date.now(),
      crc32: isDirectory ? '' : crc32Hex(dataSlice),
      encrypted: false,
      method: 'TAR (POSIX ustar)',
      data: isDirectory ? undefined : dataSlice,
    });
  }

  return entries;
}
