function render(opts) {
    if (!opts || !opts.keepSheet) closeSheet(false);
    navTitle.textContent = NAV[state.sub || state.page];
    hideUndo();
    clearInterval(sleepTimer);
    sleepTimer = null;
    /* 改版预览三页统一近白暖纸；时光横轴竖轴结构不动 */
    phone.classList.toggle("redesign", state.version === "redesign");
    phone.classList.toggle("night", state.night && state.version === "redesign");
    document.getElementById("footnote").textContent = state.night && state.version === "redesign"
      ? "夜间模式：暖黑底 · 关键数字放大 · 不刺眼（虚构数据）"
      : state.version === "redesign"
        ? "改版预览：点今日汇总看当天详情 · 补录/待办/趋势都在记录页 · 右上角夜间模式（虚构数据）"
        : "现行版对比（虚构数据）";
    if (typeof syncSleepLegacy === "function") syncSleepLegacy();
    if (state.version === "redesign" && state.sub) {
      screenRoot.innerHTML = SUB_HTML[state.sub]();
    } else if (state.version === "redesign") {
      screenRoot.innerHTML = state.page === "time" ? rTimeHTML()
        : state.page === "record" ? rRecordHTML() : rMineHTML();
    } else if (state.page === "time") {
      screenRoot.innerHTML = timeHTML();
    } else if (state.page === "record") {
      screenRoot.innerHTML = recordHTML();
    } else {
      screenRoot.innerHTML = mineHTML();
    }
    syncPreviewAddress();
    scrollBox.scrollTop = 0;

    var activeMain = state.sub ? PARENT[state.sub] : state.page;
    document.querySelectorAll("[data-page]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-page") === activeMain ? "true" : "false");
    });
    document.getElementById("pageDir").value = state.sub || state.page;
    document.querySelectorAll("[data-version]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-version") === state.version ? "true" : "false");
    });
    document.querySelectorAll("[data-mode]").forEach(function (b) {
      var active = (b.getAttribute("data-mode") === "night") === state.night;
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    screenRoot.querySelectorAll("[data-open-sheet]").forEach(function (el) {
      el.addEventListener("click", function () {
        openSheetByName(el.getAttribute("data-open-sheet"), el);
      });
    });
    screenRoot.querySelectorAll("[data-trend]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.trend = el.getAttribute("data-trend");
        screenRoot.querySelectorAll("[data-trend]").forEach(function (c) {
          c.setAttribute("aria-pressed", c === el ? "true" : "false");
        });
        var bars = screenRoot.querySelector("[data-trend-bars]");
        if (bars) bars.innerHTML = trendBarsHTML();
        var note = screenRoot.querySelector("[data-trend-note]");
        if (note) note.textContent = state.trend === "feed"
          ? "单位 ml · 今天到现在 " + summaryOf(state.sharedMode, TODAY).feedTotal + " ml" : "单位 小时 · 每天睡多久";
      });
    });
    screenRoot.querySelectorAll("[data-todo]").forEach(function (el) {
      el.addEventListener("click", function () {
        var item = state.todos[parseInt(el.getAttribute("data-todo"), 10)];
        item.done = !item.done;
        el.classList.toggle("done", item.done);
        el.setAttribute("aria-pressed", item.done ? "true" : "false");
        el.querySelector(".todo-check").textContent = item.done ? "✓" : "";
        var pill = el.querySelector(".pill");
        pill.textContent = item.done ? "已完成" : "还没做";
        pill.className = "pill " + (item.done ? "pill-done" : "pill-todo");
render();
        showToast(item.done ? "已完成：" + item.t : "又放回待办了");
      });
    });
    screenRoot.querySelectorAll("[data-home-todo]").forEach(function (el) {
      el.addEventListener("click", function () {
        var item = state.todos[parseInt(el.getAttribute("data-home-todo"), 10)];
        item.done = !item.done;
        render();
        showToast(item.done ? "已完成：" + item.t : "又放回待办了");
      });
    });
    screenRoot.querySelectorAll("[data-reminder]").forEach(function (el) {
      el.addEventListener("click", function () {
        var key = el.getAttribute("data-reminder");
        state.reminders[key] = !state.reminders[key];
        render();
        showToast(state.reminders[key] ? "提醒已打开" : "提醒已关掉");
      });
    });
    screenRoot.querySelectorAll("[data-history-share]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.historyShare = !state.historyShare;
        render();
        showToast(state.historyShare ? "以前的记录已共享给家人" : "以前的记录不共享了");
      });
    });
    screenRoot.querySelectorAll("[data-photo-share]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.photoShare = !state.photoShare;
        render();
        showToast(state.photoShare ? "照片已共享给家人" : "照片不共享了");
      });
    });
    bindMemberActions(screenRoot);
    screenRoot.querySelectorAll("[data-go-record]").forEach(function (el) {
      el.addEventListener("click", function () { state.page = "record"; state.sub = null; render(); });
    });
    screenRoot.querySelectorAll("[data-goto]").forEach(function (el) {
      el.addEventListener("click", function () {
        var target = el.getAttribute("data-goto");
        state.version = "redesign";
        if (PARENT[target]) { state.sub = target; state.page = PARENT[target]; }
        else { state.page = target; state.sub = null; }
        render();
      });
    });
    screenRoot.querySelectorAll("[data-back]").forEach(function (el) {
      el.addEventListener("click", function () { state.sub = null; render(); });
    });
    screenRoot.querySelectorAll("[data-toggle]").forEach(function (el) {
      el.addEventListener("click", function () {
        var on = el.getAttribute("aria-pressed") !== "true";
        el.setAttribute("aria-pressed", on ? "true" : "false");
        showToast(on ? "已打开" : "已关掉");
      });
    });
    screenRoot.querySelectorAll("[data-night-pill]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.night = !state.night;
        render();
        showToast(state.night ? "夜间模式已打开" : "夜间模式已关掉");
      });
    });
    screenRoot.querySelectorAll("[data-night-auto-toggle]").forEach(function (el) {
      el.addEventListener("click", function () {
state.night = !state.night;
        state.nightAuto = state.night;
        render();
        showToast(state.night ? "夜间模式已打开" : "夜间模式已关掉");
      });
    });
    screenRoot.querySelectorAll("[data-care-tab]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.careTab = el.getAttribute("data-care-tab");
        render();
      });
    });
    screenRoot.querySelectorAll("[data-shared-mode]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.sharedMode = el.getAttribute("data-shared-mode");
        render();
        showToast(state.sharedMode === "family"
          ? "家庭记录：新记的家人能看到" : "个人记录：只自己看，家人看不到");
      });
    });
    screenRoot.querySelectorAll("[data-family-readonly]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.familyReadonly = !state.familyReadonly;
        render();
        showToast(state.familyReadonly
          ? "家庭只读已打开：只能看，不能记" : "只读已关掉，可以记了");
      });
    });
    screenRoot.querySelectorAll("[data-record-id]").forEach(function (el) {
      el.addEventListener("click", function () {
        if (!guardWrite()) return;
        state.editingId = el.getAttribute("data-record-id");
        state.returnDetail = null;
        state.version = "redesign"; state.sub = "recordEdit"; state.page = "record";
        render();
      });
    });
    var retryBtn = screenRoot.querySelector("[data-pending-retry]");
    if (retryBtn) retryBtn.addEventListener("click", function () {
DB.records.forEach(function (r) { r.pending = false; });
      DB.photos.forEach(function (ph) { ph.pending = false; });
      state.pendingDeletes = 0;
      render();
      showToast("都传给家人了");
    });
    screenRoot.querySelectorAll("[data-family-preview]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.familyPreview = !state.familyPreview;
        render();
        showToast(state.familyPreview ? "家人预览中，私人备注不显示" : "已退出家人预览");
      });
    });
    screenRoot.querySelectorAll("[data-vaccine]").forEach(function (el) {
      el.addEventListener("click", function () {
        vaccineRegisterSheet(parseInt(el.getAttribute("data-vaccine"), 10));
      });
    });
    screenRoot.querySelectorAll("[data-set-stage]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.stage = el.getAttribute("data-set-stage");
        render();
      });
    });
    var saveStageBtn = screenRoot.querySelector("[data-save-stage]");
    if (saveStageBtn) saveStageBtn.addEventListener("click", function () {
var birthEl = document.getElementById("setBirth");
      if (birthEl && birthEl.value) state.birth = birthEl.value;
      var lmpEl = document.getElementById("setLmp");
      if (lmpEl && lmpEl.value) state.stageData.lmp = lmpEl.value;
      var cycEl = document.getElementById("setCycle");
      if (cycEl && cycEl.value) state.stageData.cycle = cycEl.value;
      var dueEl = document.getElementById("setDue");
      if (dueEl && dueEl.value) state.stageData.due = dueEl.value;
      render();
      showToast(state.stage === "已出生"
        ? "已保存，" + state.babyName + "今天" + ageText(TODAY)
        : "阶段已保存：" + state.stage);
    });
    screenRoot.querySelectorAll("[data-share-range]").forEach(function (el) {
      el.addEventListener("click", function () {
state.shareRange = el.getAttribute("data-share-range");
        if (state.shareRange === "从现在开始") state.shareFromSeq = DB.seq;
        render();
        showToast("共享范围：" + state.shareRange);
      });
    });
    var vaultBtn = screenRoot.querySelector("[data-vault-export]");
    if (vaultBtn) vaultBtn.addEventListener("click", function () {
      var p1 = document.getElementById("vaultPwd").value;
      var p2 = document.getElementById("vaultPwd2").value;
      if (p1.length < 10) { showToast("密码至少 10 位"); return; }
      if (p1 !== p2) { showToast("两次密码不一样"); return; }
      showToast("加密备份已生成：" + backupCounts().total + " 条记录、" + backupCounts().photos + " 张照片（预览）");
    });
    var editType = editTypeOf(byId(state.editingId));
    screenRoot.querySelectorAll("[data-edit-type]").forEach(function (el) {
      el.addEventListener("click", function () {
        editType = el.getAttribute("data-edit-type");
        screenRoot.querySelectorAll("[data-edit-type]").forEach(function (c) {
          c.setAttribute("aria-pressed", c === el ? "true" : "false");
        });
        var form = screenRoot.querySelector("[data-edit-form]");
        if (form) form.innerHTML = editFormHTML(editType, byId(state.editingId));
      });
    });
    var saveBtn = screenRoot.querySelector("[data-save-record]");
    if (saveBtn) {
      saveBtn.addEventListener("click", function () {
        if (!guardWrite()) return;
        function val(id) {
          var e = document.getElementById(id);
          return e ? e.value.trim() : "";
        }
        var when = parseDT(val("editTime"));
        var fields = { date: when.date, time: when.time,
          extra: { note: val("editNote") } };
        if (editType === "喂奶") {
          fields.type = "feed";
          fields.amount = parseInt(val("editAmount"), 10) || 0;
          fields.kind = val("editKind") || "奶粉";
          if (fields.kind !== "亲喂") fields.minutes = 0;
          fields.label = "";
        } else if (editType === "尿布") {
          fields.type = "diaper"; fields.kind = val("editKind") || "尿湿"; fields.label = "";
        } else if (editType === "睡眠") {
          var en = parseDT(val("editEnd"), when.date, NOW_TIME);
          fields.type = "sleep"; fields.endDate = en.date; fields.endTime = en.time;
          fields.label = "";
        } else if (editType === "身高体重") {
          fields.type = "other"; fields.editType = editType;
fields.extra.height = val("editHeight"); fields.extra.weight = val("editWeight");
          fields.extra.head = val("editHead");
          fields.label = growthLabel({ height: val("editHeight"), weight: val("editWeight"),
            head: val("editHead") });
        } else if (editType === "日记") {
          fields.type = "other"; fields.editType = editType;
          fields.extra.diary = val("editDiary") || "今天的事";
          fields.label = "日记 · " + fields.extra.diary;
        } else if (editType === "辅食") {
          fields.type = "other"; fields.editType = editType;
          fields.extra.food = val("editFood"); fields.extra.foodAmt = val("editFoodAmt");
          fields.label = "辅食 · " + val("editFood") + " " + val("editFoodAmt");
        } else {
          fields.type = "other"; fields.editType = editType;
          fields.extra.kicks = val("editKicks"); fields.extra.kickMin = val("editKickMin");
          fields.label = "胎动 · " + val("editKicks") + " 次 / " + val("editKickMin") + " 分钟";
        }
var existing = byId(state.editingId);
        var snapBefore = snapshotAll();
        state.page = "record";
        state.sub = null;
        if (existing) {
          var wasGrowth = !!existing.growthId;
          for (var k2 in fields) existing[k2] = fields[k2];
          if (editType === "身高体重") {
            var g = DB.growth.filter(function (x) { return x.id === existing.growthId; })[0];
            if (!g) {
              g = { id: "g" + (++DB.seq), seq: DB.seq };
              DB.growth.push(g);
              existing.growthId = g.id;
            }
            g.date = fields.date; g.time = fields.time;
            g.height = parseFloat(fields.extra.height) || 0;
            g.weight = parseFloat(fields.extra.weight) || 0;
            g.head = parseFloat(fields.extra.head) || 0;
          } else if (wasGrowth) {
            removeLinked(existing);
            existing.growthId = "";
          }
          if (existing.scope === "family" && state.shareRange !== "停止共享") existing.pending = true;
          var ret = state.returnDetail;
          state.returnDetail = null;
          state.editingId = null;
          render();
          if (ret) detailSheet(ret.tab, ret.range);
          showUndo("已保存：" + recordLabel(existing), function () {
            restoreAll(snapBefore);
            refreshData();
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
      });
    }

    var ACTION_SHEETS = { "邀请家人": "inviteCode", "改昵称": "profile",
      "改出生日期": "profile", "改家里身份": "profile", "加照片": "photo",
      "量一次": "growthSheet", "补记喂奶": "backfill", "选择日期": "pickDate",
      "向开发者反馈": "feedback" };
    screenRoot.querySelectorAll("[data-action]").forEach(function (el) {
      el.addEventListener("click", function () {
        var action = el.getAttribute("data-action");
        var sheetName = ACTION_SHEETS[action];
        if (sheetName) { openSheetByName(sheetName, el); return; }
        if (action === "删除这条记录") {
          openSheet("删掉这条记录",
            '<p class="sheet-note">删掉后汇总和当天明细都会跟着变，删错了能撤销。</p>' +
            '<button type="button" class="soft-btn" data-sheet-close>先不删了</button>' +
            '<button type="button" class="danger-btn" data-del-rec>确认删除</button>',
            function (box) {
              box.querySelector("[data-del-rec]").addEventListener("click", function () {
if (!guardWrite()) return;
                var snapDel = snapshotAll();
                var removed = removeRecordById(state.editingId);
                if (removed) removeLinked(removed.rec);
                state.editingId = null;
                var ret = state.returnDetail;
                state.returnDetail = null;
                closeSheet(false);
                state.page = "record"; state.sub = null;
                render();
                if (ret) detailSheet(ret.tab, ret.range);
if (removed) {
                  if (removed.rec.scope === "family" && !removed.rec.pending) state.pendingDeletes += 1;
                  refreshData();
                  showUndo("已删除这条记录，汇总跟着变了", function () {
                    restoreAll(snapDel);
                    refreshData();
                  });
                }
              });
            });
          return;
        }
        if (action === "写一句交接") {
          openSheet("写一句交接",
            '<div class="field"><label for="handoverText">给下一个带娃的人</label>' +
'<textarea id="handoverText" placeholder="比如：刚喝完奶，23 点左右再喂">' +
            state.handover + '</textarea></div>' +
            '<button type="button" class="primary-btn" data-ho-save>留给家人看</button>',
            function (box) {
box.querySelector("[data-ho-save]").addEventListener("click", function () {
                state.handover = document.getElementById("handoverText").value.trim();
                closeSheet(false);
                render();
                showToast(state.handover ? "交接已留下，家人打开就能看到" : "交接留言已清空");
              });
            });
          return;
        }
if (action === "看大图") {
          var ph = DB.photos.filter(function (x) {
            return x.id === el.getAttribute("data-photo-id");
          })[0] || DB.photos[0];
          openSheet("照片", (ph ? photoHTML(ph) : "") +
            '<p class="sheet-note">占位图示意，落地换真实照片；' +
            (ph && ph.private ? "这张只自己看，家人预览里不会出现。" : "家人预览里也能看到。") +
            "</p>");
          return;
        }
        showToast("「" + action + "」预览页未连接小程序功能");
      });
    });
    screenRoot.querySelectorAll("[data-stage]").forEach(function (el) {
      el.addEventListener("click", function () {
        screenRoot.querySelectorAll("[data-stage]").forEach(function (s) {
          s.setAttribute("aria-pressed", s === el ? "true" : "false");
        });
        showToast("已切到「" + el.textContent.replace(/[^一-鿿]/g, "") + "」");
      });
    });
    screenRoot.querySelectorAll("[data-day]").forEach(function (head) {
      head.addEventListener("click", function () {
        var body = head.parentElement.querySelector("[data-day-body]");
        var word = head.querySelector("[data-toggle-word]");
        var open = head.getAttribute("aria-expanded") === "true";
        head.setAttribute("aria-expanded", open ? "false" : "true");
        body.hidden = open;
        if (word) {
          var n = body.querySelectorAll(".day-row").length;
          word.textContent = open ? "展开 " + n + " 条" : "收起";
        }
      });
    });
    function recordFeed(amount) {
      if (!guardWrite()) return;
      var rec = addRecord({ type: "feed", amount: amount, kind: "奶粉" });
      commitAdd([rec], "已记喂奶 " + amount + " ml");
    }
    function recordDiaper(label) {
      if (!guardWrite()) return;
      var rec = addRecord({ type: "diaper", kind: label });
      commitAdd([rec], "已记尿布 · " + label);
    }
    screenRoot.querySelectorAll("[data-chip]").forEach(function (el) {
      el.addEventListener("click", function () {
        if (!guardWrite()) return;
        var group = el.getAttribute("data-chip");
        if (state.version !== "redesign") {
          if (group === "feed") recordFeed(parseInt(el.getAttribute("data-value"), 10) || 0);
          else recordDiaper(el.getAttribute("data-value"));
          return;
        }
        if (group === "feed") feedConfirmSheet(parseInt(el.getAttribute("data-value"), 10) || 0);
        else diaperConfirmSheet(el.getAttribute("data-value"));
      });
    });
    screenRoot.querySelectorAll("[data-repeat]").forEach(function (el) {
      el.addEventListener("click", function () {
        var sum = summaryOf(state.sharedMode, recDateStr());
        if (el.getAttribute("data-repeat") === "feed") {
          var lf = sum.lastFeed || summaryOf(state.sharedMode, TODAY).lastFeed;
          recordFeed(lf && lf.amount ? lf.amount : 140);
        } else {
          recordDiaper(sum.lastDiaper ? sum.lastDiaper.kind : "尿湿");
        }
      });
    });
    screenRoot.querySelectorAll("[data-entry]").forEach(function (el) {
      el.addEventListener("click", function () {
        screenRoot.querySelectorAll("[data-entry]").forEach(function (c) {
          c.setAttribute("aria-pressed", c === el ? "true" : "false");
        });
        showToast("「" + el.getAttribute("data-entry") + "」预览页未连接小程序功能");
      });
    });
    var sleepBtn = screenRoot.querySelector("[data-sleep]");
    if (sleepBtn) {
      var sleepHint = screenRoot.querySelector("[data-sleep-hint]");
      var sleepWord = sleepBtn.querySelector("[data-sleep-word]");
      function sleepUI() {
        sleepBtn.setAttribute("aria-pressed", state.sleeping ? "true" : "false");
        if (state.version === "redesign") {
sleepWord.textContent = state.sleeping ? "结束睡眠 · 已睡 " + fmtDurLong(ongoingSleepMin()) : "开始睡眠";
          if (sleepHint) sleepHint.textContent = state.sleeping ? "已睡 " + fmtDurLong(ongoingSleepMin()) : "还没开始睡";
        } else {
sleepWord.textContent = state.sleeping ? "结束睡眠" : "开始睡眠";
          if (sleepHint) sleepHint.textContent = state.sleeping
            ? "已睡 " + fmtDurLong(ongoingSleepMin())
            : "已结束 · " + fmtDurLong(summaryOf(state.sharedMode, TODAY).sleepMin);
        }
      }
      sleepBtn.addEventListener("click", function () {
        if (!guardWrite()) return;
        clearInterval(sleepTimer);
        sleepTimer = null;
if (state.sleeping) {
          var sleptMin = ongoingSleepMin();
          var startAt = state.sleepStart;
          state.sleeping = false;
          var rec = addRecord({ type: "sleep", date: TODAY, time: startAt,
            endDate: TODAY, endTime: NOW_TIME });
          refreshData();
          showUndo("已记睡眠结束 · 这次睡了 " + fmtDurLong(sleptMin), function () {
            removeRecordById(rec.id);
            state.sleeping = true;
            state.sleepStart = startAt;
            refreshData();
          });
        } else {
          state.sleeping = true;
          state.sleepStart = NOW_TIME;
          sleepUI();
          var seconds = 0;
          function tick() {
            if (!sleepHint) return;
            var m = Math.floor(seconds / 60), sec = seconds % 60;
            sleepHint.textContent = "已睡 " + (m < 10 ? "0" : "") + m + ":" + (sec < 10 ? "0" : "") + sec;
          }
          tick();
          sleepTimer = setInterval(function () { seconds += 1; tick(); }, 1000);
          if (state.version === "redesign") {
            showUndo("已记开始睡眠", function () {
              clearInterval(sleepTimer);
              sleepTimer = null;
              state.sleeping = false;
              sleepUI();
            });
          } else {
            showToast("开始计时睡眠");
          }
        }
      });
    }
  }
