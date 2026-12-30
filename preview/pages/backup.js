function backupHTML() {
  var lb = state.lastBackup, c = backupCounts();
  return subShell("备份与恢复", "backup", "换手机、清缓存之前，先备份一次",
    '<div class="cell-list">' +
      (lb ? cellPill("上次备份", lb.date + " · " + (lb.kind || "备份") + " · " +
          countsFromSnap(lb.snap, lb.kind).total + " 条记录 · " +
          countsFromSnap(lb.snap, lb.kind).photos + " 张照片", "已备份", "pill-done")
        : cellPill("上次备份", "还没备份过", "待备份", "pill-todo")) +
      cellPill("本机现在有（当前账号个人+家庭）", c.total + " 条记录 · " + c.photos +
        " 张照片 · 成长 " + c.growth + " 次 · 里程碑 " + c.milestones + " 个",
        "当前", "pill-plain") +
    "</div>" +
    '<button type="button" class="primary-btn" data-open-sheet="backupNow">备份到手机</button>' +
    '<button type="button" class="soft-btn" data-open-sheet="restore">从备份恢复</button>' +
    '<button type="button" class="soft-btn" data-x="import-file">选择备份文件导入</button>' +
    '<button type="button" class="soft-btn" data-x="backup-copy">保存一份副本（模拟）</button>' +
    '<h2 class="sub-h">更安心</h2><div class="cell-list">' +
      cellGoto("加密备份", "设个密码再备份", "vault") + "</div>" +
    '<p class="note-line">轻备份只有文字、不含照片；完整备份文字+照片。导入前会先校验完整性，坏文件会提示、不动本机数据。</p>');
}

registerActions(["import-file", "backup-copy"], function (act, v, el, e) {
  if (act === "import-file") {
    var files = state.importFiles || {};
    function fileLine(kind) {
      var f = files[kind];
      if (!f) return cellPill(kind + "文件", "还没有这个文件，先备份一次", "无", "pill-todo");
      var fc = countsFromSnap(f.snap, kind);
      return cellPill(kind + "文件", f.date + " · " + fc.total + " 条记录 · " +
        fc.photos + " 张照片 · 成长 " + fc.growth + " 次", "可选", "pill-plain");
    }
    simpleSheet("选择备份文件导入",
      '<p class="sheet-note">选哪个文件就用哪个文件恢复，不会拿本机现在的数凑。' +
      "轻备份恢复不替换本机照片；损坏文件校验不过、不写任何数据。</p>" +
      '<div class="cell-list">' + fileLine("完整备份") + fileLine("轻备份") +
      cellPill("损坏的文件", "完整性校验会拦下", "模拟", "pill-todo") + "</div>" +
      segHTML("impKind", ["完整备份", "轻备份", "损坏文件"], "完整备份") +
      '<button type="button" class="primary-btn" data-imp-do>校验并导入所选文件</button>',
      function (box) {
        box.querySelector("[data-imp-do]").addEventListener("click", function () {
          var kind = segVal("impKind");
          if (kind === "损坏文件") {
            showToast("完整性校验没过：文件损坏，已取消导入，本机数据没动"); return;
          }
          var file = (state.importFiles || {})[kind];
          if (!file) { showToast("还没有" + kind + "文件，先备份一次"); return; }
          state.restoreSource = JSON.parse(JSON.stringify(file));
          closeSheet(false); restoreSheet();
          showToast(kind + "文件校验通过，先看恢复差异" +
            (kind === "轻备份" ? "（不含照片，不替换本机照片）" : ""));
        });
      });
  }
  else if (act === "backup-copy") {
    copyText("小陶罐备份副本（模拟）" + TODAY + " " + backupCounts().total + "条",
      "副本已保存（模拟，内容已复制）");
  }
});
