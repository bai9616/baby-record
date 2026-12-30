function backupNowSheet() {
  var c = backupCounts();
  openSheet("备份到手机",
    '<div class="field"><label>备份哪种</label></div>' +
    segHTML("bkKind", ["完整备份（文字+照片）", "轻备份（只有文字）"], "完整备份（文字+照片）") +
    '<div class="cell-list">' +
      cellPill("喂奶记录", c.feed + " 条", "含", "pill-done") +
      cellPill("尿布 / 睡眠", c.diaper + " 条 / " + c.sleep + " 段", "含", "pill-done") +
      cellPill("照片", c.photos + " 张，完整备份才有", "完整才含", "pill-plain") +
      cellPill("成长 / 里程碑 / 疫苗", c.growth + " 次 / " + c.milestones + " 个 / 已打 " +
        c.vaccines + " 针", "含", "pill-done") + "</div>" +
    '<label class="check-row"><input type="checkbox" id="bkFail"> 模拟导出失败（验提示）</label>' +
    '<button type="button" class="primary-btn" data-bk-do>生成备份文件</button>',
    function (box) {
      box.querySelector("[data-bk-do]").addEventListener("click", function () {
        if (box.querySelector("#bkFail").checked) {
          showToast("导出失败：存储空间不够？本机数据没动，腾点地方再试（输入还在）"); return;
        }
        var light = segVal("bkKind").indexOf("轻") === 0;
        var snap = snapshotAll();
        if (light) snap.photos = [];
        var kind = light ? "轻备份" : "完整备份";
        state.lastBackup = { date: TODAY, kind: kind,
          counts: countsFromSnap(snap, kind), snap: snap };
        if (!state.importFiles) state.importFiles = {};
        state.importFiles[kind] = JSON.parse(JSON.stringify(state.lastBackup));
        closeSheet(false); render();
        showToast(state.lastBackup.kind + "已生成：" + state.lastBackup.counts.total +
          " 条记录" + (light ? "（不含照片）"
            : "、" + state.lastBackup.counts.photos + " 张照片") + "（预览）");
      });
    });
}
