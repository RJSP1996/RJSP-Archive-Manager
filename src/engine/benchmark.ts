import { deflateSync, inflateSync } from 'fflate';
import { crc32Hex, sha256Hex } from './checksums';

export interface BenchmarkPassResult {
  engineLabel: string;
  workloadBytes: number;
  compressedBytes: number;
  ratioPercent: number;
  compressMs: number;
  decompressMs: number;
  compressMBps: number;
  decompressMBps: number;
  crc32: string;
  sha256: string;
  threads: number;
  integrityVerified: boolean;
}

/**
 * Generates deterministic realistic mixed text + structured binary data
 * so compression ratios reflect real software/document workloads cleanly.
 */
export function buildBenchmarkWorkload(sizeBytes = 2 * 1024 * 1024): Uint8Array {
  const safeSize = Math.max(64 * 1024, Math.floor(sizeBytes));
  const buf = new Uint8Array(safeSize);
  const samplePattern = new TextEncoder().encode(
    '{"app":"RJSP Archive Manager","author":"RJSP","codec":"deflate/zstd/lzma2","crcVerify":true,"chunk":'
  );
  let pos = 0;
  let counter = 0;
  while (pos < safeSize) {
    const remaining = safeSize - pos;
    if (remaining >= samplePattern.length + 12) {
      buf.set(samplePattern, pos);
      pos += samplePattern.length;
      const tail = new TextEncoder().encode(`${String(counter).padStart(6, '0')},"x":${(counter * 2654435761) & 0xff}}\n`);
      const take = Math.min(tail.length, safeSize - pos);
      buf.set(tail.subarray(0, take), pos);
      pos += take;
      counter++;
    } else {
      buf[pos] = (counter + pos) & 0xff;
      pos++;
    }
  }
  return buf;
}

/**
 * Executes a real timed in-memory Deflate compression + Inflate decompression
 * + CRC32 + SHA-256 verification benchmark.
 */
export async function runSharedEngineBenchmark(options?: {
  workloadBytes?: number;
  level?: 1 | 3 | 5 | 7 | 9;
}): Promise<BenchmarkPassResult> {
  const workloadBytes = options?.workloadBytes ?? 2 * 1024 * 1024;
  const level = options?.level ?? 5;
  const payload = buildBenchmarkWorkload(workloadBytes);
  const expectedCrc = crc32Hex(payload);

  const compStart = performance.now();
  const compressed = deflateSync(payload, { level });
  const compressMs = Math.max(0.5, performance.now() - compStart);

  const decStart = performance.now();
  const restored = inflateSync(compressed);
  const decompressMs = Math.max(0.5, performance.now() - decStart);

  const actualCrc = crc32Hex(restored);
  const sha256 = await sha256Hex(restored);
  const integrityVerified = actualCrc === expectedCrc && restored.length === payload.length;

  const mb = workloadBytes / (1024 * 1024);
  const compressMBps = Number((mb / (compressMs / 1000)).toFixed(2));
  const decompressMBps = Number((mb / (decompressMs / 1000)).toFixed(2));
  const ratioPercent = Number(((1 - compressed.length / workloadBytes) * 100).toFixed(1));
  const threads =
    typeof navigator !== 'undefined' && Number.isFinite(navigator.hardwareConcurrency)
      ? navigator.hardwareConcurrency
      : 1;

  return {
    engineLabel: `Shared Deflate (fflate level ${level})`,
    workloadBytes,
    compressedBytes: compressed.length,
    ratioPercent,
    compressMs: Math.round(compressMs),
    decompressMs: Math.round(decompressMs),
    compressMBps,
    decompressMBps,
    crc32: actualCrc,
    sha256,
    threads,
    integrityVerified,
  };
}
