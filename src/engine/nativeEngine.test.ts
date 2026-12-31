import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  cloneWorkspaceTab,
  closeTabFromList,
  createWorkspaceTab,
  cycleTabId,
  getTabLabel,
} from '../utils/workspaceTabs';

const require = createRequire(import.meta.url);
const nativeEngine = require('../../desktop/nativeEngine.cjs') as {
  parse7zProgressLine: (line: string) => { percent: number; currentFile: string } | null;
  parseLaunchArgs: (
    argv: string[],
    statFn?: (p: string) => { exists: boolean; isDirectory: boolean }
  ) => {
    action: 'open-archive' | 'open-folder' | 'extract-here' | 'extract-to' | 'add';
    targetPath: string;
    selectedFile?: string;
    targets: string[];
  } | null;
  splitArchiveNative: (opts: {
    sourcePath: string;
    partBytes: number;
    destDir?: string;
  }) => Promise<{ partPaths: string[]; partCount: number; baseName: string }>;
  mergeVolumesNative: (opts: {
    partPaths: string[];
    destDir?: string;
  }) => Promise<{ outputPath: string; filename: string; sizeBytes: number }>;
};

test('parse7zProgressLine parses 7z -bsp1 streaming progress tokens', () => {
  assert.deepEqual(nativeEngine.parse7zProgressLine('  42% - assets/app.dll'), {
    percent: 42,
    currentFile: 'assets/app.dll',
  });
  assert.deepEqual(nativeEngine.parse7zProgressLine('\b\b\b100%'), {
    percent: 100,
    currentFile: '',
  });
  assert.equal(nativeEngine.parse7zProgressLine('Everything is Ok'), null);
});

test('parseLaunchArgs handles Windows Explorer launch & context-menu flags cleanly', () => {
  assert.equal(nativeEngine.parseLaunchArgs(['RJSP Archive Manager.exe', '--inspect', '.']), null);

  assert.deepEqual(
    nativeEngine.parseLaunchArgs(['app.exe', '--extract-here', 'D:\\Builds\\Release.7z']),
    {
      action: 'extract-here',
      targetPath: path.normalize('D:\\Builds\\Release.7z'),
      targets: [path.normalize('D:\\Builds\\Release.7z')],
    }
  );

  assert.deepEqual(
    nativeEngine.parseLaunchArgs(['app.exe', '--extract-to', 'D:\\Builds\\Release.zip']),
    {
      action: 'extract-to',
      targetPath: path.normalize('D:\\Builds\\Release.zip'),
      targets: [path.normalize('D:\\Builds\\Release.zip')],
    }
  );

  assert.deepEqual(
    nativeEngine.parseLaunchArgs(['app.exe', '--add', 'D:\\Docs\\a.txt', 'D:\\Docs\\b.txt']),
    {
      action: 'add',
      targetPath: path.normalize('D:\\Docs\\a.txt'),
      targets: [path.normalize('D:\\Docs\\a.txt'), path.normalize('D:\\Docs\\b.txt')],
    }
  );

  assert.deepEqual(
    nativeEngine.parseLaunchArgs(['app.exe', 'D:\\Projects\\Bundle.tar.zst'], () => ({
      exists: true,
      isDirectory: false,
    })),
    {
      action: 'open-archive',
      targetPath: path.normalize('D:\\Projects\\Bundle.tar.zst'),
      targets: [path.normalize('D:\\Projects\\Bundle.tar.zst')],
    }
  );

  assert.deepEqual(
    nativeEngine.parseLaunchArgs(['app.exe', 'D:\\Projects\\Src'], () => ({
      exists: true,
      isDirectory: true,
    })),
    {
      action: 'open-folder',
      targetPath: path.normalize('D:\\Projects\\Src'),
      targets: [path.normalize('D:\\Projects\\Src')],
    }
  );
});

test('splitArchiveNative and mergeVolumesNative round-trip binary bytes losslessly on disk', async () => {
  const tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'rjsp-split-test-'));
  try {
    const srcPath = path.join(tmp, 'sample.7z');
    const payload = crypto.randomBytes(2500);
    await fs.promises.writeFile(srcPath, payload);

    const splitRes = await nativeEngine.splitArchiveNative({
      sourcePath: srcPath,
      partBytes: 1000,
    });
    assert.equal(splitRes.partCount, 3);
    assert.equal(splitRes.baseName, 'sample.7z');
    assert.equal(splitRes.partPaths.length, 3);
    assert.equal(fs.statSync(splitRes.partPaths[2]).size, 500);

    await fs.promises.unlink(srcPath);
    // Deliberately pass out-of-order part paths to ensure numeric sorting
    const mergeRes = await nativeEngine.mergeVolumesNative({
      partPaths: [splitRes.partPaths[2], splitRes.partPaths[0], splitRes.partPaths[1]],
    });
    assert.equal(mergeRes.filename, 'sample.7z');
    assert.equal(mergeRes.sizeBytes, payload.length);

    const restored = await fs.promises.readFile(mergeRes.outputPath);
    assert.equal(Buffer.compare(restored, payload), 0);
  } finally {
    await fs.promises.rm(tmp, { recursive: true, force: true });
  }
});

test('workspaceTabs helpers manage tab labels, cloning, closing, and cycling', () => {
  const t1 = createWorkspaceTab('tab-1', {
    source: 'sample',
    folderPath: 'C:\\Users\\RJSP\\Documents',
    archiveSubPath: '',
  });
  const t2 = createWorkspaceTab('tab-2', {
    source: 'native',
    folderPath: 'D:\\Releases',
    archivePath: 'D:\\Releases\\Deploy_v1.2.7z',
    archiveSubPath: 'bin',
  });
  const t3 = cloneWorkspaceTab(t1, 'tab-3');

  assert.equal(getTabLabel(t1), 'Documents');
  assert.equal(getTabLabel(t2), 'Deploy_v1.2.7z');
  assert.equal(getTabLabel(t3), 'Documents');

  assert.equal(cycleTabId([t1, t2, t3], 'tab-1', 1), 'tab-2');
  assert.equal(cycleTabId([t1, t2, t3], 'tab-1', -1), 'tab-3');

  const closedMiddle = closeTabFromList([t1, t2, t3], 'tab-2', 'tab-2');
  assert.equal(closedMiddle.tabs.length, 2);
  assert.equal(closedMiddle.activeTabId, 'tab-3');

  const cannotCloseLast = closeTabFromList([t1], 'tab-1', 'tab-1');
  assert.equal(cannotCloseLast.tabs.length, 1);
  assert.equal(cannotCloseLast.activeTabId, 'tab-1');
});
