const title = document.getElementById("title");
const metaEl = document.getElementById("meta");
const statusEl = document.getElementById("status");
const preview = document.getElementById("preview");
const openLink = document.getElementById("open-link");
const downloadLink = document.getElementById("download-link");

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

function fileIdFromPath() {
  const parts = location.pathname.split("/").filter(Boolean);
  if (parts[0] === "f" && parts[1]) return parts[1];
  return new URLSearchParams(location.search).get("id") || "";
}

function renderPreview(info) {
  preview.innerHTML = "";
  preview.hidden = true;
  if (!info.inline) return;

  if (info.contentType.startsWith("image/")) {
    const image = document.createElement("img");
    image.src = info.openPath;
    image.alt = info.name;
    preview.append(image);
    preview.hidden = false;
    return;
  }

  if (info.contentType.startsWith("audio/")) {
    const audio = document.createElement("audio");
    audio.src = info.openPath;
    audio.controls = true;
    preview.append(audio);
    preview.hidden = false;
    return;
  }

  if (info.contentType.startsWith("video/")) {
    const video = document.createElement("video");
    video.src = info.openPath;
    video.controls = true;
    preview.append(video);
    preview.hidden = false;
    return;
  }

  if (info.contentType === "application/pdf") {
    const frame = document.createElement("iframe");
    frame.src = info.openPath;
    frame.title = info.name;
    preview.append(frame);
    preview.hidden = false;
    return;
  }

  if (info.contentType === "text/plain") {
    const pre = document.createElement("pre");
    pre.textContent = "正在载入文本…";
    preview.append(pre);
    preview.hidden = false;
    fetch(info.openPath).then((response) => response.text()).then((text) => {
      pre.textContent = text;
    }).catch(() => {
      pre.textContent = "无法预览文本，请下载后查看。";
    });
  }
}

async function main() {
  const id = fileIdFromPath();
  if (!id) {
    title.textContent = "链接无效";
    showStatus("请使用完整的分享链接。", true);
    return;
  }

  try {
    const response = await fetch(`/api/meta?id=${encodeURIComponent(id)}`);
    const info = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(info.error || "无法打开这个文件。");

    document.title = `${info.name} · ninaiseri.asia`;
    title.textContent = info.name;
    metaEl.textContent = `${formatSize(info.size)} · ${info.inline ? "可在浏览器中打开" : "此类型将以下载方式提供"}`;
    openLink.href = info.openPath;
    downloadLink.href = info.downloadPath;
    downloadLink.hidden = false;
    if (info.inline) openLink.hidden = false;
    renderPreview(info);
    showStatus("");
  } catch (error) {
    title.textContent = "无法打开文件";
    showStatus(error.message || "无法打开这个文件。", true);
  }
}

main();
