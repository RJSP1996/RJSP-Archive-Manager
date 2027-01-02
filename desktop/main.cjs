const { app, BrowserWindow, ipcMain, dialog, screen, protocol, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const nativeEngine = require('./nativeEngine.cjs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

// Register secure custom protocol so root-relative /assets/* and /icons/* resolve inside app.asar
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

// Ensure crisp Windows taskbar identity & single instance
app.setAppUserModelId('com.rjsp.archivemanager');

let initialLaunchIntent = nativeEngine.parseLaunchArgs(process.argv);

const STATE_FILE = () => path.join(app.getPath('userData'), 'window-state.json');

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function getWorkAreaForPoint(x, y, displays, primaryDisplay) {
  if (typeof x === 'number' && typeof y === 'number') {
    const match = displays.find((d) => {
      const b = d.workArea;
      return x >= b.x - 100 && x < b.x + b.width - 100 && y >= b.y - 40 && y < b.y + b.height - 80;
    });
    if (match) return match;
  }
  return primaryDisplay;
}

function computeAdaptiveWindowBounds(saved, displays, primaryDisplay) {
  const targetDisplay = getWorkAreaForPoint(saved?.x, saved?.y, displays, primaryDisplay);
  const wa = targetDisplay.workArea;

  const minWidth = Math.min(820, Math.max(480, wa.width - 24));
  const minHeight = Math.min(540, Math.max(360, wa.height - 24));

  // First launch: proportional ~82% of the active monitor workArea (handles HD, FHD, 125-200% scaling, 2K, 4K)
  const adaptiveWidth = clamp(Math.round(wa.width * 0.82), minWidth, Math.min(1840, wa.width));
  const adaptiveHeight = clamp(Math.round(wa.height * 0.84), minHeight, Math.min(1140, wa.height));

  const width = saved && Number(saved.width) > 0
    ? clamp(Math.round(Number(saved.width)), minWidth, wa.width)
    : adaptiveWidth;
  const height = saved && Number(saved.height) > 0
    ? clamp(Math.round(Number(saved.height)), minHeight, wa.height)
    : adaptiveHeight;

  const hasVisibleOrigin =
    saved &&
    typeof saved.x === 'number' &&
    typeof saved.y === 'number' &&
    displays.some((d) => {
      const b = d.workArea;
      return (
        saved.x >= b.x - 80 &&
        saved.x < b.x + b.width - 120 &&
        saved.y >= b.y - 20 &&
        saved.y < b.y + b.height - 80
      );
    });

  const x = hasVisibleOrigin
    ? clamp(Math.round(saved.x), wa.x, Math.max(wa.x, wa.x + wa.width - width))
    : Math.round(wa.x + (wa.width - width) / 2);
  const y = hasVisibleOrigin
    ? clamp(Math.round(saved.y), wa.y, Math.max(wa.y, wa.y + wa.height - height))
    : Math.round(wa.y + (wa.height - height) / 2);

  return {
    width,
    height,
    x,
    y,
    minWidth,
    minHeight,
    maximized: Boolean(saved?.maximized),
  };
}

function loadWindowState() {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  try {
    const raw = fs.readFileSync(STATE_FILE(), 'utf8');
    const saved = JSON.parse(raw);
    return computeAdaptiveWindowBounds(saved, displays, primary);
  } catch {
    return computeAdaptiveWindowBounds(null, displays, primary);
  }
}

function ensureWindowOnVisibleDisplay(win) {
  if (!win || win.isDestroyed() || win.isMaximized()) return;
  const bounds = win.getBounds();
  const display = screen.getDisplayMatching(bounds) || screen.getPrimaryDisplay();
  const wa = display.workArea;

  const minWidth = Math.min(820, Math.max(480, wa.width - 24));
  const minHeight = Math.min(540, Math.max(360, wa.height - 24));
  win.setMinimumSize(minWidth, minHeight);

  const nextWidth = clamp(bounds.width, minWidth, wa.width);
  const nextHeight = clamp(bounds.height, minHeight, wa.height);
  const nextX = clamp(bounds.x, wa.x, Math.max(wa.x, wa.x + wa.width - nextWidth));
  const nextY = clamp(bounds.y, wa.y, Math.max(wa.y, wa.y + wa.height - nextHeight));

  if (
    nextX !== bounds.x ||
    nextY !== bounds.y ||
    nextWidth !== bounds.width ||
    nextHeight !== bounds.height
  ) {
    win.setBounds({ x: nextX, y: nextY, width: nextWidth, height: nextHeight });
  }
}

function saveWindowState(win) {
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    fs.writeFileSync(
      STATE_FILE(),
      JSON.stringify({ ...bounds, maximized: isMaximized }, null, 2),
      'utf8'
    );
  } catch {
    // Ignore write failures
  }
}

let mainWindow = null;

const RESOLVED_APP_ICON = (() => {
  const ico = path.join(__dirname, 'assets', 'icon.ico');
  return fs.existsSync(ico) ? ico : undefined;
})();

function createMainWindow() {
  const state = loadWindowState();

  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: state.minWidth,
    minHeight: state.minHeight,
    show: false,
    frame: false,
    backgroundColor: '#1e1f22',
    icon: RESOLVED_APP_ICON,
    title: 'RJSP Archive Manager',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      enableWebSQL: false,
      backgroundThrottling: true,
    },
  });

  // Load the EXACT same production web UI build used by the Web UI Preview
  const bundledDir = path.join(__dirname, 'web');
  const distDir = path.join(__dirname, '..', 'dist');
  const webRoot = fs.existsSync(path.join(bundledDir, 'index.html'))
    ? bundledDir
    : fs.existsSync(path.join(distDir, 'index.html'))
      ? distDir
      : null;

  if (webRoot) {
    mainWindow.loadURL('app://rjsp/index.html');
  } else {
    mainWindow.loadURL('http://localhost:3000');
  }

  const handleDisplayChange = () => ensureWindowOnVisibleDisplay(mainWindow);
  screen.on('display-metrics-changed', handleDisplayChange);
  screen.on('display-removed', handleDisplayChange);

  mainWindow.once('ready-to-show', () => {
    ensureWindowOnVisibleDisplay(mainWindow);
    if (state.maximized) mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.on('maximize', () => mainWindow.webContents.send('rjsp:maximize-changed', true));
  mainWindow.on('unmaximize', () => mainWindow.webContents.send('rjsp:maximize-changed', false));
  mainWindow.on('close', () => saveWindowState(mainWindow));
  mainWindow.on('closed', () => {
    screen.removeListener('display-metrics-changed', handleDisplayChange);
    screen.removeListener('display-removed', handleDisplayChange);
    mainWindow = null;
  });
}

const operationWindows = new Map();
let pendingQuickAdd = null;

function getOperationWindowDimensions(intent) {
  if (!intent) return { width: 490, height: 296 };
  if (intent.action === 'add') {
    return { width: 580, height: 610 };
  }
  if (intent.action === 'extract-to') {
    return { width: 520, height: 470 };
  }
  return { width: 490, height: 296 };
}

function createOperationWindow(intent) {
  const dim = getOperationWindowDimensions(intent);

  const opWin = new BrowserWindow({
    width: dim.width,
    height: dim.height,
    show: false,
    frame: false,
    resizable: false,
    maximizable: false,
    center: true,
    backgroundColor: '#1e1f22',
    icon: RESOLVED_APP_ICON,
    title: 'RJSP Archive Manager',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      enableWebSQL: false,
      backgroundThrottling: false,
    },
  });

  const winId = opWin.webContents.id;
  const quickKey =
    intent?.action === 'add-quick' || intent?.action === 'add-quick-7z'
      ? `${intent.action}:${path.dirname(path.normalize(intent.targetPath || '')).toLowerCase()}`
      : null;

  operationWindows.set(winId, {
    window: opWin,
    intent,
    awaitingAdd: intent?.action === 'add',
    quickKey,
    queuedTargets: [],
  });

  const bundledDir = path.join(__dirname, 'web');
  const distDir = path.join(__dirname, '..', 'dist');
  const webRoot = fs.existsSync(path.join(bundledDir, 'index.html'))
    ? bundledDir
    : fs.existsSync(path.join(distDir, 'index.html'))
      ? distDir
      : null;

  if (webRoot) {
    opWin.loadURL('app://rjsp/index.html?mode=operation');
  } else {
    opWin.loadURL('http://localhost:3000?mode=operation');
  }

  opWin.once('ready-to-show', () => {
    opWin.show();
  });

  opWin.on('closed', () => {
    operationWindows.delete(winId);
  });

  return opWin;
}

function dispatchOperationIntent(intent) {
  if (!intent || !nativeEngine.isOperationLaunchIntent(intent)) return;

  // Coalesce multi-select "Add to archive..." Explorer launches into active prompt window
  if (intent.action === 'add') {
    for (const entry of operationWindows.values()) {
      if (entry.awaitingAdd && !entry.window.isDestroyed()) {
        entry.intent = nativeEngine.mergeOperationIntents(entry.intent, intent);
        if (!entry.window.webContents.isLoading()) {
          entry.window.webContents.send('rjsp:operation-intent', intent);
        }
        if (entry.window.isMinimized()) entry.window.restore();
        entry.window.focus();
        return;
      }
    }
    createOperationWindow(intent);
    return;
  }

  // Coalesce multi-select Explorer quick-compress invocations into ONE operation window
  if (intent.action === 'add-quick' || intent.action === 'add-quick-7z') {
    const incomingQuickKey = `${intent.action}:${path.dirname(path.normalize(intent.targetPath || '')).toLowerCase()}`;

    // If an operation window for this exact folder & quick-action is already active,
    // queue any latecomer Explorer spawns directly onto it instead of opening a second window
    for (const entry of operationWindows.values()) {
      if (entry.quickKey === incomingQuickKey && !entry.window.isDestroyed()) {
        const extra = Array.isArray(intent.targets) && intent.targets.length ? intent.targets : [intent.targetPath];
        for (const p of extra) {
          if (p && !entry.queuedTargets.includes(p)) {
            entry.queuedTargets.push(p);
          }
        }
        entry.intent = nativeEngine.mergeOperationIntents(entry.intent, intent);
        return;
      }
    }

    const flushBatch = (batch) => {
      const finalIntent = batch.intent;
      if (pendingQuickAdd === batch) pendingQuickAdd = null;
      createOperationWindow(finalIntent);
    };

    if (pendingQuickAdd && pendingQuickAdd.action === intent.action) {
      pendingQuickAdd.intent = nativeEngine.mergeOperationIntents(pendingQuickAdd.intent, intent);
      const elapsed = Date.now() - pendingQuickAdd.startedAt;
      if (elapsed < 2000) {
        clearTimeout(pendingQuickAdd.timer);
        const batch = pendingQuickAdd;
        batch.timer = setTimeout(() => flushBatch(batch), 280);
      }
      return;
    }
    if (pendingQuickAdd && pendingQuickAdd.timer) {
      clearTimeout(pendingQuickAdd.timer);
      const prev = pendingQuickAdd.intent;
      pendingQuickAdd = null;
      createOperationWindow(prev);
    }
    const batch = {
      action: intent.action,
      intent,
      startedAt: Date.now(),
      timer: null,
    };
    batch.timer = setTimeout(() => flushBatch(batch), 280);
    pendingQuickAdd = batch;
    return;
  }

  createOperationWindow(intent);
}

// Secure IPC window controls (work for both mainWindow and standalone operation windows)
ipcMain.on('rjsp:minimize', (evt) => {
  const win = BrowserWindow.fromWebContents(evt.sender) || mainWindow;
  win?.minimize();
});

ipcMain.on('rjsp:maximize', (evt) => {
  const win = BrowserWindow.fromWebContents(evt.sender) || mainWindow;
  if (!win) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});

ipcMain.on('rjsp:close', (evt) => {
  const win = BrowserWindow.fromWebContents(evt.sender) || mainWindow;
  win?.close();
});

ipcMain.handle('rjsp:is-maximized', (evt) => {
  const win = BrowserWindow.fromWebContents(evt.sender) || mainWindow;
  return Boolean(win?.isMaximized());
});

ipcMain.handle('rjsp:get-operation-intent', (evt) => {
  const entry = operationWindows.get(evt.sender.id);
  return entry ? entry.intent : null;
});

ipcMain.handle('rjsp:resize-operation-window', (evt, arg1, arg2) => {
  const entry = operationWindows.get(evt.sender.id);
  if (entry && typeof arg1 === 'object' && arg1 !== null && 'awaitingAdd' in arg1) {
    entry.awaitingAdd = Boolean(arg1.awaitingAdd);
  }
  const win = BrowserWindow.fromWebContents(evt.sender);
  const width = typeof arg1 === 'object' && arg1 !== null ? Number(arg1.width) : Number(arg1);
  const height = typeof arg1 === 'object' && arg1 !== null ? Number(arg1.height) : Number(arg2);
  if (win && Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0) {
    win.setContentSize(width, height, true);
    win.center();
  }
});

ipcMain.handle('rjsp:close-operation-window', (evt) => {
  const win = BrowserWindow.fromWebContents(evt.sender);
  win?.close();
});

ipcMain.handle('rjsp:select-folder', async (evt) => {
  const parent = BrowserWindow.fromWebContents(evt.sender) || mainWindow;
  const res = await dialog.showOpenDialog(parent, {
    title: 'Select Destination Folder',
    properties: ['openDirectory', 'createDirectory'],
  });
  return res.canceled ? null : res.filePaths[0] ?? null;
});

ipcMain.handle('rjsp:select-files', async (evt) => {
  const parent = BrowserWindow.fromWebContents(evt.sender) || mainWindow;
  const res = await dialog.showOpenDialog(parent, {
    title: 'Select Files or Archives',
    properties: ['openFile', 'multiSelections'],
  });
  return res.canceled ? [] : res.filePaths;
});

ipcMain.handle('rjsp:system-info', () => {
  const activeDisplay =
    mainWindow && !mainWindow.isDestroyed()
      ? screen.getDisplayMatching(mainWindow.getBounds())
      : screen.getPrimaryDisplay();
  return {
    hostname: os.hostname(),
    platform: process.platform,
    arch: process.arch,
    appPath: app.getAppPath(),
    scaleFactor: activeDisplay.scaleFactor,
    workArea: activeDisplay.workArea,
  };
});

let cachedCodecs = null;
function getCodecs() {
  if (!cachedCodecs) {
    cachedCodecs = nativeEngine.resolveCodecPaths(process.resourcesPath, __dirname);
  }
  return cachedCodecs;
}

ipcMain.handle('rjsp:codec-status', () => getCodecs().status);
ipcMain.handle('rjsp:list-drives', () => nativeEngine.listDrives());
ipcMain.handle('rjsp:read-dir', (_evt, dirPath) => nativeEngine.readDir(dirPath));
ipcMain.handle('rjsp:mkdir', (_evt, dirPath) => nativeEngine.mkdir(dirPath));
ipcMain.handle('rjsp:rename-path', (_evt, oldPath, newName) =>
  nativeEngine.renamePath(oldPath, newName)
);
ipcMain.handle('rjsp:delete-paths', (_evt, paths) =>
  nativeEngine.deletePaths(paths, (p) => shell.trashItem(p))
);
ipcMain.handle('rjsp:read-file-bytes', (_evt, filePath) =>
  nativeEngine.readFileBytes(filePath)
);
ipcMain.handle('rjsp:write-file-bytes', (_evt, filePath, bytes) =>
  nativeEngine.writeFileBytes(filePath, bytes)
);
ipcMain.handle('rjsp:get-launch-intent', () => {
  const intent = initialLaunchIntent;
  initialLaunchIntent = null;
  return intent;
});
ipcMain.handle('rjsp:cancel-native-op', () => nativeEngine.cancelActiveNativeOp());
ipcMain.handle('rjsp:inspect-archive-native', (_evt, archivePath, password, opts) =>
  nativeEngine.inspectArchiveNative(getCodecs(), archivePath, password, opts)
);
ipcMain.handle('rjsp:extract-archive-native', (evt, opts) =>
  nativeEngine.extractArchiveNative(getCodecs(), {
    ...opts,
    onProgress: (payload) => {
      try {
        if (!evt.sender.isDestroyed()) {
          evt.sender.send('rjsp:native-progress', payload);
        }
      } catch {}
    },
  })
);
ipcMain.handle('rjsp:extract-entry-bytes-native', (_evt, archivePath, entryPath, password) =>
  nativeEngine.extractEntryBytesNative(getCodecs(), archivePath, entryPath, password)
);
ipcMain.handle('rjsp:create-archive-native', async (evt, opts) => {
  const sendProgress = (payload) => {
    try {
      if (!evt.sender.isDestroyed()) {
        evt.sender.send('rjsp:native-progress', payload);
      }
    } catch {}
  };
  const result = await nativeEngine.createArchiveNative(getCodecs(), {
    ...opts,
    onProgress: sendProgress,
  });

  // Drain any late-arriving Explorer multi-select items queued onto this operation window
  const opEntry = operationWindows.get(evt.sender.id);
  const seen = new Set((opts.sourcePaths || []).map((p) => path.normalize(p).toLowerCase()));
  while (opEntry && opEntry.queuedTargets && opEntry.queuedTargets.length > 0) {
    const extraTargets = opEntry.queuedTargets.splice(0, opEntry.queuedTargets.length);
    const fresh = [];
    for (const p of extraTargets) {
      const key = path.normalize(p).toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        fresh.push(p);
      }
    }
    if (fresh.length > 0) {
      await nativeEngine.createArchiveNative(getCodecs(), {
        ...opts,
        sourcePaths: fresh,
        append: true,
        onProgress: sendProgress,
      });
    }
  }

  return result;
});
ipcMain.handle('rjsp:split-archive-native', (_evt, opts) =>
  nativeEngine.splitArchiveNative(opts)
);
ipcMain.handle('rjsp:merge-volumes-native', (_evt, opts) =>
  nativeEngine.mergeVolumesNative(opts)
);
ipcMain.handle('rjsp:protect-archive-native', (_evt, opts) =>
  nativeEngine.protectArchiveNative(getCodecs(), opts)
);
ipcMain.handle('rjsp:test-archive-native', (_evt, archivePath, password) =>
  nativeEngine.testArchiveNative(getCodecs(), archivePath, password)
);
ipcMain.handle('rjsp:convert-archive-native', (_evt, opts) =>
  nativeEngine.convertArchiveNative(getCodecs(), opts)
);
ipcMain.handle('rjsp:inspect-buffer-native', (_evt, filename, bytes, password, opts) =>
  nativeEngine.inspectBufferNative(getCodecs(), filename, bytes, password, opts)
);
ipcMain.handle('rjsp:extract-buffer-native', (_evt, filename, bytes, opts) =>
  nativeEngine.extractBufferNative(getCodecs(), filename, bytes, opts)
);
ipcMain.handle('rjsp:convert-buffer-native', (_evt, opts) =>
  nativeEngine.convertBufferNative(getCodecs(), opts)
);
ipcMain.handle('rjsp:run-native-benchmark', () =>
  nativeEngine.runNativeBenchmark(getCodecs())
);
ipcMain.handle('rjsp:sync-windows-context-menu', (_evt, contextMenuPrefs) =>
  nativeEngine.syncWindowsContextMenu(process.execPath, contextMenuPrefs, (lnkPath, targetExe) => {
    shell.writeShortcutLink(lnkPath, 'create', {
      target: targetExe,
      args: '--add',
      icon: targetExe,
      iconIndex: 0,
      description: 'Add to archive with RJSP Archive Manager',
    });
  })
);
ipcMain.handle('rjsp:get-windows-context-menu-status', () =>
  nativeEngine.getWindowsContextMenuStatus()
);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_evt, commandLine) => {
    const intent = nativeEngine.parseLaunchArgs(commandLine);
    if (intent && nativeEngine.isOperationLaunchIntent(intent)) {
      // Context-menu action: launch or append ONLY to compact standalone operation window
      dispatchOperationIntent(intent);
      return;
    }
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (intent) {
        mainWindow.webContents.send('rjsp:launch-intent', intent);
      }
    } else if (intent) {
      initialLaunchIntent = intent;
      createMainWindow();
    }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);

    const bundledDir = path.join(__dirname, 'web');
    const distDir = path.join(__dirname, '..', 'dist');
    const webRoot = fs.existsSync(path.join(bundledDir, 'index.html'))
      ? bundledDir
      : distDir;

    const MAX_ASSET_CACHE_BYTES = 16 * 1024 * 1024;
    const MAX_SINGLE_ASSET_BYTES = 512 * 1024;
    const assetCache = new Map();
    let assetCacheBytes = 0;

    protocol.handle('app', async (request) => {
      try {
        const reqUrl = new URL(request.url);
        let relPath = decodeURIComponent(reqUrl.pathname || '/');
        if (relPath === '/' || relPath === '') relPath = '/index.html';
        const safeRel = path.normalize(relPath).replace(/^([/\\])+/, '');
        let target = path.resolve(webRoot, safeRel);
        const resolvedRoot = path.resolve(webRoot);
        if (!target.startsWith(resolvedRoot + path.sep) && target !== resolvedRoot) {
          return new Response('Forbidden', { status: 403 });
        }

        const cached = assetCache.get(target);
        if (cached) {
          return new Response(cached.data, {
            status: 200,
            headers: cached.headers,
          });
        }

        let st;
        try {
          st = await fs.promises.stat(target);
        } catch {
          st = null;
        }
        if (!st || st.isDirectory()) {
          target = path.join(resolvedRoot, 'index.html');
        }
        const ext = path.extname(target).toLowerCase();
        const data = await fs.promises.readFile(target);
        const headers = {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          ...(ext !== '.html' ? { 'Cache-Control': 'public, max-age=31536000, immutable' } : {}),
        };
        if (
          ext !== '.html' &&
          data.byteLength <= MAX_SINGLE_ASSET_BYTES &&
          assetCacheBytes + data.byteLength <= MAX_ASSET_CACHE_BYTES
        ) {
          assetCache.set(target, { data, headers });
          assetCacheBytes += data.byteLength;
        }
        return new Response(data, { status: 200, headers });
      } catch {
        return new Response('Not found', { status: 404 });
      }
    });

    if (initialLaunchIntent && nativeEngine.isOperationLaunchIntent(initialLaunchIntent)) {
      // Context-menu compression/extraction/testing: open ONLY the compact operation window
      const startupOp = initialLaunchIntent;
      initialLaunchIntent = null;
      dispatchOperationIntent(startupOp);
    } else {
      createMainWindow();
    }
  });
  app.on('window-all-closed', () => {
    if (pendingQuickAdd?.timer) {
      return;
    }
    if (process.platform !== 'darwin') app.quit();
  });
}
