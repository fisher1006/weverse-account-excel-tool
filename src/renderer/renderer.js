const noticeLinkInput = document.getElementById("noticeLink");
const proxyInput = document.getElementById("proxy");
const accountTextInput = document.getElementById("accountText");
const excelInput = document.getElementById("excelInput");
const clearExcelBtn = document.getElementById("clearExcelBtn");
const excelStatsEl = document.getElementById("excelStats");
const excelFilesEl = document.getElementById("excelFiles");
const filenameEl = document.getElementById("filename");
const inputStatsEl = document.getElementById("inputStats");
const previewStatsEl = document.getElementById("previewStats");
const previewBodyEl = document.getElementById("previewBody");
const messageEl = document.getElementById("message");
const previewBtn = document.getElementById("previewBtn");
const exportBtn = document.getElementById("exportBtn");

let lastPreview = null;
let importedAccounts = [];
let importedFiles = [];

function getPayload() {
  return {
    noticeLink: noticeLinkInput.value,
    proxy: proxyInput.value,
    rawText: accountTextInput.value,
    importedAccounts,
  };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function setMessage(type, text) {
  if (!text) {
    messageEl.className = "message hidden";
    messageEl.textContent = "";
    return;
  }
  messageEl.className = `message ${type}`;
  messageEl.textContent = text;
}

function updateInputStats() {
  const lines = accountTextInput.value ? accountTextInput.value.split(/\r?\n/).length : 0;
  inputStatsEl.textContent = `${lines} 行`;
}

function updateExcelStats() {
  clearExcelBtn.disabled = importedFiles.length === 0;
  excelStatsEl.textContent = importedFiles.length === 0
    ? "未导入 Excel"
    : `${importedFiles.length} 个文件，${importedAccounts.length} 个账号`;
  excelFilesEl.textContent = importedFiles.join("、");
}

function renderPreview(result) {
  lastPreview = result;
  filenameEl.textContent = result.filenameInfo.filename || "-";

  const accounts = result.accounts || [];
  const invalidCount = accounts.filter((account) => account.errors.length > 0).length;
  previewStatsEl.textContent = `${accounts.length} 个账号，${invalidCount} 个问题`;
  exportBtn.disabled = !result.valid;

  if (result.errors.length > 0) {
    setMessage("error", result.errors.join("；"));
  } else {
    setMessage("success", `检查通过，将生成 ${result.filenameInfo.filename}`);
  }

  if (accounts.length === 0) {
    previewBodyEl.innerHTML = '<tr><td colspan="10" class="empty">没有识别到账号</td></tr>';
    return;
  }

  previewBodyEl.innerHTML = accounts.map((account, index) => {
    const invalid = account.errors.length > 0;
    const invalidClass = invalid ? "invalid" : "";
    const cellClass = (value) => (invalid && !String(value ?? "").trim() ? ' class="invalid-cell"' : "");
    return `
      <tr class="${invalidClass}">
        <td>${index + 1}</td>
        <td>${escapeHtml(account.source || "手动输入")}</td>
        <td${cellClass(account.email)}>${escapeHtml(account.email || "空值")}</td>
        <td${cellClass(account.password)}>${escapeHtml(account.password || "空值")}</td>
        <td${cellClass(account.lastName)}>${escapeHtml(account.lastName || "空值")}</td>
        <td${cellClass(account.firstName)}>${escapeHtml(account.firstName || "空值")}</td>
        <td${cellClass(account.phoneCountryCode)}>${escapeHtml(account.phoneCountryCode || "空值")}</td>
        <td${cellClass(account.phoneNumber)}>${escapeHtml(account.phoneNumber || "空值")}</td>
        <td${cellClass(account.birthDate)}>${escapeHtml(account.birthDate || "空值")}</td>
        <td class="error-list">${escapeHtml(account.errors.join("；"))}</td>
      </tr>
    `;
  }).join("");
}

async function importExcelFiles() {
  const files = Array.from(excelInput.files || []);
  if (files.length === 0) return;

  setMessage("", "");
  excelStatsEl.textContent = "解析中...";
  try {
    for (const file of files) {
      const buffer = await file.arrayBuffer();
      const result = await window.weverseTool.parseExcelFile({
        filename: file.name,
        buffer: new Uint8Array(buffer),
      });
      if (!result.ok) {
        setMessage("error", `${file.name}: ${result.error}`);
        continue;
      }
      importedAccounts = importedAccounts.concat(result.accounts || []);
      importedFiles.push(file.name);
    }
    updateExcelStats();
    exportBtn.disabled = true;
  } finally {
    excelInput.value = "";
  }
}

function clearExcelImports() {
  importedAccounts = [];
  importedFiles = [];
  updateExcelStats();
  exportBtn.disabled = true;
}

async function preview() {
  previewBtn.disabled = true;
  try {
    const result = await window.weverseTool.preview(getPayload());
    renderPreview(result);
  } finally {
    previewBtn.disabled = false;
  }
}

async function exportExcel() {
  exportBtn.disabled = true;
  try {
    const result = await window.weverseTool.exportExcel(getPayload());
    if (!result.ok) {
      setMessage("error", result.errors.join("；"));
      return;
    }
    setMessage("success", `已生成 ${result.filename}，共 ${result.count} 个账号。保存位置：${result.filePath}`);
  } finally {
    exportBtn.disabled = !(lastPreview && lastPreview.valid);
  }
}

function scheduleFilenamePreview() {
  window.weverseTool.preview({
    noticeLink: noticeLinkInput.value,
    proxy: proxyInput.value,
    rawText: "",
    importedAccounts,
  }).then((result) => {
    filenameEl.textContent = result.filenameInfo.filename || "-";
  });
}

noticeLinkInput.addEventListener("input", scheduleFilenamePreview);
proxyInput.addEventListener("input", scheduleFilenamePreview);
accountTextInput.addEventListener("input", () => {
  updateInputStats();
  exportBtn.disabled = true;
});
excelInput.addEventListener("change", importExcelFiles);
clearExcelBtn.addEventListener("click", clearExcelImports);
previewBtn.addEventListener("click", preview);
exportBtn.addEventListener("click", exportExcel);

updateInputStats();
updateExcelStats();
