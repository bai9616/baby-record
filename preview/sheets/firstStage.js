function firstStageSheet() {
  var opts = [["备孕", "记经期、排卵推算、叶酸"], ["孕期", "孕周、预产期、待产包、预选喂养"],
    ["已出生", "喂奶、尿布、睡眠、时光"]];
  openSheet("现在到哪一步了",
    '<p class="sheet-note">第一次打开先选大阶段，选完才能继续用；以后在设置里能改。</p>' +
    '<div class="opt-grid">' + opts.map(function (o) {
      return '<button type="button" class="opt-tile" data-first-stage="' + o[0] +
        '" aria-pressed="' + (state.stage === o[0]) + '"><div class="ot">' + o[0] +
        '</div><div class="os">' + o[1] + "</div></button>";
    }).join("") + "</div>",
    function (box) {
      box.querySelectorAll("[data-first-stage]").forEach(function (el) {
        el.addEventListener("click", function () {
          var st = el.getAttribute("data-first-stage");
          state.stage = st;
          if (st === "已出生") birthdaySheet();
          else {
            closeSheet(false);
            state.version = "redesign"; state.sub = "home"; state.page = "record";
            render();
            showToast(st === "孕期"
              ? "已切到孕期：首页看孕周、预产期和待产包"
              : "已切到备孕：首页看周期和叶酸");
          }
        });
      });
    });
}
