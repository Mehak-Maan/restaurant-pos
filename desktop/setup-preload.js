const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('setupAPI', {
  getState: () => ipcRenderer.invoke('setup:get-state'),
  configureDb: (payload) => ipcRenderer.invoke('setup:configure-db', payload),
  createAdmin: (payload) => ipcRenderer.invoke('setup:create-admin', payload),
});
