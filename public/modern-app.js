(function () {
  function byId(id) {
    return document.getElementById(id);
  }

  function setProgress(pct) {
    var box = byId("progress");
    var bar = byId("progress-bar");
    if (box) box.className = "progress active";
    if (bar) bar.style.width = pct + "%";
  }

  function finishUpload(id, extra) {
    var done = new XMLHttpRequest();
    var payload = { id: id };
    done.open("PUT", "/api/upload?direct=1", true);
    done.setRequestHeader("Content-Type", "application/json");
    done.onreadystatechange = function () {
      var result;
      if (done.readyState !== 4) return;
      result = JSON.parse(done.responseText || "{}");
      if (done.status >= 400) {
        alert(result.error || "保存失败。");
        return;
      }
      window.location.href = result.share + (result.deleteToken ? "?deleteToken=" + encodeURIComponent(result.deleteToken) : "");
    };
    if (extra) {
      payload.uploadId = extra.uploadId;
      payload.parts = extra.parts;
    }
    done.send(JSON.stringify(payload));
  }

  function uploadMultipart(file, init) {
    var parts = [];
    var index = 0;
    function next() {
      var part;
      var start;
      var end;
      var blob;
      var put;
      if (index >= init.parts.length) {
        finishUpload(init.id, { uploadId: init.uploadId, parts: parts });
        return;
      }
      part = init.parts[index];
      start = index * init.partSize;
      end = Math.min(file.size, start + init.partSize);
      blob = file.slice(start, end);
      put = new XMLHttpRequest();
      put.open("PUT", part.url, true);
      put.onreadystatechange = function () {
        var etag;
        if (put.readyState !== 4) return;
        if (put.status >= 400) {
          alert("分片上传失败。");
          return;
        }
        etag = put.getResponseHeader("ETag") || "";
        parts.push({ partNumber: part.partNumber, etag: etag });
        index += 1;
        setProgress(Math.round((index / init.parts.length) * 100));
        next();
      };
      put.send(blob);
    }
    next();
  }

  function uploadDirect(file, folder) {
    var xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload?direct=1", true);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.onreadystatechange = function () {
      var init;
      var put;
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 400) {
        alert(xhr.responseText || "上传失败。");
        return;
      }
      init = JSON.parse(xhr.responseText);
      if (init.mode === "compat") {
        byId("upload-form").submit();
        return;
      }
      if (init.mode === "put") {
        put = new XMLHttpRequest();
        put.open("PUT", init.url, true);
        put.setRequestHeader("Content-Type", file.type || "application/octet-stream");
        put.upload.onprogress = function (event) {
          if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
        };
        put.onreadystatechange = function () {
          if (put.readyState !== 4) return;
          if (put.status >= 400) {
            alert("直传失败。");
            return;
          }
          finishUpload(init.id);
        };
        put.send(file);
        return;
      }
      if (init.mode === "multipart") {
        uploadMultipart(file, init);
        return;
      }
      alert("当前环境不能直传大文件。");
    };
    xhr.send(JSON.stringify({
      filename: file.name,
      size: file.size,
      type: file.type || "application/octet-stream",
      folder: folder || ""
    }));
  }

  var uploadForm = byId("upload-form");
  if (uploadForm && window.XMLHttpRequest && window.JSON) {
    uploadForm.onsubmit = function () {
      var fileInput = byId("file");
      var folderInput = uploadForm.folder;
      if (!fileInput || !fileInput.files || !fileInput.files.length) return true;
      if (fileInput.files[0].size <= 4 * 1024 * 1024) {
        setProgress(0);
        return true;
      }
      uploadDirect(fileInput.files[0], folderInput ? folderInput.value : "");
      return false;
    };
  }

  var drop = document.body;
  if (drop && window.FileReader) {
    drop.ondragover = function (event) {
      if (event.preventDefault) event.preventDefault();
    };
    drop.ondrop = function (event) {
      var files;
      if (event.preventDefault) event.preventDefault();
      files = event.dataTransfer && event.dataTransfer.files;
      if (!files || !files.length || !uploadForm) return;
      uploadDirect(files[0], uploadForm.folder ? uploadForm.folder.value : "");
    };
  }
})();
