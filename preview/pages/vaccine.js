function vaccineHTML() {
  var ym = state.vacMonth, y = +ym.slice(0, 4), mo = +ym.slice(5, 7);
  var firstDow = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
  var dim = new Date(y, mo, 0).getDate();
  var dows = ["一", "二", "三", "四", "五", "六", "日"].map(function (d) {
    return '<span class="dow">' + d + "</span>"; }).join("");
  var days = "";
  for (var b = 0; b < firstDow; b++) days += '<span class="day dim"></span>';
  for (var d = 1; d <= dim; d++) {
    var ds = ym + "-" + (d < 10 ? "0" : "") + d;
    var has = state.vaccines.some(function (v) {
      return (v.done && v.doneDate === ds) || (!v.done && v.plan === ds); });
    days += '<button type="button" class="day cal-day-btn' + (ds === TODAY ? " today-ring" : "") +
      '" data-x="vac-day" data-v="' + ds + '">' + d + (has ? '<i class="dot"></i>' : "") + "</button>";
  }
  var vacList = state.vaccines.map(function (v, i) {
    return '<button type="button" class="cell-row" data-vaccine="' + i + '">' +
      '<span class="cell-main">' + esc(v.name) + '<span class="cell-sub">' +
      (v.done ? v.doneDate + " 已打" + (v.place ? " · " + esc(v.place) : "")
        : v.plan + " 去打" + (v.appt ? " · 预约 " + v.appt : "")) +
      '</span></span><span class="pill ' + (v.done ? "pill-done" : "pill-todo") + '">' +
      (v.done ? "已记录" : "待记录") + "</span></button>";
  }).join("");
  var doneCount = state.vaccines.filter(function (v) { return v.done; }).length;
  var hist = state.vaccines.filter(function (v) { return v.done; }).map(function (v) {
    return cellPill(v.name, v.doneDate + " 已打" + (v.place ? " · " + v.place : ""), "历史", "pill-done");
  }).join("");
  var checks = state.checkups.map(function (c, i) {
    return '<div class="cell-row"><span class="cell-main">' + esc(c.name) +
      '<span class="cell-sub">' + c.plan + (c.done ? " 已体检" : " 待体检") + '</span></span>' +
      '<span class="approve-btns"><button type="button" class="e-btn" data-x="check-toggle" data-v="' +
      i + '">' + (c.done ? "撤销" : "记已体检") + "</button></span></div>";
  }).join("");
  return subShell("接种计划", "vaccine",
    "当前方案：" + state.vaccinePlan + " · 已打 " + doneCount + " / 共 " + state.vaccines.length +
    " 针 · 家里自己记的账，打针以接种证和医生说的为准",
    vaccineCardHTML("") +
    '<div class="cal"><div class="cal-head"><button type="button" class="link" data-x="vac-prev">上月</button>' +
    '<span class="cal-m">' + y + " 年 " + mo + ' 月</span>' +
    '<button type="button" class="link" data-x="vac-next">下月</button></div>' +
    '<div class="cal-grid">' + dows + days + "</div>" +
    '<p class="note-line">点某一天预约/改约那天的针</p></div>' +
    '<button type="button" class="soft-btn" data-open-sheet="vaccinePlan">选接种方案（分省）</button>' +
    '<button type="button" class="soft-btn" data-x="vac-custom">加自定义疫苗</button>' +
    '<h2 class="sub-h">清单<small>点一条登记</small></h2><div class="cell-list">' + vacList + "</div>" +
    '<h2 class="sub-h">体检</h2><div class="cell-list">' + checks + "</div>" +
    '<button type="button" class="soft-btn" data-x="check-add">加一次体检</button>' +
    '<h2 class="sub-h">接种历史</h2><div class="cell-list">' +
    (hist || '<p class="note-line">还没有已打记录</p>') + "</div>" +
    '<p class="note-line">这里只帮家里记日子，不替代接种证，也不是官方查验。</p>');
}

registerActions(["vac-prev", "vac-next", "vac-day", "vac-custom", "check-toggle", "check-add"], function (act, v, el, e) {
  if (act === "vac-prev" || act === "vac-next") {
    var p = state.vacMonth.split("-"), yy = +p[0], mo2 = +p[1] + (act === "vac-next" ? 1 : -1);
    if (mo2 > 12) { mo2 = 1; yy++; } if (mo2 < 1) { mo2 = 12; yy--; }
    state.vacMonth = yy + "-" + (mo2 < 10 ? "0" : "") + mo2; render();
  }
  else if (act === "vac-day") {
    var due = state.vaccines.filter(function (x) { return !x.done; })[0];
    simpleSheet("预约这一天",
      '<p class="sheet-note">' + v + "。把下一针" + (due ? "「" + esc(due.name) + "」" : "") +
      "预约/改约到这天，或登记已打。</p>" +
      '<button type="button" class="primary-btn" data-vd-appt>预约/改约到 ' + v + "</button>" +
      '<button type="button" class="soft-btn" data-sheet-close>取消</button>',
      function (box) {
        box.querySelector("[data-vd-appt]").addEventListener("click", function () {
          if (!guardWrite() || !due) return;
          var oldPlan2 = due.plan, oldAppt2 = due.appt;
          due.plan = v; due.appt = v;
          closeSheet(false); render();
          showUndo(due.name + "已改约到 " + v + "（下一针/日历同步）", function () {
            due.plan = oldPlan2; due.appt = oldAppt2; render(); });
        });
      });
  }
  else if (act === "vac-custom") {
    simpleSheet("加自定义疫苗",
      fieldHTML("疫苗名字", "vcName", "") + fieldHTML("计划日", "vcPlan", "2027-02-01", "date") +
      '<button type="button" class="primary-btn" data-vc-save>加上</button>',
      function (box) {
        box.querySelector("[data-vc-save]").addEventListener("click", function () {
          if (!guardWrite()) return;
          var nEl = document.getElementById("vcName"), pEl = document.getElementById("vcPlan");
          if (!nEl.value.trim()) { markInvalid(nEl, "疫苗名字还没填"); return; }
          if (!validDateStr(pEl.value)) { markInvalid(pEl, "计划日不对"); return; }
          state.vaccines.push({ name: nEl.value.trim(), plan: pEl.value, done: false, doneDate: "", place: "" });
          closeSheet(false); render(); showToast("自定义疫苗已加，下一针跟着重算");
        });
      });
  }
  else if (act === "check-toggle") {
    if (!guardWrite()) return;
    var c = state.checkups[+v]; if (!c) return;
    c.done = !c.done; render();
    showUndo(c.done ? "体检已记：" + c.name : "体检撤销了：" + c.name, function () {
      c.done = !c.done; render(); });
  }
  else if (act === "check-add") {
    simpleSheet("加一次体检",
      fieldHTML("体检名字", "ckName", "6月龄体检") + fieldHTML("计划日", "ckPlan", "2027-04-01", "date") +
      '<button type="button" class="primary-btn" data-ck-save>加上</button>',
      function (box) {
        box.querySelector("[data-ck-save]").addEventListener("click", function () {
          var nEl = document.getElementById("ckName");
          var planEl = document.getElementById("ckPlan");
          if (!nEl.value.trim()) { markInvalid(nEl, "体检名字还没填"); return; }
          if (!validDateStr(planEl.value)) { markInvalid(planEl, "体检日期还没填或不对"); return; }
          state.checkups.push({ id: "ck" + (++DB.seq), name: nEl.value.trim(),
            plan: planEl.value, done: false });
          closeSheet(false); render(); showToast("体检已加");
        });
      });
  }
});
