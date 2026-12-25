const form = document.getElementById("upload-form");
const input = document.getElementById("file-input");
const drop = document.getElementById("drop");
const fileLabel = document.getElementById("file-label");
const button = document.getElementById("upload-button");
const statusEl = document.getElementById("status");
const result = document.getElementById("result");
const resultName = document.getElementById("result-name");
const shareUrl = document.getElementById("share-url");
const copyButton = document.getElementById("copy-button");
const openLink = document.getElementById("open-link");
const deleteButton = document.getElementById("delete-button");

let lastUpload = null;

function showStatus(message, isError = false) {
  statusEl.hidden = !message;
  statusEl.textContent = message || "";
  statusEl.classList.toggle("error", Boolean(isError));
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function setFileLabel() {
  const file = input.files && input.files[0];
  fileLabel.textContent = file ? `${file.name}（${formatSize(file.size)}）` : "点击选择文件，或拖到这里";
}

input.addEventListener("change", setFileLabel);

["dragenter", "dragover"].forEach((eventName) => {
  drop.addEventListener(eventName, (event) => {
    event.preventDefault();
    drop.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  drop.addEventListener(eventName, (event) => {
    event.preventDefault();
    drop.classList.remove("dragover");
  });
});

drop.addEventListener("drop", (event) => {
  const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
  if (!file) return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  setFileLabel();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = input.files && input.files[0];
  if (!file) {
    showStatus("请选择要上传的文件。", true);
    return;
  }

  button.disabled = true;
  result.hidden = true;
  showStatus("正在上传…");

  try {
    const body = new FormData();
    body.append("file", file, file.name);
    const response = await fetch("/api/upload", { method: "POST", body });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "上传失败。");

    lastUpload = data;
    const url = new URL(data.sharePath, location.origin).href;
    resultName.textContent = `${data.name}（${formatSize(data.size)}）`;
    shareUrl.value = url;
    openLink.href = data.sharePath;
    result.hidden = false;
    showStatus("文件已保存。把链接发给对方即可。");
  } catch (error) {
    showStatus(error.message || "上传失败。", true);
  } finally {
    button.disabled = false;
  }
});

copyButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    showStatus("链接已复制。");
  } catch {
    shareUrl.select();
    showStatus("请手动复制链接。");
  }
});

deleteButton.addEventListener("click", async () => {
  if (!lastUpload) return;
  deleteButton.disabled = true;
  try {
    const response = await fetch("/api/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: lastUpload.id, deleteToken: lastUpload.deleteToken }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "删除失败。");
    lastUpload = null;
    result.hidden = true;
    form.reset();
    setFileLabel();
    showStatus("文件已删除，原链接失效。");
  } catch (error) {
    showStatus(error.message || "删除失败。", true);
  } finally {
    deleteButton.disabled = false;
  }
});
