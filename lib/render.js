import { APP_VERSION } from "./config.js";
import { escapeHtml, formatSize } from "./page.js";
import { drivePath, formatDate, sortLink, typeLabel } from "./drive.js";

function headerHtml(user, skin) {
  const modernHref = skin === "modern" ? "/" : "/modern";
  const modernLabel = skin === "modern" ? "经典版" : "现代版";
  const current = user ? escapeHtml(user) : "未登录";
  return `<table class="header" width="100%" cellspacing="0" cellpadding="0">
<tr>
<td class="site-title">NINA Drive Lite</td>
<td class="header-right">当前用户：${current} | <a href="${modernHref}">${modernLabel}</a> | <a href="/logout">退出登录</a></td>
</tr>
</table>
<div class="header-line"></div>`;
}

function messageHtml(error, success) {
  let html = "";
  if (error) html += `<p class="error">${escapeHtml(error)}</p>`;
  if (success) html += `<p class="success">${escapeHtml(success)}</p>`;
  return html;
}

function loginHtml(state) {
  const setup = state.needsSetup;
  const action = setup ? "/setup" : "/login";
  const title = setup ? "创建首个账户" : "登录";
  return `<h1 class="page-title">${title}</h1>
<form action="${action}" method="post" accept-charset="UTF-8">
<input type="hidden" name="skin" value="${escapeHtml(state.skin)}">
<table class="form-table" cellspacing="0" cellpadding="4">
<tr><td>用户名</td><td><input type="text" name="username" maxlength="32"></td></tr>
<tr><td>密码</td><td><input type="password" name="password" maxlength="64"></td></tr>
<tr><td></td><td><input class="btn" type="submit" value="${setup ? "创建并登录" : "登录"}"></td></tr>
</table>
</form>
<p class="muted">未登录时不能查看或保存文件。账户和存储未就绪时，登录会失败，不会进入假会话。</p>`;
}

function breadcrumbHtml(state) {
  const parts = [`<a href="${escapeHtml(drivePath(state.skin, { sort: state.sort, dir: state.dir }))}">根目录</a>`];
  (state.chain || []).forEach((folder) => {
    parts.push(`<a href="${escapeHtml(drivePath(state.skin, { folder: folder.id, sort: state.sort, dir: state.dir }))}">${escapeHtml(folder.name)}</a>`);
  });
  return `<p class="breadcrumb">${parts.join(" / ")}</p>`;
}

function toolbarHtml(state) {
  const folder = escapeHtml(state.folder || "");
  const skin = escapeHtml(state.skin);
  return `<div class="toolbar">
<form id="upload-form" action="/upload" method="post" enctype="multipart/form-data" accept-charset="UTF-8">
<input type="hidden" name="folder" value="${folder}">
<input type="hidden" name="skin" value="${skin}">
<label for="file">选择文件</label>
<input id="file" type="file" name="file">
<input class="btn" type="submit" value="上传">
</form>
<form action="/mkdir" method="post" accept-charset="UTF-8">
<input type="hidden" name="folder" value="${folder}">
<input type="hidden" name="skin" value="${skin}">
<input type="text" name="name" maxlength="180" size="16">
<input class="btn" type="submit" value="新建文件夹">
</form>
<form id="delete-form" action="/delete" method="post" accept-charset="UTF-8">
<input type="hidden" name="folder" value="${folder}">
<input type="hidden" name="skin" value="${skin}">
<input type="hidden" name="confirm" value="0">
<input class="btn" type="submit" value="删除选中">
</form>
<form action="${escapeHtml(drivePath(state.skin, { folder: state.folder, q: state.q, sort: state.sort, dir: state.dir }))}" method="get">
<input class="btn" type="submit" value="刷新">
</form>
<form action="${state.skin === "modern" ? "/modern" : "/"}" method="get">
<input type="hidden" name="folder" value="${folder}">
<input type="text" name="q" value="${escapeHtml(state.q || "")}" size="16">
<input class="btn" type="submit" value="搜索文件">
</form>
<div class="progress" id="progress"><div class="progress-bar" id="progress-bar"></div></div>
</div>`;
}

function tableHtml(state) {
  const rows = (state.items || []).map((item, index) => {
    const nameHref = item.kind === "folder"
      ? drivePath(state.skin, { folder: item.id })
      : `/open?id=${encodeURIComponent(item.id)}&skin=${encodeURIComponent(state.skin)}`;
    const download = item.kind === "folder"
      ? "-"
      : `<a href="/api/file?id=${encodeURIComponent(item.id)}&download=1">下载</a>`;
    const rename = `<a href="/rename?id=${encodeURIComponent(item.id)}&skin=${encodeURIComponent(state.skin)}">重命名</a>`;
    const del = `<a href="/delete?id=${encodeURIComponent(item.id)}&folder=${encodeURIComponent(state.folder || "")}&skin=${encodeURIComponent(state.skin)}">删除</a>`;
    const zebra = index % 2 === 1 ? " alt" : "";
    return `<tr class="file-row${zebra}">
<td><input form="delete-form" type="checkbox" name="id" value="${escapeHtml(item.id)}"></td>
<td><a href="${escapeHtml(nameHref)}">${escapeHtml(item.name)}</a></td>
<td>${escapeHtml(typeLabel(item))}</td>
<td>${item.kind === "folder" ? "-" : escapeHtml(formatSize(item.size))}</td>
<td>${escapeHtml(formatDate(item.mtime || item.uploadedAt))}</td>
<td>${download} | ${rename} | ${del}</td>
</tr>`;
  }).join("");

  return `<table class="files" width="100%" cellspacing="0" cellpadding="0">
<tr class="head">
<th class="check"><input id="check-all" type="checkbox" title="全选"></th>
<th>${sortLink(state.skin, state, "name", "文件名称")}</th>
<th>${sortLink(state.skin, state, "type", "文件类型")}</th>
<th>${sortLink(state.skin, state, "size", "文件大小")}</th>
<th>${sortLink(state.skin, state, "mtime", "修改日期")}</th>
<th>操作</th>
</tr>
${rows || `<tr class="file-row"><td colspan="6">当前目录没有文件。</td></tr>`}
</table>`;
}

function footerHtml(state) {
  const usage = state.usage || { ready: false, used: 0, remaining: 0 };
  const used = usage.ready ? formatSize(usage.used) : "存储未配置";
  const remaining = usage.ready ? formatSize(usage.remaining) : "存储未配置";
  const modernHref = state.skin === "modern" ? "/" : "/modern";
  const modernLabel = state.skin === "modern" ? "切换至经典版" : "切换至现代版";
  return `<div class="footer">
当前目录文件数量：${Number(state.fileCount || 0)}　
当前目录文件总大小：${escapeHtml(formatSize(state.dirSize || 0))}　
已用存储空间：${escapeHtml(used)}　
剩余存储空间：${escapeHtml(remaining)}　
网站版本号：${escapeHtml(APP_VERSION)}　
<a href="${modernHref}">${modernLabel}</a>
</div>`;
}

export function renderDrive(state) {
  const css = state.skin === "modern" ? "/modern.css" : "/style.css";
  const body = `${messageHtml(state.error, state.success)}
${state.user ? "" : loginHtml(state)}
${toolbarHtml(state)}
${breadcrumbHtml(state)}
${tableHtml(state)}
${footerHtml(state)}`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>NINA Drive Lite</title>
<link rel="stylesheet" href="${css}">
<link rel="icon" href="/favicon.ico">
</head>
<body>
<div class="page">
${headerHtml(state.user, state.skin)}
${body}
</div>
<script src="/app.js"></script>
</body>
</html>`;
}

export function renderConfirm(state) {
  const css = state.skin === "modern" ? "/modern.css" : "/style.css";
  const ids = (state.ids || []).map((id) => `<input type="hidden" name="id" value="${escapeHtml(id)}">`).join("");
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<title>确认删除 · NINA Drive Lite</title>
<link rel="stylesheet" href="${css}">
</head>
<body>
<div class="page">
${headerHtml(state.user, state.skin)}
<h1 class="page-title">确认删除</h1>
<p class="error">确定删除选中的 ${Number(state.ids.length)} 个项目吗？此操作不能恢复。</p>
<form action="/delete" method="post" accept-charset="UTF-8">
<input type="hidden" name="folder" value="${escapeHtml(state.folder || "")}">
<input type="hidden" name="skin" value="${escapeHtml(state.skin)}">
<input type="hidden" name="confirm" value="1">
${ids}
<p><input class="btn" type="submit" value="确定删除"> <a href="${escapeHtml(drivePath(state.skin, { folder: state.folder }))}">取消</a></p>
</form>
</div>
</body>
</html>`;
}

export function renderRename(state) {
  const css = state.skin === "modern" ? "/modern.css" : "/style.css";
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<title>重命名 · NINA Drive Lite</title>
<link rel="stylesheet" href="${css}">
</head>
<body>
<div class="page">
${headerHtml(state.user, state.skin)}
<h1 class="page-title">重命名</h1>
${messageHtml(state.error, "")}
<form action="/rename" method="post" accept-charset="UTF-8">
<input type="hidden" name="id" value="${escapeHtml(state.item.id)}">
<input type="hidden" name="skin" value="${escapeHtml(state.skin)}">
<p>原名称：${escapeHtml(state.item.name)}</p>
<p>新名称：<input type="text" name="name" value="${escapeHtml(state.item.name)}" maxlength="180"></p>
<p><input class="btn" type="submit" value="保存"> <a href="${escapeHtml(drivePath(state.skin, { folder: state.item.parentId || "" }))}">取消</a></p>
</form>
</div>
</body>
</html>`;
}

export function renderOpen(state) {
  const css = state.skin === "modern" ? "/modern.css" : "/style.css";
  const item = state.item;
  const openPath = `/api/file?id=${encodeURIComponent(item.id)}`;
  const downloadPath = `${openPath}&download=1`;
  let preview = `<p>这种文件请下载后查看。</p>`;
  if (state.inline) {
    if (String(item.contentType || "").indexOf("image/") === 0) {
      preview = `<p><img src="${escapeHtml(openPath)}" alt="${escapeHtml(item.name)}"></p>`;
    } else if (String(item.contentType || "").indexOf("audio/") === 0) {
      preview = `<p><audio controls src="${escapeHtml(openPath)}"></audio></p>`;
    } else if (String(item.contentType || "").indexOf("video/") === 0) {
      preview = `<p><video controls src="${escapeHtml(openPath)}"></video></p>`;
    } else if (item.contentType === "application/pdf") {
      preview = `<p><iframe src="${escapeHtml(openPath)}" width="100%" height="480" title="${escapeHtml(item.name)}"></iframe></p>`;
    } else if (item.contentType === "text/plain") {
      preview = `<pre>${escapeHtml(state.text || "")}</pre>`;
    }
  }
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<title>${escapeHtml(item.name)} · NINA Drive Lite</title>
<link rel="stylesheet" href="${css}">
</head>
<body>
<div class="page">
${headerHtml(state.user, state.skin)}
<h1 class="page-title">${escapeHtml(item.name)}</h1>
<p>${escapeHtml(formatSize(item.size))}　<a href="${escapeHtml(downloadPath)}">下载</a>　<a href="${escapeHtml(drivePath(state.skin, { folder: item.parentId || "" }))}">返回目录</a></p>
${preview}
</div>
</body>
</html>`;
}
