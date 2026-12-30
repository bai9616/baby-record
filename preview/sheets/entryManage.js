function entryManageSheet() {
  var labels = { sleep: ["睡眠", "开始 / 结束睡眠"], feed: ["喂奶", "快捷奶量"],
    diaper: ["尿布", "快捷尿布"], todo: ["今日待办", "还剩 " +
      state.todos.filter(function (t) { return !t.done; }).length + " 件"],
    detail: ["当天明细", "今天所有记录"], trend: ["近7天趋势", "奶量 / 睡眠小图"] };
  function paint(box) {
    box.querySelector("[data-entry-list]").innerHTML = state.entryOrder.map(function (key, i) {
      return '<div class="cell-row" draggable="true" data-entry-key="' + key + '">' +
        '<span class="cell-main"><span data-drag-handle="' + key +
        '" style="cursor:grab;touch-action:none" aria-label="拖动排序">⠿</span> ' +
        (i + 1) + ". " + labels[key][0] +
        (state.showSec[key] ? "" : "（已隐藏）") +
        '<span class="cell-sub">' + labels[key][1] + '</span></span>' +
        '<span class="approve-btns"><button type="button" class="e-btn" data-entry-up="' + i + '">上移</button>' +
        '<button type="button" class="e-btn" data-entry-down="' + i + '">下移</button>' +
        '<button type="button" class="toggle" data-sec-toggle="' + key +
        '" aria-pressed="' + state.showSec[key] + '" aria-label="显示' + labels[key][0] + '"></button></span></div>';
    }).join("");
    box.querySelectorAll("[data-sec-toggle]").forEach(function (el) {
      el.addEventListener("click", function () {
        var key = el.getAttribute("data-sec-toggle");
        state.showSec[key] = !state.showSec[key];
        paint(box);
        showToast(labels[key][0] + (state.showSec[key]
          ? "已显示，关掉入口管理看记录页" : "已隐藏，随时能开回来"));
      });
    });
    function move(i, dir) {
      var j = i + dir;
      if (j < 0 || j >= state.entryOrder.length) return;
      var tmp = state.entryOrder[i];
      state.entryOrder[i] = state.entryOrder[j]; state.entryOrder[j] = tmp;
      paint(box);
    }
    box.querySelectorAll("[data-entry-up]").forEach(function (el) {
      el.addEventListener("click", function () { move(+el.getAttribute("data-entry-up"), -1); });
    });
    box.querySelectorAll("[data-entry-down]").forEach(function (el) {
      el.addEventListener("click", function () { move(+el.getAttribute("data-entry-down"), 1); });
    });
    var dragKey = null;
    function dropOn(target) {
      if (!dragKey || dragKey === target) return;
      var from = state.entryOrder.indexOf(dragKey), to = state.entryOrder.indexOf(target);
      state.entryOrder.splice(from, 1); state.entryOrder.splice(to, 0, dragKey);
      paint(box);
      showToast("顺序已改：" + state.entryOrder.map(function (k) {
        return labels[k][0]; }).join(" → "));
    }
    box.querySelectorAll("[data-entry-key]").forEach(function (el) {
      el.addEventListener("dragstart", function () { dragKey = el.getAttribute("data-entry-key"); });
      el.addEventListener("dragover", function (e) { e.preventDefault(); });
      el.addEventListener("drop", function (e) {
        e.preventDefault(); dropOn(el.getAttribute("data-entry-key"));
      });
    });
    /* 触摸/鼠标拖动把手（HTML5 drag 在手机上不好用） */
    box.querySelectorAll("[data-drag-handle]").forEach(function (handle) {
      handle.addEventListener("pointerdown", function (e) {
        dragKey = handle.getAttribute("data-drag-handle");
        e.preventDefault();
        function onMove(ev) {
          var under = document.elementFromPoint(ev.clientX, ev.clientY);
          var row = under && under.closest ? under.closest("[data-entry-key]") : null;
          if (row) dropOn(row.getAttribute("data-entry-key"));
        }
        function onUp() {
          document.removeEventListener("pointermove", onMove);
          document.removeEventListener("pointerup", onUp);
          dragKey = null;
        }
        document.addEventListener("pointermove", onMove);
        document.addEventListener("pointerup", onUp);
      });
    });
  }
  openSheet("入口管理",
    '<p class="sheet-note">只排记录页六个区块彼此的顺序：拖 ⠿ 把手或上移/下移排序，开关控制显示/隐藏。' +
    "标题、日期、个人/家庭切换、待传提示和今日汇总固定在最上面，不参与排序；" +
    "关掉这页记录页立刻按新顺序排，重进这里位置不变（按账号记住）。</p>" +
    '<div class="cell-list" data-entry-list></div>' +
    '<button type="button" class="soft-btn" data-entry-reset>恢复默认顺序并全部显示</button>',
    function (box) {
      paint(box);
      box.querySelector("[data-entry-reset]").addEventListener("click", function () {
        state.entryOrder = ["todo", "sleep", "feed", "diaper", "detail", "trend"];
        Object.keys(state.showSec).forEach(function (k) { state.showSec[k] = true; });
        paint(box); showToast("已恢复默认顺序，六个区块全部显示");
      });
    },
    function () { render(); showToast("记录页入口已更新，顺序记住了"); });
}
