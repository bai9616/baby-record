function vaccineRegisterSheet(idx) {
  var v = state.vaccines[idx];
  if (!v) return;
  openSheet("登记接种",
    '<div class="count-big">' + esc(v.name) + "</div>" +
    fieldHTML("计划日 / 预约日", "vacPlan", v.appt || v.plan, "date") +
    fieldHTML("已打日", "vacDone", v.doneDate || TODAY, "date") +
    fieldHTML("地点", "vacPlace", v.place || "社区卫生服务中心") +
    '<div class="field"><label for="vacNote">备注</label>' +
    '<textarea id="vacNote" placeholder="比如：打完观察了半小时，没发烧">' +
    esc(v.note || "") + "</textarea></div>" +
    '<button type="button" class="primary-btn" data-vac-save>保存登记（已打）</button>' +
    '<button type="button" class="soft-btn" data-vac-appt>只预约/改约，先不算已打</button>' +
    (v.done ? '<button type="button" class="danger-btn" data-vac-undo>撤销已打标记</button>' : "") +
    '<button type="button" class="soft-btn" data-sheet-close>取消，不改</button>',
    function (box) {
      box.querySelector("[data-vac-appt]").addEventListener("click", function () {
        if (!guardWrite()) return;
        var pEl = document.getElementById("vacPlan");
        if (!validDateStr(pEl.value)) { markInvalid(pEl, "预约日期不对"); return; }
        var oldAppt = v.appt, oldPlan = v.plan;
        v.appt = pEl.value; v.plan = pEl.value;
        closeSheet(false); render();
        showUndo(v.name + "已改约到 " + v.appt + "（下一针/日历同步）", function () {
          v.appt = oldAppt; v.plan = oldPlan; render(); });
      });
      box.querySelector("[data-vac-save]").addEventListener("click", function () {
        if (!guardWrite()) return;
        var pEl = document.getElementById("vacPlan"), dEl = document.getElementById("vacDone");
        if (!validDateStr(pEl.value)) { markInvalid(pEl, "计划日不对"); return; }
        if (!validDateStr(dEl.value)) { markInvalid(dEl, "已打日不对"); return; }
        if (dEl.value > TODAY) { markInvalid(dEl, "已打日不能是未来"); return; }
        var snap = snapshotAll();
        v.plan = pEl.value; v.doneDate = dEl.value;
        v.place = document.getElementById("vacPlace").value.trim();
        v.note = document.getElementById("vacNote").value.trim();
        var wasDone = v.done; v.done = true;
        if (!wasDone || !v.recordId || !byId(v.recordId)) {
          var rec = addRecord({ type: "other", editType: "日记", date: v.doneDate,
            vaccineName: v.name, label: "疫苗 · " + v.name + " 已打" });
          v.recordId = rec.id;
        } else byId(v.recordId).date = v.doneDate;
        var nx = nextVaccine();
        closeSheet(false); refreshData();
        showUndo("已登记：" + v.name + (nx ? "，下一针是" + nx.v.name : "，清单都打完了"),
          function () { restoreAll(snap); refreshData(); });
      });
      var undoBtn = box.querySelector("[data-vac-undo]");
      if (undoBtn) undoBtn.addEventListener("click", function () {
        if (!guardWrite()) return;
        var snap = snapshotAll();
        if (v.recordId) removeRecordById(v.recordId);
        v.done = false; v.doneDate = ""; v.recordId = "";
        closeSheet(false); refreshData();
        showUndo("已撤销标记，" + v.name + "回到待记录", function () {
          restoreAll(snap); refreshData(); });
      });
    });
}
