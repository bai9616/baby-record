function homeHTML() {
  var sum = summaryOf(state.sharedMode, TODAY);
  var leftTodos = state.todos.filter(function (t) { return !t.done; }).length;
  var head = stageHeadline() + " · " +
    (state.sharedMode === "family" ? familyTogetherText() : "个人记录，只自己看");
  var body = "";
  if (state.stage === "备孕") {
    body = '<div class="cell-list">' +
      cellPill("叶酸", state.folicDone ? "今天吃过了" : "每天一片，备孕期坚持", state.folicDone ? "已完成" : "还没吃",
        state.folicDone ? "pill-done" : "pill-todo") +
      cellPill("末次月经", state.stageData.lmp + " · 周期 " + state.stageData.cycle + " 天", "推算", "pill-plain") +
      "</div>" +
      '<button type="button" class="primary-btn" data-x="folic">' + (state.folicDone ? "叶酸已吃，撤销" : "记叶酸已吃") + "</button>" +
      '<button type="button" class="soft-btn" data-goto="settings">改末次月经 / 周期</button>';
  } else if (state.stage === "孕期") {
    var bag = ["证件包", "宝宝衣服", "产褥垫", "吸奶器"];
    body = '<div class="cell-list">' +
      cellPill("预产期", state.stageData.due, stageHeadline().split("·")[1] || "", "pill-plain") +
      cellPill("喂养方式", state.feedMode ? "已预选：" + state.feedMode : "还没选，出生前先想想",
        state.feedMode || "待选", state.feedMode ? "pill-done" : "pill-todo") + "</div>" +
      '<h2 class="sub-h">待产包<small>已备 ' +
      bag.filter(function (b) { return state.bagDone[b]; }).length + " / " + bag.length +
      ' · 点一项切换</small></h2><div class="cell-list">' +
      bag.map(function (b) {
        return '<button type="button" class="cell-row" data-x="bag" data-v="' + b + '">' +
          '<span class="cell-main">' + b + '</span><span class="pill ' +
          (state.bagDone[b] ? "pill-done" : "pill-todo") + '">' +
          (state.bagDone[b] ? "备好了" : "还没备") + "</span></button>";
      }).join("") + "</div>" +
      '<button type="button" class="soft-btn" data-open-sheet="feedGuide">预选喂养方式</button>' +
      '<button type="button" class="soft-btn" data-goto="settings">改预产期</button>';
  } else {
    var visPhotos = DB.photos.filter(photoVisible).length;
    body = '<div class="stat-row">' +
      '<div class="stat-item"><div class="lbl">喂奶</div><div class="val">' + sum.feedTotal + ' <small>ml</small></div></div>' +
      '<div class="stat-item"><div class="lbl">尿布</div><div class="val">' + sum.diaperCount + ' <small>次</small></div></div>' +
      '<div class="stat-item"><div class="lbl">睡眠</div><div class="val">' + fmtDur(sum.sleepMin) + '</div></div></div>' +
      '<p class="note-line">' + lastFeedLine(state.sharedMode, TODAY) + '</p>' +
      vaccineCardHTML("，记得带接种证") +
      '<h2 class="sub-h">常用</h2><div class="quick-grid">' +
      '<button type="button" class="quick-tile" data-goto="record"><span style="color:#a44230">' + BOTTLE_SVG + '</span><div class="qt">记一笔</div><div class="qs">喂奶 · 尿布 · 睡眠</div></button>' +
      '<button type="button" class="quick-tile" data-goto="growth"><span style="color:#2e6b57">' + SPROUT_SVG + '</span><div class="qt">成长</div><div class="qs">身高体重 · 里程碑</div></button>' +
      '<button type="button" class="quick-tile" data-goto="moments"><span style="color:#a44230">' + SPROUT_SVG + '</span><div class="qt">成长时光</div><div class="qs">照片 ' + visPhotos + ' 张，按天收好</div></button>' +
      '<button type="button" class="quick-tile" data-goto="care"><span style="color:#5b5496">' + MOON_SVG + '</span><div class="qt">交接提醒</div><div class="qs">换人带娃先看这里</div></button></div>';
  }
  return subShell(state.stage === "已出生" ? state.babyName + "今天" : "首页", "home", head,
    body +
    '<h2 class="sub-h">今天待办<small>还剩 ' + leftTodos + ' 件 · 点一条完成' +
    (canWrite() ? "" : " · 只读不能改") + '</small></h2><div class="cell-list">' +
    state.todos.map(function (t, i) {
      return '<button type="button" class="cell-row" data-home-todo="' + i + '"' + roAttr() + '>' +
        '<span class="cell-main">' + esc(t.t) + '<span class="cell-sub">' + esc(t.s) + "</span></span>" +
        '<span class="pill ' + (t.done ? "pill-done" : "pill-todo") + '">' +
        (t.done ? "已完成" : "还没做") + "</span></button>";
    }).join("") + "</div>");
}

registerActions(["folic", "bag"], function (act, v, el, e) {
  if (act === "folic") { state.folicDone = !state.folicDone; render();
    showToast(state.folicDone ? "叶酸已记" : "叶酸撤销了"); }
  else if (act === "bag") {
    state.bagDone[v] = !state.bagDone[v]; render();
    var bagItems = ["证件包", "宝宝衣服", "产褥垫", "吸奶器"];
    showToast(v + (state.bagDone[v] ? "备好了" : "还没备") + "，待产包已备 " +
      bagItems.filter(function (b) { return state.bagDone[b]; }).length + " / 4");
  }
});
