function reminderSheet() {
  openSheet("提醒",
    '<div class="cell-list">' + state.todos.map(function (t, i) {
      return '<div class="cell-row"><span class="cell-main">' + esc(t.t) +
        '<span class="cell-sub">' + esc(t.s) + (t.disabled ? " · 已停用" : "") + '</span></span>' +
        '<button type="button" class="e-btn" data-rem-toggle="' + i + '">' +
        (t.disabled ? "启用" : "停用") + "</button></div>";
    }).join("") + "</div>" +
    fieldHTML("提醒什么", "remTitle", "维生素 D") +
    fieldHTML("几点提醒", "remTime", "09:00", "time") +
    segHTML("remRepeat", ["每天", "只提醒一次"], "每天") +
    '<button type="button" class="primary-btn" data-rem-save>加上</button>',
    function (box) {
      box.querySelectorAll("[data-rem-toggle]").forEach(function (el) {
        el.addEventListener("click", function () {
          var t = state.todos[+el.getAttribute("data-rem-toggle")];
          t.disabled = !t.disabled; if (t.disabled) t.done = true;
          closeSheet(false); render();
          showToast(t.disabled ? "已停用：" + t.t : "已启用：" + t.t);
        });
      });
      box.querySelector("[data-rem-save]").addEventListener("click", function () {
        var tEl = document.getElementById("remTitle");
        var t = tEl.value.trim();
        if (!t) { markInvalid(tEl, "提醒什么还没填"); return; }
        var timeEl = document.getElementById("remTime");
        if (!validTimeStr(timeEl.value)) { markInvalid(timeEl, "提醒时间不对"); return; }
        state.todos.push({ t: t, s: segVal("remRepeat") + " " + timeEl.value + " 提醒", done: false });
        closeSheet(false); render(); showToast("已加提醒：" + t);
      });
    });
}
