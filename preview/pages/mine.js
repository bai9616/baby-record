function mineHTML() {
  return (
    '<div class="mine-page">' +
      '<h1 class="mine-heading">我的</h1>' +
      '<section class="user-card">' +
        '<div class="user-name"><span class="sprout" aria-hidden="true">🌱</span>小陶罐用户</div>' +
        '<div class="user-id">小陶罐号 a1b2c3d4e5f60718293a4b5c6d7e8f90</div>' +
        '<button type="button" class="btn btn-primary" data-open-sheet="familySheet"><span>宝宝与家庭 · ' + state.members.length + ' 位家人</span>' + CHEV_R + "</button>" +
        '<button type="button" class="btn btn-soft" data-open-sheet="security">账号设置</button>' +
      "</section>" +
      '<p class="mine-note">账号可单独使用。登录不会上传本机日记、照片和记录。换机请使用原设备的完整备份恢复。</p>' +
      '<section class="entry-card">' +
        '<button type="button" class="entry-row" data-action="本机档案与设置"><span>本机档案与设置</span>' + CHEV_R + "</button>" +
        '<button type="button" class="entry-row" data-action="接种计划"><span>接种计划</span>' + CHEV_R + "</button>" +
        '<button type="button" class="entry-row" data-action="备份到手机与恢复"><span>备份到手机与恢复</span>' + CHEV_R + "</button>" +
      "</section>" +
      '<section class="feedback-card">' +
        '<button type="button" class="btn btn-soft" data-action="向开发者反馈">向开发者反馈</button>' +
        '<p class="card-sub">请在微信反馈页确认后提交，避免填写宝宝资料或附带私人照片。复制反馈仅保存到剪贴板。</p>' +
      "</section>" +
    "</div>"
  );
}

function rMineHTMLBase() {
  var entries = [["成长记录", "growth"], ["成长时光", "moments"], ["接种计划", "vaccine"],
    ["交接提醒报告", "care"], ["备份与恢复", "backup"], ["档案与设置", "settings"]];
  var rowsHtml = entries.map(function (e) {
    return '<button type="button" class="mine-v3-row" data-goto="' + e[1] + '">' +
      "<span>" + e[0] + "</span>" + CHEV_R + "</button>";
  }).join("") +
    '<button type="button" class="mine-v3-row" data-open-sheet="profile"><span>编辑资料</span>' + CHEV_R + "</button>" +
    '<button type="button" class="mine-v3-row" data-open-sheet="security"><span>账号安全</span>' + CHEV_R + "</button>";
  return '<div class="mine-v3">' +
    '<div class="mine-v3-head"><h1 class="mine-v3-title">我的</h1></div>' +
    '<section class="family-card">' +
      '<div class="family-name">' + state.babyName + '的家庭</div>' +
      '<div class="family-sub">' + state.members.length + ' 位家人一起记 · ' + ageText(TODAY) + '</div>' +
      '<button type="button" class="family-btn" data-open-sheet="familySheet">宝宝与家庭</button>' +
    "</section>" +
    '<section class="mine-v3-entries">' + rowsHtml + "</section>" +
    '<button type="button" class="mine-v3-feedback" data-action="向开发者反馈">向开发者反馈</button>' +
  "</div>";
}

function rMineHTML() {
  if (!state.loggedIn) {
    return '<div class="mine-v3"><div class="mine-v3-head"><h1 class="mine-v3-title">我的</h1></div>' +
      '<section class="family-card"><div class="family-name">还没登录</div>' +
      '<div class="family-sub">本机记录照常记，登录后绑定家庭；待传 ' + pendingCount() + ' 条不会丢</div>' +
      '<button type="button" class="family-btn" data-x="login">登录并绑定本机记录</button></section>' +
      '<section class="mine-v3-entries">' +
      '<button type="button" class="mine-v3-row" data-x="join-family"><span>输入邀请码加入家庭</span>' + CHEV_R + "</button>" +
      '<button type="button" class="mine-v3-row" data-goto="backup"><span>备份与恢复</span>' + CHEV_R + "</button>" +
      "</section></div>";
  }
  var html = rMineHTMLBase();
  html = html.replace(state.babyName + "的家庭", esc(state.familyName));
  html = html.replace(ageText(TODAY), stageHeadline());
  html = html.replace('<button type="button" class="mine-v3-feedback"',
    '<section class="mine-v3-entries">' +
    '<button type="button" class="mine-v3-row" data-goto="family"><span>家庭空间</span>' + CHEV_R + "</button>" +
    '<button type="button" class="mine-v3-row" data-x="account"><span>账号：' + esc(state.account) +
    " · 待传 " + pendingCount() + " 条</span>" + CHEV_R + "</button></section>" +
    '<button type="button" class="mine-v3-feedback"');
  return html;
}

registerActions(["login", "account"], function (act, v, el, e) {
  if (act === "login") {
    state.loggedIn = true; render();
    showToast("已登录" + state.account + "，个人库和待传 " + pendingCount() + " 条已恢复");
  }
  else if (act === "account") {
    simpleSheet("账号",
      '<div class="cell-list">' +
      cellPill("当前账号", state.account + " · " + state.role +
        (state.familyReadonly ? " · 家庭只读" : state.adminView ? " · 管理员" : " · 普通家人"),
        "已登录", "pill-done") +
      cellPill("我的个人库", DB.records.filter(function (r) {
          return r.scope === "personal"; }).length + " 条个人记录 · 吸奶 " +
        state.pumping.length + " 条（只自己）", "隔离", "pill-plain") +
      cellPill("本机待传", pendingCount() + " 条（我的队列），退出/切账号不丢、不串",
        "保留", "pill-plain") + "</div>" +
      '<button type="button" class="soft-btn" data-acc-switch>切换账号（模拟）</button>' +
      '<button type="button" class="soft-btn" data-acc-logout>退出登录</button>' +
      '<button type="button" class="danger-btn" data-acc-delete>注销账号（模拟）</button>',
      function (box) {
        box.querySelector("[data-acc-switch]").addEventListener("click", function () {
          switchAccount(state.account === "爸爸的微信" ? "妈妈的微信" : "爸爸的微信");
          closeSheet(false); render();
          showToast("已切到" + state.account + "（" + state.role +
            "）：个人库/吸奶/队列/权限都是这个账号的，切回恢复");
        });
        box.querySelector("[data-acc-logout]").addEventListener("click", function () {
          state.loggedIn = false; state.familyPreview = false; state.previewAs = "";
          closeSheet(false); render();
          showToast("已退出：家庭记录不能记，个人记录可记本机，待传 " +
            pendingCount() + " 条保留");
        });
        box.querySelector("[data-acc-delete]").addEventListener("click", function () {
          state.deleteProgress = 0;
          openSheet("注销账号（模拟）",
            '<p class="sheet-note">注销进度模拟，可取消；取消后账号照常。</p>' +
            '<div class="progress"><i data-del-bar style="width:0%"></i></div>' +
            '<p class="note-line" data-del-text>进度 0%</p>' +
            '<button type="button" class="soft-btn" data-del-step>继续注销</button>' +
            '<button type="button" class="primary-btn" data-del-cancel>取消注销</button>',
            function (b2) {
              b2.querySelector("[data-del-step]").addEventListener("click", function () {
                state.deleteProgress = Math.min(100, state.deleteProgress + 40);
                b2.querySelector("[data-del-bar]").style.width = state.deleteProgress + "%";
                b2.querySelector("[data-del-text]").textContent = "进度 " + state.deleteProgress + "%";
                if (state.deleteProgress >= 100) {
                  state.loggedIn = false; closeSheet(false); render();
                  showToast("账号已注销（模拟），本机预览数据保留");
                }
              });
              b2.querySelector("[data-del-cancel]").addEventListener("click", function () {
                state.deleteProgress = -1; closeSheet(false);
                showToast("已取消注销，账号照常");
              });
            });
        });
      });
  }
});
