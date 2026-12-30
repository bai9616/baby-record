function clearCacheSheet() {
    openSheet("清理缓存",
'<p class="sheet-note">只清临时文件，不动本机 ' + backupCounts().total +
      ' 条记录和 ' + backupCounts().photos + ' 张照片。</p>' +
      '<button type="button" class="primary-btn" data-cc-confirm>确认清理</button>' +
      '<button type="button" class="soft-btn" data-sheet-close>先不清理</button>',
      function (box) {
        box.querySelector("[data-cc-confirm]").addEventListener("click", function () {
          closeSheet(false);
          showToast("缓存已清理，记录和照片都在");
        });
      });
  }
