function bindMemberActions(root) {
  var ap = root.querySelector("[data-approve]");
  if (ap) ap.addEventListener("click", approveMember);
  var rj = root.querySelector("[data-reject]");
  if (rj) rj.addEventListener("click", rejectMember);
  root.querySelectorAll("[data-revoke]").forEach(function (el) {
    el.addEventListener("click", function () {
      revokeMember(parseInt(el.getAttribute("data-revoke"), 10));
    });
  });
}

function memberMetaText(name) {
  var m = state.memberMeta[name] || { role: "家人", from: "", perm: "可记" };
  return m.role + (m.from ? " · " + m.from + " 加入" : "") + " · " + m.perm;
}

function familyHTML() {
  function member(name, idx) {
    var isSelf = name === "爸爸" || name === state.role;
    var display = isSelf ? state.role : name;
    return '<div class="cell-row"><span class="member-main">' +
      '<span class="avatar" style="background:' + (isSelf ? "#edf3ee" : "#f7ede4") +
      ";color:" + (isSelf ? "#2e6b57" : "#a44230") + '">' + display.charAt(0) + "</span>" +
      '<span class="cell-main">' + display + '<span class="cell-sub">' +
      memberMetaText(name) + (isSelf ? " · 我" : "") + "</span></span></span>" +
      '<span class="approve-btns"><button type="button" class="e-btn" data-x="member-edit" data-v="' +
      idx + '">授权</button>' +
      (isSelf ? "" : '<button type="button" class="e-btn del" data-revoke="' + idx + '"' +
        (canAdmin() ? "" : " disabled") + '>撤权</button>') + "</span></div>";
  }
  var pendingRow = state.pendingMember
    ? '<div class="cell-row"><span class="member-main"><span class="avatar" style="background:#efeef7;color:#4c4396">' +
      state.pendingMember.charAt(0) + '</span><span class="cell-main">' + state.pendingMember +
      '<span class="cell-sub">申请加入，等你批准 · ' + state.pendingMeta.role + " · " +
      state.pendingMeta.from + '</span></span></span>' +
      '<span class="approve-btns"><button type="button" class="e-btn" data-approve' +
      (canAdmin() ? "" : " disabled") + '>批准</button>' +
      '<button type="button" class="e-btn del" data-reject' + (canAdmin() ? "" : " disabled") +
      '>拒绝</button></span></div>' : "";
  var famToday = scopeRecords("family", TODAY).filter(familyRecVisible).length;
  return subShell("家庭空间", "family",
    state.familyName + " · " + state.members.length + " 位家人一起记 · " + stageHeadline(),
    (state.familyReadonly
      ? '<div class="readonly-bar"><span>只读视角：批准/撤权/共享开关都不能改。</span>' +
        '<button type="button" data-family-readonly>切回管理员视角</button></div>'
      : '<div class="readonly-bar"><span>管理员视角：可以批准、撤权、改共享。</span>' +
        '<button type="button" data-family-readonly>切到只读视角</button></div>') +
    '<div class="cell-list">' + state.members.map(member).join("") + pendingRow + "</div>" +
    '<button type="button" class="primary-btn" data-open-sheet="inviteCode"' +
      (canAdmin() ? "" : " disabled") + '>邀请家人一起记</button>' +
    '<button type="button" class="soft-btn" data-x="join-family">我是家人，输入邀请码加入</button>' +
    '<div class="feed-tools">' +
    '<button type="button" data-open-sheet="createFamily">新建家庭</button>' +
    '<button type="button" data-x="rename-family">给家庭改名</button>' +
    '<button type="button" data-x="handover-admin">交接管理权</button></div>' +
    '<h2 class="sub-h">共享范围</h2>' +
    '<div class="seg-tabs" role="group" aria-label="共享范围">' +
      ["从现在开始", "含今天", "停止共享"].map(function (r) {
        return '<button type="button" data-share-range="' + r + '" aria-pressed="' +
          (state.shareRange === r) + '"' + (canAdmin() ? "" : " disabled") + ">" + r + "</button>";
      }).join("") + "</div>" +
    '<p class="note-line">私人备注永远不共享；' +
      (state.shareRange === "停止共享" ? "已停止共享，家人看不到新记的，家人预览里也是空的；新记的只存本机、不进待传队列。"
        : state.shareRange === "含今天" || !state.shareFromSeq
          ? "家人能看到今天的 " + famToday + " 条记录。"
        : "家人只能看到从 " + (state.shareStartDate || TODAY) + " 起新记的，今天已经记的不在共享里。") +
      (pendingCount() ? "还有 " + pendingCount() + " 条待传。" : "") +
      (state.revokedQueue ? "被撤权家人有 " + state.revokedQueue + " 条待传保留未清。" : "") + "</p>" +
    '<label class="check-row"><input type="checkbox" data-x-change="offline"' +
      (state.offline ? " checked" : "") + '> 模拟断网（新增排队、重试失败不清空）</label>' +
    '<h2 class="sub-h">共享与备份</h2><div class="cell-list">' +
      cellGoto("历史共享", state.historyShare ? "以前的记录已共享给家人" : "以前记的，要不要给家人看", "history") +
      cellGoto("加密备份", "设个密码再备份，更安心", "vault") +
      cellGoto("宝宝档案", state.babyName + " · " + state.birth + " 出生", "settings") +
    "</div>" +
    '<div class="feed-tools"><button type="button" data-x="exit-family">退出家庭（模拟）</button>' +
    '<button type="button" data-x="dissolve-family">解散家庭（模拟）</button></div>');
}

function approveMember() {
  if (!guardAdmin() || !state.pendingMember) return;
  var name = state.pendingMember;
  if (state.members.indexOf(name) === -1) state.members.push(name);
  state.memberMeta[name] = { role: state.pendingMeta.role, from: TODAY, perm: state.pendingMeta.perm };
  state.pendingMember = "";
  closeSheet(false); render();
  showUndo(name + "加入了，现在 " + state.members.length + " 位家人一起记", function () {
    state.members = state.members.filter(function (m) { return m !== name; });
    state.pendingMember = name; render();
  });
}

function rejectMember() {
  if (!guardAdmin()) return;
  var name = state.pendingMember;
  state.pendingMember = ""; state.joinState = "rejected";
  closeSheet(false); render();
  showUndo("已拒绝" + name + "这次申请（对方可重新申请）", function () {
    state.pendingMember = name; state.joinState = ""; render();
  });
}

function revokeMemberBase(idx) {
  if (!guardAdmin()) return;
  var name = state.members[idx];
  if (!name) return;
  state.members.splice(idx, 1);
  state.revokedQueue += pendingCount();
  if (state.previewAs === name) { /* 预览该成员即看不到 */ }
  closeSheet(false); render();
  showUndo("已撤掉" + name + "的权限，现在 " + state.members.length + " 位家人；待传队列保留未清",
    function () {
      state.members.splice(Math.min(idx, state.members.length), 0, name);
      state.revokedQueue = Math.max(0, state.revokedQueue - pendingCount());
      render();
    });
}

function revokeMember(idx) {
  var name = state.members[idx];
  revokeMemberBase(idx);
  if (name && state.members.indexOf(name) === -1 &&
      state.revokedMembers.indexOf(name) === -1) state.revokedMembers.push(name);
}

function familySheet() {
  familySheetBase();
  var box = sheetBox;
  var note = box.querySelector(".sheet-note");
  if (note) note.textContent = state.familyName + " · " + state.members.length +
    " 位家人一起记 · " + stageHeadline();
}

registerActions(["rename-family", "member-edit", "handover-admin", "join-family", "exit-family", "dissolve-family"], function (act, v, el, e) {
  if (act === "rename-family") {
    simpleSheet("给家庭改名",
      '<p class="sheet-note">只改现有家庭的名字，不新建；成员（' + state.members.length +
      " 位）、待批准和记录都不动。</p>" +
      fieldHTML("家庭名字", "rnName", state.familyName) +
      '<button type="button" class="primary-btn" data-rn-save>保存新名字</button>',
      function (box) {
        box.querySelector("[data-rn-save]").addEventListener("click", function () {
          var nEl = document.getElementById("rnName");
          if (!nEl.value.trim()) { markInvalid(nEl, "名字还没填"); return; }
          var old = state.familyName; state.familyName = nEl.value.trim();
          closeSheet(false); render();
          showUndo("家庭已改名「" + state.familyName + "」，成员还是 " +
            state.members.length + " 位", function () {
            state.familyName = old; render(); });
        });
      });
  }
  else if (act === "member-edit") {
    var name = state.members[+v]; if (!name) return;
    var meta = state.memberMeta[name] || { role: "家人", from: TODAY, perm: "可记" };
    simpleSheet("授权：" + name,
      '<div class="field"><label>角色</label></div>' +
      segHTML("meRole", ["管理员", "家人", "只看"], meta.role) +
      fieldHTML("授权开始日期", "meFrom", meta.from || TODAY, "date") +
      '<div class="field"><label>权限</label></div>' +
      segHTML("mePerm", ["可记", "只看"], meta.perm) +
      '<button type="button" class="primary-btn" data-me-save>保存授权</button>',
      function (box) {
        box.querySelector("[data-me-save]").addEventListener("click", function () {
          if (!guardAdmin()) return;
          var dEl = document.getElementById("meFrom");
          if (!validDateStr(dEl.value)) { markInvalid(dEl, "授权日期不对"); return; }
          state.memberMeta[name] = { role: segVal("meRole"), from: dEl.value, perm: segVal("mePerm") };
          if (name === state.role || name === "爸爸") {
            state.familyReadonly = segVal("mePerm") === "只看";
            state.adminView = segVal("meRole") === "管理员";
          }
          closeSheet(false); render(); showToast(name + "的授权已更新");
        });
      });
  }
  else if (act === "handover-admin") {
    var others = state.members.filter(function (m) { return m !== "爸爸" && m !== state.role; });
    simpleSheet("交接管理权",
      '<p class="sheet-note">把管理员交给家人，你变成普通家人（模拟，可撤销）。</p>' +
      (others.length ? others.map(function (m) {
        return '<button type="button" class="soft-btn" data-ho-to="' + esc(m) + '">交给' + esc(m) + "</button>";
      }).join("") : '<p class="sheet-note">还没有其他家人，先邀请。</p>'),
      function (box) {
        box.querySelectorAll("[data-ho-to]").forEach(function (b) {
          b.addEventListener("click", function () {
            if (!guardAdmin()) return;
            var to = b.getAttribute("data-ho-to");
            state.memberMeta[to] = Object.assign({}, state.memberMeta[to], { role: "管理员" });
            state.adminView = false;
            closeSheet(false); render();
            showUndo("管理权已交给" + to + "（模拟）", function () {
              state.adminView = true; render(); });
          });
        });
      });
  }
  else if (act === "join-family") {
    simpleSheet("输入邀请码加入",
      fieldHTML("邀请码", "joinCode", "") +
      fieldHTML("你的称呼", "joinName", "奶奶") +
      '<p class="sheet-note">填家人给你的邀请码（在家庭空间点「邀请家人」能生成）。' +
      "码不对或过期都会被拒绝；被拒绝后可重新申请。</p>" +
      '<button type="button" class="primary-btn" data-join-do>' +
      (state.joinState === "rejected" ? "重新申请加入" : "申请加入") + "</button>",
      function (box) {
        box.querySelector("[data-join-do]").addEventListener("click", function () {
          var codeEl = document.getElementById("joinCode");
          var nameEl = document.getElementById("joinName");
          var code = codeEl.value.trim().toUpperCase();
          if (!code) { markInvalid(codeEl, "邀请码还没填"); return; }
          if (code === "EXPIRED" ||
              (state.inviteCode && code === state.inviteCode &&
               Date.now() > state.inviteExpiresAt)) {
            markInvalid(codeEl, "邀请码已过期，让家人重新生成一个"); return;
          }
          var codeOk = state.inviteCode
            ? code === state.inviteCode
            : /^TAOTAO \d{4}$/.test(code);
          if (!codeOk) {
            markInvalid(codeEl, "邀请码不对（无效码），核对一下再填"); return;
          }
          if (!nameEl.value.trim()) { markInvalid(nameEl, "称呼还没填"); return; }
          state.pendingMember = nameEl.value.trim();
          state.pendingMeta = { role: "家人", from: TODAY, perm: "可记" };
          state.joinState = "pending";
          closeSheet(false); state.sub = "family"; state.page = "mine"; render();
          showToast("已申请加入，等管理员批准");
        });
      });
  }
  else if (act === "exit-family" || act === "dissolve-family") {
    var dissolve = act === "dissolve-family";
    simpleSheet(dissolve ? "解散家庭（模拟）" : "退出家庭（模拟）",
      '<p class="sheet-note">' + (dissolve
        ? "解散后家人都看不到共享记录，本机记录保留。预览模拟，可撤销。"
        : "退出后你看不到家庭记录，本机个人记录保留。预览模拟，可撤销。") + "</p>" +
      '<button type="button" class="danger-btn" data-exit-do>确认' + (dissolve ? "解散" : "退出") + "</button>" +
      '<button type="button" class="soft-btn" data-sheet-close>取消</button>',
      function (box) {
        box.querySelector("[data-exit-do]").addEventListener("click", function () {
          var snap = snapshotAll();
          if (dissolve) { state.shareRange = "停止共享"; state.members = [state.role]; }
          else state.sharedMode = "personal";
          closeSheet(false); render();
          showUndo(dissolve ? "家庭已解散（模拟），共享已停止" : "已退出家庭（模拟）",
            function () { restoreAll(snap); render(); });
        });
      });
  }
});
