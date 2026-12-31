const { contextBridge, ipcRenderer } = require('electron');

// Expose only strictly scoped desktop APIs to the shared renderer UI
contextBridge.exposeInMainWorld('rjspDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: '1.1.0',
  minimize: () => ipcRenderer.send('rjsp:minimize'),
  maximize: () => ipcRenderer.send('rjsp:maximize'),
  close: () => ipcRenderer.send('rjsp:close'),
  isMaximized: () => ipcRenderer.invoke('rjsp:is-maximized'),
  onMaximizeChange: (cb) => {
    const listener = (_evt, maximized) => cb(Boolean(maximized));
    ipcRenderer.on('rjsp:maximize-changed', listener);
    return () => ipcRenderer.removeListener('rjsp:maximize-changed', listener);
  },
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
  inspectArchiveNative: (archivePath, password) =>
    ipcRenderer.invoke('rjsp:inspect-archive-native', archivePath, password),
  extractArchiveNative: (opts) => ipcRenderer.invoke('rjsp:extract-archive-native', opts),
  extractEntryBytesNative: (archivePath, entryPath, password) =>
    ipcRenderer.invoke('rjsp:extract-entry-bytes-native', archivePath, entryPath, password),
  createArchiveNative: (opts) => ipcRenderer.invoke('rjsp:create-archive-native', opts),
  testArchiveNative: (archivePath, password) =>
    ipcRenderer.invoke('rjsp:test-archive-native', archivePath, password),
  convertArchiveNative: (opts) => ipcRenderer.invoke('rjsp:convert-archive-native', opts),
  inspectBufferNative: (filename, bytes, password) =>
    ipcRenderer.invoke('rjsp:inspect-buffer-native', filename, bytes, password),
  extractBufferNative: (filename, bytes, opts) =>
    ipcRenderer.invoke('rjsp:extract-buffer-native', filename, bytes, opts),
  convertBufferNative: (opts) => ipcRenderer.invoke('rjsp:convert-buffer-native', opts),
  runNativeBenchmark: () => ipcRenderer.invoke('rjsp:run-native-benchmark'),
});
