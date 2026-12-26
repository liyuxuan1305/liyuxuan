import { APP_VERSION, ANON_MAX_FILE_BYTES, COMPAT_MAX_FILE_BYTES, USER_MAX_FILE_BYTES } from "./config.js";
import { escapeHtml, formatSize } from "./page.js";
import { drivePath, formatDate, sortLink, typeLabel } from "./drive.js";

function headerHtml(user, skin) {
  const otherHref = skin === "modern" ? "/lite" : "/";
  const otherLabel = skin === "modern" ? "经典版" : "现代版";
  const title = skin === "modern" ? "NINA Drive" : "NINA Drive Lite";
  const current = user ? escapeHtml(user) : "未登录";
  const logout = user ? ` | <a href="/logout?skin=${encodeURIComponent(skin)}">退出登录</a>` : "";
  return `<table class="header" width="100%" cellspacing="0" cellpadding="0">
<tr>
<td class="site-title">${title}</td>
<td class="header-right">当前用户：${current} | <a href="${otherHref}">${otherLabel}</a>${logout}</td>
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
  const title = setup ? "创建首个账户" : "登录私人网盘";
  return `<h1 class="page-title">${title}</h1>
<form action="${action}" method="post" accept-charset="UTF-8">
<input type="hidden" name="skin" value="${escapeHtml(state.skin)}">
<table class="form-table" cellspacing="0" cellpadding="4">
<tr><td>用户名</td><td><input type="text" name="username" maxlength="32"></td></tr>
<tr><td>密码</td><td><input type="password" name="password" maxlength="64"></td></tr>
<tr><td></td><td><input class="btn" type="submit" value="${setup ? "创建并登录" : "登录"}"></td></tr>
</table>
</form>
<p class="muted">登录只用于私人文件管理。未登录也可以上传，并得到分享链接。</p>`;
}

function publicUploadHtml(state) {
  const maxMb = Math.floor((state.user ? USER_MAX_FILE_BYTES : ANON_MAX_FILE_BYTES) / (1024 * 1024));
  const compatMb = Math.floor(COMPAT_MAX_FILE_BYTES / (1024 * 1024));
  return `<h1 class="page-title">上传文件</h1>
<p>任何人都可以上传。上传成功后会得到分享链接，拿到链接的人可以打开或下载。</p>
<form id="upload-form" action="/upload" method="post" enctype="multipart/form-data" accept-charset="UTF-8">
<input type="hidden" name="skin" value="${escapeHtml(state.skin)}">
<input type="hidden" name="folder" value="${escapeHtml(state.folder || "")}">
<label for="file">选择文件</label>
<input id="file" type="file" name="file">
<input class="btn" type="submit" value="上传">
</form>
<p class="muted">普通表单上传最大 ${compatMb} MB。支持脚本的浏览器可上传更大文件，匿名最大 ${maxMb} MB。文件会保存到云端，不会只放在浏览器里。</p>
<div class="progress" id="progress"><div class="progress-bar" id="progress-bar"></div></div>`;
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
  const base = state.skin === "modern" ? "/" : "/lite";
  return `<div class="toolbar">
<form id="upload-form" action="/upload" method="post" enctype="multipart/form-data" accept-charset="UTF-8">
<input type="hidden" name="folder" value="${folder}">
<input type="hidden" name="skin" value="${skin}">
<label for="file">选择文件</label>
<input id="file" type="file" name="file"${state.skin === "modern" ? " multiple" : ""}>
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
<form action="${escapeHtml(drivePath(state.skin, { folder: state.folder, q: state.q, sort: state.sort, dir: state.dir, view: state.view }))}" method="get">
<input class="btn" type="submit" value="刷新">
</form>
<form action="${base}" method="get">
<input type="hidden" name="folder" value="${folder}">
<input type="text" name="q" value="${escapeHtml(state.q || "")}" size="16">
<input class="btn" type="submit" value="搜索文件">
</form>
<a href="${escapeHtml(drivePath(state.skin, { view: "favorites" }))}">收藏</a>
<a href="${escapeHtml(drivePath(state.skin, { view: "trash" }))}">回收站</a>
<div class="progress" id="progress"><div class="progress-bar" id="progress-bar"></div></div>
</div>`;
}

function tableHtml(state) {
  const rows = (state.items || []).map((item, index) => {
    const nameHref = item.kind === "folder"
      ? drivePath(state.skin, { folder: item.id })
      : (item.shareToken ? `/f/${encodeURIComponent(item.shareToken)}` : `/open?id=${encodeURIComponent(item.id)}&skin=${encodeURIComponent(state.skin)}`);
    const download = item.kind === "folder"
      ? "-"
      : `<a href="/api/file?id=${encodeURIComponent(item.id)}&download=1">下载</a>`;
    const rename = `<a href="/rename?id=${encodeURIComponent(item.id)}&skin=${encodeURIComponent(state.skin)}">重命名</a>`;
    const fav = `<a href="/favorite?id=${encodeURIComponent(item.id)}&skin=${encodeURIComponent(state.skin)}">${item.favorite ? "取消收藏" : "收藏"}</a>`;
    const del = state.view === "trash"
      ? `<a href="/restore?id=${encodeURIComponent(item.id)}&skin=${encodeURIComponent(state.skin)}">恢复</a> | <a href="/delete?id=${encodeURIComponent(item.id)}&purge=1&skin=${encodeURIComponent(state.skin)}">彻底删除</a>`
      : `<a href="/delete?id=${encodeURIComponent(item.id)}&folder=${encodeURIComponent(state.folder || "")}&skin=${encodeURIComponent(state.skin)}">删除</a>`;
    const zebra = index % 2 === 1 ? " alt" : "";
    return `<tr class="file-row${zebra}">
<td><input form="delete-form" type="checkbox" name="id" value="${escapeHtml(item.id)}"></td>
<td><a href="${escapeHtml(nameHref)}">${escapeHtml(item.name)}</a></td>
<td>${escapeHtml(typeLabel(item))}</td>
<td>${item.kind === "folder" ? "-" : escapeHtml(formatSize(item.size))}</td>
<td>${escapeHtml(formatDate(item.mtime || item.uploadedAt))}</td>
<td>${download} | ${rename} | ${fav} | ${del}</td>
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
  const otherHref = state.skin === "modern" ? "/lite" : "/";
  const otherLabel = state.skin === "modern" ? "切换至经典版" : "切换至现代版";
  return `<div class="footer">
当前目录文件数量：${Number(state.fileCount || 0)}　
当前目录文件总大小：${escapeHtml(formatSize(state.dirSize || 0))}　
已用存储空间：${escapeHtml(used)}　
剩余存储空间：${escapeHtml(remaining)}　
网站版本号：${escapeHtml(APP_VERSION)}　
<a href="${otherHref}">${otherLabel}</a>
</div>`;
}

function pageShell(state, title, body, script) {
  const css = state.skin === "modern" ? "/modern.css" : "/style.css";
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="${css}">
<link rel="icon" href="/favicon.ico">
</head>
<body>
<div class="page">
${headerHtml(state.user, state.skin)}
${body}
</div>
<script src="${script}"></script>
</body>
</html>`;
}

export function renderDrive(state) {
  const title = state.skin === "modern" ? "NINA Drive" : "NINA Drive Lite";
  const script = state.skin === "modern" ? "/modern-app.js" : "/app.js";
  let body = messageHtml(state.error, state.success);
  if (!state.ready) {
    body += `<p class="error">存储尚未配置，文件无法保存，也无法登录。请先接上 Cloudflare R2 和数据库。</p>`;
    body += publicUploadHtml(state);
    body += loginHtml(state);
  } else if (!state.user) {
    body += publicUploadHtml(state);
    body += loginHtml(state);
  } else {
    body += toolbarHtml(state);
    body += breadcrumbHtml(state);
    body += tableHtml(state);
  }
  body += footerHtml(state);
  return pageShell(state, title, body, script);
}

export function renderConfirm(state) {
  const ids = (state.ids || []).map((id) => `<input type="hidden" name="id" value="${escapeHtml(id)}">`).join("");
  const body = `<h1 class="page-title">确认删除</h1>
<p class="error">确定删除选中的 ${Number(state.ids.length)} 个项目吗？</p>
<form action="/delete" method="post" accept-charset="UTF-8">
<input type="hidden" name="folder" value="${escapeHtml(state.folder || "")}">
<input type="hidden" name="skin" value="${escapeHtml(state.skin)}">
<input type="hidden" name="confirm" value="1">
<input type="hidden" name="purge" value="${state.purge ? "1" : "0"}">
${ids}
<p><input class="btn" type="submit" value="确定删除"> <a href="${escapeHtml(drivePath(state.skin, { folder: state.folder }))}">取消</a></p>
</form>`;
  return pageShell(state, "确认删除", body, state.skin === "modern" ? "/modern-app.js" : "/app.js");
}

export function renderRename(state) {
  const body = `<h1 class="page-title">重命名</h1>
${messageHtml(state.error, "")}
<form action="/rename" method="post" accept-charset="UTF-8">
<input type="hidden" name="id" value="${escapeHtml(state.item.id)}">
<input type="hidden" name="skin" value="${escapeHtml(state.skin)}">
<p>原名称：${escapeHtml(state.item.name)}</p>
<p>新名称：<input type="text" name="name" value="${escapeHtml(state.item.name)}" maxlength="180"></p>
<p><input class="btn" type="submit" value="保存"> <a href="${escapeHtml(drivePath(state.skin, { folder: state.item.parentId || "" }))}">取消</a></p>
</form>`;
  return pageShell(state, "重命名", body, state.skin === "modern" ? "/modern-app.js" : "/app.js");
}

export function renderOpen(state) {
  const item = state.item;
  const sharePath = state.shareToken ? `/f/${encodeURIComponent(state.shareToken)}` : "";
  const share = state.shareUrl || sharePath;
  const openPath = state.shareToken
    ? `/api/file?share=${encodeURIComponent(state.shareToken)}&compat=1`
    : `/api/file?id=${encodeURIComponent(item.id)}`;
  const downloadPath = state.shareToken
    ? `/api/file?share=${encodeURIComponent(state.shareToken)}&download=1&compat=1`
    : `/api/file?id=${encodeURIComponent(item.id)}&download=1`;
  let preview = `<p>这种文件请下载后查看。</p>`;
  if (state.inline) {
    if (String(item.contentType || item.mime || "").indexOf("image/") === 0) {
      preview = `<p><img src="${escapeHtml(openPath)}" alt="${escapeHtml(item.name)}"></p>`;
    } else if (String(item.contentType || item.mime || "").indexOf("audio/") === 0) {
      preview = `<p><audio controls src="${escapeHtml(openPath)}"></audio></p>`;
    } else if (String(item.contentType || item.mime || "").indexOf("video/") === 0) {
      preview = `<p><video controls src="${escapeHtml(openPath)}"></video></p>`;
    } else if ((item.contentType || item.mime) === "application/pdf") {
      preview = `<p><iframe src="${escapeHtml(openPath)}" width="100%" height="480" title="${escapeHtml(item.name)}"></iframe></p>`;
    } else if ((item.contentType || item.mime) === "text/plain") {
      preview = `<pre>${escapeHtml(state.text || "")}</pre>`;
    }
  }
  const deleteForm = state.shareToken ? `<form action="/api/share" method="post" accept-charset="UTF-8">
<input type="hidden" name="share" value="${escapeHtml(state.shareToken)}">
<p>删除口令：<input type="text" name="deleteToken" maxlength="64"> <input class="btn" type="submit" value="删除这个文件"></p>
</form>` : "";
  const body = `<h1 class="page-title">${escapeHtml(item.name)}</h1>
<p>${escapeHtml(formatSize(item.size))}　<a href="${escapeHtml(downloadPath)}">下载</a>${share ? `　分享链接：<a href="${escapeHtml(share)}">${escapeHtml(share)}</a>` : ""}</p>
${state.deleteToken ? `<p class="success">请保存删除口令：${escapeHtml(state.deleteToken)}</p>` : ""}
${preview}
${deleteForm}`;
  return pageShell(state, item.name, body, state.skin === "modern" ? "/modern-app.js" : "/app.js");
}
