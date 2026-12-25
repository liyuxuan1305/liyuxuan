(function () {
  function byId(id) {
    return document.getElementById(id);
  }

  function setProgress(pct) {
    var bar = byId("progress-bar");
    if (bar) bar.style.width = pct + "%";
  }

  function uploadDirect(file, folder) {
    var xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads", true);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.onreadystatechange = function () {
      var init;
      var put;
      var done;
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
          done = new XMLHttpRequest();
          done.open("PUT", "/api/uploads", true);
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
          done.send(JSON.stringify({ id: init.id }));
        };
        put.send(file);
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
      if (fileInput.files[0].size <= 4 * 1024 * 1024) return true;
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
