function birthdaySheet() {
  openSheet("宝宝生日",
    fieldHTML("宝宝昵称", "bdName", state.babyName) +
    fieldHTML("出生日期", "bdBirth", state.birth, "date") +
    '<div class="field"><label>我是</label></div>' +
    segHTML("bdRole", ["爸爸", "妈妈", "爷爷奶奶", "其他家人"], state.role) +
    '<button type="button" class="primary-btn" data-bd-save>保存，开始记录</button>',
    function (box) {
      box.querySelector("[data-bd-save]").addEventListener("click", function () {
        var nameEl = document.getElementById("bdName");
        var birthEl = document.getElementById("bdBirth");
        if (!nameEl.value.trim()) { markInvalid(nameEl, "宝宝昵称还没填"); return; }
        if (!validDateStr(birthEl.value)) { markInvalid(birthEl, "出生日期还没填或不对"); return; }
        if (birthEl.value > TODAY) { markInvalid(birthEl, "出生日期不能是未来"); return; }
        state.babyName = nameEl.value.trim();
        state.birth = birthEl.value;
        state.role = segVal("bdRole") || state.role;
        closeSheet(false);
        state.page = "time"; state.sub = null; state.version = "redesign";
        render();
        showToast(state.babyName + "的时光开始了");
      });
    });
}
