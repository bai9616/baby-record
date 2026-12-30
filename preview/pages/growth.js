function growthHTML() {
  var pts = visibleGrowth().slice().sort(function (a, b) {
    return (a.date + a.time).localeCompare(b.date + b.time) || a.seq - b.seq;
  });
  var latest = pts.length ? pts[pts.length - 1] : null;
  function series(key, color) {
    if (!pts.length) return "";
    var vals = pts.map(function (g) { return +g[key] || 0; });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    if (max === min) { max += 1; min -= 1; }
    var coords = pts.map(function (g, i) {
      var x = pts.length === 1 ? 180 : 40 + i * (272 / (pts.length - 1));
      var y = 146 - ((+g[key] || 0) - min) / (max - min) * 104;
      return [Math.round(x), Math.round(y)];
    });
    return '<path d="M' + coords.map(function (c) { return c[0] + " " + c[1]; }).join(" L") +
      '" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linecap="round"/>' +
      '<g fill="' + color + '">' + coords.map(function (c) {
        return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="4"/>';
      }).join("") + "</g>";
  }
  var labels = pts.map(function (g, i) {
    var x = pts.length === 1 ? 180 : 40 + i * (272 / (pts.length - 1));
    return '<text x="' + Math.round(x) + '" y="172">' + shortDate(g.date) + "</text>";
  }).join("");
  var curve = '<svg viewBox="0 0 340 190" role="img" aria-label="身高体重曲线，最新 ' +
    (latest ? growthLabel(latest) : "还没有测量") + '">' +
    '<g stroke="#ede4da" stroke-width="1"><path d="M34 20H326M34 65H326M34 110H326M34 150H326"/></g>' +
    series("weight", "#a44230") + series("height", "#2e6b57") +
    (latest ? '<text x="312" y="24" font-size="12" fill="#2e6b57" text-anchor="end">身高 ' +
      latest.height + 'cm</text><text x="312" y="186" font-size="12" fill="#a44230" ' +
      'text-anchor="end">体重 ' + latest.weight + "kg</text>" : "") +
    '<g font-size="11" fill="#8a7a6e" text-anchor="middle">' + labels + "</g></svg>";
  var hist = pts.slice().reverse().map(function (g) {
    return '<div class="cell-row"><span class="cell-main">' + g.date + " " + g.time +
      '<span class="cell-sub">' + growthLabel(g) + '</span></span>' +
      '<span class="approve-btns"><button type="button" class="e-btn" data-x="growth-edit" data-v="' +
      g.id + '"' + roAttr() + '>编辑</button>' +
      '<button type="button" class="e-btn del" data-x="growth-del" data-v="' + g.id + '"' +
      roAttr() + '>删除</button></span></div>';
  }).join("");
  var mileRows = DB.milestones.filter(mileVisible).map(function (m) {
    return '<div class="cell-row"><span class="cell-main">' + esc(m.name) +
      '<span class="cell-sub">' + (m.done ? m.date + " · " + ageText(m.date).split(" · ")[0]
        : "慢慢来，不着急") + '</span></span>' +
      '<span class="approve-btns"><span class="pill ' + (m.done ? "pill-done" : "pill-plain") + '">' +
      (m.done ? "已达成" : "还没呢") + '</span>' +
      '<button type="button" class="e-btn" data-x="mile-toggle" data-v="' + m.id + '"' + roAttr() + '>' +
      (m.done ? "撤销达成" : "记达成") + "</button></span></div>";
  }).join("");
  return subShell("成长", "growth",
    latest ? "最近一次量：" + latest.date + " · " +
      (state.stage === "已出生" ? ageText(latest.date) : stageHeadline())
      : (state.stage === "已出生" ? "还没量过，量一次记下来"
        : stageHeadline() + "，出生后再量身高体重"),
    '<div class="stat-row">' +
    '<div class="stat-item"><div class="lbl">身高</div><div class="val">' +
      (latest ? latest.height : "—") + ' <small>cm</small></div></div>' +
    '<div class="stat-item"><div class="lbl">体重</div><div class="val">' +
      (latest ? latest.weight : "—") + ' <small>kg</small></div></div>' +
    '<div class="stat-item"><div class="lbl">头围</div><div class="val">' +
      (latest && latest.head ? latest.head : "—") + ' <small>cm</small></div></div></div>' +
    '<div class="curve-card">' + curve +
    '<div class="curve-legend"><span><i style="background:#a44230"></i>体重</span>' +
    '<span><i style="background:#2e6b57"></i>身高</span><span>共量了 ' + pts.length + ' 次</span></div></div>' +
    '<button type="button" class="primary-btn" data-action="量一次"' + roAttr() + '>量一次，记下来</button>' +
    '<h2 class="sub-h">测量历史<small>同日可多条，点编辑/删除，曲线跟着重算</small></h2>' +
    '<div class="cell-list">' + (hist || '<p class="note-line">还没有测量记录</p>') + "</div>" +
    '<h2 class="sub-h">里程碑</h2><div class="cell-list">' + mileRows + "</div>");
}

registerActions(["growth-edit", "growth-del", "mile-toggle"], function (act, v, el, e) {
  if (act === "growth-edit") {
    if (!guardWrite()) return;
    var g = DB.growth.filter(function (x) { return x.id === v; })[0]; if (!g) return;
    simpleSheet("编辑这次测量",
      fieldHTML("身高 cm", "geH", g.height, "number") + fieldHTML("体重 kg", "geW", g.weight, "number") +
      fieldHTML("头围 cm", "geHead", g.head || "", "number") +
      fieldHTML("日期", "geDate", g.date, "date") + fieldHTML("时间", "geTime", g.time, "time") +
      '<button type="button" class="primary-btn" data-ge-save>保存，曲线重算</button>' +
      '<button type="button" class="soft-btn" data-sheet-close>取消</button>',
      function (box) {
        box.querySelector("[data-ge-save]").addEventListener("click", function () {
          var h = checkPositive(document.getElementById("geH"), "身高"); if (!h.ok) return;
          var w = checkPositive(document.getElementById("geW"), "体重"); if (!w.ok) return;
          var dEl = document.getElementById("geDate");
          if (!validDateStr(dEl.value) || dEl.value > TODAY) { markInvalid(dEl, "日期不对或未来"); return; }
          var snap = snapshotAll();
          g.height = parseFloat(h.value); g.weight = parseFloat(w.value);
          g.head = parseFloat(document.getElementById("geHead").value) || 0;
          g.date = dEl.value; g.time = document.getElementById("geTime").value || g.time;
          DB.records.forEach(function (r) { if (r.growthId === g.id) {
            r.date = g.date; r.time = g.time; r.label = growthLabel(g); } });
          closeSheet(false); render();
          showUndo("已改这次测量，成长/时光/曲线同步", function () { restoreAll(snap); render(); });
        });
      });
  }
  else if (act === "growth-del") {
    if (!guardWrite()) return;
    var snap2 = snapshotAll();
    DB.growth = DB.growth.filter(function (x) { return x.id !== v; });
    DB.records = DB.records.filter(function (r) { return r.growthId !== v; });
    render();
    showUndo("已删这次测量，曲线重算", function () { restoreAll(snap2); render(); });
  }
  else if (act === "mile-toggle") {
    if (!guardWrite()) return;
    var m = DB.milestones.filter(function (x) { return x.id === v; })[0]; if (!m) return;
    var snap3 = snapshotAll();
    if (m.done) { m.done = false; m.date = "";
      DB.records = DB.records.filter(function (r) { return r.milestoneId !== m.id; }); }
    else { m.done = true; m.date = TODAY; m.seq = ++DB.seq;
      addRecord({ type: "other", editType: "日记", date: TODAY, milestoneId: m.id,
        label: "里程碑 · " + m.name }); }
    render();
    showUndo(m.done ? "里程碑已达成：" + m.name : "已撤销达成：" + m.name,
      function () { restoreAll(snap3); render(); });
  }
});
