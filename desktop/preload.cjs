const { contextBridge, ipcRenderer } = require('electron');

// Expose only strictly scoped desktop APIs to the shared renderer UI
contextBridge.exposeInMainWorld('rjspDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: '1.7.0',
  minimize: () => ipcRenderer.send('rjsp:minimize'),
  maximize: () => ipcRenderer.send('rjsp:maximize'),
  close: () => ipcRenderer.send('rjsp:close'),
  isMaximized: () => ipcRenderer.invoke('rjsp:is-maximized'),
  onMaximizeChange: (cb) => {
    const listener = (_evt, maximized) => cb(Boolean(maximized));
    ipcRenderer.on('rjsp:maximize-changed', listener);
    return () => ipcRenderer.removeListener('rjsp:maximize-changed', listener);
  },
  getLaunchIntent: () => ipcRenderer.invoke('rjsp:get-launch-intent'),
  onLaunchIntent: (cb) => {
    const listener = (_evt, intent) => cb(intent);
    ipcRenderer.on('rjsp:launch-intent', listener);
    return () => ipcRenderer.removeListener('rjsp:launch-intent', listener);
  },
  getOperationIntent: () => ipcRenderer.invoke('rjsp:get-operation-intent'),
  onOperationIntent: (cb) => {
    const listener = (_evt, intent) => cb(intent);
    ipcRenderer.on('rjsp:operation-intent', listener);
    return () => ipcRenderer.removeListener('rjsp:operation-intent', listener);
  },
  resizeOperationWindow: (arg1, arg2) =>
    ipcRenderer.invoke('rjsp:resize-operation-window', arg1, arg2),
  closeOperationWindow: () => ipcRenderer.invoke('rjsp:close-operation-window'),
  onNativeProgress: (cb) => {
    const listener = (_evt, payload) => cb(payload);
    ipcRenderer.on('rjsp:native-progress', listener);
    return () => ipcRenderer.removeListener('rjsp:native-progress', listener);
  },
  cancelNativeOp: () => ipcRenderer.invoke('rjsp:cancel-native-op'),
  selectFolder: () => ipcRenderer.invoke('rjsp:select-folder'),
  selectFiles: () => ipcRenderer.invoke('rjsp:select-files'),
  getSystemInfo: () => ipcRenderer.invoke('rjsp:system-info'),
  getCodecStatus: () => ipcRenderer.invoke('rjsp:codec-status'),
  listDrives: () => ipcRenderer.invoke('rjsp:list-drives'),
  readDir: (dirPath) => ipcRenderer.invoke('rjsp:read-dir', dirPath),
  mkdir: (dirPath) => ipcRenderer.invoke('rjsp:mkdir', dirPath),
  renamePath: (oldPath, newName) => ipcRenderer.invoke('rjsp:rename-path', oldPath, newName),
  deletePaths: (paths) => ipcRenderer.invoke('rjsp:delete-paths', paths),
  readFileBytes: (filePath) => ipcRenderer.invoke('rjsp:read-file-bytes', filePath),
  writeFileBytes: (filePath, bytes) => ipcRenderer.invoke('rjsp:write-file-bytes', filePath, bytes),
  inspectArchiveNative: (archivePath, password, opts) =>
    ipcRenderer.invoke('rjsp:inspect-archive-native', archivePath, password, opts),
  extractArchiveNative: (opts) => ipcRenderer.invoke('rjsp:extract-archive-native', opts),
  extractEntryBytesNative: (archivePath, entryPath, password) =>
    ipcRenderer.invoke('rjsp:extract-entry-bytes-native', archivePath, entryPath, password),
  createArchiveNative: (opts) => ipcRenderer.invoke('rjsp:create-archive-native', opts),
  splitArchiveNative: (opts) => ipcRenderer.invoke('rjsp:split-archive-native', opts),
  mergeVolumesNative: (opts) => ipcRenderer.invoke('rjsp:merge-volumes-native', opts),
  protectArchiveNative: (opts) => ipcRenderer.invoke('rjsp:protect-archive-native', opts),
  testArchiveNative: (archivePath, password) =>
    ipcRenderer.invoke('rjsp:test-archive-native', archivePath, password),
  convertArchiveNative: (opts) => ipcRenderer.invoke('rjsp:convert-archive-native', opts),
  inspectBufferNative: (filename, bytes, password, opts) =>
    ipcRenderer.invoke('rjsp:inspect-buffer-native', filename, bytes, password, opts),
  extractBufferNative: (filename, bytes, opts) =>
    ipcRenderer.invoke('rjsp:extract-buffer-native', filename, bytes, opts),
  convertBufferNative: (opts) => ipcRenderer.invoke('rjsp:convert-buffer-native', opts),
  runNativeBenchmark: () => ipcRenderer.invoke('rjsp:run-native-benchmark'),
  syncWindowsContextMenu: (prefs) => ipcRenderer.invoke('rjsp:sync-windows-context-menu', prefs),
  getWindowsContextMenuStatus: () => ipcRenderer.invoke('rjsp:get-windows-context-menu-status'),
});
