function pickDateSheet() {
  var month = state.recMonth;
  function paint(box) {
    var dows = ["一", "二", "三", "四", "五", "六", "日"].map(function (d) {
      return '<span class="dow">' + d + "</span>"; }).join("");
    var firstDow = (new Date(2026, month - 1, 1).getDay() + 6) % 7;
    var dim = new Date(2026, month, 0).getDate();
    var days = "";
    for (var b = 0; b < firstDow; b++) days += '<span class="day dim"></span>';
    for (var d = 1; d <= dim; d++) {
      days += '<button type="button" class="day cal-day-btn' +
        (month === state.recMonth && d === state.recDay ? " sel" : "") +
        (month === 12 && d === 29 ? " today-ring" : "") +
        '" data-cal-day="' + d + '">' + d + "</button>";
    }
    box.querySelector("[data-cal-box]").innerHTML =
      '<div class="cal" style="margin-top:14px"><div class="cal-head">' +
      '<button type="button" class="link" data-cal-prev>上月</button>' +
      '<span class="cal-m">2026 年 ' + month + ' 月</span>' +
      '<button type="button" class="link" data-cal-next>下月</button></div>' +
      '<div class="cal-grid">' + dows + days + "</div></div>";
    box.querySelector("[data-cal-prev]").addEventListener("click", function () {
      month = month <= 1 ? 12 : month - 1; paint(box); });
    box.querySelector("[data-cal-next]").addEventListener("click", function () {
      month = month >= 12 ? 1 : month + 1; paint(box); });
    box.querySelectorAll("[data-cal-day]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.recMonth = month;
        state.recDay = parseInt(el.getAttribute("data-cal-day"), 10);
        paint(box);
      });
    });
  }
  openSheet("按日期查看",
    '<div data-cal-box></div>' +
    '<button type="button" class="primary-btn" data-date-view>查看这一天</button>' +
    '<button type="button" class="soft-btn" data-date-backfill>补录这一天</button>' +
    '<button type="button" class="soft-btn" data-date-today>回今天</button>',
    function (box) {
      paint(box);
      box.querySelector("[data-date-view]").addEventListener("click", function () {
        closeSheet(false);
        state.version = "redesign"; state.page = "record"; state.sub = null; render();
        showToast(recDateStr() === TODAY ? "回到今天" : "正在看 " + recDateStr());
      });
      box.querySelector("[data-date-backfill]").addEventListener("click", backfillSheet);
      box.querySelector("[data-date-today]").addEventListener("click", function () {
        state.recMonth = 12; state.recDay = 29; closeSheet(false);
        state.version = "redesign"; state.page = "record"; state.sub = null; render();
        showToast("回到今天");
      });
    });
}
