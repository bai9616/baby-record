function breastSheet() {
  if (state.breast && state.breast.phase === "结束待保存") {
    breastSaveSheet(); return;
  }
  if (!state.breast) state.breast = { leftSec: 0, rightSec: 0, side: "左边",
    running: false, phase: "计时中", pausedSec: 0 };
  var b = state.breast, timer = null, pauseTimer = null;
  function fmt(sec) {
    var m = Math.floor(sec / 60), ss = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (ss < 10 ? "0" : "") + ss;
  }
  openSheet("亲喂计时",
    '<p class="sheet-note">喂哪边点哪边；暂停的时间不算进净时长。关掉弹窗再打开能接着计。' +
    (state.lastRecipe ? "上次配方：" + state.lastRecipe : "") + "</p>" +
    segHTML("bfSide", ["左边", "右边"], b.side) +
    '<div class="timer-big" data-bf-clock>00:00</div>' +
    '<div class="timer-sub" data-bf-sub></div>' +
    '<div class="timer-btns">' +
      '<button type="button" class="primary-btn" data-bf-toggle>' +
        (b.running ? "暂停" : (b.leftSec + b.rightSec > 0 ? "继续" : "开始")) + "</button>" +
      '<button type="button" class="soft-btn" data-bf-switch>换边</button></div>' +
    fieldHTML("左边分钟（可手改核对）", "bfLeftMin", Math.round(b.leftSec / 60), "number") +
    fieldHTML("右边分钟（可手改核对）", "bfRightMin", Math.round(b.rightSec / 60), "number") +
    '<button type="button" class="primary-btn" data-bf-finish>结束，去保存（可加瓶喂）</button>' +
    (state.lastRecipe ? '<button type="button" class="soft-btn" data-bf-recipe>按上次配方记</button>' : "") +
    '<button type="button" class="danger-btn" data-bf-abandon>放弃这次计时</button>',
    function (box) {
      var clock = box.querySelector("[data-bf-clock]"), sub = box.querySelector("[data-bf-sub]");
      var toggle = box.querySelector("[data-bf-toggle]");
      function paint() {
        clock.textContent = fmt(b.leftSec + b.rightSec);
        sub.textContent = "左边 " + fmt(b.leftSec) + " · 右边 " + fmt(b.rightSec) +
          " · 净 " + Math.round((b.leftSec + b.rightSec) / 60) + " 分钟" +
          (b.pausedSec ? " · 已暂停 " + fmt(b.pausedSec) + "（不计）" : "") +
          (b.running ? " · 正在喂" + b.side : "");
        var lm = document.getElementById("bfLeftMin"), rm = document.getElementById("bfRightMin");
        if (document.activeElement !== lm) lm.value = Math.round(b.leftSec / 60);
        if (document.activeElement !== rm) rm.value = Math.round(b.rightSec / 60);
      }
      function stopTimers() {
        if (timer) clearInterval(timer); if (pauseTimer) clearInterval(pauseTimer);
        timer = pauseTimer = null;
      }
      function startTimers() {
        stopTimers();
        if (b.running) timer = setInterval(function () {
          if (b.side === "左边") b.leftSec += 1; else b.rightSec += 1; paint();
        }, 1000);
        else if (b.leftSec + b.rightSec > 0) pauseTimer = setInterval(function () {
          b.pausedSec += 1; paint(); }, 1000);
      }
      box.querySelectorAll('[data-seg="bfSide"]').forEach(function (el) {
        el.addEventListener("click", function () { b.side = el.getAttribute("data-val"); paint(); });
      });
      toggle.addEventListener("click", function () {
        b.running = !b.running;
        toggle.textContent = b.running ? "暂停" : "继续";
        startTimers(); paint();
      });
      box.querySelector("[data-bf-switch]").addEventListener("click", function () {
        b.side = b.side === "左边" ? "右边" : "左边";
        box.querySelectorAll('[data-seg="bfSide"]').forEach(function (c) {
          c.setAttribute("aria-pressed", c.getAttribute("data-val") === b.side ? "true" : "false");
        });
        showToast("换到" + b.side + "了"); paint();
      });
      ["bfLeftMin", "bfRightMin"].forEach(function (id) {
        document.getElementById(id).addEventListener("change", function () {
          var v = parseFloat(this.value);
          if (!isFinite(v) || v < 0) { markInvalid(this, "分钟不能是负数"); return; }
          if (id === "bfLeftMin") b.leftSec = Math.round(v * 60);
          else b.rightSec = Math.round(v * 60);
          paint();
        });
      });
      box.querySelector("[data-bf-finish]").addEventListener("click", function () {
        if (!guardWrite()) return;
        stopTimers(); b.running = false; b.phase = "结束待保存";
        breastSaveSheet();
      });
      var recipeBtn = box.querySelector("[data-bf-recipe]");
      if (recipeBtn) recipeBtn.addEventListener("click", function () {
        if (!guardWrite()) return;
        stopTimers();
        var rec = addRecord({ type: "feed", kind: "混合",
          amount: state.lastRecipeMl || 0, minutes: state.lastRecipeMin || 0,
          items: JSON.parse(JSON.stringify(state.lastRecipeItems || [])) });
        state.breast = null; closeSheet(false);
        state.page = "record"; state.sub = null; state.version = "redesign";
        commitAdd([rec], "已按上次配方记：" + state.lastRecipe);
      });
      box.querySelector("[data-bf-abandon]").addEventListener("click", function () {
        stopTimers(); state.breast = null; closeSheet(false);
        showToast("这次计时没保存，已放弃");
      });
      startTimers(); paint();
    },
    function () { if (timer) clearInterval(timer); if (pauseTimer) clearInterval(pauseTimer);
      if (state.breast) showToast("计时先收着，再打开亲喂能接着计"); });
}
