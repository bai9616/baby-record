// R-045 纯逻辑：记录校验、奶量档位、分类详情、手动批量补录、成长校验。
// 不依赖 wx、不写存储；页面负责最新库增量提交与失败保留输入。
function pad(n) { return String(n).padStart(2, "0"); }
function dayStr(ts) { const d = new Date(ts); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function parseDateTime(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || !/^\d{2}:\d{2}$/.test(time || "")) return NaN;
  const ts = new Date(date + "T" + time + ":00").getTime();
  // 拒绝 2026-02-31 这类被 Date 自动进位的非法日期
  if (!isFinite(ts) || dayStr(ts) !== date) return NaN;
  const d = new Date(ts);
  if (pad(d.getHours()) + ":" + pad(d.getMinutes()) !== time) return NaN;
  return ts;
}
function validMl(v) { const n = Number(v); return isFinite(n) && n > 0 && n <= 1000 ? Math.round(n) : null; }
function lastValidMl(records, db) {
  if (db && validMl(db.lastFeedMl)) return validMl(db.lastFeedMl);
  const rows = (records || []).filter(r => r.type === "feed" && (!r.kind || r.kind === "奶粉") && !r.mlMissing && validMl(r.ml))
    .slice().sort((a, b) => b.ts - a.ts);
  return rows.length ? validMl(rows[0].ml) : null;
}
// 常用优先：上次成功奶量 + 已有预设在前，其后 10–300ml 每 10ml 一档，去重。
function milkOptions(db, presets) {
  const out = [];
  const push = v => { const n = validMl(v); if (n && !out.includes(n)) out.push(n); };
  push(lastValidMl(db && db.records, db));
  (presets || []).forEach(push);
  for (let n = 10; n <= 300; n += 10) push(n);
  return out;
}
function normalizeDiaperKind(k) { return k === "尿+便" ? "混合" : k; }
function sleepSpan(r) {
  if (r.startTs && r.endTs) return [r.startTs, r.endTs];
  if (r.ts && r.minutes) return [r.ts - r.minutes * 6e4, r.ts]; // 旧分钟记录近似区间
  return null;
}
function isDuplicate(records, cand, editId) {
  return (records || []).some(r => r.id !== editId && r.type === cand.type && r.ts === cand.ts &&
    (cand.type !== "feed" || ((r.kind || "") === (cand.kind || "") &&
      (!["奶粉","水奶","喝水","母乳瓶喂"].includes(cand.kind) || (!!r.mlMissing === !!cand.mlMissing && (cand.mlMissing || +r.ml === +cand.ml))) &&
      (cand.kind !== "母乳" || +r.minutes === +cand.minutes))) &&
    (cand.type !== "diaper" || normalizeDiaperKind(r.kind) === normalizeDiaperKind(cand.kind)) &&
    (cand.type !== "sleep" || (r.startTs === cand.startTs && r.endTs === cand.endTs)));
}
// 成长记录时间戳：编辑未改日期保留原始时间戳；改到今天用当前时刻（不固定 12:00，
// 上午保存不误判未来）；改到其他日期保留原始时分；新建选今天用当前时刻，历史日用 12:00。
function growthTs(input, now) {
  const at = now || Date.now();
  const date = input && input.date, origTs = input && input.origTs;
  if (isFinite(origTs) && date === dayStr(origTs)) return origTs;
  if (date === dayStr(at)) return at;
  if (isFinite(origTs)) {
    const d = new Date(origTs);
    return parseDateTime(date, pad(d.getHours()) + ":" + pad(d.getMinutes()));
  }
  return parseDateTime(date, "12:00");
}
// 校验一条补录/编辑。返回 {ok,error,record}，record 不含 id（页面分配/保留）。
// opts.sleepingStart：进行中睡眠起点，补录/编辑睡眠必须与之做重叠校验。
function validateCareEntry(input, records, now, editId, opts) {
  const at = now || Date.now();
  const fail = error => ({ ok: false, error });
  if (!input || !["feed", "diaper", "sleep"].includes(input.type)) return fail("记录类型不对");
  if (input.type === "sleep") {
    const startTs = input.startTs, endTs = input.endTs;
    if (!isFinite(startTs) || !isFinite(endTs)) return fail("睡眠时间不完整");
    if (endTs <= startTs) return fail("结束时间要晚于开始时间");
    if (startTs > at || endTs > at) return fail("睡眠不能记到未来");
    if (endTs - startTs > 48 * 36e5) return fail("单次睡眠超过 48 小时，请核对日期");
    const cand = { type: "sleep", ts: startTs, startTs, endTs, minutes: Math.round((endTs - startTs) / 6e4), note: input.note || "" };
    if (isDuplicate(records, cand, editId)) return fail("已有完全相同的睡眠记录");
    const overlap = (records || []).some(r => {
      if (r.type !== "sleep" || r.id === editId) return false;
      const s = sleepSpan(r); return s && startTs < s[1] && endTs > s[0];
    });
    if (overlap) return fail("与已有睡眠记录重叠，请核对时间");
    // 进行中睡眠 [sleepingStart, now] 同样不得重叠（相接不算重叠；跨日同样拦截）
    const ongoing = opts && opts.sleepingStart;
    if (typeof ongoing === "number" && isFinite(ongoing) && startTs < at && endTs > ongoing)
      return fail("与正在进行的睡眠重叠，请核对时间");
    return { ok: true, record: cand };
  }
  const ts = input.ts;
  if (!isFinite(ts)) return fail("日期或时间不完整");
  if (ts > at) return fail("不能记未来时间");
  if (input.type === "diaper") {
    const kind = normalizeDiaperKind(input.kind);
    if (!["尿", "便", "混合"].includes(kind)) return fail("请选择尿布情况");
    const cand = { type: "diaper", ts, kind, note: input.note || "" };
    if (isDuplicate(records, cand, editId)) return fail("已有完全相同的尿布记录");
    return { ok: true, record: cand };
  }
  const kind = input.kind || "奶粉";
  if (!["母乳", "奶粉", "辅食","水奶","喝水","母乳瓶喂"].includes(kind)) return fail("喂养方式不对");
  const cand = { type: "feed", ts, kind, minutes: 0, ml: 0, food: "", note: input.note || "" };
  if (kind === "母乳") {
    const m = Math.round(Number(input.minutes));
    if (!(m > 0 && m <= 600)) return fail("母乳时长填 1–600 分钟");
    cand.minutes = m;
  } else if (require("./drinks").typeOf(kind)) {
    if(input.mlMissing || !Number.isInteger(input.ml) || !validMl(input.ml)) return fail("请填写有效毫升数");
    cand.ml=Number(input.ml);
  } else if (kind === "奶粉") {
    if (input.mlMissing) { cand.mlMissing = true; cand.ml = 0; }
    else {
      const ml = validMl(input.ml);
      if (!ml) return fail("奶量填 1–1000 ml，或选未记录");
      cand.ml = ml;
    }
  } else {
    cand.food = String(input.food || "").trim();
    if (!cand.food) return fail("写一下辅食吃了什么");
  }
  if (isDuplicate(records, cand, editId)) return fail("已有完全相同的喂奶记录");
  return { ok: true, record: cand };
}
// 分类详情：只统计 [from,to) 交集；睡眠裁剪；混合只计一次；缺奶量单独提示。
function categoryDetail(records, type, from, to) {
  const all = (records || []).slice().sort((a, b) => a.ts - b.ts);
  const rows = [], stats = { count: 0, ml: 0, missingMl: 0, breastMin: 0, urine: 0, stool: 0, mixed: 0, sleepMin: 0 };
  if (type === "sleep") {
    let prevEnd = null;
    for (const r of all.filter(x => x.type === "sleep")) {
      const span = sleepSpan(r); if (!span) continue;
      const awakeBeforeMin = prevEnd === null ? null : Math.max(0, Math.round((span[0] - prevEnd) / 6e4));
      const overlap = Math.min(span[1], to) - Math.max(span[0], from);
      if (overlap > 0) {
        const clippedMin = Math.round(overlap / 6e4);
        rows.push({ id: r.id, ts: r.ts, startTs: span[0], endTs: span[1],
          durationMin: Math.round((span[1] - span[0]) / 6e4), clippedMin, awakeBeforeMin, note: r.note || "" });
        stats.count++; stats.sleepMin += clippedMin;
      }
      if (prevEnd === null || span[1] > prevEnd) prevEnd = span[1];
    }
    return { rows: rows.reverse(), stats };
  }
  let prevFeedTs = null;
  for (const r of all) {
    if (r.type !== type) continue;
    const inRange = r.ts >= from && r.ts < to;
    if (type === "feed") {
      const intervalMin = prevFeedTs === null || ["辅食","喝水"].includes(r.kind) ? null : Math.round((r.ts - prevFeedTs) / 6e4);
      if (!["辅食","喝水"].includes(r.kind)) prevFeedTs = r.ts;
      if (!inRange) continue;
      rows.push({ ...(r.items?{items:r.items}:{}), id: r.id, ts: r.ts, kind: r.kind, ml: r.mlMissing ? null : (+r.ml || 0),
        mlMissing: !!r.mlMissing, minutes: +r.minutes || 0, food: r.food || "", intervalMin, note: r.note || "" });
      if (["辅食","喝水"].includes(r.kind)) continue; // 辅食不计奶量与喂奶次数
      stats.count++;
      if (r.items) {
        const f=require('./feeding').summary([r])
        stats.breastMin+=f.minutes
        stats.ml+=f.ml||0
      } else if (r.kind === "母乳") stats.breastMin += +r.minutes || 0;
      else if (r.mlMissing || !(+r.ml > 0)) stats.missingMl++;
      else stats.ml += +r.ml;
    } else if (type === "diaper" && inRange) {
      const kind = normalizeDiaperKind(r.kind);
      rows.push({ id: r.id, ts: r.ts, kind, note: r.note || "" });
      stats.count++;
      if (kind === "尿") stats.urine++; else if (kind === "便") stats.stool++; else if (kind === "混合") stats.mixed++;
    }
  }
  return { rows: rows.reverse(), stats };
}
// 手动批量：times/mls 均可逗号、空格、换行分隔。mls 一个=统一，多个须与时间数一致。
function splitTokens(text) { return String(text || "").split(/[,，\s]+/).map(s => s.trim()).filter(Boolean); }
function buildBatchRows(date, timesText, mlsText, startIndex) {
  const times = splitTokens(timesText), mls = splitTokens(mlsText);
  const rows = times.map((time, i) => {
    const ts = parseDateTime(date, time);
    let ml = null, error = "";
    if (!isFinite(ts)) error = "时间不对（用 24 小时制，如 09:40）";
    if (mls.length === 1) ml = validMl(mls[0]);
    else if (mls.length > 1) ml = validMl(mls[i]);
    if (mls.length && !ml) error = error || "奶量不对";
    if (mls.length > 1 && mls.length !== times.length) error = "奶量个数与时间个数不一致";
    return { key: "b" + ((startIndex || 0) + i) + "-" + date + "-" + time, date, time, ts,
      ml, checked: true, error, status: "" };
  });
  if (!times.length) rows.push({ key: "b-empty", date, time: "", ts: NaN, ml: null, checked: false, error: "先填吃奶时间", status: "" });
  return rows;
}
// 按勾选顺序批改奶量：一个统一应用，多个须与勾选数一致，否则逐行标错且不改原值。
function applyMilkToChecked(rows, mlsText) {
  const mls = splitTokens(mlsText), checked = rows.filter(r => r.checked);
  if (!mls.length) return { ok: false, error: "先填奶量", rows };
  if (mls.length > 1 && mls.length !== checked.length) {
    return { ok: false, error: "奶量 " + mls.length + " 个，勾选 " + checked.length + " 条，数量不一致",
      rows: rows.map(r => r.checked ? { ...r, error: "奶量个数与勾选数不一致" } : r) };
  }
  let i = 0;
  const out = rows.map(r => {
    if (!r.checked) return r;
    const ml = validMl(mls.length === 1 ? mls[0] : mls[i++]);
    return { ...r, ml, error: ml ? (isFinite(r.ts) ? "" : r.error) : "奶量不对" };
  });
  return { ok: out.every(r => !r.checked || r.ml), error: "", rows: out };
}
function batchKey(row) { return "feed|" + row.ts + "|" + row.ml; }
// 校验批量行：未来/非法/与库内及批内重复逐行标错；已导入（batchKey 在库）标已导入可跳过重试。
function validateBatchRows(rows, records, now) {
  const at = now || Date.now();
  const inDbKeys = new Set((records || []).map(r => r.batchKey).filter(Boolean));
  const seen = new Set();
  return rows.map(r => {
    if (!r.checked) return { ...r, status: "未勾选" };
    if (!isFinite(r.ts)) return { ...r, error: r.error || "时间不对", status: "待修正" };
    if (r.ts > at) return { ...r, error: "不能记未来时间", status: "待修正" };
    if (!validMl(r.ml)) return { ...r, error: "奶量不对", status: "待修正" };
    const key = batchKey(r);
    if (inDbKeys.has(key)) return { ...r, error: "", status: "已导入" };
    if (seen.has(key)) return { ...r, error: "与本批另一条重复", status: "重复" };
    seen.add(key);
    const dup = (records || []).some(x => x.type === "feed" && x.ts === r.ts && x.kind === "奶粉" && !x.mlMissing && +x.ml === +r.ml);
    if (dup) return { ...r, error: "库里已有相同记录", status: "重复" };
    return { ...r, error: "", status: "待导入" };
  });
}
// 成长类校验：禁止空记录，测量按类型范围校验。
function validateGrowthEntry(kind, f, now) {
  const fail = error => ({ ok: false, error });
  f = f || {};
  if (!isFinite(f.ts)) return fail("日期不完整");
  if (f.ts > (now || Date.now())) return fail("不能记未来日期");
  const text = String(f.text || "").trim(), photos = f.photoCount || 0;
  if (kind === "diary" || kind === "note") {
    if (!text && !photos) return fail("写一句话或选一张照片");
    return { ok: true, record: { type: "note", ts: f.ts, text, note: f.note || "" } };
  }
  if (kind === "milestone") {
    if (!text) return fail("写一下里程碑");
    return { ok: true, record: { type: "note", ts: f.ts, text, note: f.note || "", milestone: true } };
  }
  if (kind === "growth") {
    const h = f.height === "" || f.height == null ? null : Number(f.height);
    const w = f.weight === "" || f.weight == null ? null : Number(f.weight);
    if (h !== null && !(h >= 20 && h <= 200)) return fail("身高填 20–200 cm");
    if (w !== null && !(w >= 0.5 && w <= 100)) return fail("体重填 0.5–100 kg");
    if (h === null && w === null) return fail("身高体重至少填一个");
    return { ok: true, record: { type: "growth", ts: f.ts, height: h || 0, weight: w || 0, note: f.note || "" } };
  }
  if (kind === "exam") {
    if (!text && !photos) return fail("写体检结果或选报告照片");
    return { ok: true, record: { type: "exam", ts: f.ts, text, note: f.note || "" } };
  }
  return fail("记录类型不对");
}
module.exports = { pad, dayStr, parseDateTime, validMl, lastValidMl, milkOptions, normalizeDiaperKind,
  sleepSpan, validateCareEntry, categoryDetail, splitTokens, buildBatchRows, applyMilkToChecked,
  batchKey, validateBatchRows, validateGrowthEntry, growthTs };
