const path = require("path");
const { app, BrowserWindow, ipcMain } = require("electron");
const {
  validateInputs,
  writeWorkbook,
} = require("./shared/accountTool");

function getOutputDir() {
  if (app.isPackaged) {
    return path.dirname(process.execPath);
  }
  return process.cwd();
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    title: "Weverse账号Excel工具",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadFile(path.join(__dirname, "renderer", "index.html"));
}

app.whenReady().then(() => {
  ipcMain.handle("preview", (_event, payload) => validateInputs(payload));

  ipcMain.handle("exportExcel", (_event, payload) => {
    const result = validateInputs(payload);
    if (!result.valid) {
      return {
        ok: false,
        errors: result.errors,
      };
    }

    const outputDir = getOutputDir();
    const filename = result.filenameInfo.filename;
    const filePath = path.join(outputDir, filename);
    writeWorkbook(filePath, result.accounts);

    return {
      ok: true,
      filePath,
      filename,
      count: result.accounts.length,
    };
  });

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
