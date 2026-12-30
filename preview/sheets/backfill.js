function backfillSheet() {
  var types = [["feed", "喂奶", "奶粉 / 母乳 / 混合"], ["diaper", "尿布", "尿湿 / 便便 / 混合"],
    ["sleep", "睡眠", "补一段睡着的时间"], ["body", "身高体重", "量一次记下来"],
    ["diary", "日记", "写一句今天的事"]];
  var captureDraftFn = null;
  openSheet("补录",
    '<div class="opt-grid">' + types.map(function (t, i) {
      return '<button type="button" class="opt-tile" data-bf-type="' + t[0] +
        '" aria-pressed="' + (i === 0) + '"><div class="ot">' + t[1] +
        '</div><div class="os">' + t[2] + "</div></button>";
    }).join("") + '</div><div data-bf-form></div>',
    function (box) {
      var formBox = box.querySelector("[data-bf-form]");
      var curType = "feed", dupConfirmed = false;
      function captureDraft() {
        if (!formBox.querySelector("input,textarea,select")) return;
        var d = { fields: {}, checks: {}, segs: {} };
        formBox.querySelectorAll("input,textarea,select").forEach(function (el) {
          if (!el.id || el.id === "bfFail") return;
          if (el.type === "checkbox") d.checks[el.id] = el.checked;
          else d.fields[el.id] = el.value;
        });
        formBox.querySelectorAll('[data-seg][aria-pressed="true"]').forEach(function (el) {
          d.segs[el.getAttribute("data-seg")] = el.getAttribute("data-val");
        });
        state.backfillDrafts[curType] = d;
      }
      function showForm(type) {
        curType = type; dupConfirmed = false;
        var html = "", daySum = summaryOf(state.sharedMode, recDateStr()), lg = latestGrowth();
        var draft = state.backfillDrafts[type] || null;
        var draftFields = draft ? draft.fields : {};
        if (type === "feed") {
          html = fieldHTML("时间", "bfTime", draftFields.bfTime || recDateStr() + " " + NOW_TIME) +
            fieldHTML("奶量 ml（量不知道就留空并勾下面）", "bfAmount",
              draftFields.bfAmount !== undefined ? draftFields.bfAmount
                : (daySum.lastFeed && daySum.lastFeed.amount ? daySum.lastFeed.amount : state.presets[0]), "number") +
            '<label class="check-row"><input type="checkbox" id="bfUnknown"> 奶量未知（只记次数）</label>' +
            segHTML("bfKind", ["奶粉", "母乳", "混合"], "奶粉");
        } else if (type === "diaper") {
          html = fieldHTML("时间", "bfTime", recDateStr() + " " + NOW_TIME) +
            segHTML("bfKind", ["尿湿", "便便", "混合"], "尿湿");
        } else if (type === "sleep") {
          html = fieldHTML("睡着时间", "bfStart", recDateStr() + " 13:10") +
            fieldHTML("醒来时间（跨午夜写次日日期）", "bfEnd", recDateStr() + " 15:44");
        } else if (type === "body") {
          html = fieldHTML("身高 cm", "bfHeight", lg ? lg.height : "", "number") +
            fieldHTML("体重 kg", "bfWeight", lg ? lg.weight : "", "number") +
            fieldHTML("头围 cm", "bfHead", lg ? lg.head : "", "number") +
            fieldHTML("哪一天量的", "bfDate", recDateStr(), "date");
        } else {
          html = '<div class="field"><label for="bfDiary">日记</label>' +
            '<textarea id="bfDiary" placeholder="今天陶陶……"></textarea></div>' +
            '<label class="check-row"><input type="checkbox" id="bfPrivate"> 私人备注（家人永远看不到）</label>';
        }
        formBox.innerHTML = (draft
            ? '<p class="sheet-note">草稿已恢复（上次关闭/切类型时保留的），保存后清除。</p>'
            : '<p class="sheet-note">填一半关掉也没事，草稿会保留，重开接着填。</p>') + html +
          '<label class="check-row"><input type="checkbox" id="bfFail"> 模拟保存失败（验保留输入）</label>' +
          '<button type="button" class="primary-btn" data-bf-save' + roAttr() + '>保存补录</button>' +
          '<button type="button" class="soft-btn" data-bf-continue' + roAttr() + '>保存并继续补下一条</button>' +
          (draft ? '<button type="button" class="danger-btn" data-bf-clear-draft>放弃这份草稿</button>' : "");
        if (draft) {
          Object.keys(draft.fields).forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.value = draft.fields[id];
          });
          Object.keys(draft.checks).forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.checked = draft.checks[id];
          });
          Object.keys(draft.segs).forEach(function (name) {
            formBox.querySelectorAll('[data-seg="' + name + '"]').forEach(function (c) {
              c.setAttribute("aria-pressed",
                c.getAttribute("data-val") === draft.segs[name] ? "true" : "false");
            });
          });
        }
        var clearBtn = formBox.querySelector("[data-bf-clear-draft]");
        if (clearBtn) clearBtn.addEventListener("click", function () {
          delete state.backfillDrafts[type]; showForm(type);
          showToast("草稿已放弃");
        });
        formBox.querySelectorAll("[data-seg]").forEach(function (el) {
          el.addEventListener("click", function () {
            formBox.querySelectorAll('[data-seg="' + el.getAttribute("data-seg") + '"]')
              .forEach(function (c) { c.setAttribute("aria-pressed", c === el ? "true" : "false"); });
          });
        });
        function save(continueNext) {
          if (!guardWrite()) return;
          var failEl = document.getElementById("bfFail");
          var msg = "已补录", rec = null;
          if (type === "feed") {
            var tEl = document.getElementById("bfTime"), aEl = document.getElementById("bfAmount");
            var cw = checkWhen(tEl); if (!cw.ok) return;
            var unknown = document.getElementById("bfUnknown").checked;
            var ca = checkAmount(aEl, { allowEmpty: unknown });
            if (!ca.ok) return;
            if (!unknown && ca.value == null) { markInvalid(aEl, "奶量还没填，或勾「奶量未知」"); return; }
            var dup = DB.records.some(function (r) {
              return r.scope === state.sharedMode && r.type === "feed" &&
                r.date === cw.when.date && r.time === cw.when.time && feedMl(r) === (ca.value || 0);
            });
            if (dup && !dupConfirmed) {
              dupConfirmed = true; clearSubmitGuard();
              showToast("同一时间已经有一条一样的了，再点一次保存确认重复记");
              return;
            }
            if (failEl.checked) { showToast("保存失败，输入都还在，取消模拟失败再保存"); return; }
            rec = addRecord({ type: "feed", date: cw.when.date, time: cw.when.time,
              amount: unknown ? null : ca.value, kind: segVal("bfKind") || "奶粉" });
            msg = "已补录喂奶 " + (unknown ? "量未知" : ca.value + " ml");
          } else if (type === "diaper") {
            var cw2 = checkWhen(document.getElementById("bfTime")); if (!cw2.ok) return;
            if (failEl.checked) { showToast("保存失败，输入都还在"); return; }
            rec = addRecord({ type: "diaper", date: cw2.when.date, time: cw2.when.time,
              kind: segVal("bfKind") || "尿湿" });
            msg = "已补录尿布";
          } else if (type === "sleep") {
            var sEl = document.getElementById("bfStart"), eEl = document.getElementById("bfEnd");
            var cs = checkWhen(sEl); if (!cs.ok) return;
            var ce = checkWhen(eEl, { fallbackDate: cs.when.date }); if (!ce.ok) return;
            if (dtMs(ce.when.date, ce.when.time) <= dtMs(cs.when.date, cs.when.time)) {
              markInvalid(eEl, "醒来时间不晚于睡着时间；跨午夜请把醒来日期写成次日"); return;
            }
            if (failEl.checked) { showToast("保存失败，输入都还在"); return; }
            rec = addRecord({ type: "sleep", date: cs.when.date, time: cs.when.time,
              endDate: ce.when.date, endTime: ce.when.time });
            msg = "已补录睡眠 " + fmtDurLong(Math.round(
              (dtMs(ce.when.date, ce.when.time) - dtMs(cs.when.date, cs.when.time)) / 60000));
          } else if (type === "body") {
            var h = checkPositive(document.getElementById("bfHeight"), "身高"); if (!h.ok) return;
            var w = checkPositive(document.getElementById("bfWeight"), "体重"); if (!w.ok) return;
            var hd = checkPositive(document.getElementById("bfHead"), "头围", true); if (!hd.ok) return;
            var dEl = document.getElementById("bfDate");
            if (!validDateStr(dEl.value)) { markInvalid(dEl, "日期不对"); return; }
            if (dEl.value > TODAY) { markInvalid(dEl, "不能记未来的测量"); return; }
            if (failEl.checked) { showToast("保存失败，输入都还在"); return; }
            var made = addGrowthRecord(h.value, w.value, hd.value, dEl.value, NOW_TIME);
            rec = made.rec; msg = "已记身高 " + made.g.height + "cm，成长页跟着变了";
          } else {
            var diary = (document.getElementById("bfDiary").value || "").trim();
            if (!diary) { markInvalid(document.getElementById("bfDiary"), "日记还没写"); return; }
            if (failEl.checked) { showToast("保存失败，输入都还在"); return; }
            rec = addRecord({ type: "other", editType: "日记",
              private: document.getElementById("bfPrivate").checked,
              label: "日记 · " + diary, extra: { diary: diary } });
            msg = "日记已保存";
          }
          state.draft = null;
          delete state.backfillDrafts[type];
          if (continueNext) {
            refreshData(); backfillSheet();
            showUndo(msg + "，继续补下一条", function () {
              removeRecordById(rec.id); removeLinked(rec); refreshData();
            });
          } else { closeSheet(false); commitAdd([rec], msg); }
        }
        formBox.querySelector("[data-bf-save]").addEventListener("click", function () { save(false); });
        formBox.querySelector("[data-bf-continue]").addEventListener("click", function () { save(true); });
      }
      box.querySelectorAll("[data-bf-type]").forEach(function (el) {
        el.addEventListener("click", function () {
          captureDraft();
          box.querySelectorAll("[data-bf-type]").forEach(function (c) {
            c.setAttribute("aria-pressed", c === el ? "true" : "false"); });
          showForm(el.getAttribute("data-bf-type"));
        });
      });
      showForm("feed");
      captureDraftFn = captureDraft;
    }, function () {
      if (captureDraftFn) captureDraftFn();
      showToast("补录草稿已保留，重开接着填");
    });
}
