function settingsHTML() {
  var stageFields = state.stage === "备孕"
    ? '<div class="form-row"><label for="setLmp">末次月经</label><input id="setLmp" type="date" value="' + state.stageData.lmp + '"></div>' +
      '<div class="form-row"><label for="setCycle">周期天数</label><input id="setCycle" type="number" value="' + state.stageData.cycle + '"></div>'
    : state.stage === "孕期"
      ? '<div class="form-row"><label for="setDue">预产期</label><input id="setDue" type="date" value="' + state.stageData.due + '"></div>'
      : '<div class="form-row"><label for="setBirth">出生日期</label><input id="setBirth" type="date" value="' + state.birth + '"></div>';
  return subShell("档案与设置", "settings", stageHeadline(),
    '<h2 class="sub-h" style="margin-top:16px">当前阶段</h2>' +
    '<div class="seg-tabs" role="group" aria-label="当前阶段">' +
      ["备孕", "孕期", "已出生"].map(function (st) {
        return '<button type="button" data-set-stage="' + st + '" aria-pressed="' + (state.stage === st) + '">' + st + "</button>";
      }).join("") + "</div>" +
    '<div class="form-list">' + stageFields + "</div>" +
    '<button type="button" class="primary-btn" data-save-stage>保存阶段</button>' +
    '<h2 class="sub-h">宝宝档案</h2><div class="cell-list">' +
      '<button type="button" class="cell-row" data-action="改昵称"><span class="cell-main">昵称</span><span class="cell-val">' + esc(state.babyName) + CHEV_R + "</span></button>" +
      '<button type="button" class="cell-row" data-action="改出生日期"><span class="cell-main">出生日期</span><span class="cell-val">' + state.birth + CHEV_R + "</span></button>" +
      '<button type="button" class="cell-row" data-action="改家里身份"><span class="cell-main">我是<span class="cell-sub">家里记的身份</span></span><span class="cell-val">' + state.role + CHEV_R + "</span></button>" +
      '<button type="button" class="cell-row" data-x="profile-extra"><span class="cell-main">性别 / 血型</span><span class="cell-val">' +
        esc(state.profileExtra.sex) + " · " + esc(state.profileExtra.blood) + CHEV_R + "</span></button>" +
    "</div>" +
    '<h2 class="sub-h">喂养与入口</h2><div class="cell-list">' +
      '<button type="button" class="cell-row" data-open-sheet="feedGuide"><span class="cell-main">喂养方式<span class="cell-sub">决定记录页入口顺序</span></span><span class="cell-val">' + (state.feedMode || "未选") + CHEV_R + "</span></button>" +
      '<button type="button" class="cell-row" data-open-sheet="preset"><span class="cell-main">快捷奶量预设</span><span class="cell-val">' + state.presets.join("/") + CHEV_R + "</span></button>" +
      '<button type="button" class="cell-row" data-open-sheet="entries"><span class="cell-main">记录页入口排序<span class="cell-sub">显示/隐藏 + 上移下移</span></span><span class="cell-val">' + CHEV_R + "</span></button>" +
    "</div>" +
    '<h2 class="sub-h">提醒</h2><div class="cell-list">' +
      cellToggle("夜间模式", "记录页右上角也能一键开关", state.night, "data-night-auto-toggle") +
      cellToggle("喂奶提醒", "隔太久没记，轻轻提醒一下", state.reminders.feed, 'data-reminder="feed"') +
      cellToggle("接种提醒", "打针前一天提醒带接种证", state.reminders.vaccine, 'data-reminder="vaccine"') +
    "</div>" +
    '<h2 class="sub-h">本机</h2><div class="cell-list">' +
      cellGoto("备份与恢复", "换手机前先备份", "backup") +
      '<button type="button" class="cell-row" data-x="import-file"><span class="cell-main">从文件导入备份<span class="cell-sub">轻/完整差异、完整性校验</span></span><span class="cell-val">' + CHEV_R + "</span></button>" +
      '<button type="button" class="cell-row" data-open-sheet="clearCache"><span class="cell-main">清理缓存' +
      '<span class="cell-sub">只清临时文件，不动记录和照片</span></span><span class="cell-val">' + CHEV_R + "</span></button>" +
      '<button type="button" class="cell-row" data-open-sheet="clearAll"><span class="cell-main">清除全部数据' +
      '<span class="cell-sub">记录和照片都删掉，删前先备份</span></span><span class="cell-val">' + CHEV_R + "</span></button>" +
    "</div>");
}

registerActions(["profile-extra"], function (act, v, el, e) {
  if (act === "profile-extra") {
    simpleSheet("性别 / 血型",
      '<div class="field"><label>性别</label></div>' + segHTML("pxSex", ["女", "男"], state.profileExtra.sex) +
      fieldHTML("血型（可留未填）", "pxBlood", state.profileExtra.blood) +
      '<button type="button" class="primary-btn" data-px-save>保存</button>',
      function (box) {
        box.querySelector("[data-px-save]").addEventListener("click", function () {
          state.profileExtra.sex = segVal("pxSex");
          state.profileExtra.blood = document.getElementById("pxBlood").value.trim() || "未填";
          closeSheet(false); render(); showToast("档案已保存");
        });
      });
  }
});
