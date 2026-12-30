function feedGuideSheet() {
  var opts = [["母乳", "亲喂计时排最前，吸奶入口顺手"], ["奶粉", "快捷奶量排最前"],
    ["混合", "亲喂和奶粉都记，入口并排"]];
  openSheet("陶陶怎么吃奶",
    '<p class="sheet-note">选一个，记录页喂奶区入口顺序会跟着排；以后随时能改。</p>' +
    '<div class="opt-grid">' + opts.map(function (o) {
      return '<button type="button" class="opt-tile" data-feed-mode="' + o[0] +
        '" aria-pressed="' + (state.feedMode === o[0]) + '"><div class="ot">' + o[0] +
        '</div><div class="os">' + o[1] + "</div></button>";
    }).join("") + "</div>" +
    '<button type="button" class="soft-btn" data-feed-skip>先跳过，以后再选</button>',
    function (box) {
      box.querySelectorAll("[data-feed-mode]").forEach(function (el) {
        el.addEventListener("click", function () {
          state.feedMode = el.getAttribute("data-feed-mode");
          closeSheet(false); render();
          showToast("喂养方式记下了：" + state.feedMode + "，记录页入口顺序已排");
        });
      });
      box.querySelector("[data-feed-skip]").addEventListener("click", function () {
        closeSheet(false); showToast("没关系，记录页「喂养方式」随时能选");
      });
    });
}
