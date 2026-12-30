function familySheetBase() {
  function member(name, role, bg, fg, pill, revokeIdx) {
    return '<div class="cell-row"><span class="member-main">' +
      '<span class="avatar" style="background:' + bg + ";color:" + fg + '">' + name.charAt(0) + "</span>" +
      '<span class="cell-main">' + name + '<span class="cell-sub">' + role + "</span></span></span>" +
      (revokeIdx === undefined ? '<span class="pill pill-done">' + pill + "</span>"
        : '<span class="approve-btns"><span class="pill pill-done">' + pill + "</span>" +
          '<button type="button" class="e-btn del" data-revoke="' + revokeIdx + '">撤权</button></span>') +
      "</div>";
  }
  var rows = member(state.babyName, "宝宝 · " + ageText(TODAY), "#f7ede4", "#a44230", "小主角") +
    state.members.map(function (m, i) {
      var isSelf = m === "爸爸" || m === state.role;
      return member(isSelf ? state.role : m, isSelf ? "我" : "一起记",
        isSelf ? "#edf3ee" : "#f7ede4", isSelf ? "#2e6b57" : "#a44230", "一起记",
        isSelf ? undefined : i);
    }).join("") +
    (state.pendingMember
      ? '<div class="cell-row"><span class="member-main"><span class="avatar" style="background:#efeef7;color:#4c4396">' +
        state.pendingMember.charAt(0) + '</span><span class="cell-main">' + state.pendingMember +
        '<span class="cell-sub">申请加入，等你批准</span></span></span>' +
        '<span class="approve-btns"><button type="button" class="e-btn" data-approve>批准</button>' +
        '<button type="button" class="e-btn del" data-reject>拒绝</button></span></div>' : "");
  openSheet("宝宝与家庭",
    '<p class="sheet-note">' + state.babyName + "的家庭 · " + state.members.length +
    " 位家人一起记 · " + ageText(TODAY) + "</p>" +
    '<div class="cell-list">' + rows + "</div>" +
    '<button type="button" class="primary-btn" data-invite>邀请家人一起记</button>' +
    '<button type="button" class="soft-btn" data-create-family>创建家庭</button>' +
    '<div class="cell-list">' +
      cellGoto("历史共享", state.historyShare ? "以前的记录已共享" : "以前记的，要不要给家人看", "history") +
      cellGoto("加密备份", "设个密码再备份，更安心", "vault") +
    "</div>",
    function (box) {
      box.querySelectorAll("[data-goto]").forEach(function (el) {
        el.addEventListener("click", function () {
          var target = el.getAttribute("data-goto");
          closeSheet(false);
          state.version = "redesign"; state.sub = target; state.page = PARENT[target];
          render();
        });
      });
      box.querySelector("[data-invite]").addEventListener("click", inviteCodeSheet);
      box.querySelector("[data-create-family]").addEventListener("click", createFamilySheet);
      bindMemberActions(box);
    });
}
