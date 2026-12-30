function vaccinePlanSheet() {
  var plans = [["国家程序", "全国统一的免费疫苗程序"], ["陕西省", "按陕西省接种方案排"],
    ["西安市", "按西安门诊常用排法"]];
  var picked = state.vaccinePlan;
  openSheet("选接种方案",
    '<p class="sheet-note">先选，点保存才生效；取消不改。打哪针以接种证和医生说的为准。</p>' +
    '<div class="opt-grid">' + plans.map(function (pl) {
      return '<button type="button" class="opt-tile" data-vac-plan="' + pl[0] +
        '" aria-pressed="' + (picked === pl[0]) + '"><div class="ot">' + pl[0] +
        '</div><div class="os">' + pl[1] + "</div></button>";
    }).join("") + "</div>" +
    '<button type="button" class="primary-btn" data-vac-plan-save>保存方案</button>' +
    '<button type="button" class="soft-btn" data-sheet-close>取消，不改</button>',
    function (box) {
      box.querySelectorAll("[data-vac-plan]").forEach(function (el) {
        el.addEventListener("click", function () {
          picked = el.getAttribute("data-vac-plan");
          box.querySelectorAll("[data-vac-plan]").forEach(function (c) {
            c.setAttribute("aria-pressed", c === el ? "true" : "false"); });
        });
      });
      box.querySelector("[data-vac-plan-save]").addEventListener("click", function () {
        var old = state.vaccinePlan; state.vaccinePlan = picked;
        closeSheet(false); render();
        showUndo("接种方案换成" + picked + "了", function () { state.vaccinePlan = old; render(); });
      });
    });
}
