function profileSheet() {
  openSheet("编辑资料",
    fieldHTML("宝宝昵称", "pfName", state.babyName) +
    fieldHTML("出生日期", "pfBirth", state.birth, "date") +
    '<div class="field"><label>我是</label></div>' +
    segHTML("pfRole", ["爸爸", "妈妈", "爷爷奶奶", "其他家人"], state.role) +
    '<button type="button" class="primary-btn" data-pf-save>保存资料</button>' +
    '<button type="button" class="soft-btn" data-sheet-close>取消，不改</button>',
    function (box) {
      box.querySelector("[data-pf-save]").addEventListener("click", function () {
        var nameEl = document.getElementById("pfName"), birthEl = document.getElementById("pfBirth");
        if (!nameEl.value.trim()) { markInvalid(nameEl, "昵称还没填"); return; }
        if (!validDateStr(birthEl.value)) { markInvalid(birthEl, "出生日期不对"); return; }
        if (birthEl.value > TODAY) { markInvalid(birthEl, "出生日期不能是未来"); return; }
        state.babyName = nameEl.value.trim(); state.birth = birthEl.value;
        state.role = segVal("pfRole") || state.role;
        closeSheet(false); render();
        showToast("资料已保存，各页跟着变了（" + stageHeadline() + "）");
      });
    });
}
