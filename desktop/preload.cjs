const { contextBridge, ipcRenderer } = require('electron');

// Expose only strictly scoped desktop APIs to the shared renderer UI
contextBridge.exposeInMainWorld('rjspDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: '1.0.0',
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
});
