// Ventana compacta: solo lo que necesita (ver lista de partidas, jugar una y volver a la ventana completa).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mini', {
  state: () => ipcRenderer.invoke('mini:state'),
  play: (id) => ipcRenderer.invoke('mini:play', id),
  full: () => ipcRenderer.invoke('mini:full'),
  onUpdate: (cb) => ipcRenderer.on('mini:update', () => cb())
});
