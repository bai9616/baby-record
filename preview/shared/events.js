document.addEventListener("click", function (e) {
  const el = e.target.closest && e.target.closest("[data-x]");
  if (!el) return;
  const act = el.getAttribute("data-x");
  const handle = previewActions.get(act);
  if (handle) handle(act, el.getAttribute("data-v"), el, e);
});

document.addEventListener("change", function (e) {
  var el = e.target.closest ? e.target.closest("[data-x-change]") : null;
  if (!el) return;
  var act = el.getAttribute("data-x-change");
  if (act === "offline") {
    state.offline = el.checked; render();
    showToast(state.offline ? "已模拟断网：新增排队，重试会失败不清空" : "已联网，可重试待传");
  } else if (act === "hist-day") {
    state.historyDays[el.getAttribute("data-v")] = el.checked; render();
  }
});

document.addEventListener("click", function (e) {
  if (e.target.closest && e.target.closest("[data-time-more]")) { state.timeExpanded = true; render(); }
  if (e.target.closest && e.target.closest("[data-time-less]")) { state.timeExpanded = false; render(); }
});

document.addEventListener("click", function (e) {
  var t = e.target;
  function hit(sel) { return t.closest ? t.closest(sel) : null; }
  var el;
  if ((el = hit("[data-share-range]"))) {
    e.preventDefault(); e.stopPropagation();
    if (!guardAdmin()) return;
    state.shareRange = el.getAttribute("data-share-range");
    if (state.shareRange === "从现在开始") {
      state.shareFromSeq = DB.seq; state.shareStartDate = TODAY;
    }
    render();
    showToast(state.shareRange === "停止共享"
      ? "已停止共享：家人看不到新记的，新记只存本机"
      : "共享范围：" + state.shareRange);
    return;
  }
  if ((el = hit("[data-history-share]"))) {
    e.preventDefault(); e.stopPropagation();
    if (!guardAdmin()) return;
    state.historyShare = !state.historyShare; render();
    showToast(state.historyShare
      ? "总开关已打开：还要逐日确认，没确认的天家人看不到"
      : "总开关已关：以前的都看不到（逐日确认记录保留）");
    return;
  }
  if ((el = hit("[data-photo-share]"))) {
    e.preventDefault(); e.stopPropagation();
    if (!guardAdmin()) return;
    state.photoShare = !state.photoShare;
    state.photoConfirmed = false;
    render();
    showToast(state.photoShare ? "照片共享待单独确认，确认前家人看不到"
      : "照片不共享了");
    return;
  }
  if ((el = hit("[data-pending-retry]"))) {
    e.preventDefault(); e.stopPropagation();
    retryPending();
    return;
  }
  if ((el = hit("[data-todo],[data-home-todo]")) && !canWrite()) {
    e.preventDefault(); e.stopPropagation(); guardWrite(); return;
  }
  if ((el = hit("[data-approve],[data-reject],[data-revoke]")) && !canAdmin()) {
    e.preventDefault(); e.stopPropagation(); guardAdmin(); return;
  }
  if ((el = hit('[data-action="看大图"]'))) {
    var ph = DB.photos.filter(function (x) {
      return x.id === el.getAttribute("data-photo-id"); })[0];
    if (ph && state.familyPreview && !photoVisible(ph)) {
      e.preventDefault(); e.stopPropagation();
      showToast("家人预览看不到这张照片"); return;
    }
    if (ph) {
      e.preventDefault(); e.stopPropagation();
      openSheet("照片", photoHTML(ph) +
        '<p class="sheet-note">' + esc(ph.note || "占位图示意") + "；" +
        (ph.private ? "这张只自己看，家人预览里不会出现。"
          : state.familyPreview ? "家人预览里能看到。" : "家人共享确认后能看到。") + "</p>");
      return;
    }
  }
  if ((el = hit("[data-vault-export]"))) {
    e.preventDefault(); e.stopPropagation();
    var p1 = document.getElementById("vaultPwd").value;
    var p2 = document.getElementById("vaultPwd2").value;
    if (p1.length < 10) { showToast("密码至少 10 位"); return; }
    if (p1 !== p2) { showToast("两次密码不一样"); return; }
    state.vaultState = { progress: 0, cancelled: false, pwdHash: vaultHash(p1),
      volumes: [{ saved: false }, { saved: false }, { saved: false }] };
    render(); showToast("加密备份分 3 卷，逐卷保存（模拟）");
    return;
  }
  if ((el = hit("[data-save-stage]"))) {
    e.preventDefault(); e.stopPropagation();
    if (state.stage === "已出生") {
      var bEl = document.getElementById("setBirth");
      if (bEl) {
        if (!validDateStr(bEl.value)) { markInvalid(bEl, "出生日期不对"); return; }
        if (bEl.value > TODAY) { markInvalid(bEl, "出生日期不能是未来"); return; }
        state.birth = bEl.value;
      }
    } else if (state.stage === "孕期") {
      var dEl = document.getElementById("setDue");
      if (dEl) {
        if (!validDateStr(dEl.value)) { markInvalid(dEl, "预产期不对"); return; }
        state.stageData.due = dEl.value;
      }
    } else {
      var lEl = document.getElementById("setLmp"), cEl = document.getElementById("setCycle");
      if (lEl && !validDateStr(lEl.value)) { markInvalid(lEl, "末次月经日期不对"); return; }
      if (cEl && !(parseInt(cEl.value, 10) > 0)) { markInvalid(cEl, "周期天数要大于 0"); return; }
      if (lEl) state.stageData.lmp = lEl.value;
      if (cEl) state.stageData.cycle = cEl.value;
    }
    render();
    showToast("阶段已保存：" + stageHeadline() + "，首页和时光跟着变了");
    return;
  }
  if ((el = hit("[data-sleep]"))) {
    e.preventDefault(); e.stopPropagation();
    if (!guardWrite()) return;
    var key = sleepKey(state.account, state.sharedMode);
    var timer = state.sleepTimers[key];
    if (timer) {
      var sleptMin = timerMinutes(timer);
      if (sleptMin <= 0) {
        showToast("刚开始睡，还没满 1 分钟，不记 0 分钟；继续计时或撤销开始");
        return;
      }
      var savedTimer = JSON.parse(JSON.stringify(timer));
      delete state.sleepTimers[key];
      syncSleepLegacy();
      var rec = addRecord({ type: "sleep", scope: savedTimer.scope,
        date: savedTimer.startDate, time: savedTimer.start,
        endDate: TODAY, endTime: NOW_TIME, extra: { owner: savedTimer.owner } });
      refreshData();
      showUndo("已记睡眠结束 · 这次睡了 " + fmtDurLong(sleptMin) +
        (savedTimer.startDate !== TODAY ? "（跨日 " + savedTimer.startDate + " 开始）" : "") +
        "（" + savedTimer.owner + " · " +
        (savedTimer.scope === "family" ? "家庭" : "个人") + "）", function () {
        removeRecordById(rec.id);
        state.sleepTimers[key] = savedTimer;
        syncSleepLegacy(); refreshData();
      });
    } else {
      state.sleepTimers[key] = { account: state.account, scope: state.sharedMode,
        owner: state.role, startDate: TODAY, start: NOW_TIME };
      syncSleepLegacy(); render();
      showUndo("已记开始睡眠（" + state.role + " · " +
        (state.sharedMode === "family" ? "家庭" : "个人") +
        "，切账号/关掉重开计时都在）", function () {
        delete state.sleepTimers[key]; syncSleepLegacy(); render();
      });
    }
    return;
  }
  if ((el = hit("[data-gr-save]"))) {
    var hEl = document.getElementById("grHeight");
    if (hEl) {
      var ch = checkPositive(hEl, "身高");
      var cw2 = checkPositive(document.getElementById("grWeight"), "体重");
      var dEl2 = document.getElementById("grDate");
      if (!ch.ok || !cw2.ok) { e.preventDefault(); e.stopPropagation(); return; }
      if (dEl2 && (!validDateStr(dEl2.value) || dEl2.value > TODAY)) {
        e.preventDefault(); e.stopPropagation();
        markInvalid(dEl2, "日期不对或未来"); return;
      }
    }
    return;
  }
}, true);
