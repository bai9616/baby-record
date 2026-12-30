function securitySheet() {
  openSheet("账号安全",
    '<div class="cell-list">' +
      cellPill("当前账号", state.account, state.loggedIn ? "已登录" : "未登录",
        state.loggedIn ? "pill-done" : "pill-todo") +
      cellPill("本机待传", pendingCount() + " 条，退出/切账号不丢", "保留", "pill-plain") +
    "</div>" +
    '<div class="cell-list">' +
      cellGoto("备份与恢复", "换手机前先备份", "backup") +
      cellGoto("加密备份", "设个密码再备份", "vault") +
    "</div>" +
    '<button type="button" class="soft-btn" data-x="account">退出 / 切换账号 / 注销（模拟）</button>',
    function (box) {
      box.querySelectorAll("[data-goto]").forEach(function (el) {
        el.addEventListener("click", function () {
          var target = el.getAttribute("data-goto");
          closeSheet(false);
          state.version = "redesign"; state.sub = target; state.page = PARENT[target];
          render();
        });
      });
    });
}
