function createFamilySheet() {
  openSheet("新建家庭",
    '<p class="sheet-note">这是新建一个家庭（和给现有家庭改名是两回事）。' +
    "新家庭不带原成员、待批准和家庭记录；个人记录保留。可撤销。</p>" +
    fieldHTML("家庭名字", "cfFamily", state.babyName + "的家庭") +
    fieldHTML("你的称呼", "cfName", state.role) +
    fieldHTML("宝宝昵称", "cfBaby", state.babyName) +
    '<div class="field"><label>你是谁</label></div>' +
    segHTML("cfRole", ["爸爸", "妈妈", "爷爷奶奶", "其他家人"], state.role) +
    '<button type="button" class="primary-btn" data-cf-save>创建，邀请家人一起记</button>' +
    '<button type="button" class="soft-btn" data-sheet-close>取消</button>',
    function (box) {
      box.querySelector("[data-cf-save]").addEventListener("click", function () {
        var fEl = document.getElementById("cfFamily");
        var babyEl = document.getElementById("cfBaby");
        if (!fEl.value.trim()) { markInvalid(fEl, "家庭名字还没填"); return; }
        if (!babyEl.value.trim()) { markInvalid(babyEl, "宝宝昵称还没填"); return; }
        var snap = snapshotAll();
        state.familyName = fEl.value.trim();
        state.babyName = babyEl.value.trim();
        state.role = segVal("cfRole") || state.role;
        state.members = [state.role];
        state.pendingMember = "";
        state.pendingMeta = { role: "家人", from: TODAY, perm: "可记" };
        state.memberMeta = {};
        state.memberMeta[state.role] = { role: "管理员", from: TODAY, perm: "可记" };
        state.revokedMembers = []; state.previewAs = ""; state.familyPreview = false;
        state.shareRange = "含今天"; state.shareFromSeq = DB.seq;
        state.shareStartDate = TODAY; state.shareKind = "全部";
        state.historyShare = false; state.historySharedDays = {};
        state.historyWithdrawnDays = {}; state.historyFailedDays = {};
        state.photoShare = false; state.photoConfirmed = false;
        state.inviteCode = ""; state.inviteExpiresAt = 0; state.joinState = "";
        state.familyReadonly = false; state.adminView = true;
        DB.records = DB.records.filter(function (r) { return r.scope !== "family"; });
        DB.growth = DB.growth.filter(function (g) { return (g.scope || "family") !== "family"; });
        DB.photos = DB.photos.filter(function (ph) { return (ph.scope || "family") !== "family"; });
        DB.milestones = DB.milestones.filter(function (m) {
          return (m.scope || "family") !== "family"; });
        state.pendingDeleteQueue = state.pendingDeleteQueue.filter(function (d) {
          return d.owner !== state.account; });
        delete state.sleepTimers[sleepKey(state.account, "family")];
        syncSleepLegacy();
        closeSheet(false);
        state.version = "redesign"; state.sub = "family"; state.page = "mine"; render();
        showUndo("新家庭「" + state.familyName + "」建好了：只有你 1 位成员，" +
          "无待批准、无原家庭数据", function () {
          restoreAll(snap); render(); });
      });
    });
}
