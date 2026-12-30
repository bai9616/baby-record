function timeHTML() {
  var stages = [["🍼", "婴儿期"], ["🐻", "幼儿期"], ["🎒", "学龄前"]];
  var rail = stages.map(function (s, i) {
    return '<button type="button" class="station" data-stage aria-pressed="' + (i === 0) + '">' +
      '<span class="circle-wrap"><span class="circle">' + s[0] + "</span></span>" + s[1] + "</button>";
  }).join("");
  return (
    '<div class="mpage">' +
      '<div class="time-head"><h1 class="big-title">时光</h1>' +
        '<button type="button" class="link" data-action="更多">更多</button></div>' +
      '<div class="rail" role="group" aria-label="成长阶段">' + rail + "</div>" +
      '<div class="time-actions">' +
        '<button type="button" class="add-photo" data-open-sheet="photo">+ 加照片</button>' +
        '<button type="button" class="add-growth" data-open-sheet="growthSheet">+ 记成长</button>' +
      "</div>" +
      '<button type="button" class="by-date" data-open-sheet="pickDate">按日期查看或补录' + CHEV_R_SM + "</button>" +
      '<div class="tl">' + dayCardsHTML(false, true) + "</div>" +
    "</div>"
  );
}

function rTimeHTMLBase() {
  var stages = [["🍼", "婴儿期"], ["🐻", "幼儿期"], ["🎒", "学龄前"]];
  var rail = stages.map(function (st, i) {
    return '<button type="button" class="station" data-stage aria-pressed="' + (i === 0) + '">' +
      '<span class="circle-wrap"><span class="circle">' + st[0] + "</span></span>" + st[1] + "</button>";
  }).join("");
  return (
    '<div class="mpage">' +
      '<div class="time-head"><h1 class="big-title">时光</h1>' +
        '<button type="button" class="link" data-goto="moments">更多</button></div>' +
      '<div class="rail" role="group" aria-label="成长阶段">' + rail + "</div>" +
      '<div class="time-actions">' +
        '<button type="button" class="add-photo" data-open-sheet="photo"' + roAttr() + '>+ 加照片</button>' +
        '<button type="button" class="add-growth" data-open-sheet="growthSheet"' + roAttr() + '>+ 记成长</button>' +
      "</div>" +
      '<button type="button" class="by-date" data-open-sheet="pickDate">按日期查看或补录' + CHEV_R_SM + "</button>" +
      '<div class="time-tools">' +
        '<button type="button" data-family-preview aria-pressed="' + state.familyPreview + '">' +
          (state.familyPreview ? "退出家人预览" : "家人预览") + "</button>" +
        '<button type="button" data-open-sheet="firstStage">首开选阶段</button>' +
        '<button type="button" data-open-sheet="feedback">向开发者反馈</button>' +
      "</div>" +
      (state.familyPreview
        ? '<div class="preview-banner"><span>家人预览中：' +
          (state.shareRange === "停止共享" ? "已停止共享，家人看不到记录和照片。"
            : "私人备注和只自己看的照片不会出现" +
              (state.historyShare ? "，以前的记录也共享了。" : "，以前的记录没共享。")) +
          '</span><button type="button" data-family-preview>退出预览</button></div>' : "") +
      '<div class="tl">' + dayCardsHTML(true, false) + "</div>" +
    "</div>"
  );
}

function timelineDates(includeYesterday) {
  var set = {};
  if (!state.familyPreview || previewViewerOk()) {
    var from = memberFromDate();
    if (!from || TODAY >= from) set[TODAY] = 1;
    if (!state.familyPreview ||
        (historyDateVisible(state.birth) && (!from || state.birth >= from)))
      set[state.birth] = 1;
    var fm = addMonthsStr(state.birth, 1);
    if (fm <= TODAY && (!state.familyPreview ||
        (historyDateVisible(fm) && (!from || fm >= from)))) set[fm] = 1;
  }
  if (includeYesterday && !state.familyPreview) {
    var y = new Date(dateMs(TODAY) - 86400000);
    set[y.getFullYear() + "-" + (y.getMonth() + 1 < 10 ? "0" : "") + (y.getMonth() + 1) +
      "-" + (y.getDate() < 10 ? "0" : "") + y.getDate()] = 1;
  }
  DB.photos.forEach(function (ph) { if (photoVisible(ph)) set[ph.date] = 1; });
  DB.milestones.forEach(function (m) { if (m.done && m.date && mileVisible(m)) set[m.date] = 1; });
  DB.growth.forEach(function (g) { if (growthVisible(g)) set[g.date] = 1; });
  DB.records.forEach(function (r) {
    if (recVisible(r) && (r.type === "other" || state.familyPreview)) set[r.date] = 1;
  });
  state.vaccines.forEach(function (v) {
    if (v.done && v.doneDate && state.shareKind !== "只照片" &&
        (!state.familyPreview ||
        (previewViewerOk() && historyDateVisible(v.doneDate) &&
         (!memberFromDate() || v.doneDate >= memberFromDate())))) set[v.doneDate] = 1;
  });
  return Object.keys(set).sort().reverse();
}

function dayCardsHTML(redesign, includeYesterday) {
  var dates = timelineDates(includeYesterday);
  var shown = state.timeExpanded ? dates : dates.slice(0, 4);
  var html = shown.map(function (date) {
    var photos = DB.photos.filter(function (ph) { return ph.date === date && photoVisible(ph); });
    var miles = [];
    var showBirthMile = !state.familyPreview ||
      (historyDateVisible(date) && state.shareKind !== "只照片" &&
       (!memberFromDate() || date >= memberFromDate()));
    if (date === state.birth && showBirthMile) miles.push("出生");
    if (date === addMonthsStr(state.birth, 1) && showBirthMile) miles.push("满月");
    DB.milestones.forEach(function (m) {
      if (m.done && m.date === date && mileVisible(m)) miles.push(m.name);
    });
    var recs = DB.records.filter(function (r) {
      return r.date === date && recVisible(r) &&
        (date === TODAY || r.type === "other" || state.familyPreview) &&
        !(r.label && r.label.indexOf("里程碑 · ") === 0);
    }).sort(function (a, b) { return recStartMs(b) - recStartMs(a); });
    if (date === TODAY) recs = recs.slice(0, 8);
    var growthRows = DB.growth.filter(function (g) {
      return g.date === date && growthVisible(g) &&
        !DB.records.some(function (r) { return r.growthId === g.id && recVisible(r); });
    }).map(function (g) { return g.time + " " + growthLabel(g); });
    var rowTexts = recs.map(function (r) { return r.time + " " + recordLabel(r); }).concat(growthRows);
    var count = photos.length + miles.length + rowTexts.length;
    var body = photos.map(photoHTML).join("") +
      miles.map(function (m) {
        return '<div class="milestone">' + (redesign
          ? '<span class="row-ico" style="color:#a44230" aria-hidden="true">' + SPROUT_SVG + "</span>"
          : '<span aria-hidden="true">🌱</span>') + esc(m) + "</div>";
      }).join("") +
      (rowTexts.length ? (redesign
        ? '<div class="day-rows">' + recs.map(function (r) {
            var text = r.time + " " + recordLabel(r);
            return '<button type="button" class="day-row day-row-btn" data-record-id="' + r.id + '"' +
              roAttr() + ' aria-label="编辑这条记录：' + esc(text) + '">' + rowIconLine(text) +
              '<span class="row-text">' + esc(text) + "</span>" + CHEV_R_SM + "</button>";
          }).join("") + growthRows.map(function (t) {
            return '<div class="day-row">' + rowIconLine(t) + '<span class="row-text">' + esc(t) + "</span></div>";
          }).join("") + "</div>"
        : rows(rowTexts)) : "") +
      (date === TODAY && redesign && !state.familyPreview
        ? '<p class="note-line">和记录页当天明细是同一份，新增记录会同步出现在这里。</p>' : "");
    if (!count) {
      body = state.familyPreview
        ? '<div class="empty-day"><p>家人现在看不到这一天的内容</p></div>'
        : '<div class="empty-day"><p>还没有记录，点记录页记第一条</p>' +
          '<button type="button" class="empty-go" data-go-record>去记录</button></div>';
    }
    var big = miles.length > 0;
    return '<section class="daycard' + (big ? "" : " small-dot") + '">' +
      '<button type="button" class="day-head stack" data-day aria-expanded="true">' +
      '<span class="day-date">' + date + "</span>" +
      '<span class="day-age">' + (state.stage === "已出生" ? ageText(date) : stageHeadline()) +
      (count ? ' · 共 ' + count + ' 项 · <span data-toggle-word>收起</span>' : "") + "</span></button>" +
      '<div data-day-body>' + body + "</div></section>";
  }).join("");
  if (dates.length > shown.length) {
    html += '<button type="button" class="soft-btn" data-time-more>展开更早日期（还有 ' +
      (dates.length - shown.length) + ' 天）</button>';
  } else if (state.timeExpanded && dates.length > 4) {
    html += '<button type="button" class="soft-btn" data-time-less>收起更早日期</button>';
  }
  if (state.familyPreview && !previewViewerOk()) {
    html = '<div class="empty-day"><p>' +
      (state.shareRange === "停止共享" ? "已停止共享，家人看不到记录、照片、成长和里程碑。"
        : "这位家人已被撤权，看不到任何内容。") + "</p></div>";
  } else if (state.familyPreview && memberFromDate() && memberFromDate() > TODAY) {
    html = '<div class="empty-day"><p>' + esc(state.previewAs) + "的授权从 " +
      memberFromDate() + " 开始，现在还看不到任何内容（计数/日期/照片都按授权起点裁剪）。</p></div>";
  }
  return html;
}

function rTimeHTMLStage() {
  var html = rTimeHTMLBase();
  if (state.stage !== "已出生") {
    html = html.replace('<div class="rail"',
      '<p class="note-line">' + stageHeadline() + '。时光轴先收着，出生后按天记。</p><div class="rail"');
  }
  if (state.familyPreview) {
    var visP = DB.photos.filter(photoVisible).length;
    var visM = DB.milestones.filter(function (m) { return m.done && mileVisible(m); }).length;
    var visG = visibleGrowth().length;
    html = html.replace("</span><button type=\"button\" data-family-preview>退出预览</button>",
      "（照片 " + visP + " 张 · 成长 " + visG + " 次 · 里程碑 " + visM + " 个）</span>" +
      '<button type="button" data-family-preview>退出预览</button>');
  }
  return html;
}

function rTimeHTML() {
  var html = rTimeHTMLStage();
  if (state.familyPreview) {
    var people = state.members.concat(state.revokedMembers);
    html = html.replace('<div class="tl">',
      '<div class="feed-tools"><span class="note-line">以谁的视角看：</span>' +
      '<button type="button" data-x="preview-as" data-v="">家人（通用）</button>' +
      people.map(function (m) {
        return '<button type="button" data-x="preview-as" data-v="' + esc(m) + '">' +
          esc(m) + (state.revokedMembers.indexOf(m) !== -1 ? "（已撤权）" : "") + "</button>";
      }).join("") + '</div><div class="tl">');
  }
  return html;
}

document.addEventListener("click", function (e) {
  var el = e.target.closest ? e.target.closest('[data-x="preview-as"]') : null;
  if (!el) return;
  state.previewAs = el.getAttribute("data-v");
  render();
  showToast(state.previewAs ? "以" + state.previewAs + "的视角预览" : "家人通用预览");
});

registerActions(["time-more"], function (act, v, el, e) {
  if (act === "time-more" || el.hasAttribute("data-time-more")) { state.timeExpanded = true; render(); }
});
