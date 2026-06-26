const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("weverseTool", {
  preview: (payload) => ipcRenderer.invoke("preview", payload),
  exportExcel: (payload) => ipcRenderer.invoke("exportExcel", payload),
});
