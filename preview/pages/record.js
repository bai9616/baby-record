function recordHTML() {
  function chips(group, cls, items) {
    return items.map(function (label) {
      return '<button type="button" class="chip ' + cls + '" data-chip="' + group +
        '" data-value="' + label + '"' + roAttr() + ' aria-pressed="false">' + label + "</button>";
    }).join("");
  }
  var sum = summaryOf(state.sharedMode, TODAY);
  var lf = sum.lastFeed;
  return (
    '<div class="mpage">' +
      '<div class="rec-head">' +
        "<div><h1 class=\"big-title\">记录</h1>" +
          '<button type="button" class="rec-date" data-open-sheet="pickDate">' + (state.recDay === 29 ? "今天 · " : "") + recDateStr() + CHEV_D + "</button></div>" +
        '<div class="rec-head-btns">' +
          '<button type="button" class="link" data-action="家庭">家庭</button>' +
          '<button type="button" class="pill-add" data-open-sheet="backfill"' + roAttr() + '>+ 补录</button>' +
        "</div>" +
      "</div>" +
      '<div class="rec-sub"><span>' + state.babyName + ' · ' + ageText(TODAY) + ' · ' + (canWrite() ? "可记录" : "家庭只读，只能看") + '</span>' +
        '<button type="button" class="link" data-action="刷新">刷新</button></div>' +

      '<section class="rec-card">' +
        '<div class="card-head"><span class="card-title">今日汇总</span>' +
          '<button type="button" class="link" data-open-sheet="detail" data-tab="feed">查看详情' + CHEV_R_SM + "</button></div>" +
        '<div class="sum-grid">' +
          '<div class="sum-tile tile-feed"><div class="lbl">喂奶</div><div class="val">' + sum.feedTotal + ' <small>ml</small></div></div>' +
          '<div class="sum-tile tile-diaper"><div class="lbl">尿布</div><div class="val">' + sum.diaperCount + ' <small>次</small></div></div>' +
          '<div class="sum-tile tile-sleep"><div class="lbl">睡眠</div><div class="val">' + fmtDurLong(sum.sleepMin) + '</div></div>' +
        "</div>" +
        '<div class="last-feed">' + (lf
          ? '上次喂奶 · ' + lf.date + ' ' + lf.time + ' · ' + (lf.kind === "亲喂" ? "亲喂 " + (lf.minutes || 0) + " 分钟" : lf.kind + ' · ' + (lf.amount || 0) + ' mL') + '<br>' +
            '<span class="dim">' + agoText(lf) + '</span>'
          : '还没记过喂奶') + '</div>' +
      "</section>" +

      '<section class="rec-card">' +
        '<div class="card-head"><span class="card-title"><span class="drag" aria-hidden="true">⠿</span>快捷睡眠</span>' +
          '<span class="card-hint" data-sleep-hint>' + (state.sleeping ? "已睡 " + fmtDurLong(ongoingSleepMin()) : "还没开始睡") + '</span></div>' +
        '<button type="button" class="sleep-btn" data-sleep' + roAttr() + ' aria-pressed="' + state.sleeping + '"><span aria-hidden="true">🌙</span><span data-sleep-word>' + (state.sleeping ? "结束睡眠" : "开始睡眠") + '</span></button>' +
      "</section>" +

      '<section class="rec-card">' +
        '<div class="card-head"><span class="card-title"><span class="drag" aria-hidden="true">⠿</span>快捷喂奶<span class="feed-ml">ml</span></span>' +
          '<span class="card-hint">今天 ' + sum.feedCount + ' 次</span></div>' +
        '<div class="chip-row">' + chips("feed", "chip-feed", state.presets.map(String)) + "</div>" +
        '<div class="feed-links">' +
          '<button type="button" data-action="近7天参考">近7天参考</button>' +
          '<button type="button" data-action="自定义奶量">自定义奶量</button>' +
          '<button type="button" data-action="改预设">改预设</button>' +
        "</div>" +
      "</section>" +

      '<section class="rec-card">' +
        '<div class="card-head"><span class="card-title"><span class="drag" aria-hidden="true">⠿</span>快捷尿布</span>' +
          '<span class="card-hint">今天 ' + sum.diaperCount + ' 次</span></div>' +
        '<div class="chip-row">' + chips("diaper", "chip-diaper", ["尿湿", "便便", "混合"]) + "</div>" +
      "</section>" +

      '<div class="rec-foot">' +
        '<button type="button" class="manual" data-open-sheet="batch"' + roAttr() + '>手动批量补录喂奶</button>' +
        '<button type="button" class="more" data-action="更多">更多' + CHEV_D + "</button>" +
      "</div>" +
    "</div>"
  );
}

function nightPillHTML() {
  return '<button type="button" class="night-pill" data-night-pill aria-pressed="' + state.night +
    '" aria-label="' + (state.night ? "关掉夜间模式" : "打开夜间模式") + '">' + MOON_SVG + "夜间模式</button>";
}

function rRecordHTMLBase() {
  function chips(group, cls, items) {
    return items.map(function (label) {
      return '<button type="button" class="r-chip ' + cls + '" data-chip="' + group +
        '" data-value="' + label + '"' + roAttr() + ' aria-pressed="false">' + label + "</button>";
    }).join("");
  }
  var isToday = state.recDay === 29;
  var dateLabel = isToday ? "今天 · " + TODAY : recDateStr();
  var sum = summaryOf(state.sharedMode, recDateStr());
  var todaySum = summaryOf(state.sharedMode, TODAY);
  var lf = sum.lastFeed, ld = sum.lastDiaper;
  var wk = weekStats(state.sharedMode);
  var weekAvg = Math.round(wk.feedTotal / 7);
  var perFeed = wk.feedCount ? Math.round(wk.feedTotal / wk.feedCount) : 0;
  var html = '<div class="r-page">' +
    '<div class="r-headrow"><h1 class="r-title">记录</h1>' +
      '<span class="head-actions">' + nightPillHTML() +
      '<button type="button" class="r-add" data-open-sheet="backfill"' + roAttr() + '>+ 补录</button></span></div>' +
    '<div class="r-sub"><button type="button" class="r-date" data-open-sheet="pickDate">' +
      dateLabel + CHEV_D + "</button> · " +
      (state.sharedMode === "family"
        ? (state.familyReadonly ? "家庭记录 · 只读，只能看" : familyTogetherText())
        : "个人记录，只自己看") + "</div>" +
    '<div class="mode-row"><span class="mode-seg" role="group" aria-label="个人或家庭记录">' +
      '<button type="button" data-shared-mode="personal" aria-pressed="' + (state.sharedMode === "personal") + '">个人记录</button>' +
      '<button type="button" data-shared-mode="family" aria-pressed="' + (state.sharedMode === "family") + '">家庭记录</button></span>' +
      (state.sharedMode === "family"
        ? '<button type="button" class="ro-toggle" data-family-readonly aria-pressed="' + state.familyReadonly + '">只读</button>'
        : "") +
      '<span class="mode-note">' + (state.sharedMode === "family"
        ? (state.familyReadonly ? "只读中，不能记" : "家人能看到新记的")
        : "家人看不到") + "</span></div>" +
    (state.sharedMode === "family" && state.familyReadonly
      ? '<div class="readonly-bar"><span>家庭只读：只能看，不能记。关掉只读再记。</span>' +
        '<button type="button" data-family-readonly>关掉只读</button></div>' : "") +
    (state.sharedMode === "family" && pendingCount() > 0
      ? '<div class="pending-bar"><span>有 ' + pendingCount() + ' 条还没传给家人，网络好了会自动传。</span>' +
        '<button type="button" data-pending-retry>现在重试</button></div>' : "") +
    '<div class="r-sum-head"><span class="t">' + (isToday ? "今日汇总" : "当日汇总") + "</span>" +
      '<button type="button" data-open-sheet="detail" data-tab="feed">查看详情' + CHEV_R_SM + "</button></div>" +
    '<div class="r-sum">' +
      '<button type="button" class="r-sum-item" data-open-sheet="detail" data-tab="feed" aria-label="看喂奶详情">' +
        '<div class="lbl">喂奶</div>' +
        '<div class="val"><span data-sum-feed>' + sum.feedTotal + '</span> <small>ml</small></div></button>' +
      '<button type="button" class="r-sum-item" data-open-sheet="detail" data-tab="diaper" aria-label="看尿布详情">' +
        '<div class="lbl">尿布</div>' +
        '<div class="val"><span data-sum-diaper>' + sum.diaperCount + '</span> <small>次</small></div></button>' +
      '<button type="button" class="r-sum-item" data-open-sheet="detail" data-tab="sleep" aria-label="看睡眠详情">' +
        '<div class="lbl">睡眠</div>' +
        '<div class="val sleep">' + fmtDur(sum.sleepMin) + '</div></button>' +
    "</div>" +
    '<div class="r-last">' + lastFeedLine(state.sharedMode, recDateStr()) + '</div>' +
    /* 六个可排序区块单独装进 .r-blocks：上面的标题/日期/切换/待传/汇总不参与排序 */
    '<div class="r-blocks">';

  if (state.showSec.todo) {
    html += '<section class="r-section" data-sec="todo">' +
      '<div class="r-section-head"><span class="r-section-title">今日待办<small>还剩 ' +
        state.todos.filter(function (t) { return !t.done; }).length + ' 件</small></span>' +
        '<button type="button" class="add-line-btn" data-open-sheet="reminder"' + roAttr() + '>+ 加提醒</button></div>' +
      '<div class="todo-list">' + state.todos.map(function (t, i) {
        return '<button type="button" class="todo-row' + (t.done ? " done" : "") +
          '" data-todo="' + i + '"' + roAttr() + ' aria-pressed="' + t.done + '">' +
          '<span class="todo-check" aria-hidden="true">' + (t.done ? "✓" : "") + "</span>" +
          '<span class="todo-main"><span class="todo-t">' + t.t + "</span>" +
          '<span class="todo-s">' + t.s + "</span></span>" +
          '<span class="pill ' + (t.done ? "pill-done" : "pill-todo") + '">' +
          (t.done ? "已完成" : "还没做") + "</span></button>";
      }).join("") + "</div></section>";
  }

  if (state.showSec.sleep) {
    html += '<section class="r-section" data-sec="sleep">' +
      '<div class="r-section-head"><span class="r-section-title"><span style="color:#5b5496">' + MOON_SVG + "</span>睡眠</span>" +
        '<span class="r-hint" data-sleep-hint>' + (state.sleeping ? "已睡 " + fmtDurLong(ongoingSleepMin()) : "还没开始睡") + "</span></div>" +
      '<button type="button" class="r-sleep-btn" data-sleep' + roAttr() + ' aria-pressed="' + state.sleeping + '">' + MOON_SVG +
        '<span data-sleep-word>' + (state.sleeping ? "结束睡眠 · 已睡 " + fmtDurLong(ongoingSleepMin()) : "开始睡眠") + "</span></button>" +
    "</section>";
  }

  if (state.showSec.feed) {
    html += '<section class="r-section" data-sec="feed">' +
      '<div class="r-section-head"><span class="r-section-title"><span style="color:#a44230">' + BOTTLE_SVG + "</span>喂奶<small>ml</small></span>" +
        '<span class="r-hint" data-count-feed>' + (isToday ? "今天 " : "这天 ") + sum.feedCount + " 次</span></div>" +
      '<button type="button" class="r-repeat r-repeat-feed" data-repeat="feed"' + roAttr() + '>' +
        '<span>按上次记</span><span class="r-repeat-sub">' +
        (lf ? "上次 " + (lf.kind === "亲喂" ? "亲喂" : (lf.amount || 0) + "ml") + " · " + agoShort(lf) : "还没记过") +
        '</span></button>' +
      '<div class="r-chip-row">' + chips("feed", "r-chip-feed", state.presets.map(String)) + "</div>" +
      '<div class="feed-ref"><span>近7天平均每天 ' + weekAvg + ' ml，每次约 ' + perFeed + ' ml</span>' +
        '<button type="button" data-open-sheet="preset"' + roAttr() + '>改预设</button></div>' +
      '<div class="feed-tools">' +
        '<button type="button" data-open-sheet="feedGuide"' + roAttr() + '>喂养方式' + (state.feedMode ? " · " + state.feedMode : "") + "</button>" +
        '<button type="button" data-open-sheet="breast"' + roAttr() + '>亲喂计时</button>' +
        '<button type="button" data-open-sheet="batch"' + roAttr() + '>批量补录</button>' +
      "</div>" +
    "</section>";
  }

  if (state.showSec.diaper) {
    html += '<section class="r-section" data-sec="diaper">' +
      '<div class="r-section-head"><span class="r-section-title"><span style="color:#2e6b57">' + DIAPER_LINE_SVG + "</span>尿布</span>" +
        '<span class="r-hint" data-count-diaper>' + (isToday ? "今天 " : "这天 ") + sum.diaperCount + " 次</span></div>" +
      '<button type="button" class="r-repeat r-repeat-diaper" data-repeat="diaper"' + roAttr() + '>' +
        '<span>按上次记</span><span class="r-repeat-sub">' +
        (ld ? "上次" + ld.kind + " · " + agoShort(ld) : "还没记过") + '</span></button>' +
      '<div class="r-chip-row">' + chips("diaper", "r-chip-diaper", ["尿湿", "便便", "混合"]) + "</div>" +
    "</section>";
  }

  if (state.showSec.detail) {
    var detailRecs = sum.records.slice().reverse();
    html += '<section class="r-section" data-sec="detail">' +
      '<div class="r-section-head"><span class="r-section-title">' +
        (isToday ? "今天明细" : "当天明细") + "</span>" +
        '<span class="r-hint">共 ' + detailRecs.length + " 条 · 点一条可改</span></div>" +
      '<div class="detail-list">' + (detailRecs.length ? detailRecs.map(function (r) {
        return '<button type="button" class="detail-row" data-record-id="' + r.id + '"' + roAttr() +
          ' aria-label="编辑 ' + r.time + " " + recordLabel(r) + '">' +
          '<span class="d-time">' + r.time + '</span><span class="d-main">' + recordLabel(r) + "</span>" +
          CHEV_R_SM + "</button>";
      }).join("") : '<p class="note-line">这一天还没有记录，点上面的快捷按钮记第一条。</p>') +
      "</div></section>";
  }

  if (state.showSec.trend) {
    html += '<section class="r-section" data-sec="trend">' +
      '<div class="r-section-head"><span class="r-section-title">近7天趋势</span>' +
        '<span class="trend-seg" role="group" aria-label="趋势切换">' +
          '<button type="button" data-trend="feed" aria-pressed="' + (state.trend === "feed") + '">喂奶</button>' +
          '<button type="button" data-trend="sleep" aria-pressed="' + (state.trend === "sleep") + '">睡眠</button>' +
        "</span></div>" +
      '<div class="trend-bars" data-trend-bars>' + trendBarsHTML() + "</div>" +
      '<div class="feed-ref"><span data-trend-note>' +
        (state.trend === "feed" ? "单位 ml · 今天到现在 " + todaySum.feedTotal + " ml" : "单位 小时 · 每天睡多久") +
      "</span></div></section>";
  }

  html += '</div><section class="rec-more">' +
      '<div class="r-section-head"><span class="r-section-title">更多</span></div>' +
      '<div class="rec-more-row">' +
        '<button type="button" data-goto="growth">成长</button>' +
        '<button type="button" data-goto="vaccine">接种</button>' +
        '<button type="button" data-goto="care">交接提醒</button>' +
        '<button type="button" data-open-sheet="pumping"' + roAttr() + '>吸奶</button>' +
        '<button type="button" data-open-sheet="entries">入口管理</button>' +
      "</div>" +
    "</section>" +
  "</div>";
  return html;
}

function trendDates() {
  var out = [], end = dateMs(recDateStr());
  for (var i = 6; i >= 0; i--) {
    var dt = new Date(end - i * 86400000);
    out.push(dt.getFullYear() + "-" + (dt.getMonth() + 1 < 10 ? "0" : "") + (dt.getMonth() + 1) +
      "-" + (dt.getDate() < 10 ? "0" : "") + dt.getDate());
  }
  return out;
}

function trendBarsHTML() {
  var isFeed = state.trend === "feed";
  var dates = trendDates();
  var vals = dates.map(function (d) {
    var s = summaryOf(state.sharedMode, d);
    return isFeed ? s.feedTotal : Math.round(s.sleepMin / 60 * 10) / 10;
  });
  var max = Math.max.apply(null, vals.concat([isFeed ? 720 : 16]));
  return vals.map(function (v, i) {
    var h = Math.max(8, Math.round(v / max * 78));
    var isSel = dates[i] === recDateStr();
    var dayLabel = dates[i] === TODAY ? "今天" : parseInt(dates[i].slice(8), 10) + "日";
    return '<div class="trend-col"><span class="trend-val">' + v + (isFeed ? "" : "时") + "</span>" +
      '<div class="trend-bar' + (isFeed ? "" : " sleep") + (isSel ? " today" : "") +
      '" style="height:' + h + 'px"></div>' +
      '<span class="trend-day' + (isSel ? " today" : "") + '">' + dayLabel + "</span></div>";
  }).join("");
}

function rRecordHTML() {
  var html = rRecordHTMLBase();
  html = html.replace("家人能看到新记的", shareModeNote());
  html = html.replace("只读中，不能记", shareModeNote());
  if (recDateStr() !== TODAY) {
    html = html.replace('<div class="r-sum-head">',
      '<button type="button" class="soft-btn" data-x="back-today">回今天（正在看 ' +
      recDateStr() + '）</button><div class="r-sum-head">');
  }
  if (state.stage !== "已出生") {
    html = html.replace('<div class="r-sum-head">',
      '<p class="note-line">' + stageHeadline() + '。出生后这里记喂奶尿布睡眠。</p><div class="r-sum-head">');
  }
  var sum = summaryOf(state.sharedMode, recDateStr());
  if (sum.feedUnknown) {
    html = html.replace('<div class="r-last">',
      '<p class="note-line">有 ' + sum.feedUnknown + ' 次奶量未知，只记次数、没计入总量。</p><div class="r-last">');
  }
  /* 入口顺序：只给 .r-blocks 内六个区块标 order 排相对顺序；
     标题/日期/切换/待传/汇总在容器外固定，默认今日待办紧跟汇总之后 */
  state.entryOrder.forEach(function (key, idx) {
    var hidden = !state.showSec[key];
    html = html.replace('<section class="r-section" data-sec="' + key + '">',
      '<section class="r-section" data-sec="' + key + '" style="order:' + idx +
      (hidden ? ';display:none' : '') + '">');
  });
  /* 喂养方式决定工具入口顺序 + 吸奶/自定义入口 */
  var tools = {
    "母乳": ["breast|亲喂计时", "feedGuide|喂养方式 · 母乳", "batch|批量补录", "pumping|吸奶（只自己）"],
    "奶粉": ["batch|批量补录", "feedGuide|喂养方式 · 奶粉", "breast|亲喂计时", "pumping|吸奶（只自己）"],
    "混合": ["breast|亲喂计时", "batch|批量补录", "feedGuide|喂养方式 · 混合", "pumping|吸奶（只自己）"]
  }[state.feedingMethod] || [];
  var toolBtns = tools.map(function (t) {
    var parts = t.split("|");
    return '<button type="button" data-open-sheet="' + parts[0] + '">' + parts[1] + "</button>";
  }).join("");
  if (state.customEntry)
    toolBtns += '<button type="button" data-open-sheet="customEntry">' +
      esc(state.customEntry) + "</button>";
  html = html.replace('<div class="rec-more-row">',
    '<div class="rec-more-row">' + toolBtns);
  return html;
}

registerActions(["back-today"], function (act, v, el, e) {
  if (act === "back-today") { state.recMonth = 12; state.recDay = 29; render(); showToast("回到今天"); }
});
