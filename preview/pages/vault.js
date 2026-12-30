function vaultHTML() {
  var vs = state.vaultState;
  return subShell("加密备份", "vault", "备份文件加了密码，别人拿到也打不开（分卷为模拟）",
    '<div class="form-list">' +
      '<div class="form-row"><label for="vaultPwd">备份密码</label>' +
        '<input id="vaultPwd" type="password" placeholder="至少 10 位" autocomplete="new-password"></div>' +
      '<div class="form-row"><label for="vaultPwd2">再输一次</label>' +
        '<input id="vaultPwd2" type="password" placeholder="确认密码" autocomplete="new-password"></div>' +
    "</div>" +
    '<button type="button" class="primary-btn" data-vault-export>导出加密备份（分 3 卷）</button>' +
    (vs ? '<div class="cell-list">' + vs.volumes.map(function (v, i) {
        return cellPill("第 " + (i + 1) + " 卷", v.saved ? "已逐卷保存" : "还没保存",
          v.saved ? "已保存" : "待保存", v.saved ? "pill-done" : "pill-todo");
      }).join("") + "</div>" +
      '<div class="progress" role="progressbar" aria-valuenow="' + vs.progress + '">' +
      '<i style="width:' + vs.progress + '%"></i></div>' +
      '<p class="note-line">进度 ' + vs.progress + "%" + (vs.cancelled ? " · 已取消，可继续" : "") + "</p>" +
      '<div class="feed-tools"><button type="button" data-x="vault-step">继续下一卷</button>' +
      '<button type="button" data-x="vault-cancel">取消</button>' +
      '<button type="button" data-x="vault-verify">选回校验 / 试恢复</button></div>' : "") +
    '<p class="note-line">这次会加密备份 ' + backupCounts().total + ' 条记录和 ' +
    backupCounts().photos + ' 张照片。密码忘了，备份就找不回来了。</p>');
}

registerActions(["vault-step", "vault-cancel", "vault-verify"], function (act, v, el, e) {
  if (act === "vault-step") {
    var vs = state.vaultState; if (!vs) return;
    vs.cancelled = false;
    var next = vs.volumes.filter(function (x) { return !x.saved; })[0];
    if (next) next.saved = true;
    vs.progress = Math.round(vs.volumes.filter(function (x) { return x.saved; }).length / 3 * 100);
    render();
    showToast(vs.progress >= 100 ? "3 卷都保存好了" : "这一卷保存好了，进度 " + vs.progress + "%");
  }
  else if (act === "vault-cancel") {
    if (state.vaultState) state.vaultState.cancelled = true;
    render(); showToast("已取消，已保存的卷保留，可继续");
  }
  else if (act === "vault-verify") {
    simpleSheet("选回校验 / 试恢复（模拟）",
      fieldHTML("备份密码", "vvPwd", "", "password") +
      '<div class="field"><label>模拟情况</label></div>' +
      segHTML("vvCase", ["正常", "缺一卷", "文件损坏"], "正常") +
      '<button type="button" class="primary-btn" data-vv-do>校验并试恢复</button>',
      function (box) {
        box.querySelector("[data-vv-do]").addEventListener("click", function () {
          var pwd = document.getElementById("vvPwd").value;
          var c = segVal("vvCase");
          var vs2 = state.vaultState;
          var issues = [];
          if (!vs2 || !vs2.pwdHash) issues.push("还没有导出过加密备份，先导出再校验");
          else if (vaultHash(pwd) !== vs2.pwdHash)
            issues.push("口令错误（和导出时设的不一样）");
          if (c === "缺一卷" || (vs2 && vs2.volumes.some(function (x) { return !x.saved; })))
            issues.push("缺一卷，凑齐 3 卷再恢复");
          if (c === "文件损坏") issues.push("文件损坏，完整性校验没过");
          if (issues.length) {
            showToast(issues.join("；") + "；本机数据没动"); return;
          }
          closeSheet(false);
          showToast("口令正确、3 卷齐全、完整性通过，试恢复成功（模拟，未覆盖本机）");
        });
      });
  }
});
