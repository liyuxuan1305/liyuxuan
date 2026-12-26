(function () {
  function byId(id) {
    return document.getElementById(id);
  }

  function each(list, fn) {
    var i;
    for (i = 0; i < list.length; i += 1) fn(list[i], i);
  }

  try {
    var checkAll = byId("check-all");
    if (checkAll) {
      checkAll.onclick = function () {
        var boxes = document.getElementsByName("id");
        each(boxes, function (box) {
          box.checked = checkAll.checked;
          var row = box.parentNode && box.parentNode.parentNode;
          if (row && row.className.indexOf("file-row") !== -1) {
            row.className = box.checked ? row.className.replace(" selected", "") + " selected" : row.className.replace(" selected", "");
          }
        });
      };
    }

    var deleteForm = byId("delete-form");
    if (deleteForm) {
      deleteForm.onsubmit = function () {
        var boxes = document.getElementsByName("id");
        var count = 0;
        each(boxes, function (box) {
          if (box.checked) count += 1;
        });
        if (!count) {
          alert("请先选择要删除的项目。");
          return false;
        }
        if (!confirm("确定删除选中的 " + count + " 个项目吗？")) return false;
        deleteForm.confirm.value = "1";
        return true;
      };
    }

    var uploadForm = byId("upload-form");
    var bar = byId("progress-bar");
    if (uploadForm && bar && window.XMLHttpRequest && window.FormData) {
      uploadForm.onsubmit = function () {
        var fileInput = byId("file");
        var file;
        var xhr;
        if (!fileInput || !fileInput.files || !fileInput.files.length) return true;
        file = fileInput.files[0];
        if (file.size <= 4 * 1024 * 1024) {
          xhr = new XMLHttpRequest();
          if (!xhr.upload) return true;
          xhr.open("POST", uploadForm.action, true);
          if (byId("progress")) byId("progress").className = "progress active";
          xhr.upload.onprogress = function (event) {
            if (!event.lengthComputable) return;
            bar.style.width = Math.round((event.loaded / event.total) * 100) + "%";
          };
          xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (xhr.responseURL) {
              window.location.href = xhr.responseURL;
              return;
            }
            window.location.href = "/lite";
          };
          xhr.send(new FormData(uploadForm));
          return false;
        }
        return true;
      };
    }
  } catch (err) {
    // Keep the plain form flow if enhancement fails.
  }
})();
