const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("companion", {
  login: (email, password) => ipcRenderer.invoke("login", email, password),
  onOverlay: (cb) => ipcRenderer.on("overlay", (_e, m) => cb(m)),
  onRec: (cb) => ipcRenderer.on("rec", (_e, m) => cb(m)),
  recorded: (p) => ipcRenderer.send("recorded", p),
  level: (l) => ipcRenderer.send("level", l),
});
