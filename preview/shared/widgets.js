var DEVICES = {
  pm: { w: 440, h: 956, spec: "iPhone 17 Pro Max · 440×956pt · 虚构数据" },
  "17": { w: 402, h: 874, spec: "iPhone 17 · 402×874pt · 虚构数据" }
};

var phone = document.getElementById("phone");

var phoneShell = document.getElementById("phoneShell");

var deviceSpec = document.getElementById("deviceSpec");

function fitPhone() {
  var d = DEVICES[state.device];
  var stage = document.querySelector(".stage");
  var controls = document.querySelector(".controls");
  var footnote = document.getElementById("footnote");
  var stageStyle = window.getComputedStyle(stage);
  var padX = parseFloat(stageStyle.paddingLeft) + parseFloat(stageStyle.paddingRight);
  var padY = parseFloat(stageStyle.paddingTop) + parseFloat(stageStyle.paddingBottom);
  var gap = parseFloat(stageStyle.rowGap) || 16;
  var availW = stage.clientWidth - padX;
  var availH = window.innerHeight - padY - gap * 2 -
    controls.offsetHeight - footnote.offsetHeight;
  availH = Math.max(availH, 520);
  var outerW = d.w + 20, outerH = d.h + 20;
  var scale = Math.min(1, availW / outerW, availH / outerH);
  phone.style.width = d.w + "px";
  phone.style.height = d.h + "px";
  phone.style.transform = "scale(" + scale + ")";
  phoneShell.style.width = outerW * scale + "px";
  phoneShell.style.height = outerH * scale + "px";
  deviceSpec.textContent = d.spec;
}

var sleepTimer = null;

const screenRoot = document.getElementById("screen");

var navTitle = document.getElementById("navTitle");

var scrollBox = document.getElementById("screenScroll");

var toast = document.getElementById("toast");

var toastTimer = null;

var NAV = { time: "小陶罐 · 时光", record: "小陶罐", mine: "我的",
  home: "首页", growth: "成长", vaccine: "接种计划", settings: "档案与设置",
  recordEdit: "记录编辑", moments: "成长时光", care: "交接提醒报告",
  family: "家庭空间", history: "历史共享", vault: "加密备份", backup: "备份与恢复" };

var PARENT = { home: "record", growth: "record", vaccine: "mine", settings: "mine",
  recordEdit: "record", moments: "time", care: "record", family: "mine",
  history: "mine", vault: "mine", backup: "mine" };

var undoBar = document.getElementById("undoBar");

var undoText = document.getElementById("undoText");

var undoTimer = null;

var undoHandler = null;

function hideUndo() {
  undoBar.classList.remove("show");
  undoBar.hidden = true;
  document.getElementById("undoBtn").disabled = true;
  undoHandler = null;
  clearTimeout(undoTimer);
  undoTimer = null;
}

function showUndo(text, revert) {
  undoText.textContent = text;
  undoHandler = revert;
  document.getElementById("undoBtn").disabled = false;
  undoBar.hidden = false;
  requestAnimationFrame(function () { undoBar.classList.add("show"); });
  clearTimeout(undoTimer);
  undoTimer = setTimeout(hideUndo, 5000);
}

document.getElementById("undoBtn").addEventListener("click", function () {
  if (!undoHandler) return;
  var revert = undoHandler;
  hideUndo();
  revert();
  showToast("已撤销");
});

function showToast(text) {
  toast.textContent = text;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { toast.classList.remove("show"); }, 2200);
}

var DIAPER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#2e6b57" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M4 4.5h16V9c0 5-3.6 9.5-8 9.5S4 14 4 9V4.5Z"/>' +
  '<path d="M4 7.5h16"/>' +
  '<path d="M4.2 9.5c2.3.2 3.8 1.8 3.8 4.2"/>' +
  '<path d="M19.8 9.5c-2.3.2-3.8 1.8-3.8 4.2"/></svg>';

var CHEV_R = '<svg class="chev-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';

var CHEV_R_SM = '<svg class="chev-ico chev-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';

var CHEV_D = '<svg class="chev-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg>';

function rowIcon(text) {
  if (text.indexOf("换尿布") !== -1) {
    return '<span class="row-ico row-ico-diaper" aria-hidden="true">' + DIAPER_SVG + "</span>";
  }
  if (text.indexOf("奶粉") !== -1 || text.indexOf("喂奶") !== -1) {
    return '<span class="row-ico row-ico-feed" aria-hidden="true">🍼</span>';
  }
  if (text.indexOf("睡") !== -1) {
    return '<span class="row-ico row-ico-sleep" aria-hidden="true">🌙</span>';
  }
  return '<span class="row-ico row-ico-feed" aria-hidden="true">🌱</span>';
}

function rows(list) {
  return '<div class="day-rows">' + list.map(function (r) {
    return '<div class="day-row">' + rowIcon(r) +
      '<span class="row-text">' + r + "</span></div>";
  }).join("") + "</div>";
}

var PHOTO_COLORS = [["#f3e7d8", "#e4cdb2", "#f2a183"], ["#e8efe4", "#c9d8bd", "#f6c3a5"],
  ["#eef0f6", "#ccd2e4", "#f2a183"]];

function photoCaption(ph) {
  if (typeof stageHeadline === "function" && state.stage !== "已出生")
    return ph.date + " · " + stageHeadline() + (ph.private ? " · 只自己看" : "");
  var d = ageDays(ph.date);
  var age = ph.date === state.birth ? "出生" : ph.date === addMonthsStr(state.birth, 1) ? "满月"
    : d >= 1 ? "第 " + d + " 天" : "出生前 " + (1 - d) + " 天";
  return ph.date + " · " + age + (ph.private ? " · 只自己看" : "");
}

function photoHTML(ph) {
  var c = PHOTO_COLORS[ph.thumb % PHOTO_COLORS.length];
  return '<div class="day-photo" role="img" aria-label="照片占位图示意 ' + photoCaption(ph) + '">' +
    '<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
    '<rect width="400" height="260" fill="' + c[0] + '"/>' +
    '<circle cx="318" cy="58" r="30" fill="' + c[2] + '"/>' +
    '<path d="M0 196c70-44 140-52 210-26 60 22 120 16 190-14v104H0Z" fill="' + c[1] + '"/>' +
    '<path d="M0 228c80-34 170-34 250-10 55 16 105 12 150-4v46H0Z" fill="#d3b28c"/>' +
    '<g stroke="#8a6a4a" stroke-width="5" stroke-linecap="round" fill="none">' +
    '<path d="M200 226v-58"/>' +
    '<path d="M200 178c0-26 18-42 46-44-2 28-18 44-46 44Z" fill="#a8bf9a"/>' +
    '<path d="M200 160c0-22-15-36-38-38 2 24 15 37 38 38Z" fill="#bccfae"/></g>' +
    '<path d="M158 226h84l6 22c1 6-4 10-10 10h-76c-6 0-11-4-10-10Z" fill="#a44230"/></svg>' +
    '<span class="photo-date">' + photoCaption(ph) + "</span></div>";
}

var BOTTLE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M10 2.8h4"/><path d="M10.6 2.8v3.4h2.8V2.8"/>' +
  '<path d="M9.2 9.2c0-1.7 1.2-3 2.8-3s2.8 1.3 2.8 3V19a2.2 2.2 0 0 1-2.2 2h-1.2A2.2 2.2 0 0 1 9.2 19V9.2Z"/>' +
  '<path d="M9.2 12.6h5.6"/><path d="M12.8 15.6h2"/><path d="M12.8 18.4h2"/></svg>';

var MOON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M20.2 14.6A8.6 8.6 0 1 1 9.4 3.8a7 7 0 1 0 10.8 10.8Z"/></svg>';

var DIAPER_LINE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M4 4.5h16V9c0 5-3.6 9.5-8 9.5S4 14 4 9V4.5Z"/><path d="M4 7.5h16"/>' +
  '<path d="M4.2 9.5c2.3.2 3.8 1.8 3.8 4.2"/><path d="M19.8 9.5c-2.3.2-3.8 1.8-3.8 4.2"/></svg>';

var SPROUT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M12 21v-8"/><path d="M12 13c0-3.4 2.4-5.6 6-5.8-.2 3.6-2.4 5.8-6 5.8Z"/>' +
  '<path d="M12 10.5c0-3-2-4.9-5-5.1.2 3.1 2 5 5 5.1Z"/></svg>';

function rowIconLine(text) {
  if (text.indexOf("换尿布") !== -1) {
    return '<span class="row-ico" style="color:#2e6b57" aria-hidden="true">' + DIAPER_LINE_SVG + "</span>";
  }
  if (text.indexOf("奶粉") !== -1 || text.indexOf("喂奶") !== -1) {
    return '<span class="row-ico" style="color:#a44230" aria-hidden="true">' + BOTTLE_SVG + "</span>";
  }
  if (text.indexOf("睡") !== -1) {
    return '<span class="row-ico" style="color:#5b5496" aria-hidden="true">' + MOON_SVG + "</span>";
  }
  return '<span class="row-ico" style="color:#a44230" aria-hidden="true">' + SPROUT_SVG + "</span>";
}

function rowsLine(recs) {
  return '<div class="day-rows">' + recs.map(function (r) {
    var text = r.time + " " + recordLabel(r);
    return '<button type="button" class="day-row day-row-btn" data-record-id="' + r.id +
      '"' + roAttr() + ' aria-label="编辑这条记录：' + text + '">' +
      rowIconLine(text) + '<span class="row-text">' + text + "</span>" + CHEV_R_SM + "</button>";
  }).join("") + "</div>";
}

var CHEV_L = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';

function subShell(title, code, desc, body) {
  return '<div class="sub-page">' +
    '<div class="sub-top"><button type="button" class="sub-back" data-back>' + CHEV_L + "返回</button>" +
    '<span class="sub-code">' + code + " · 虚构数据</span></div>" +
    '<h1 class="sub-title">' + title + "</h1>" +
    (desc ? '<p class="sub-desc">' + desc + "</p>" : "") + body + "</div>";
}

function cellGoto(label, sub, goto, val) {
  return '<button type="button" class="cell-row" data-goto="' + goto + '"><span class="cell-main">' + label +
    (sub ? '<span class="cell-sub">' + sub + "</span>" : "") + '</span><span class="cell-val">' +
    (val || "") + CHEV_R + "</span></button>";
}

function cellPill(label, sub, pill, pillCls) {
  return '<div class="cell-row"><span class="cell-main">' + label +
    (sub ? '<span class="cell-sub">' + sub + "</span>" : "") +
    '</span><span class="pill ' + pillCls + '">' + pill + "</span></div>";
}

function cellToggle(label, sub, on, extra) {
  return '<div class="cell-row"><span class="cell-main">' + label +
    (sub ? '<span class="cell-sub">' + sub + "</span>" : "") +
    '</span><button type="button" class="toggle" ' + (extra || "data-toggle") +
    ' aria-pressed="' + on + '" aria-label="' + label + '"></button></div>';
}

var sheetBackdrop = document.getElementById("sheetBackdrop");

var sheetBox = document.getElementById("sheetBox");

var sheetOnClose = null;

function segHTML(name, options, active) {
  return '<div class="seg-tabs" role="group">' + options.map(function (o) {
    return '<button type="button" data-seg="' + name + '" data-val="' + o +
      '" aria-pressed="' + (o === active) + '">' + o + "</button>";
  }).join("") + "</div>";
}

function segVal(name) {
  var el = sheetBox.querySelector('[data-seg="' + name + '"][aria-pressed="true"]');
  return el ? el.getAttribute("data-val") : "";
}

function fieldHTML(label, id, value, type) {
  return '<div class="field"><label for="' + id + '">' + label + '</label>' +
    '<input id="' + id + '" type="' + (type || "text") + '" value="' + value + '"></div>';
}

var detailState = null;

function refreshData() {
  if (detailState && !sheetBackdrop.hidden) {
    render({ keepSheet: true });
    detailSheet(detailState.tab, detailState.range);
  } else {
    render();
  }
}

function closeSheet(runCb) {
  if (sheetBackdrop.hidden) { detailState = null; return; }
  sheetBackdrop.hidden = true;
  activePanel = "";
  syncPreviewAddress();
  detailState = null;
  var cb = sheetOnClose;
  sheetOnClose = null;
  if (runCb !== false && cb) cb();
}

function openSheet(title, body, mount, onClose) {
  sheetOnClose = onClose || null;
  sheetBox.innerHTML = '<div class="sheet-handle" aria-hidden="true"></div>' +
    '<div class="sheet-head"><span class="sheet-title">' + title + "</span>" +
    '<button type="button" class="sheet-close" data-sheet-close>关闭</button></div>' + body;
  sheetBackdrop.hidden = false;
  sheetBox.scrollTop = 0;
  sheetBox.querySelectorAll("[data-sheet-close]").forEach(function (el) {
    el.addEventListener("click", function () { closeSheet(); });
  });
  sheetBox.querySelectorAll("[data-seg]").forEach(function (el) {
    el.addEventListener("click", function () {
      sheetBox.querySelectorAll('[data-seg="' + el.getAttribute("data-seg") + '"]')
        .forEach(function (c) {
          c.setAttribute("aria-pressed", c === el ? "true" : "false");
        });
    });
  });
  sheetBox.querySelectorAll("[data-toggle]").forEach(function (el) {
    el.addEventListener("click", function () {
      var on = el.getAttribute("aria-pressed") !== "true";
      el.setAttribute("aria-pressed", on ? "true" : "false");
      showToast(on ? "已打开" : "已关掉");
    });
  });
  sheetBox.querySelectorAll("[data-sheet-goto]").forEach(function (el) {
    el.addEventListener("click", function () {
      var target = el.getAttribute("data-sheet-goto");
      closeSheet(false);
      state.version = "redesign";
      if (PARENT[target]) { state.sub = target; state.page = PARENT[target]; }
      else { state.page = target; state.sub = null; }
      render();
    });
  });
  if (mount) mount(sheetBox);
  var closeBtn = sheetBox.querySelector("[data-sheet-close]");
  if (closeBtn) closeBtn.focus({ preventScroll: true });
}

sheetBackdrop.addEventListener("click", function (e) {
  if (e.target === sheetBackdrop) closeSheet();
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") closeSheet();
});

function copyText(text, okMsg) {
  function done() { showToast(okMsg); }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, done);
  } else done();
}

function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

function openSheetByName(name, el) {
  if (name === "detail") detailSheet(el.getAttribute("data-tab") || "feed");
  else if (name === "backfill") backfillSheet();
  else if (name === "reminder") reminderSheet();
  else if (name === "preset") presetSheet();
  else if (name === "pumping") pumpingSheet();
  else if (name === "entries") entryManageSheet();
  else if (name === "photo") photoSheet();
  else if (name === "growthSheet") growthSheet();
  else if (name === "pickDate") pickDateSheet();
  else if (name === "familySheet") familySheet();
  else if (name === "profile") profileSheet();
  else if (name === "security") securitySheet();
  else if (name === "breast") breastSheet();
  else if (name === "feedGuide") feedGuideSheet();
  else if (name === "batch") batchSheet();
  else if (name === "firstStage") firstStageSheet();
  else if (name === "feedback") feedbackSheet();
  else if (name === "vaccinePlan") vaccinePlanSheet();
  else if (name === "clearCache") clearCacheSheet();
  else if (name === "clearAll") clearAllSheet(1);
  else if (name === "createFamily") createFamilySheet();
  else if (name === "inviteCode") inviteCodeSheet();
  else if (name === "backupNow") backupNowSheet();
  else if (name === "restore") restoreSheet();
  if (!sheetBackdrop.hidden && Object.hasOwn(sheetParents, name)) {
    activePanel = name;
    syncPreviewAddress();
  }
}

function simpleSheet(title, body, mount) { openSheet(title, body, mount); }
