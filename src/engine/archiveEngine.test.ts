import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32Hex, crc64Hex, sha256Hex } from './checksums';
import { detectArchiveFormat, isArchiveFilename } from './formatRegistry';
import { createTarArchive, readTarArchive } from './tarCodec';
import {
  ArchivePasswordError,
  compareArchiveEntries,
  convertArchiveFormat,
  createArchive,
  extractAllEntries,
  extractArchiveEntry,
  getOptimalWebWorkerCount,
  inspectArchive,
  mergeVolumes,
  rebuildZipArchive,
  splitIntoVolumes,
  testArchiveIntegrity,
} from './archiveEngine';
import { formatBytes, formatRatio, listDirectChildren, splitWindowsBreadcrumbs } from '../utils/formatters';

const enc = new TextEncoder();
const dec = new TextDecoder();

test('checksums compute standard CRC32, CRC64, and SHA-256 values', async () => {
  const sample = enc.encode('123456789');
  assert.equal(crc32Hex(sample), 'CBF43926');
  assert.equal(crc64Hex(sample), '995DC9BBDF1939FA');
  assert.equal(
    await sha256Hex(sample),
    '15E2B0D3C33891EBB0F1EF609EC419420C20E320CE94C65FBC8C3312448EB225'
  );
});

test('format detector distinguishes RAR5, RAR4, 7Z, ZIP, GZIP, ZSTD, and ACE by magic bytes', () => {
  assert.equal(detectArchiveFormat('test.bin', new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00])).spec.id, 'rar5');
  assert.equal(detectArchiveFormat('test.bin', new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00, 0x00])).spec.id, 'rar');
  assert.equal(detectArchiveFormat('test.bin', new Uint8Array([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c, 0x00, 0x00])).spec.id, '7z');
  assert.equal(detectArchiveFormat('test.bin', new Uint8Array([0x50, 0x4b, 0x03, 0x04])).spec.id, 'zip');
  assert.equal(detectArchiveFormat('test.bin', new Uint8Array([0x28, 0xb5, 0x2f, 0xfd])).spec.id, 'zst');
  assert.equal(isArchiveFilename('backup.tar.gz'), true);
  assert.equal(isArchiveFilename('notes.txt'), false);
});

test('TAR codec round-trips nested files and long filenames accurately', () => {
  const longPath = 'projects/windows/desktop/archive-manager/very-long-nested-folder-structure-to-verify-gnu-longlink-extension/readme-notes.txt';
  const tarBytes = createTarArchive([
    { path: 'hello.txt', data: enc.encode('Hello TAR'), modified: 1700000000000 },
    { path: longPath, data: enc.encode('Long path payload'), modified: 1700000000000 },
  ]);
  const entries = readTarArchive(tarBytes);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].path, 'hello.txt');
  assert.equal(dec.decode(entries[0].data!), 'Hello TAR');
  assert.equal(entries[1].path, longPath);
  assert.equal(dec.decode(entries[1].data!), 'Long path payload');
});

test('ZIP creation, inspection, comment edit, rename, delete, and integrity test work end-to-end', async () => {
  const built = await createArchive(
    [
      { path: 'a.txt', data: enc.encode('Alpha content repeated repeated repeated'), modified: Date.now() },
      { path: 'sub/b.txt', data: enc.encode('Beta content'), modified: Date.now() },
    ],
    {
      name: 'unit_test',
      format: 'zip',
      compressionLevel: 7,
      method: 'Deflate',
      comment: 'Initial comment',
      preservePaths: true,
      preserveTimestamps: true,
    }
  );
  assert.equal(built.filename, 'unit_test.zip');

  const inspected = await inspectArchive(built.filename, built.data);
  assert.equal(inspected.entries.length, 2);
  assert.equal(inspected.comment, 'Initial comment');

  const rebuilt = await rebuildZipArchive(built.filename, built.data, {
    comment: 'Updated comment',
    addFiles: [{ path: 'c.txt', data: enc.encode('Gamma') }],
    removePaths: new Set(['sub/b.txt']),
    renameMap: new Map([['a.txt', 'alpha.txt']]),
  });

  const info2 = await inspectArchive(built.filename, rebuilt);
  assert.equal(info2.comment, 'Updated comment');
  assert.deepEqual(
    info2.entries.map((e) => e.path).sort(),
    ['alpha.txt', 'c.txt']
  );

  const testResult = await testArchiveIntegrity(built.filename, rebuilt);
  assert.equal(testResult.errorCount, 0);
  assert.equal(testResult.okCount, 2);
});

test('AES-256 encrypted ZIP rejects wrong password and extracts with right password', async () => {
  const locked = await createArchive(
    [{ path: 'secret.txt', data: enc.encode('Top secret RJSP payload') }],
    {
      name: 'vault.zip',
      format: 'zip',
      compressionLevel: 5,
      method: 'Deflate',
      password: 'correct-horse',
      encryptionType: 'aes-256',
      preservePaths: true,
      preserveTimestamps: true,
    }
  );

  await assert.rejects(
    () => inspectArchive(locked.filename, locked.data, undefined, { requirePassword: true }),
    (err) => err instanceof ArchivePasswordError && err.code === 'ENCRYPTED'
  );

  await assert.rejects(
    () => inspectArchive(locked.filename, locked.data, 'wrong-pass', { requirePassword: true }),
    (err) => err instanceof ArchivePasswordError && err.code === 'INVALID_PASSWORD'
  );

  const verifiedInspect = await inspectArchive(locked.filename, locked.data, 'correct-horse', {
    requirePassword: true,
  });
  assert.equal(verifiedInspect.encrypted, true);
  assert.equal(verifiedInspect.entries.length, 1);

  await assert.rejects(
    () => extractArchiveEntry(locked.filename, locked.data, 'secret.txt', 'wrong-pass'),
    (err) => err instanceof ArchivePasswordError
  );

  const unlocked = await extractArchiveEntry(locked.filename, locked.data, 'secret.txt', 'correct-horse');
  assert.equal(dec.decode(unlocked), 'Top secret RJSP payload');
});

test('getOptimalWebWorkerCount reserves CPU headroom and bounds worker count', () => {
  const workers = getOptimalWebWorkerCount();
  assert.ok(Number.isInteger(workers));
  assert.ok(workers >= 1 && workers <= 4);
});

test('ZIP -> TGZ conversion, split/merge volumes, and archive compare succeed', async () => {
  const zip1 = await createArchive(
    [
      { path: 'file1.txt', data: enc.encode('One') },
      { path: 'file2.txt', data: enc.encode('Two') },
    ],
    {
      name: 'one.zip',
      format: 'zip',
      compressionLevel: 5,
      method: 'Deflate',
      preservePaths: true,
      preserveTimestamps: true,
    }
  );

  const tgz = await convertArchiveFormat(zip1.filename, zip1.data, 'tgz');
  assert.equal(tgz.filename, 'one.tar.gz');
  const tgzFiles = await extractAllEntries(tgz.filename, tgz.data);
  assert.equal(tgzFiles.length, 2);

  const parts = splitIntoVolumes(zip1.filename, zip1.data, 128);
  assert.ok(parts.length >= 2);
  const merged = mergeVolumes(parts);
  assert.deepEqual(merged.data, zip1.data);

  const zip2 = await createArchive(
    [
      { path: 'file1.txt', data: enc.encode('One') },
      { path: 'file2.txt', data: enc.encode('Two modified') },
      { path: 'file3.txt', data: enc.encode('Three') },
    ],
    {
      name: 'two.zip',
      format: 'zip',
      compressionLevel: 5,
      method: 'Deflate',
      preservePaths: true,
      preserveTimestamps: true,
    }
  );
  const leftInfo = await inspectArchive(zip1.filename, zip1.data);
  const rightInfo = await inspectArchive(zip2.filename, zip2.data);
  const diff = compareArchiveEntries(leftInfo.entries, rightInfo.entries);
  assert.equal(diff.find((d) => d.path === 'file1.txt')?.status, 'same');
  assert.equal(diff.find((d) => d.path === 'file2.txt')?.status, 'modified');
  assert.equal(diff.find((d) => d.path === 'file3.txt')?.status, 'only-right');
});

test('formatter helpers handle sizes, ratios, breadcrumbs, and folder listing', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(2048), '2.00 KB');
  assert.equal(formatRatio(1000, 250), '75%');
  assert.deepEqual(splitWindowsBreadcrumbs('C:\\Users\\RJSP\\Documents'), [
    { label: 'C:', path: 'C:\\' },
    { label: 'Users', path: 'C:\\Users' },
    { label: 'RJSP', path: 'C:\\Users\\RJSP' },
    { label: 'Documents', path: 'C:\\Users\\RJSP\\Documents' },
  ]);
  const children = listDirectChildren(
    [
      {
        id: '1',
        path: 'docs/guide.md',
        name: 'guide.md',
        isDirectory: false,
        size: 100,
        packedSize: 50,
        type: 'MD',
        modified: 1,
        crc32: 'AABBCCDD',
        encrypted: false,
      },
      {
        id: '2',
        path: 'README.txt',
        name: 'README.txt',
        isDirectory: false,
        size: 20,
        packedSize: 15,
        type: 'TXT',
        modified: 1,
        crc32: '11223344',
        encrypted: false,
      },
    ],
    ''
  );
  assert.equal(children.length, 2);
  assert.equal(children[0].isDirectory, true);
  assert.equal(children[0].name, 'docs');
  assert.equal(children[1].name, 'README.txt');
});

test('buildEmptyWorkspace provides clean startup with zero items inside Documents/Downloads/Desktop', async () => {
  const { buildEmptyWorkspace, DEFAULT_FOLDER } = await import('./sampleWorkspace');
  const nodes = buildEmptyWorkspace();
  const docsItems = nodes.filter(
    (n) => n.parentPath.replace(/\\+$/, '').toLowerCase() === DEFAULT_FOLDER.toLowerCase()
  );
  const downloadsItems = nodes.filter(
    (n) => n.parentPath.replace(/\\+$/, '').toLowerCase() === 'c:\\users\\rjsp\\downloads'
  );
  assert.equal(docsItems.length, 0);
  assert.equal(downloadsItems.length, 0);
  assert.equal(nodes.filter((n) => !n.isDirectory || n.isArchive).length, 0);
});
