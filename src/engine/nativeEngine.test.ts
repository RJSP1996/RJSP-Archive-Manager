import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildBenchmarkWorkload, runSharedEngineBenchmark } from './benchmark';

const require = createRequire(import.meta.url);
const nativeEngine = require(path.join(process.cwd(), 'desktop', 'nativeEngine.cjs'));

test('parse7zSltOutput parses 7-Zip -slt technical archive entries and encryption flags', () => {
  const sampleSlt = `
7-Zip 26.07 (x64) : Copyright (c) 1999-2026 Igor Pavlov

Listing archive: C:\\Test\\Release.7z

--
Path = C:\\Test\\Release.7z
Type = 7z
Physical Size = 4200
Method = LZMA2:24 7zAES
Solid = +
Comment = Demo archive note

----------
Path = docs
Folder = +
Attributes = D
Modified = 2026-12-30 14:20:00

Path = docs\\README.md
Size = 1024
Packed Size = 380
Modified = 2026-12-30 14:20:00
Attributes = A
CRC = 1A2B3C4D
Encrypted = +
Method = LZMA2:24 7zAES
`;

  const parsed = nativeEngine.parse7zSltOutput(sampleSlt, 'Release.7z');
  assert.equal(parsed.formatType, '7z');
  assert.equal(parsed.solid, true);
  assert.equal(parsed.encrypted, true);
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.entries[0].isDirectory, true);
  assert.equal(parsed.entries[0].path, 'docs');
  assert.equal(parsed.entries[1].path, 'docs/README.md');
  assert.equal(parsed.entries[1].size, 1024);
  assert.equal(parsed.entries[1].packedSize, 380);
  assert.equal(parsed.entries[1].crc32, '1A2B3C4D');
  assert.equal(parsed.entries[1].encrypted, true);
  assert.equal(parsed.totalSize, 1024);
});

test('parse7zBenchmarkOutput extracts compression & decompression MIPS/speed', () => {
  const sampleBench = `
7-Zip 26.07 (x64)
16-core CPU, Dictionary: 32 MB
Avr:             84   820   3410   |     92   910   3650
Tot:             86   845   3520   |     95   940   3810
`;
  const parsed = nativeEngine.parse7zBenchmarkOutput(sampleBench);
  assert.equal(parsed.compressMips, 3520);
  assert.equal(parsed.decompressMips, 3810);
  assert.ok(parsed.compressSpeedMbps > 0);
  assert.ok(parsed.decompressSpeedMbps > 0);
});

test('resolveCodecPaths locates all 5 pre-bundled codec tools inside desktop/codecs', () => {
  const resolved = nativeEngine.resolveCodecPaths('', path.join(process.cwd(), 'desktop'));
  assert.equal(resolved.status.sevenZip, true);
  assert.equal(resolved.status.zstd, true);
  assert.equal(resolved.status.lz4, true);
  assert.equal(resolved.status.xz, true);
  assert.equal(resolved.status.brotli, true);
});

test('validateSafeFilename blocks path traversal and reserved Windows characters', () => {
  assert.throws(() => nativeEngine.validateSafeFilename('../evil'));
  assert.throws(() => nativeEngine.validateSafeFilename('bad:name.zip'));
  assert.throws(() => nativeEngine.validateSafeFilename('   '));
  assert.equal(nativeEngine.validateSafeFilename('Project_v1.1.7z'), 'Project_v1.1.7z');
});

test('build7zCreateArgs generates safe array arguments with AES-256 header encryption', () => {
  const args = nativeEngine.build7zCreateArgs('7z', 'C:\\Out\\Test.7z', ['docs', 'app.exe'], {
    compressionLevel: 7,
    solid: true,
    password: 'secret',
  });
  assert.ok(args.includes('-t7z'));
  assert.ok(args.includes('-mx=7'));
  assert.ok(args.includes('-ms=on'));
  assert.ok(args.includes('-mhe=on'));
  assert.ok(args.includes('-psecret'));
});

test('runSharedEngineBenchmark completes real compression and CRC32 round-trip verification', async () => {
  const workload = buildBenchmarkWorkload(128 * 1024);
  assert.equal(workload.length, 128 * 1024);
  const res = await runSharedEngineBenchmark({ workloadBytes: 256 * 1024, level: 5 });
  assert.equal(res.integrityVerified, true);
  assert.ok(res.compressMBps > 0);
  assert.ok(res.decompressMBps > 0);
  assert.ok(res.ratioPercent > 50);
  assert.equal(res.sha256.length, 64);
});
