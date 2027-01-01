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
    action:
      | 'open-archive'
      | 'open-folder'
      | 'extract-here'
      | 'extract-to'
      | 'extract-folder'
      | 'test'
      | 'add'
      | 'add-quick'
      | 'add-quick-7z';
    format?: 'zip' | '7z';
    targetPath: string;
    selectedFile?: string;
    targets: string[];
  } | null;
  buildWindowsContextMenuRegistryPlan: (
    exePath: string,
    prefs?: {
      extractHere?: boolean;
      extractToFolder?: boolean;
      addToArchive?: boolean;
      openWithManager?: boolean;
      sendToMenu?: boolean;
      win11ClassicMenu?: boolean;
    }
  ) => {
    exePath: string;
    iconVal: string;
    fileVerbs: Array<{ key: string; label: string; command: string; appliesTo?: string; separatorBefore?: boolean }>;
    folderVerbs: Array<{ key: string; label: string; command: string; separatorBefore?: boolean }>;
    backgroundVerbs: Array<{ key: string; label: string; command: string }>;
    prefs: { win11ClassicMenu: boolean; sendToMenu: boolean };
  };
  buildWindowsContextMenuRegContent: (plan: unknown) => string;
  buildContextMenuPowerShellScript: (plan: unknown) => string;
  sanitizeRegistryError: (err: unknown) => string;
  isOperationLaunchIntent: (intent: { action?: string } | null | undefined) => boolean;
  build7zCreateArgs: (
    format: string,
    destArchivePath: string,
    sourceNames: string[],
    opts?: { compressionLevel?: number; solid?: boolean }
  ) => string[];
  mergeOperationIntents: <T extends { action: string; targetPath: string; targets: string[]; format?: 'zip' | '7z' }>(
    existing: T | null | undefined,
    incoming: T | null | undefined
  ) => T | null;
  getOptimalCodecThreads: () => number;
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

test('parse7zProgressLine parses 7z -bsp1 streaming progress tokens and picks latest in chunk', () => {
  assert.deepEqual(nativeEngine.parse7zProgressLine('  42% - assets/app.dll'), {
    percent: 42,
    currentFile: 'assets/app.dll',
  });
  assert.deepEqual(nativeEngine.parse7zProgressLine('\b\b\b100%'), {
    percent: 100,
    currentFile: '',
  });
  // Multi-token chunk: should pick the latest progress token so UI never lags behind
  assert.deepEqual(
    nativeEngine.parse7zProgressLine(' 15% - file1.txt\r 50% - file2.txt\r 95% - file3.txt'),
    {
      percent: 95,
      currentFile: 'file3.txt',
    }
  );
  assert.equal(nativeEngine.parse7zProgressLine('Everything is Ok'), null);
});

test('isOperationLaunchIntent detects standalone operation intents without opening main window', () => {
  assert.equal(nativeEngine.isOperationLaunchIntent({ action: 'extract-here' }), true);
  assert.equal(nativeEngine.isOperationLaunchIntent({ action: 'extract-folder' }), true);
  assert.equal(nativeEngine.isOperationLaunchIntent({ action: 'extract-to' }), true);
  assert.equal(nativeEngine.isOperationLaunchIntent({ action: 'add' }), true);
  assert.equal(nativeEngine.isOperationLaunchIntent({ action: 'add-quick' }), true);
  assert.equal(nativeEngine.isOperationLaunchIntent({ action: 'add-quick-7z' }), true);
  assert.equal(nativeEngine.isOperationLaunchIntent({ action: 'test' }), true);

  assert.equal(nativeEngine.isOperationLaunchIntent({ action: 'open-archive' }), false);
  assert.equal(nativeEngine.isOperationLaunchIntent({ action: 'open-folder' }), false);
  assert.equal(nativeEngine.isOperationLaunchIntent(null), false);
  assert.equal(nativeEngine.isOperationLaunchIntent(undefined), false);
});

test('getOptimalCodecThreads reserves hardware headroom to avoid computer freeze', () => {
  const threads = nativeEngine.getOptimalCodecThreads();
  const cpus = os.cpus().length || 1;
  assert.ok(Number.isInteger(threads) && threads >= 1);
  assert.ok(threads <= cpus);
  if (cpus >= 8) {
    assert.equal(threads, Math.max(4, cpus - 2), 'Should reserve 2 cores on 8+ thread CPUs');
  } else if (cpus >= 4) {
    assert.equal(threads, cpus - 1, 'Should reserve at least 1 core for Windows OS/user interface');
  }
});

test('mergeOperationIntents coalesces multi-select Explorer context-menu launches cleanly', () => {
  const first = {
    action: 'add-quick' as const,
    format: 'zip' as const,
    targetPath: 'D:\\Docs\\a.txt',
    targets: ['D:\\Docs\\a.txt'],
  };
  const second = {
    action: 'add-quick' as const,
    format: 'zip' as const,
    targetPath: 'D:\\Docs\\b.txt',
    targets: ['D:\\Docs\\b.txt'],
  };
  const duplicate = {
    action: 'add-quick' as const,
    format: 'zip' as const,
    targetPath: 'D:\\Docs\\a.txt',
    targets: ['D:\\Docs\\a.txt'],
  };
  const merged = nativeEngine.mergeOperationIntents(
    nativeEngine.mergeOperationIntents(first, second),
    duplicate
  );
  assert.deepEqual(merged, {
    action: 'add-quick',
    format: 'zip',
    targetPath: 'D:\\Docs\\a.txt',
    targets: ['D:\\Docs\\a.txt', 'D:\\Docs\\b.txt'],
  });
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
    nativeEngine.parseLaunchArgs(['app.exe', '--extract-folder', 'D:\\Builds\\Release.zip']),
    {
      action: 'extract-folder',
      targetPath: path.normalize('D:\\Builds\\Release.zip'),
      targets: [path.normalize('D:\\Builds\\Release.zip')],
    }
  );

  assert.deepEqual(
    nativeEngine.parseLaunchArgs(['app.exe', '--test', 'D:\\Builds\\Release.7z']),
    {
      action: 'test',
      targetPath: path.normalize('D:\\Builds\\Release.7z'),
      targets: [path.normalize('D:\\Builds\\Release.7z')],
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
    nativeEngine.parseLaunchArgs(['app.exe', '--add-quick', 'D:\\Apps\\Setup.exe']),
    {
      action: 'add-quick',
      format: 'zip',
      targetPath: path.normalize('D:\\Apps\\Setup.exe'),
      targets: [path.normalize('D:\\Apps\\Setup.exe')],
    }
  );

  // Electron second-instance on Windows injects Chromium switches before/after user args
  assert.deepEqual(
    nativeEngine.parseLaunchArgs([
      'app.exe',
      '--allow-file-access-from-files',
      '--add-quick',
      '--original-process-start-time=13380000000000000',
      'D:\\Apps\\vite.config.ts',
    ]),
    {
      action: 'add-quick',
      format: 'zip',
      targetPath: path.normalize('D:\\Apps\\vite.config.ts'),
      targets: [path.normalize('D:\\Apps\\vite.config.ts')],
    }
  );

  // Flag-only launch without any file paths returns null cleanly
  assert.equal(
    nativeEngine.parseLaunchArgs(['app.exe', '--add-quick', '--allow-file-access-from-files']),
    null
  );

  const createArgs = nativeEngine.build7zCreateArgs('zip', 'D:\\Apps\\Archive.zip', ['-lead.txt', 'b.txt']);
  const sepIdx = createArgs.indexOf('--');
  assert.ok(sepIdx > 0, 'build7zCreateArgs must pass -- before archive and source paths');
  assert.equal(createArgs[sepIdx + 1], 'D:\\Apps\\Archive.zip');
  assert.equal(createArgs[sepIdx + 2], '-lead.txt');

  assert.deepEqual(
    nativeEngine.parseLaunchArgs(['app.exe', '--add-quick-7z', 'D:\\Projects\\Folder']),
    {
      action: 'add-quick-7z',
      format: '7z',
      targetPath: path.normalize('D:\\Projects\\Folder'),
      targets: [path.normalize('D:\\Projects\\Folder')],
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
    nativeEngine.parseLaunchArgs(['app.exe', 'D:\\Apps\\Installer.exe'], () => ({
      exists: true,
      isDirectory: false,
    })),
    {
      action: 'open-folder',
      targetPath: path.dirname(path.normalize('D:\\Apps\\Installer.exe')),
      selectedFile: path.basename(path.normalize('D:\\Apps\\Installer.exe')),
      targets: [path.normalize('D:\\Apps\\Installer.exe')],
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

test('buildWindowsContextMenuRegistryPlan generates WinRAR-style cascading verbs for files, apps, and folders', () => {
  const plan = nativeEngine.buildWindowsContextMenuRegistryPlan(
    'C:\\Users\\RJSP\\AppData\\Local\\Programs\\RJSP Archive Manager\\RJSP Archive Manager.exe',
    { extractHere: true, extractToFolder: true, addToArchive: true, openWithManager: true, win11ClassicMenu: true }
  );

  assert.equal(
    plan.iconVal,
    'C:\\Users\\RJSP\\AppData\\Local\\Programs\\RJSP Archive Manager\\RJSP Archive Manager.exe,0'
  );
  assert.ok(plan.fileVerbs.some((v) => v.label === 'Extract Here' && Boolean(v.appliesTo)));
  assert.ok(plan.fileVerbs.some((v) => v.label === 'Extract to subfolder\\' && Boolean(v.appliesTo)));
  assert.ok(plan.fileVerbs.some((v) => v.label === 'Test archive' && v.separatorBefore));
  assert.ok(plan.fileVerbs.some((v) => v.label === 'Add to archive...' && !v.appliesTo));
  assert.ok(plan.fileVerbs.some((v) => v.label === 'Add to archive (.zip)' && !v.appliesTo));
  assert.ok(plan.folderVerbs.some((v) => v.label === 'Add to archive...'));
  assert.ok(plan.folderVerbs.some((v) => v.label === 'Open folder in RJSP Archive Manager'));
  assert.equal(plan.backgroundVerbs.length, 2);

  // Verify generated .reg content uses Windows Registry Editor 5.00 CRLF syntax with literal * key and @="..." default values
  const regText = nativeEngine.buildWindowsContextMenuRegContent(plan);
  assert.ok(regText.startsWith('Windows Registry Editor Version 5.00\r\n'));
  assert.ok(regText.includes('[-HKEY_CURRENT_USER\\Software\\Classes\\*\\shell\\RJSPArchiveManager]\r\n'));
  assert.ok(regText.includes('[HKEY_CURRENT_USER\\Software\\Classes\\*\\shell\\RJSPArchiveManager\\shell\\03_ExtractHere\\command]\r\n'));
  assert.ok(regText.includes('@="\\"C:\\\\Users\\\\RJSP\\\\AppData\\\\Local\\\\Programs\\\\RJSP Archive Manager\\\\RJSP Archive Manager.exe\\" --extract-here \\"%1\\""'));
  assert.ok(regText.includes('"CommandFlags"=dword:00000020'));
  assert.ok(regText.includes('[HKEY_CURRENT_USER\\Software\\Classes\\Applications\\RJSP Archive Manager.exe\\DefaultIcon]'));
  assert.ok(regText.includes('[HKEY_CURRENT_USER\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32]'));

  const classicOffPlan = nativeEngine.buildWindowsContextMenuRegistryPlan(
    'D:\\Portable\\RJSP-Portable.exe',
    { extractHere: true, win11ClassicMenu: false }
  );
  const classicOffReg = nativeEngine.buildWindowsContextMenuRegContent(classicOffPlan);
  assert.ok(classicOffReg.includes('[-HKEY_CURRENT_USER\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}]'));
  assert.ok(classicOffReg.includes('[HKEY_CURRENT_USER\\Software\\Classes\\Applications\\RJSP-Portable.exe]'));

  // Verify fallback PowerShell script uses .NET RegistryKey API (never Set-ItemProperty without -Name or HKCU:\*\* wildcard paths)
  const psScript = nativeEngine.buildContextMenuPowerShellScript(plan);
  assert.ok(psScript.includes('[Microsoft.Win32.Registry]::CurrentUser'));
  assert.ok(psScript.includes('$ck.SetValue("", $cmd,'));
  assert.equal(psScript.includes('Set-ItemProperty'), false);
  assert.equal(psScript.includes('HKCU:\\Software\\Classes\\*'), false);

  // Verify CLIXML and base64 EncodedCommand blobs are stripped cleanly from UI error text
  const sanitized = nativeEngine.sanitizeRegistryError(
    new Error(
      'Command failed: powershell.exe -NoProfile -NonInteractive -EncodedCommand JABFAHIAcgBvAHIA #< CLIXML <Objs Version="1.1.0.1"></Objs>'
    )
  );
  assert.equal(sanitized.includes('CLIXML'), false);
  assert.equal(sanitized.includes('JABFAHIAcgBvAHIA'), false);
  assert.ok(sanitized.includes('-EncodedCommand <omitted>'));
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
