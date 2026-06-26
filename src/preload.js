const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("weverseTool", {
  preview: (payload) => ipcRenderer.invoke("preview", payload),
  parseExcelFile: (payload) => ipcRenderer.invoke("parseExcelFile", payload),
  exportExcel: (payload) => ipcRenderer.invoke("exportExcel", payload),
});
