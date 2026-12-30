function careHTML() {
  var tabs = ["交接", "提醒", "报告"].map(function (t) {
    return '<button type="button" data-care-tab="' + t + '" aria-pressed="' +
      (state.careTab === t) + '">' + t + "</button>";
  }).join("");
  var sum = summaryOf(state.sharedMode, TODAY);
  var lf = sum.lastFeed, ld = sum.lastDiaper;
  var body = "";
  if (state.careTab === "交接") {
    var nextText = "";
    if (lf) {
      var nm = (parseInt(lf.time.slice(0, 2), 10) * 60 + parseInt(lf.time.slice(3), 10) + 180) % 1440;
      nextText = "，下次大概 " + Math.floor(nm / 60) + ":" + (nm % 60 < 10 ? "0" : "") + (nm % 60);
    }
    body = '<div class="cell-list">' +
      cellPill("上次喂奶",
        lf ? lf.time + " 喝了 " + (lf.kind === "亲喂" ? "亲喂 " + (lf.minutes || 0) + " 分钟"
          : lf.amount == null && !lf.items ? "量未知" : feedMl(lf) + "ml") + nextText : "还没记过喂奶",
        lf ? agoShort(lf) : "—", "pill-plain") +
      cellPill(state.sleeping ? "正在睡觉" : "没在睡觉",
        state.sleeping ? state.sleepStart + " 睡着的（" + state.sleepOwner + "记的），别吵醒" : "醒着呢，可以陪玩",
        state.sleeping ? "已睡 " + fmtDur(ongoingSleepMin()) : "醒着", "pill-plain") +
      cellPill("尿布", "今天换了 " + sum.diaperCount + " 次" + (ld ? "，最后一次 " + ld.time + " " + ld.kind : ""),
        ld ? agoShort(ld) : "还没记", "pill-done") +
      (state.handover ? cellPill("交接留言", state.handover, "家人可见", "pill-plain") : "") +
      "</div>" +
      '<h2 class="sub-h">待办<small>完成 / 稍后</small></h2><div class="cell-list">' +
      state.todos.map(function (t, i) {
        return '<div class="cell-row"><span class="cell-main">' + esc(t.t) +
          '<span class="cell-sub">' + esc(t.s) + (t.snoozed ? " · 已稍后到 " + t.snoozed : "") + '</span></span>' +
          '<span class="approve-btns"><button type="button" class="e-btn" data-x="todo-done" data-v="' + i + '"' +
          roAttr() + '>' + (t.done ? "撤销完成" : "完成") + '</button>' +
          '<button type="button" class="e-btn" data-x="todo-snooze" data-v="' + i + '"' + roAttr() + '>稍后</button></span></div>';
      }).join("") + "</div>" +
      '<button type="button" class="soft-btn" data-action="写一句交接"' + roAttr() + '>写一句交接</button>' +
      '<button type="button" class="soft-btn" data-goto="record">回记录页看明细</button>' +
      '<p class="note-line">你现在的身份：' + state.role + " · " +
      (state.sharedMode === "family" ? shareModeNote() : "个人记录，家人看不到") +
      "。私人备注和吸奶记录永远只自己看。</p>";
  } else if (state.careTab === "提醒") {
    body = '<div class="cell-list">' +
      cellToggle("喂奶提醒", "隔太久没记就提醒", state.reminders.feed, 'data-reminder="feed"') +
      cellToggle("维生素 D", "每天上午提醒一次", state.reminders.vitD, 'data-reminder="vitD"') +
      cellToggle("接种提醒", "打针前一天提醒", state.reminders.vaccine, 'data-reminder="vaccine"') +
      "</div>" +
      '<button type="button" class="soft-btn" data-open-sheet="reminder">加一条提醒 / 停用已有</button>' +
      '<p class="note-line">和档案与设置里的提醒开关是同一份，改哪边都一样。</p>';
  } else {
    var isWeek = state.carePeriod === "周报";
    var endMs = dateMs(TODAY) + state.careOffset * (isWeek ? 7 : 1) * 86400000;
    var days = isWeek ? 7 : 1, tot = { feed: 0, count: 0, diaper: 0, sleep: 0 };
    for (var i = days - 1; i >= 0; i--) {
      var dt = new Date(endMs - i * 86400000);
      var ds = dt.getFullYear() + "-" + (dt.getMonth() + 1 < 10 ? "0" : "") + (dt.getMonth() + 1) +
        "-" + (dt.getDate() < 10 ? "0" : "") + dt.getDate();
      var s2 = summaryOf(state.sharedMode, ds);
      tot.feed += s2.feedTotal; tot.count += s2.feedCount;
      tot.diaper += s2.diaperCount; tot.sleep += s2.sleepMin;
    }
    function localStr(ms) {
      var dt2 = new Date(ms);
      return dt2.getFullYear() + "-" + (dt2.getMonth() + 1 < 10 ? "0" : "") +
        (dt2.getMonth() + 1) + "-" + (dt2.getDate() < 10 ? "0" : "") + dt2.getDate();
    }
    var endStr = localStr(endMs);
    var startStr = localStr(endMs - (days - 1) * 86400000);
    body = '<div class="seg-tabs" role="group" aria-label="报告周期">' +
      ["日报", "周报"].map(function (p) {
        return '<button type="button" data-x="care-period" data-v="' + p +
          '" aria-pressed="' + (state.carePeriod === p) + '">' + p + "</button>";
      }).join("") + "</div>" +
      '<div class="cal-head" style="margin-top:12px"><button type="button" class="link" data-x="care-prev">上一' +
      (isWeek ? "周" : "天") + '</button><span>' + (isWeek
        ? "周报 " + startStr + " 至 " + endStr : "日报 " + endStr) + '</span>' +
      '<button type="button" class="link" data-x="care-next"' + (state.careOffset >= 0 ? " disabled" : "") +
      '>下一' + (isWeek ? "周" : "天") + "</button></div>" +
      '<div class="stat-row">' +
      '<div class="stat-item"><div class="lbl">' + (isWeek ? "7天奶量" : "当天奶量") + '</div><div class="val">' +
        tot.feed.toLocaleString("en-US") + ' <small>ml</small></div></div>' +
      '<div class="stat-item"><div class="lbl">日均睡眠</div><div class="val">' +
        fmtDur(Math.round(tot.sleep / days)) + '</div></div>' +
      '<div class="stat-item"><div class="lbl">尿布</div><div class="val">' + tot.diaper + ' <small>次</small></div></div></div>' +
      '<p class="note-line">共喂奶 ' + tot.count + " 次。来源：" +
      (isWeek ? startStr + " 至 " + endStr + " 共 7 天" : endStr + " 当天") +
      "的" + (state.sharedMode === "family" ? "家庭" : "个人") +
      "记录，和标题是同一周期。报告只看家里记的数，不当体检结论。</p>" +
      '<button type="button" class="soft-btn" data-x="care-source" data-v="' + endStr +
      '">回记录页看来源明细（' + endStr + "）</button>";
  }
  return subShell("交接提醒报告", "care", "换人带娃、怕忘事、想看近况，都在这",
    '<div class="seg-tabs" role="group" aria-label="交接提醒报告切换">' + tabs + "</div>" + body);
}

registerActions(["care-source", "todo-done", "todo-snooze", "care-period", "care-prev", "care-next"], function (act, v, el, e) {
  if (act === "care-source") {
    var parts = String(v).split("-");
    state.recMonth = parseInt(parts[1], 10); state.recDay = parseInt(parts[2], 10);
    state.sub = null; state.page = "record"; state.version = "redesign"; render();
    showToast("来源明细：" + v + "（和报告同一周期）");
  }
  else if (act === "todo-done") {
    if (!guardWrite()) return;
    var t = state.todos[+v]; t.done = !t.done; render();
    showToast(t.done ? "已完成：" + t.t : "撤销完成：" + t.t);
  }
  else if (act === "todo-snooze") {
    if (!guardWrite()) return;
    var t2 = state.todos[+v]; t2.snoozed = "1小时后"; t2.done = false; render();
    showToast("已稍后：" + t2.t + "，1小时后再提醒");
  }
  else if (act === "care-period") { state.carePeriod = v; state.careOffset = 0; render(); }
  else if (act === "care-prev") { state.careOffset -= 1; render(); }
  else if (act === "care-next") { if (state.careOffset < 0) state.careOffset += 1; render(); }
});
