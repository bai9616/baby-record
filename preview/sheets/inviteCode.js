function inviteCodeSheet() {
if (!state.inviteCode || Date.now() > state.inviteExpiresAt) {
      state.inviteCode = "TAOTAO " + Math.floor(1000 + Math.random() * 9000);
      state.inviteExpiresAt = Date.now() + 15 * 60000;
    }
    var inviteLeft = Math.max(1, Math.ceil((state.inviteExpiresAt - Date.now()) / 60000));
    openSheet("邀请家人",
      '<p class="sheet-note">把邀请码发给家人，在小程序里输入、等你批准就能一起记。邀请码 ' +
        inviteLeft + ' 分钟内有效。</p>' +
      '<div class="invite-code">' + state.inviteCode + "</div>" +
      '<button type="button" class="primary-btn" data-inv-copy>复制邀请码</button>' +
      '<button type="button" class="soft-btn" data-inv-new>作废，换一个新码</button>' +
      (state.pendingMember
        ? '<div class="cell-list"><div class="cell-row"><span class="cell-main">' +
          state.pendingMember + '<span class="cell-sub">已输入邀请码，申请加入</span></span>' +
          '<span class="approve-btns"><button type="button" class="e-btn" data-inv-approve>批准</button>' +
          '<button type="button" class="e-btn del" data-inv-reject>拒绝</button></span></div></div>' : ""),
      function (box) {
        box.querySelector("[data-inv-copy]").addEventListener("click", function () {
          copyText(state.inviteCode, "邀请码已复制");
        });
        box.querySelector("[data-inv-new]").addEventListener("click", function () {
          state.inviteCode = "";
          inviteCodeSheet();
          showToast("旧码已作废，新码生成了");
        });
var ap = box.querySelector("[data-inv-approve]");
        if (ap) ap.addEventListener("click", approveMember);
        var rj = box.querySelector("[data-inv-reject]");
        if (rj) rj.addEventListener("click", rejectMember);
      });
  }
