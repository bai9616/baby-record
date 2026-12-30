function validDateStr(d) {
  var m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return false;
  var dt = new Date(+m[1], +m[2] - 1, +m[3]);
  return dt.getFullYear() === +m[1] && dt.getMonth() === +m[2] - 1 && dt.getDate() === +m[3];
}

function validTimeStr(t) {
  var m = String(t || "").match(/^(\d{1,2}):(\d{2})$/); if (!m) return false;
  return +m[1] >= 0 && +m[1] <= 23 && +m[2] >= 0 && +m[2] <= 59;
}

function padTime(t) { var p = String(t).split(":"); return (p[0].length < 2 ? "0" : "") + p[0] + ":" + p[1]; }

function parseDTStrict(str, fallbackDate) {
  var s = String(str || "").trim().replace(/^现在\s*·\s*/, "");
  var m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})$/);
  if (m) return (validDateStr(m[1]) && validTimeStr(m[2])) ? { date: m[1], time: padTime(m[2]) } : null;
  var t = s.match(/^(\d{1,2}:\d{2})$/);
  if (t) return validTimeStr(t[1]) ? { date: fallbackDate || recDateStr(), time: padTime(t[1]) } : null;
  var d = s.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (d) return validDateStr(d[1]) ? { date: d[1], time: NOW_TIME } : null;
  return null;
}

function isFutureDT(date, time) {
  return date > TODAY || (date === TODAY && time && time > NOW_TIME);
}

function markInvalid(el, msg) {
  if (el) { el.classList.add("field-error"); el.setAttribute("aria-invalid", "true");
    el.addEventListener("input", function () { el.classList.remove("field-error"); }, { once: true }); }
  showToast(msg); return false;
}

function checkAmount(el, opts) {
  opts = opts || {}; var v = el ? String(el.value).trim() : "";
  if (v === "") return opts.allowEmpty ? { ok: true, value: null }
    : { ok: markInvalid(el, "奶量还没填，填了再保存（输入还在）"), value: null };
  var n = Number(v);
  if (!isFinite(n) || n < 0) return { ok: markInvalid(el, "奶量不能是负数，改一下再保存"), value: null };
  if (n === 0 && !opts.allowZero) return { ok: markInvalid(el, "奶量是 0 就不算一次，量不知道就选「量未知」"), value: null };
  return { ok: true, value: Math.round(n) };
}

function checkPositive(el, label, allowEmpty) {
  var v = el ? String(el.value).trim() : "";
  if (v === "") return allowEmpty ? { ok: true, value: "" }
    : { ok: markInvalid(el, label + "还没填，填了再保存（输入还在）"), value: "" };
  var n = Number(v);
  if (!isFinite(n) || n <= 0) return { ok: markInvalid(el, label + "要填大于 0 的数"), value: "" };
  return { ok: true, value: v };
}

function checkWhen(el, opts) {
  opts = opts || {};
  var when = parseDTStrict(el ? el.value : "", opts.fallbackDate);
  if (!when) return { ok: markInvalid(el, "时间不对，像 2026-12-29 08:00 这样写（25:90 这种不行）"), when: null };
  if (!opts.allowFuture && isFutureDT(when.date, when.time))
    return { ok: markInvalid(el, "这是未来的时间，还没发生呢，改一下再保存"), when: null };
  return { ok: true, when: when };
}

var lastSubmit = { key: "", at: 0 };

function clearSubmitGuard() { lastSubmit = { key: "", at: 0 }; }

document.addEventListener("input", clearSubmitGuard, true);

document.addEventListener("click", function (e) {
  var b = e.target.closest ? e.target.closest("button") : null;
  if (!b || b.disabled) return;
  var now = Date.now();
  var text = (b.textContent || "").trim();
  if (!/保存|确认|导入|记下|加上|批准|恢复|生成|完成|结束|创建|申请加入/.test(text))
    clearSubmitGuard();
  if (/保存|确认|导入|记下|加上|批准|恢复|生成|完成|结束|创建|申请加入/.test(text)) {
    var sheetTitle = "";
    var sheet = b.closest ? b.closest("#sheetBox") : null;
    if (sheet) {
      var titleEl = sheet.querySelector(".sheet-title");
      sheetTitle = titleEl ? titleEl.textContent : "";
    }
    var key = sheetTitle + "|" + text;
    if (lastSubmit.key === key && now - lastSubmit.at < 600) {
      e.preventDefault(); e.stopImmediatePropagation();
      showToast("已经提交了，别连点（不会重复记）");
      return;
    }
    lastSubmit = { key: key, at: now };
  }
  b.dataset.lastClick = now;
}, true);
