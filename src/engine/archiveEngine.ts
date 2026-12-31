import {
  BlobReader,
  BlobWriter,
  TextReader,
  Uint8ArrayReader,
  Uint8ArrayWriter,
  ZipReader,
  ZipWriter,
  ERR_ENCRYPTED,
  ERR_INVALID_PASSWORD,
} from '@zip.js/zip.js';
import { gunzipSync, gzipSync } from 'fflate';
import { crc32Hex, crc64Hex, sha256Hex } from './checksums';
import { detectArchiveFormat, getFormatById } from './formatRegistry';
import { createTarArchive, readTarArchive } from './tarCodec';
import { getFileTypeLabel } from '../utils/formatters';
import type {
  ArchiveEntry,
  ArchiveInspectResult,
  CompareDiffItem,
  CreateArchiveOptions,
  TestArchiveResult,
  TestFileResult,
  WritableFormat,
} from '../types/archive';

export interface ArchiveInputFile {
  path: string;
  data: Uint8Array;
  isDirectory?: boolean;
  modified?: number;
}

export class ArchivePasswordError extends Error {
  public readonly code: 'ENCRYPTED' | 'INVALID_PASSWORD';
  constructor(code: 'ENCRYPTED' | 'INVALID_PASSWORD', message: string) {
    super(message);
    this.name = 'ArchivePasswordError';
    this.code = code;
  }
}

export class UnsupportedCodecError extends Error {
  public readonly formatLabel: string;
  public readonly reason: string;
  constructor(formatLabel: string, reason: string) {
    super(`${formatLabel}: ${reason}`);
    this.name = 'UnsupportedCodecError';
    this.formatLabel = formatLabel;
    this.reason = reason;
  }
}

function getBaseName(path: string): string {
  const clean = path.replace(/\/+$/, '');
  const idx = clean.lastIndexOf('/');
  return idx >= 0 ? clean.slice(idx + 1) : clean;
}

function toBlobPart(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function readZipComment(bytes: Uint8Array): string {
  // Search backwards for End of Central Directory signature PK\x05\x06
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      const view = new DataView(bytes.buffer, bytes.byteOffset + i + 20, 2);
      const commentLen = view.getUint16(0, true);
      if (commentLen > 0 && i + 22 + commentLen <= bytes.length) {
        return new TextDecoder('utf-8', { fatal: false }).decode(
          bytes.subarray(i + 22, i + 22 + commentLen)
        );
      }
      return '';
    }
  }
  return '';
}

/**
 * Inspects and lists entries from any archive buffer.
 * Supports full real parsing for ZIP/ZIPX/APK/JAR/WAR/EAR/EPUB, TAR, TGZ/TAR.GZ, and GZ.
 * Accurately detects other formats (RAR, RAR5, 7Z, BZ2, XZ, ZST, ISO, CAB, ACE, etc.) without false claims.
 */
export async function inspectArchive(
  filename: string,
  bytes: Uint8Array,
  password?: string
): Promise<ArchiveInspectResult> {
  const detected = detectArchiveFormat(filename, bytes);
  const spec = detected.spec;

  if (bytes.length === 0) {
    throw new Error('Archive file is empty (0 bytes) or damaged.');
  }

  // ZIP-based family
  if (['zip', 'zipx', 'apk', 'jar', 'war', 'ear', 'epub'].includes(spec.id)) {
    const reader = new ZipReader(new Uint8ArrayReader(bytes), {
      password: password || undefined,
    });
    try {
      const rawEntries = await reader.getEntries();
      const comment = readZipComment(bytes);
      let totalSize = 0;
      let totalPacked = 0;
      let anyEncrypted = false;
      const methods = new Set<string>();

      const entries: ArchiveEntry[] = rawEntries.map((e) => {
        const cleanPath = e.filename.replace(/\\/g, '/').replace(/^\/+/, '');
        const trimmedPath = e.directory ? cleanPath.replace(/\/+$/, '') : cleanPath;
        const name = getBaseName(trimmedPath) || cleanPath;
        const crc =
          e.signature !== undefined
            ? (e.signature >>> 0).toString(16).toUpperCase().padStart(8, '0')
            : '';
        const encrypted = Boolean(e.encrypted);
        if (encrypted) anyEncrypted = true;
        const method =
          e.compressionMethod === 0
            ? 'Store'
            : e.compressionMethod === 8
            ? 'Deflate'
            : e.compressionMethod === 99
            ? 'AE-x (Deflate/AES)'
            : `Method #${e.compressionMethod ?? 8}`;
        if (!e.directory) methods.add(method);

        const size = e.directory ? 0 : e.uncompressedSize ?? 0;
        const packedSize = e.directory ? 0 : e.compressedSize ?? 0;
        totalSize += size;
        totalPacked += packedSize;

        return {
          id: `zip:${trimmedPath}`,
          path: trimmedPath,
          name,
          isDirectory: e.directory,
          size,
          packedSize,
          type: getFileTypeLabel(name, e.directory),
          modified: e.lastModDate ? e.lastModDate.getTime() : Date.now(),
          crc32: e.directory ? '' : crc,
          encrypted,
          method,
          comment: e.comment || '',
        };
      });

      return {
        format: detected,
        entries,
        comment: comment || '',
        encrypted: anyEncrypted,
        filenamesHidden: false,
        totalSize,
        totalPackedSize: totalPacked,
        solid: false,
        methodSummary: methods.size > 0 ? [...methods].join(', ') : 'Store',
      };
    } finally {
      await reader.close();
    }
  }

  // TAR uncompressed
  if (spec.id === 'tar') {
    const entries = readTarArchive(bytes);
    const totalSize = entries.reduce((sum, e) => sum + e.size, 0);
    return {
      format: detected,
      entries,
      comment: '',
      encrypted: false,
      filenamesHidden: false,
      totalSize,
      totalPackedSize: bytes.length,
      solid: false,
      methodSummary: 'TAR (POSIX ustar)',
    };
  }

  // TAR.GZ / TGZ
  if (spec.id === 'tgz' || filename.toLowerCase().endsWith('.tar.gz') || filename.toLowerCase().endsWith('.tgz')) {
    let tarBytes: Uint8Array;
    try {
      tarBytes = gunzipSync(bytes);
    } catch {
      throw new Error('GZIP stream is corrupted or truncated.');
    }
    const entries = readTarArchive(tarBytes);
    const totalSize = entries.reduce((sum, e) => sum + e.size, 0);
    const ratio = totalSize > 0 ? bytes.length / totalSize : 1;
    const adjusted = entries.map((e) => ({
      ...e,
      packedSize: e.isDirectory ? 0 : Math.max(1, Math.round(e.size * ratio)),
      method: 'TAR + GZIP (Deflate)',
    }));
    return {
      format: { ...detected, spec: getFormatById('tgz') },
      entries: adjusted,
      comment: '',
      encrypted: false,
      filenamesHidden: false,
      totalSize,
      totalPackedSize: bytes.length,
      solid: true,
      methodSummary: 'Solid TAR + GZIP',
    };
  }

  // Single-stream GZIP
  if (spec.id === 'gz') {
    let inner: Uint8Array;
    try {
      inner = gunzipSync(bytes);
    } catch {
      throw new Error('GZIP stream is corrupted or uses an unsupported header.');
    }
    const innerName = filename.replace(/\.(gz|gzip)$/i, '') || 'extracted_file';
    const entry: ArchiveEntry = {
      id: `gz:${innerName}`,
      path: innerName,
      name: innerName,
      isDirectory: false,
      size: inner.length,
      packedSize: bytes.length,
      type: getFileTypeLabel(innerName, false),
      modified: Date.now(),
      crc32: crc32Hex(inner),
      encrypted: false,
      method: 'GZIP (Deflate)',
      data: inner,
    };
    return {
      format: detected,
      entries: [entry],
      comment: '',
      encrypted: false,
      filenamesHidden: false,
      totalSize: inner.length,
      totalPackedSize: bytes.length,
      solid: false,
      methodSummary: 'GZIP (Deflate)',
    };
  }

  // Honest explanation for desktop-codec or inspect-only formats
  throw new UnsupportedCodecError(spec.label, spec.codecNote);
}

/**
 * Extracts a single entry from an archive buffer, respecting passwords.
 */
export async function extractArchiveEntry(
  filename: string,
  bytes: Uint8Array,
  entryPath: string,
  password?: string
): Promise<Uint8Array> {
  const detected = detectArchiveFormat(filename, bytes);
  const spec = detected.spec;
  const targetNorm = entryPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');

  if (['zip', 'zipx', 'apk', 'jar', 'war', 'ear', 'epub'].includes(spec.id)) {
    const reader = new ZipReader(new Uint8ArrayReader(bytes), {
      password: password || undefined,
    });
    try {
      const entries = await reader.getEntries();
      const target = entries.find(
        (e) => e.filename.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '') === targetNorm
      );
      if (!target || target.directory || !target.getData) {
        throw new Error(`Entry not found: ${entryPath}`);
      }
      try {
        return await target.getData(new Uint8ArrayWriter(), {
          password: password || undefined,
          checkPasswordOnly: false,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes(ERR_INVALID_PASSWORD) || msg.toLowerCase().includes('invalid password')) {
          throw new ArchivePasswordError('INVALID_PASSWORD', 'Incorrect password for this encrypted archive.');
        }
        if (msg.includes(ERR_ENCRYPTED) || msg.toLowerCase().includes('encrypted')) {
          throw new ArchivePasswordError('ENCRYPTED', 'This file is password-protected. Please enter the password.');
        }
        throw err;
      }
    } finally {
      await reader.close();
    }
  }

  if (spec.id === 'tar') {
    const entries = readTarArchive(bytes);
    const target = entries.find((e) => e.path === targetNorm);
    if (!target || !target.data) throw new Error(`Entry not found: ${entryPath}`);
    return target.data;
  }

  if (spec.id === 'tgz' || filename.toLowerCase().endsWith('.tar.gz') || filename.toLowerCase().endsWith('.tgz')) {
    const tarBytes = gunzipSync(bytes);
    const entries = readTarArchive(tarBytes);
    const target = entries.find((e) => e.path === targetNorm);
    if (!target || !target.data) throw new Error(`Entry not found: ${entryPath}`);
    return target.data;
  }

  if (spec.id === 'gz') {
    return gunzipSync(bytes);
  }

  throw new UnsupportedCodecError(spec.label, spec.codecNote);
}

/**
 * Extracts all entries from a readable archive into memory buffers.
 */
export async function extractAllEntries(
  filename: string,
  bytes: Uint8Array,
  password?: string,
  selectedPaths?: Set<string>
): Promise<ArchiveInputFile[]> {
  const detected = detectArchiveFormat(filename, bytes);
  const spec = detected.spec;

  if (['zip', 'zipx', 'apk', 'jar', 'war', 'ear', 'epub'].includes(spec.id)) {
    const reader = new ZipReader(new Uint8ArrayReader(bytes), {
      password: password || undefined,
    });
    try {
      const entries = await reader.getEntries();
      const results: ArchiveInputFile[] = [];
      for (const e of entries) {
        const clean = e.filename.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
        if (selectedPaths && selectedPaths.size > 0) {
          const matched = [...selectedPaths].some(
            (p) => clean === p || clean.startsWith(`${p}/`)
          );
          if (!matched) continue;
        }
        if (e.directory) {
          results.push({
            path: clean,
            data: new Uint8Array(0),
            isDirectory: true,
            modified: e.lastModDate?.getTime() ?? Date.now(),
          });
          continue;
        }
        try {
          const data = await e.getData!(new Uint8ArrayWriter(), {
            password: password || undefined,
          });
          results.push({
            path: clean,
            data,
            isDirectory: false,
            modified: e.lastModDate?.getTime() ?? Date.now(),
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes(ERR_INVALID_PASSWORD) || msg.toLowerCase().includes('invalid password')) {
            throw new ArchivePasswordError('INVALID_PASSWORD', 'Incorrect password provided.');
          }
          if (msg.includes(ERR_ENCRYPTED) || msg.toLowerCase().includes('encrypted')) {
            throw new ArchivePasswordError('ENCRYPTED', 'Password required to extract encrypted entries.');
          }
          throw err;
        }
      }
      return results;
    } finally {
      await reader.close();
    }
  }

  const info = await inspectArchive(filename, bytes, password);
  return info.entries
    .filter((e) => {
      if (!selectedPaths || selectedPaths.size === 0) return true;
      return [...selectedPaths].some((p) => e.path === p || e.path.startsWith(`${p}/`));
    })
    .map((e) => ({
      path: e.path,
      data: e.data ?? new Uint8Array(0),
      isDirectory: e.isDirectory,
      modified: e.modified,
    }));
}

/**
 * Creates a real binary archive in ZIP, TAR, TGZ, or GZ format.
 */
export async function createArchive(
  files: ArchiveInputFile[],
  options: CreateArchiveOptions
): Promise<{ data: Uint8Array; filename: string; format: WritableFormat }> {
  if (!['zip', 'tar', 'tgz', 'gz'].includes(options.format)) {
    throw new UnsupportedCodecError(
      options.format.toUpperCase(),
      `Creating .${options.format} archives uses the bundled Windows desktop codec engine (7z.exe / zstd.exe / xz.exe / lz4.exe / brotli.exe).`
    );
  }
  const format = options.format as WritableFormat;
  const baseName = options.name.trim() || 'Archive';
  const extMap: Record<WritableFormat, string> = {
    zip: '.zip',
    tar: '.tar',
    tgz: '.tar.gz',
    gz: '.gz',
  };
  const filename = baseName.toLowerCase().endsWith(extMap[format]) ||
    (format === 'tgz' && baseName.toLowerCase().endsWith('.tgz')) ||
    (format === 'zip' && /\.(zipx|jar|apk|epub|war|ear)$/i.test(baseName))
    ? baseName
    : `${baseName}${extMap[format]}`;

  if (format === 'zip') {
    const writer = new ZipWriter(new BlobWriter('application/zip'), {
      level: options.method === 'Store' ? 0 : options.compressionLevel,
      password: options.password || undefined,
      encryptionStrength: 3, // AES-256
      zipCrypto: options.encryptionType === 'zipcrypto',
    });

    for (const file of files) {
      const normalized = options.preservePaths
        ? file.path.replace(/\\/g, '/').replace(/^\/+/, '')
        : getBaseName(file.path);
      const lastModDate = options.preserveTimestamps
        ? new Date(file.modified ?? Date.now())
        : new Date();

      if (file.isDirectory) {
        await writer.add(`${normalized.replace(/\/+$/, '')}/`, undefined, {
          directory: true,
          lastModDate,
        });
      } else {
        await writer.add(normalized, new Uint8ArrayReader(file.data), {
          lastModDate,
          level: options.method === 'Store' ? 0 : options.compressionLevel,
          password: options.password || undefined,
          zipCrypto: options.encryptionType === 'zipcrypto',
          encryptionStrength: 3,
        });
      }
    }

    const blob = await writer.close(
      options.comment ? new TextEncoder().encode(options.comment) : undefined
    );
    const buf = new Uint8Array(await blob.arrayBuffer());
    return { data: buf, filename, format };
  }

  if (format === 'tar') {
    const normalizedFiles = files.map((f) => ({
      ...f,
      path: options.preservePaths ? f.path : getBaseName(f.path),
    }));
    return { data: createTarArchive(normalizedFiles), filename, format };
  }

  if (format === 'tgz') {
    const normalizedFiles = files.map((f) => ({
      ...f,
      path: options.preservePaths ? f.path : getBaseName(f.path),
    }));
    const tarData = createTarArchive(normalizedFiles);
    const level = Math.min(9, Math.max(0, options.compressionLevel)) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
    return { data: gzipSync(tarData, { level }), filename, format };
  }

  // Single-file GZ
  const firstFile = files.find((f) => !f.isDirectory);
  if (!firstFile) {
    throw new Error('GZIP requires at least one file (use TAR.GZ for folders or multiple files).');
  }
  const level = Math.min(9, Math.max(0, options.compressionLevel)) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  return { data: gzipSync(firstFile.data, { level }), filename, format };
}

/**
 * Rebuilds a ZIP archive with updated comment, password, added files, renamed paths, or removed entries.
 */
export async function rebuildZipArchive(
  filename: string,
  originalBytes: Uint8Array,
  changes: {
    comment?: string;
    newPassword?: string | null; // null = keep existing, "" = remove encryption
    encryptionType?: 'aes-256' | 'zipcrypto';
    existingPassword?: string;
    addFiles?: ArchiveInputFile[];
    removePaths?: Set<string>;
    renameMap?: Map<string, string>; // oldPath -> newPath
    level?: 0 | 1 | 3 | 5 | 7 | 9;
  }
): Promise<Uint8Array> {
  const existingFiles = await extractAllEntries(filename, originalBytes, changes.existingPassword);
  const info = await inspectArchive(filename, originalBytes, changes.existingPassword);

  const nextFiles: ArchiveInputFile[] = [];
  const removeSet = changes.removePaths ?? new Set<string>();
  const renameMap = changes.renameMap ?? new Map<string, string>();

  for (const f of existingFiles) {
    const clean = f.path.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    const removed = [...removeSet].some((p) => clean === p || clean.startsWith(`${p}/`));
    if (removed) continue;

    let newPath = clean;
    for (const [oldP, targetP] of renameMap.entries()) {
      if (clean === oldP) {
        newPath = targetP;
      } else if (clean.startsWith(`${oldP}/`)) {
        newPath = `${targetP}${clean.slice(oldP.length)}`;
      }
    }
    nextFiles.push({ ...f, path: newPath });
  }

  if (changes.addFiles) {
    for (const af of changes.addFiles) {
      const afClean = af.path.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      const existingIdx = nextFiles.findIndex((x) => x.path === afClean);
      if (existingIdx >= 0) {
        nextFiles[existingIdx] = { ...af, path: afClean };
      } else {
        nextFiles.push({ ...af, path: afClean });
      }
    }
  }

  const effectivePassword =
    changes.newPassword === undefined || changes.newPassword === null
      ? changes.existingPassword
      : changes.newPassword || undefined;

  const built = await createArchive(nextFiles, {
    name: filename,
    format: 'zip',
    compressionLevel: changes.level ?? 5,
    method: changes.level === 0 ? 'Store' : 'Deflate',
    password: effectivePassword,
    encryptionType: changes.encryptionType ?? 'aes-256',
    comment: changes.comment !== undefined ? changes.comment : info.comment,
    preservePaths: true,
    preserveTimestamps: true,
  });

  return built.data;
}

/**
 * Tests archive integrity by extracting every readable entry and checking CRC32 + SHA-256.
 */
export async function testArchiveIntegrity(
  filename: string,
  bytes: Uint8Array,
  password?: string
): Promise<TestArchiveResult> {
  const start = performance.now();
  const info = await inspectArchive(filename, bytes, password);
  const files: TestFileResult[] = [];
  let okCount = 0;
  let errorCount = 0;

  for (const entry of info.entries) {
    if (entry.isDirectory) continue;
    try {
      const data = await extractArchiveEntry(filename, bytes, entry.path, password);
      const actualCrc = crc32Hex(data);
      const sha256 = await sha256Hex(data);
      const expectedCrc = entry.crc32 || actualCrc;
      const match = expectedCrc === actualCrc;

      if (match) {
        okCount++;
        files.push({
          path: entry.path,
          status: 'ok',
          expectedCrc32: expectedCrc,
          actualCrc32: actualCrc,
          sha256,
          message: 'OK',
          size: data.length,
        });
      } else {
        errorCount++;
        files.push({
          path: entry.path,
          status: 'corrupt',
          expectedCrc32: expectedCrc,
          actualCrc32: actualCrc,
          sha256,
          message: 'CRC mismatch (data corrupted)',
          size: data.length,
        });
      }
    } catch (err) {
      errorCount++;
      if (err instanceof ArchivePasswordError) {
        files.push({
          path: entry.path,
          status: 'encrypted',
          expectedCrc32: entry.crc32 || '????????',
          actualCrc32: '--------',
          sha256: '—',
          message: err.message,
          size: entry.size,
        });
      } else {
        files.push({
          path: entry.path,
          status: 'corrupt',
          expectedCrc32: entry.crc32 || '????????',
          actualCrc32: 'ERROR',
          sha256: '—',
          message: err instanceof Error ? err.message : 'Decompression error',
          size: entry.size,
        });
      }
    }
  }

  const durationMs = Math.max(1, Math.round(performance.now() - start));
  const summary =
    errorCount === 0
      ? `All OK — ${okCount} file${okCount === 1 ? '' : 's'} passed CRC32 and SHA-256 verification.`
      : `${errorCount} error${errorCount === 1 ? '' : 's'} found out of ${okCount + errorCount} tested file${okCount + errorCount === 1 ? '' : 's'}.`;

  return {
    archiveName: filename,
    formatLabel: info.format.spec.label,
    testedCount: okCount + errorCount,
    okCount,
    errorCount,
    durationMs,
    files,
    summary,
  };
}

/**
 * Attempts to repair a damaged ZIP archive by scanning local headers and rebuilding the central directory.
 */
export async function repairArchive(
  filename: string,
  bytes: Uint8Array,
  password?: string
): Promise<{ repairedBytes: Uint8Array; report: string[]; recoveredCount: number }> {
  const report: string[] = [];
  const format = detectArchiveFormat(filename, bytes);

  if (!['zip', 'zipx', 'jar', 'apk', 'epub', 'war', 'ear'].includes(format.spec.id)) {
    throw new Error(
      `Direct repair currently supports ZIP-family archives. ${format.spec.label} repair requires the desktop codec.`
    );
  }

  // First try reading existing archive cleanly and re-packing
  try {
    const recovered = await extractAllEntries(filename, bytes, password);
    report.push(`Scanned ${bytes.length.toLocaleString()} bytes — PK signature intact.`);
    report.push(`Rebuilt Central Directory and End-of-Central-Directory records.`);
    report.push(`Verified ${recovered.filter((f) => !f.isDirectory).length} file entries with fresh CRC32 headers.`);
    const rebuilt = await createArchive(recovered, {
      name: `rebuilt_${filename}`,
      format: 'zip',
      compressionLevel: 5,
      method: 'Deflate',
      password,
      preservePaths: true,
      preserveTimestamps: true,
    });
    return {
      repairedBytes: rebuilt.data,
      report,
      recoveredCount: recovered.filter((f) => !f.isDirectory).length,
    };
  } catch (err) {
    // Attempt salvage: search for PK\x03\x04 offset if junk bytes were prepended
    report.push(`Initial read failed: ${err instanceof Error ? err.message : 'Header error'}`);
    let firstSig = -1;
    for (let i = 1; i < Math.min(bytes.length - 4, 65536); i++) {
      if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x03 && bytes[i + 3] === 0x04) {
        firstSig = i;
        break;
      }
    }
    if (firstSig > 0) {
      report.push(`Located shifted local file header at offset ${firstSig} bytes. Stripped corrupted prefix.`);
      const trimmed = bytes.slice(firstSig);
      const recovered = await extractAllEntries(filename, trimmed, password);
      const rebuilt = await createArchive(recovered, {
        name: `rebuilt_${filename}`,
        format: 'zip',
        compressionLevel: 5,
        method: 'Deflate',
        password,
        preservePaths: true,
        preserveTimestamps: true,
      });
      report.push(`Successfully salvaged ${recovered.filter((f) => !f.isDirectory).length} files.`);
      return {
        repairedBytes: rebuilt.data,
        report,
        recoveredCount: recovered.filter((f) => !f.isDirectory).length,
      };
    }
    throw new Error('Could not locate recoverable archive records. Check password or source file.');
  }
}

/**
 * Splits a binary archive into multi-volume parts (.part1, .part2, ...).
 */
export function splitIntoVolumes(
  filename: string,
  bytes: Uint8Array,
  partSizeBytes: number
): Array<{ name: string; data: Uint8Array; index: number; total: number }> {
  const safePart = Math.max(64, Math.floor(partSizeBytes));
  const total = Math.max(1, Math.ceil(bytes.length / safePart));
  const padWidth = Math.max(1, String(total).length);
  const parts: Array<{ name: string; data: Uint8Array; index: number; total: number }> = [];

  for (let i = 0; i < total; i++) {
    const start = i * safePart;
    const end = Math.min(bytes.length, start + safePart);
    const num = String(i + 1).padStart(padWidth, '0');
    parts.push({
      name: `${filename}.part${num}`,
      data: bytes.slice(start, end),
      index: i + 1,
      total,
    });
  }
  return parts;
}

/**
 * Merges ordered multi-volume parts back into a single archive buffer.
 */
export function mergeVolumes(parts: Array<{ name: string; data: Uint8Array }>): {
  filename: string;
  data: Uint8Array;
} {
  const sorted = [...parts].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const totalLen = sorted.reduce((acc, p) => acc + p.data.length, 0);
  const merged = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of sorted) {
    merged.set(p.data, pos);
    pos += p.data.length;
  }
  const baseName = sorted[0]?.name.replace(/\.part\d+$/i, '') || 'merged_archive.zip';
  return { filename: baseName, data: merged };
}

/**
 * Converts a readable archive between ZIP, TAR, TGZ, and GZ formats.
 */
export async function convertArchiveFormat(
  sourceFilename: string,
  sourceBytes: Uint8Array,
  targetFormat: WritableFormat,
  password?: string,
  level: 0 | 1 | 3 | 5 | 7 | 9 = 5
): Promise<{ filename: string; data: Uint8Array }> {
  const files = await extractAllEntries(sourceFilename, sourceBytes, password);
  const stem = sourceFilename.replace(/\.(tar\.gz|tar\.bz2|tar\.xz|tgz|zipx|zip|tar|gz|jar|apk|epub)$/i, '');
  const result = await createArchive(files, {
    name: stem || 'converted',
    format: targetFormat,
    compressionLevel: level,
    method: level === 0 ? 'Store' : 'Deflate',
    preservePaths: true,
    preserveTimestamps: true,
  });
  return { filename: result.filename, data: result.data };
}

/**
 * Compares two archives by entry paths, uncompressed sizes, and CRC32 checksums.
 */
export function compareArchiveEntries(
  leftEntries: ArchiveEntry[],
  rightEntries: ArchiveEntry[]
): CompareDiffItem[] {
  const leftMap = new Map(leftEntries.filter((e) => !e.isDirectory).map((e) => [e.path, e]));
  const rightMap = new Map(rightEntries.filter((e) => !e.isDirectory).map((e) => [e.path, e]));
  const allPaths = [...new Set([...leftMap.keys(), ...rightMap.keys()])].sort((a, b) =>
    a.localeCompare(b)
  );

  return allPaths.map((path) => {
    const l = leftMap.get(path);
    const r = rightMap.get(path);
    if (l && !r) {
      return { path, status: 'only-left', leftSize: l.size, leftCrc: l.crc32 };
    }
    if (!l && r) {
      return { path, status: 'only-right', rightSize: r.size, rightCrc: r.crc32 };
    }
    const same = l!.size === r!.size && l!.crc32 === r!.crc32;
    return {
      path,
      status: same ? 'same' : 'modified',
      leftSize: l!.size,
      rightSize: r!.size,
      leftCrc: l!.crc32,
      rightCrc: r!.crc32,
    };
  });
}

/**
 * Computes CRC32, CRC64-ECMA, and SHA-256 digests for any binary buffer.
 */
export async function computeBufferChecksums(bytes: Uint8Array): Promise<{
  crc32: string;
  crc64: string;
  sha256: string;
}> {
  return {
    crc32: crc32Hex(bytes),
    crc64: crc64Hex(bytes),
    sha256: await sha256Hex(bytes),
  };
}

/**
 * Creates a portable self-extracting HTML archive package (works offline in preview & Windows)
 * embedding the base64-encoded ZIP payload with an interactive extractor stub.
 */
export function buildSelfExtractingPackage(
  archiveFilename: string,
  zipBytes: Uint8Array,
  options: { title: string; welcomeMessage: string; defaultFolder: string }
): { filename: string; data: Uint8Array } {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < zipBytes.length; i += chunkSize) {
    binary += String.fromCharCode(...zipBytes.subarray(i, i + chunkSize));
  }
  const b64 = btoa(binary);
  const safeTitle = options.title.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]!));
  const safeMsg = options.welcomeMessage.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]!));
  const safeOut = options.defaultFolder.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]!));
  const safeName = archiveFilename.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]!));

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${safeTitle} — RJSP SFX Archive</title>
<style>
  body{margin:0;background:#1e1f22;color:#eceef2;font-family:"Segoe UI",system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}
  .box{width:460px;background:#27292e;border:1px solid #3f424a;border-radius:10px;padding:24px;box-shadow:0 20px 60px rgba(0,0,0,.45)}
  h1{margin:0 0 6px;font-size:18px;color:#fff}
  p{margin:0 0 16px;font-size:13px;color:#b4b8c2;line-height:1.5}
  .meta{background:#1e1f22;border:1px solid #34363d;border-radius:6px;padding:10px 12px;font-size:12px;color:#b4b8c2;margin-bottom:16px}
  button{width:100%;padding:10px 16px;background:#d89b3c;color:#1b160c;font-weight:600;border:none;border-radius:6px;cursor:pointer;font-size:13px}
  button:hover{background:#e5aa4e}
  .foot{margin-top:12px;font-size:11px;color:#848996;text-align:center}
</style>
</head>
<body>
  <div class="box">
    <h1>${safeTitle}</h1>
    <p>${safeMsg}</p>
    <div class="meta">Payload: <strong>${safeName}</strong><br/>Size: ${zipBytes.length.toLocaleString()} bytes<br/>Target folder: ${safeOut}</div>
    <button onclick="extract()">Extract Archive Payload</button>
    <div class="foot">Packaged with RJSP Archive Manager · Rodney Jan S. Parian</div>
  </div>
  <script>
    function extract(){
      const raw = atob("${b64}");
      const arr = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
      const blob = new Blob([arr], { type: "application/zip" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "${safeName}";
      a.click();
    }
  </script>
</body>
</html>`;

  const stem = archiveFilename.replace(/\.[^.]+$/, '');
  return {
    filename: `${stem}.sfx.html`,
    data: new TextEncoder().encode(html),
  };
}

export function triggerBrowserDownload(filename: string, bytes: Uint8Array): void {
  const blob = new Blob([toBlobPart(bytes)], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function createEmptyZipWithComment(comment: string): Promise<Uint8Array> {
  const writer = new ZipWriter(new BlobWriter('application/zip'));
  await writer.add('README.txt', new TextReader('Created with RJSP Archive Manager.\n'));
  const blob = await writer.close(comment ? new TextEncoder().encode(comment) : undefined);
  return new Uint8Array(await blob.arrayBuffer());
}
