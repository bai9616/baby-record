function historyDaysList() {
  var days = [];
  function add(d) { if (d && d < TODAY && days.indexOf(d) === -1) days.push(d); }
  DB.records.forEach(function (r) { if (r.scope === "family") add(r.date); });
  DB.photos.forEach(function (ph) { if ((ph.scope || "family") === "family") add(ph.date); });
  DB.growth.forEach(function (g) { if ((g.scope || "family") === "family") add(g.date); });
  DB.milestones.forEach(function (m) {
    if ((m.scope || "family") === "family" && m.done) add(m.date); });
  return days.sort().reverse();
}

function historyHTML() {
  var histRecs = DB.records.filter(function (r) { return r.scope === "family" && r.date < TODAY; }).length;
  var histPhotos = DB.photos.filter(function (ph) {
    return (ph.scope || "family") === "family" && ph.date < TODAY && !ph.private; }).length;
  var privPhotos = DB.photos.filter(function (ph) { return ph.private; }).length;
  var days = historyDaysList();
  var shownDays = state.historyShowAll ? days : days.slice(0, 8);
  var dayRows = shownDays.map(function (d) {
    var n = DB.records.filter(function (r) { return r.scope === "family" && r.date === d; }).length;
    var ph = DB.photos.filter(function (x) {
      return (x.scope || "family") === "family" && x.date === d && !x.private; }).length;
    var g = DB.growth.filter(function (x) {
      return (x.scope || "family") === "family" && x.date === d; }).length;
    var status = state.historyFailedDays[d] ? "（上次失败，可重试）"
      : state.historyWithdrawnDays[d] ? "（已撤回）"
      : state.historySharedDays[d]
        ? (state.historyShare ? "（已共享）" : "（已确认，总开关关着暂不显示）") : "";
    return '<label class="check-row"><input type="checkbox" data-x-change="hist-day" data-v="' + d + '"' +
      (state.historyDays[d] ? " checked" : "") + (canAdmin() ? "" : " disabled") + "> " + d +
      " · 记录 " + n + " 条 · 照片 " + ph + " 张" + (g ? " · 成长 " + g + " 次" : "") +
      (n === 0 && ph > 0 ? "（只有照片）" : "") + status + "</label>";
  }).join("");
  var selCount = Object.keys(state.historyDays).filter(function (d) { return state.historyDays[d]; }).length;
  var sharedCount = days.filter(function (d) { return historyDateVisible(d); }).length;
  var failedCount = Object.keys(state.historyFailedDays).filter(function (d) {
    return state.historyFailedDays[d]; }).length;
  return subShell("历史共享", "history", "加入家庭之前记的，默认只有自己看得见；逐日确认了才共享",
    '<div class="cell-list">' +
      cellToggle("允许共享以前的记录（总开关）",
        "打开只是允许，还要下面逐日确认；没确认的天家人看不到。以前记了 " + histRecs +
        " 条，已共享 " + sharedCount + " 天",
        state.historyShare, "data-history-share" + (canAdmin() ? "" : " disabled")) +
      cellToggle("把以前的照片也共享",
        "以前的照片 " + histPhotos + " 张，共享记录时照片单独确认" +
        (state.photoShare && !state.photoConfirmed ? "（还没确认，家人还看不到）" : ""),
        state.photoShare, "data-photo-share" + (canAdmin() ? "" : " disabled")) +
      cellPill("私人备注", "自己写的小备注永远不共享" +
        (privPhotos ? " · 只自己看的照片 " + privPhotos + " 张" : ""), "不共享", "pill-done") +
    "</div>" +
    (state.photoShare && !state.photoConfirmed
      ? '<button type="button" class="primary-btn" data-x="photo-confirm"' +
        (canAdmin() ? "" : " disabled") + '>确认共享照片（单独确认）</button>' : "") +
    '<div class="field"><label>共享哪一类</label></div>' +
    '<div class="seg-tabs" role="group" aria-label="共享类别">' +
    ["全部", "只记录", "只照片"].map(function (k) {
      return '<button type="button" data-x="share-kind" data-v="' + k + '" aria-pressed="' +
        (state.shareKind === k) + '"' + (canAdmin() ? "" : " disabled") + ">" + k + "</button>";
    }).join("") + "</div>" +
    '<h2 class="sub-h">按日选择<small>共 ' + days.length + " 天 · 已选 " + selCount +
    " 天" + (failedCount ? " · 失败 " + failedCount + " 天待重试" : "") + "</small></h2>" + dayRows +
    (days.length > 8
      ? '<button type="button" class="soft-btn" data-x="hist-more">' +
        (state.historyShowAll ? "收起，只看最近 8 天"
          : "展开全部 " + days.length + " 天（还有 " + (days.length - 8) + " 天）") +
        "</button>" : "") +
    '<div class="feed-tools"><button type="button" data-x="hist-all">选全部历史日</button>' +
    '<button type="button" data-x="hist-preview">预览家人能看到的</button>' +
    '<button type="button" data-x="hist-withdraw">撤回已选日共享</button></div>' +
    (failedCount
      ? '<button type="button" class="soft-btn" data-x="hist-retry">重试失败的 ' +
        failedCount + " 天</button>" : "") +
    '<button type="button" class="primary-btn" data-x="hist-confirm"' +
      (canAdmin() ? "" : " disabled") + '>在原机确认共享所选日</button>' +
    '<p class="note-line">' +
      (state.historyShare
        ? "总开关开着：只有逐日确认过的 " + sharedCount + " 天家人能看到，没确认/已撤回的看不到。"
        : "总开关关着：以前的都看不到；逐日确认后会自动打开总开关。") +
      (state.photoShare && state.photoConfirmed ? "照片也共享了。" : "照片还没共享，家人预览里看不到照片。") +
      (state.shareKind === "只照片" ? "当前只共享照片，记录不共享。"
        : state.shareKind === "只记录" ? "当前只共享记录，照片不共享。" : "") + "</p>");
}

registerActions(["hist-more", "photo-confirm", "share-kind", "hist-all", "hist-preview", "hist-withdraw", "hist-retry", "hist-confirm"], function (act, v, el, e) {
  if (act === "hist-more") { state.historyShowAll = !state.historyShowAll; render(); }
  else if (act === "photo-confirm") {
    if (!guardAdmin()) return;
    state.photoConfirmed = true; render();
    showToast("照片已单独确认共享，家人预览能看到照片了");
  }
  else if (act === "share-kind") {
    if (!guardAdmin()) return;
    state.shareKind = v; render();
    showToast("共享类别：" + v + (v === "只记录" ? "，照片不共享" : v === "只照片" ? "，成长里程碑不共享" : ""));
  }
  else if (act === "hist-all") {
    if (!guardAdmin()) return;
    historyDaysList().forEach(function (d) { state.historyDays[d] = true; });
    state.historyShowAll = true; render();
    showToast("已选全部 " + historyDaysList().length + " 个历史日");
  }
  else if (act === "hist-preview") {
    state.familyPreview = true; state.sub = null; state.page = "time"; render();
    showToast("家人预览中，按当前共享范围过滤");
  }
  else if (act === "hist-withdraw") {
    if (!guardAdmin()) return;
    var n = 0;
    Object.keys(state.historyDays).forEach(function (d) {
      if (state.historyDays[d] && state.historySharedDays[d] &&
          !state.historyWithdrawnDays[d]) {
        delete state.historySharedDays[d];
        state.historyWithdrawnDays[d] = true; n++;
      }
    });
    render();
    showToast(n ? "已撤回 " + n + " 天，家人预览立刻看不到（总开关开着也一样）"
      : "所选日还没共享过");
  }
  else if (act === "hist-retry") {
    if (!guardAdmin()) return;
    var failed = Object.keys(state.historyFailedDays).filter(function (d) {
      return state.historyFailedDays[d]; });
    if (!failed.length) { showToast("没有失败待重试的天"); return; }
    failed.forEach(function (d) {
      state.historySharedDays[d] = true;
      delete state.historyWithdrawnDays[d];
      delete state.historyFailedDays[d];
      state.historyDays[d] = true;
    });
    state.historyShare = true;
    render();
    showToast("失败的 " + failed.length + " 天已重试共享：" + failed.join("、"));
  }
  else if (act === "hist-confirm") {
    if (!guardAdmin()) return;
    var sel = Object.keys(state.historyDays).filter(function (d) { return state.historyDays[d]; });
    if (!sel.length) { showToast("先按日勾选要共享的天"); return; }
    simpleSheet("原机确认共享",
      '<p class="sheet-note">在原机确认把 ' + sel.length + " 天（" + sel.join("、") +
      "）共享给家人。取消不共享。</p>" +
      '<label class="check-row"><input type="checkbox" id="histFail"> 模拟部分失败（1天失败可重试）</label>' +
      '<button type="button" class="primary-btn" data-hist-do>确认共享</button>' +
      '<button type="button" class="soft-btn" data-sheet-close>取消</button>',
      function (box) {
        box.querySelector("[data-hist-do]").addEventListener("click", function () {
          var fail = box.querySelector("#histFail").checked;
          var failedDay = fail ? sel[sel.length - 1] : null;
          sel.forEach(function (d) {
            if (d === failedDay) { state.historyFailedDays[d] = true; return; }
            state.historySharedDays[d] = true;
            delete state.historyWithdrawnDays[d];
            delete state.historyFailedDays[d];
          });
          state.historyShare = true;
          closeSheet(false); render();
          showToast(failedDay ? "共享了 " + (sel.length - 1) + " 天，" + failedDay +
            " 失败（已标记，可点重试）" : "所选 " + sel.length + " 天已共享，家人预览能看到");
        });
      });
  }
});
