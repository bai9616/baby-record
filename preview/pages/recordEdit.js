var EDIT_TYPES = ["喂奶", "尿布", "睡眠", "身高体重", "日记", "辅食", "胎动"];

function editTypeOf(rec) {
  if (!rec) return "喂奶";
  if (rec.type === "feed") return "喂奶";
  if (rec.type === "diaper") return "尿布";
  if (rec.type === "sleep") return "睡眠";
  return rec.editType || "日记";
}

function editFormHTMLBase(type, rec) {
  var when = rec ? rec.date + " " + rec.time : recDateStr() + " " + NOW_TIME;
  var extra = (rec && rec.extra) || {};
  var t = '<div class="form-row"><label for="editTime">时间</label>' +
    '<input id="editTime" type="text" value="' + when + '" inputmode="numeric"></div>';
  var note = '<textarea class="form-note" id="editNote" rows="2" aria-label="备注" placeholder="备注（可不填）">' +
    (extra.note || "") + "</textarea>";
  function opts(list, cur) {
    return list.map(function (o) {
      return "<option" + (o === cur ? " selected" : "") + ">" + o + "</option>";
    }).join("");
  }
  if (type === "喂奶") return t +
    '<div class="form-row"><label for="editAmount">奶量 ml</label><input id="editAmount" type="number" value="' +
    (rec && rec.type === "feed" ? (rec.amount || 0)
      : (summaryOf(state.sharedMode, TODAY).lastFeed || {}).amount || state.presets[0]) + '" inputmode="numeric"></div>' +
    '<div class="form-row"><label for="editKind">种类</label><select id="editKind">' +
    opts(["奶粉", "母乳", "混合", "亲喂"], rec && rec.type === "feed" ? rec.kind : "奶粉") +
    "</select></div>" + note;
  if (type === "尿布") return t +
    '<div class="form-row"><label for="editKind">情况</label><select id="editKind">' +
    opts(["尿湿", "便便", "混合"], rec && rec.type === "diaper" ? rec.kind : "尿湿") +
    "</select></div>" + note;
  if (type === "睡眠") return t +
    '<div class="form-row"><label for="editEnd">醒了</label><input id="editEnd" type="text" value="' +
    (rec && rec.type === "sleep" ? (rec.endDate || rec.date) + " " + (rec.endTime || "")
      : recDateStr() + " " + NOW_TIME) + '"></div>' + note;
  if (type === "身高体重") return t +
    '<div class="form-row"><label for="editHeight">身高 cm</label><input id="editHeight" type="number" value="' +
    (extra.height || (latestGrowth() || {}).height || "") + '"></div>' +
    '<div class="form-row"><label for="editWeight">体重 kg</label><input id="editWeight" type="number" value="' +
    (extra.weight || (latestGrowth() || {}).weight || "") + '"></div>' +
    '<div class="form-row"><label for="editHead">头围 cm</label><input id="editHead" type="number" value="' +
    (extra.head || (latestGrowth() || {}).head || "") + '"></div>' + note;
  if (type === "日记") return t +
    '<textarea class="form-note" id="editDiary" rows="3" aria-label="日记" placeholder="今天陶陶……">' +
    (extra.diary || "") + "</textarea>";
  if (type === "辅食") return t +
    '<div class="form-row"><label for="editFood">吃了什么</label><input id="editFood" type="text" value="' + (extra.food || "米粉") + '"></div>' +
    '<div class="form-row"><label for="editFoodAmt">吃了多少</label><input id="editFoodAmt" type="text" value="' + (extra.foodAmt || "小半碗") + '"></div>' + note;
  return t +
    '<div class="form-row"><label for="editKicks">胎动次数</label><input id="editKicks" type="number" value="' + (extra.kicks || "10") + '" inputmode="numeric"></div>' +
    '<div class="form-row"><label for="editKickMin">用了几分钟</label><input id="editKickMin" type="number" value="' + (extra.kickMin || "30") + '" inputmode="numeric"></div>' + note;
}

function recordEditHTML() {
  var rec = byId(state.editingId);
  var active = editTypeOf(rec);
  var types = EDIT_TYPES.map(function (t) {
    return '<button type="button" data-edit-type="' + t + '" aria-pressed="' + (t === active) + '">' + t + "</button>";
  }).join("");
  return subShell("记录编辑", "record",
    rec ? "正在改 " + rec.time + " " + recordLabel(rec) + "，改完点保存"
      : "类型换了，下面要填的也跟着换；改完点保存",
    '<div class="seg-tabs seg-wrap" role="group" aria-label="记录类型">' + types + "</div>" +
    '<div class="form-list" data-edit-form>' + editFormHTML(active, rec) + "</div>" +
    (canWrite() ? "" : '<p class="note-line">家庭只读：只能看，不能改。关掉只读再记。</p>') +
    '<button type="button" class="primary-btn" data-save-record' + roAttr() + '>保存</button>' +
    '<button type="button" class="danger-btn" data-action="删除这条记录"' +
    (rec && canWrite() ? "" : " disabled") + '>删除这条记录</button>');
}

function editFormHTML(type, rec) {
  var html = editFormHTMLBase(type, rec);
  if (type === "喂奶") {
    html += '<div class="feed-tools">' + state.presets.map(function (p) {
      return '<button type="button" data-x="edit-quick" data-v="' + p + '">' + p + "ml</button>";
    }).join("") + "</div>" +
    '<label class="check-row"><input type="checkbox" id="editUnknown"' +
    (rec && rec.amount == null && !rec.items ? " checked" : "") + '> 奶量未知（缺量，只记次数）</label>';
    if (rec && rec.items) {
      var direct = rec.items.filter(function (i) { return i.method === "direct"; })[0] || {};
      var bottle = rec.items.filter(function (i) { return i.method === "bottle"; })[0] || {};
      html += '<p class="sheet-note">组合拆项：亲喂左/右分钟 + 瓶喂 ml，改完保存同步总量。</p>' +
        fieldHTML("亲喂左分钟", "editLeftMin", Math.round((direct.leftMs || 0) / 60000), "number") +
        fieldHTML("亲喂右分钟", "editRightMin", Math.round((direct.rightMs || 0) / 60000), "number") +
        fieldHTML("瓶喂 ml", "editBottleMl", bottle.ml || 0, "number");
    }
  }
  if (type === "胎动") {
    html += '<button type="button" class="soft-btn" data-x="kick-tap">点记一次胎动（+1）</button>';
  }
  html += '<button type="button" class="soft-btn" data-x="edit-photo">' +
    (rec && rec.extra && rec.extra.photo ? "已附图（示意），点换一张" : "附一张图（示意）") + "</button>" +
    '<label class="check-row"><input type="checkbox" id="editFail"> 模拟保存失败（验保留输入）</label>';
  return html;
}

document.addEventListener("click", function (e) {
  var el = e.target.closest ? e.target.closest("[data-save-record]") : null;
  if (!el) return;
  e.preventDefault(); e.stopPropagation();
  if (!guardWrite()) return;
  var failEl = document.getElementById("editFail");
  function val(id) { var x = document.getElementById(id); return x ? x.value.trim() : ""; }
  var typeBtn = document.querySelector("[data-edit-type][aria-pressed=\"true\"]");
  var editType = typeBtn ? typeBtn.getAttribute("data-edit-type") : "喂奶";
  var tEl = document.getElementById("editTime");
  var cw = checkWhen(tEl); if (!cw.ok) return;
  var fields = { date: cw.when.date, time: cw.when.time, extra: { note: val("editNote") } };
  var photoBtn = document.querySelector('[data-x="edit-photo"]');
  if (photoBtn && photoBtn.dataset.attached) fields.extra.photo = "示意附图";
  if (editType === "喂奶") {
    var unknown = (document.getElementById("editUnknown") || {}).checked;
    var bottleEl = document.getElementById("editBottleMl");
    fields.type = "feed"; fields.kind = val("editKind") || "奶粉"; fields.label = "";
    if (bottleEl) {
      var lm = checkPositive(document.getElementById("editLeftMin"), "左分钟", true); if (!lm.ok) return;
      var rm = checkPositive(document.getElementById("editRightMin"), "右分钟", true); if (!rm.ok) return;
      var bm = checkAmount(bottleEl, { allowZero: true }); if (!bm.ok) return;
      fields.items = [{ method: "direct",
        leftMs: (parseFloat(lm.value) || 0) * 60000,
        rightMs: (parseFloat(rm.value) || 0) * 60000 }];
      if (bm.value > 0) fields.items.push({ method: "bottle", ml: bm.value });
      fields.amount = bm.value;
      fields.minutes = Math.round((parseFloat(lm.value) || 0) + (parseFloat(rm.value) || 0));
      fields.kind = bm.value > 0 ? "混合" : "亲喂";
    } else {
      var ca = checkAmount(document.getElementById("editAmount"), { allowEmpty: unknown });
      if (!ca.ok) return;
      if (!unknown && ca.value == null) {
        markInvalid(document.getElementById("editAmount"), "奶量还没填，或勾「奶量未知」"); return;
      }
      fields.amount = unknown ? null : ca.value;
      fields.items = null;
      if (fields.kind !== "亲喂") fields.minutes = 0;
    }
  } else if (editType === "尿布") {
    fields.type = "diaper"; fields.kind = val("editKind") || "尿湿"; fields.label = ""; fields.items = null;
  } else if (editType === "睡眠") {
    var eEl = document.getElementById("editEnd");
    var ce = checkWhen(eEl, { fallbackDate: cw.when.date }); if (!ce.ok) return;
    if (dtMs(ce.when.date, ce.when.time) <= dtMs(cw.when.date, cw.when.time)) {
      markInvalid(eEl, "醒来不晚于睡着；跨午夜把醒来日期写次日"); return;
    }
    fields.type = "sleep"; fields.endDate = ce.when.date; fields.endTime = ce.when.time;
    fields.label = ""; fields.items = null;
  } else if (editType === "身高体重") {
    var ch = checkPositive(document.getElementById("editHeight"), "身高"); if (!ch.ok) return;
    var cwt = checkPositive(document.getElementById("editWeight"), "体重"); if (!cwt.ok) return;
    fields.type = "other"; fields.editType = editType; fields.items = null;
    fields.extra.height = ch.value; fields.extra.weight = cwt.value;
    fields.extra.head = val("editHead");
    fields.label = growthLabel({ height: ch.value, weight: cwt.value, head: val("editHead") });
  } else if (editType === "日记") {
    if (!val("editDiary")) { markInvalid(document.getElementById("editDiary"), "日记还没写"); return; }
    fields.type = "other"; fields.editType = editType; fields.items = null;
    fields.extra.diary = val("editDiary"); fields.label = "日记 · " + val("editDiary");
  } else if (editType === "辅食") {
    if (!val("editFood")) { markInvalid(document.getElementById("editFood"), "吃了什么还没填"); return; }
    fields.type = "other"; fields.editType = editType; fields.items = null;
    fields.extra.food = val("editFood"); fields.extra.foodAmt = val("editFoodAmt");
    fields.label = "辅食 · " + val("editFood") + " " + val("editFoodAmt");
  } else {
    var ck = checkPositive(document.getElementById("editKicks"), "胎动次数"); if (!ck.ok) return;
    var cm = checkPositive(document.getElementById("editKickMin"), "分钟", true); if (!cm.ok) return;
    fields.type = "other"; fields.editType = editType; fields.items = null;
    fields.extra.kicks = ck.value; fields.extra.kickMin = cm.value;
    fields.label = "胎动 · " + ck.value + " 次 / " + (cm.value || "—") + " 分钟";
  }
  if (failEl && failEl.checked) {
    showToast("保存失败，输入都还在，取消模拟失败再保存"); return;
  }
  var existing = byId(state.editingId);
  var snapBefore = snapshotAll();
  state.page = "record"; state.sub = null;
  if (existing) {
    var wasGrowth = !!existing.growthId;
    var oldExtra = existing.extra || {};
    var oldEditType = editTypeOf(existing);
    var typeChanged = oldEditType !== editType;
    /* 跨类型旧关联清理：旧类型的量/时长/结束/标签/附件都不带到新类型 */
    ["amount", "items", "minutes", "kind", "endDate", "endTime",
      "editType", "label"].forEach(function (k) { delete existing[k]; });
    for (var k2 in fields) existing[k2] = fields[k2];
    if (!typeChanged && oldExtra.photo && !fields.extra.photo)
      existing.extra.photo = oldExtra.photo;
    var clearedAttach = typeChanged && oldExtra.photo && !fields.extra.photo;
    if (editType === "身高体重") {
      var g = DB.growth.filter(function (x) { return x.id === existing.growthId; })[0];
      if (!g) { g = { id: "g" + (++DB.seq), seq: DB.seq,
        scope: existing.scope, owner: state.account };
        DB.growth.push(g); existing.growthId = g.id; }
      g.date = fields.date; g.time = fields.time;
      g.height = parseFloat(fields.extra.height) || 0;
      g.weight = parseFloat(fields.extra.weight) || 0;
      g.head = parseFloat(fields.extra.head) || 0;
    } else if (wasGrowth) { removeLinked(existing); existing.growthId = ""; }
    if (existing.milestoneId && editType !== "日记") {
      var mm = DB.milestones.filter(function (x) { return x.id === existing.milestoneId; })[0];
      if (mm) { mm.done = false; mm.date = ""; }
      existing.milestoneId = "";
    }
    if (existing.vaccineName && editType !== "日记") {
      state.vaccines.forEach(function (v) {
        if (v.name === existing.vaccineName) { v.done = false; v.doneDate = ""; v.recordId = ""; }
      });
      existing.vaccineName = "";
    }
    if (existing.scope === "family" && state.loggedIn &&
        state.shareRange !== "停止共享") {
      existing.pending = true; existing.owner = state.account;
      existing.author = state.role;
    }
    var ret = state.returnDetail;
    state.returnDetail = null; state.editingId = null;
    render();
    if (ret) detailSheet(ret.tab, ret.range);
    showUndo("已保存：" + recordLabel(existing) + "，旧统计已同步" +
      (clearedAttach ? "，旧类型附件已清理" : ""), function () {
      restoreAll(snapBefore); refreshData();
    });
  } else if (editType === "身高体重") {
    var made = addGrowthRecord(fields.extra.height, fields.extra.weight,
      fields.extra.head, fields.date, fields.time);
    state.editingId = null;
    commitAdd([made.rec], "已保存：" + recordLabel(made.rec));
  } else {
    var rec = addRecord(fields);
    state.editingId = null;
    commitAdd([rec], "已保存：" + recordLabel(rec));
  }
}, true);

registerActions(["edit-quick", "kick-tap", "edit-photo"], function (act, v, el, e) {
  if (act === "edit-quick") {
    var amtEl = document.getElementById("editAmount");
    if (amtEl) { amtEl.value = v; amtEl.classList.remove("field-error"); }
    var unk = document.getElementById("editUnknown"); if (unk) unk.checked = false;
  }
  else if (act === "kick-tap") {
    var kEl = document.getElementById("editKicks");
    if (kEl) kEl.value = (parseInt(kEl.value, 10) || 0) + 1;
  }
  else if (act === "edit-photo") {
    el.textContent = "已附图（示意），点换一张";
    el.dataset.attached = "1";
    showToast("图已附上（示意），保存后跟着这条记录");
  }
});
