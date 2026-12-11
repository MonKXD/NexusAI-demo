const { contextBridge, ipcRenderer } = require('electron');

// The only things the web page may ask the desktop shell for.
contextBridge.exposeInMainWorld('nexusDesktop', {
  /** Reads the sensor board's JSON from a local-network address. Resolves to the parsed JSON, or null. */
  fetchReadings: (url) => ipcRenderer.invoke('sensor:fetch', String(url)),
  /** Brings the window to the front (used when a real fire alarm starts while the window is hidden). */
  raiseWindow: () => ipcRenderer.send('window:raise'),
});
