function restoreSheet() {
  var lb = restoreSource();
  if (!lb) {
    openSheet("从备份恢复",
      '<p class="sheet-note">还没有备份。先备份一次，换手机时才能恢复。</p>' +
      '<button type="button" class="primary-btn" data-rs-backup>先去备份</button>',
      function (box) { box.querySelector("[data-rs-backup]").addEventListener("click", backupNowSheet); });
    return;
  }
  var d = restoreDiff(), light = lb.kind === "轻备份";
  var fc = countsFromSnap(lb.snap, lb.kind);
  function line(label, dd) {
    return cellPill(label, "本机新增 " + dd.localNew.length + " · 备份有本机没有 " +
      dd.backupOnly.length + " · 同一条改过 " + dd.modified.length + " · 一样 " + dd.same,
      dd.localNew.length || dd.modified.length ? "先看清" : "无差异",
      dd.localNew.length || dd.modified.length ? "pill-todo" : "pill-done");
  }
  var ex = d.records.localNew.slice(0, 3).map(function (r) {
    return r.date + " " + r.time + " " + recordLabel(r); }).join("；");
  var assoc = verifyAssociations(false);
  openSheet("从备份恢复",
    '<p class="sheet-note">选中的' + (lb.kind || "备份") + "：" + lb.date + " · 文件里 " +
    fc.total + " 条记录、" + fc.photos + " 张照片、成长 " + fc.growth + " 次。" +
    "恢复范围：记录、" + (light ? "（轻备份不含照片，本机照片保留不替换）" : "照片、") +
    "成长、里程碑、疫苗、体检、待办提醒、档案、计时、设置。" +
    "不恢复：账号、成员授权、待批准、共享范围（保持现在）。" +
    "默认保留本机新增；先看差异，确认了才动，取消什么都不变。</p>" +
    '<div class="cell-list">' + line("记录", d.records) +
    (light ? cellPill("照片", "轻备份不含照片，本机 " + DB.photos.length + " 张全部保留",
        "不替换", "pill-done") : line("照片", d.photos)) +
    line("成长", d.growth) + line("里程碑", d.milestones) +
    line("疫苗", d.vaccines) + line("待办提醒", d.todos) + "</div>" +
    (ex ? '<p class="sheet-note">本机新增（默认保留）：' + esc(ex) + "</p>" : "") +
    '<p class="sheet-note">关联检查：' + (assoc.length
      ? assoc.join("；") + "。恢复后会自动清理孤儿关联。"
      : "成长/里程碑/疫苗关联都对得上。") + "</p>" +
    '<div class="field"><label>同 ID 改过的条目怎么办</label></div>' +
    segHTML("restoreConflict", ["保留本机的", "用备份的"], "保留本机的") +
    '<label class="check-row"><input type="checkbox" id="rsFill" checked> 补回备份有、本机没有的条目</label>' +
    '<label class="check-row"><input type="checkbox" id="rsProfile" checked> 恢复档案与设置（昵称/生日/阶段/预设/入口顺序）</label>' +
    '<label class="check-row"><input type="checkbox" id="rsTimers" checked> 恢复睡眠计时（当前账号）</label>' +
    '<label class="check-row"><input type="checkbox" id="rsFail"> 模拟恢复失败（验回滚）</label>' +
    '<button type="button" class="primary-btn" data-rs-confirm>确认恢复</button>' +
    '<button type="button" class="soft-btn" data-sheet-close>取消，先不恢复</button>',
    function (box) {
      box.querySelector("[data-rs-confirm]").addEventListener("click", function () {
        var before = snapshotAll();
        var keepLocal = segVal("restoreConflict") !== "用备份的";
        var fill = box.querySelector("#rsFill").checked;
        var fail = box.querySelector("#rsFail").checked;
        function merge(cur, snap, keyFn) {
          keyFn = keyFn || function (x) { return x.id; };
          var by = {}; cur.forEach(function (x) { by[keyFn(x)] = x; });
          (snap || []).forEach(function (x) {
            if (!by[keyFn(x)]) { if (fill) cur.push(JSON.parse(JSON.stringify(x))); }
            else if (!keepLocal) {
              var i = cur.indexOf(by[keyFn(x)]);
              cur[i] = JSON.parse(JSON.stringify(x));
            }
          });
          return cur;
        }
        DB.records = merge(DB.records, lb.snap.records);
        if (!light) DB.photos = merge(DB.photos, lb.snap.photos);
        DB.growth = merge(DB.growth, lb.snap.growth);
        DB.milestones = merge(DB.milestones, lb.snap.milestones);
        state.vaccines = merge(state.vaccines, lb.snap.vaccines,
          function (v) { return v.name; });
        state.checkups = merge(state.checkups, lb.snap.checkups);
        state.todos = merge(state.todos, lb.snap.todos, function (t) { return t.t; });
        state.pumping = merge(state.pumping, lb.snap.pumping);
        if (box.querySelector("#rsProfile").checked) {
          state.babyName = lb.snap.babyName; state.birth = lb.snap.birth;
          if (lb.snap.stage) state.stage = lb.snap.stage;
          if (lb.snap.stageData) state.stageData = JSON.parse(JSON.stringify(lb.snap.stageData));
          if (lb.snap.presets) state.presets = lb.snap.presets.slice();
          if (lb.snap.feedMode !== undefined) state.feedMode = lb.snap.feedMode;
          if (lb.snap.profileExtra) state.profileExtra = JSON.parse(JSON.stringify(lb.snap.profileExtra));
          if (lb.snap.entryOrder) state.entryOrder = lb.snap.entryOrder.slice();
          if (lb.snap.showSec) state.showSec = JSON.parse(JSON.stringify(lb.snap.showSec));
          if (lb.snap.reminders) state.reminders = JSON.parse(JSON.stringify(lb.snap.reminders));
          if (lb.snap.bagDone) state.bagDone = JSON.parse(JSON.stringify(lb.snap.bagDone));
        }
        if (box.querySelector("#rsTimers").checked && lb.snap.sleepTimers) {
          Object.keys(lb.snap.sleepTimers).forEach(function (k) {
            if (k.indexOf(state.account + "|") === 0)
              state.sleepTimers[k] = JSON.parse(JSON.stringify(lb.snap.sleepTimers[k]));
          });
        }
        /* 成员授权/待批/共享保持当前，不被旧快照改回 */
        var repaired = verifyAssociations(true);
        if (fail) {
          restoreAll(before);
          showToast("恢复失败，已回滚到恢复前，本机数据没动");
          restoreSheet(); return;
        }
        state.restoreSource = null;
        closeSheet(false); render();
        showUndo("恢复完成：本机新增保留 " + d.records.localNew.length + " 条" +
          (light ? "，照片未替换（" + DB.photos.length + " 张）" : "") +
          (repaired.length ? "，清理孤儿关联 " + repaired.length + " 处" : "") +
          "，授权保持现在", function () {
          restoreAll(before); render();
        });
      });
    });
}
