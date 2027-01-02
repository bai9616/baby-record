// 十模块纯逻辑层（R-035~R-044）：不依赖 wx，页面只渲染与点击，
// 便于 tests/modules.cjs 用虚构数据直接验证。全部只读传入数据，不写存储。
function pad(n) { return String(n).padStart(2, "0"); }
function dayStr(ts) { const d = new Date(ts); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function dayStart(day) { return new Date(day + "T00:00:00").getTime(); }
function addDays(day, n) { const d = new Date(day + "T00:00:00"); d.setDate(d.getDate() + n); return dayStr(d.getTime()); }
function inDay(ts, day) { const s = dayStart(day); return ts >= s && ts < s + 864e5; }
const DEFAULT_FEED_PRESETS = [60, 90, 120, 150];
function commonAmounts(rows, defaults) {
  const counts = new Map()
  for (const r of rows || []) {
    if (r.deleted || r.review || r.mlMissing) continue
    const ml = r.type === 'milk' ? r.value : r.type === 'feed' && r.kind !== '喝水' ? r.ml : null
    if (Number.isInteger(ml) && ml > 0 && ml <= 2000) counts.set(ml, (counts.get(ml)||0)+1)
  }
  return [...new Set([...defaults,...counts.keys()])].sort((a,b)=>(counts.get(b)||0)-(counts.get(a)||0))
}
function feedPresets(db) {
  const raw = db && Array.isArray(db.feedPresets) ? db.feedPresets : DEFAULT_FEED_PRESETS;
  const out = [];
  for (const v of raw) { const n = Math.round(+v); if (n > 0 && n <= 2000 && !out.includes(n)) out.push(n); }
  if (db && !Array.isArray(db.feedPresets) && db.records) return commonAmounts(db.records,out).slice(0,4);
  return out.length ? out.slice(0, 8) : DEFAULT_FEED_PRESETS.slice();
}
function sleepOverlapMin(r, from, to) {
  if (r.startTs && r.endTs) { const o = Math.min(r.endTs, to) - Math.max(r.startTs, from); return o > 0 ? o / 6e4 : 0; }
  return r.ts >= from && r.ts < to ? (+r.minutes || 0) : 0; // 旧分钟记录计入记录时刻所在段
}
function sleepMinutes(records, day) {
  const s = dayStart(day);
  return Math.round((records || []).filter(r => r.type === "sleep")
    .reduce((sum, r) => sum + sleepOverlapMin(r, s, s + 864e5), 0));
}
// 昼夜划分：白天 07:00–19:00，其余为夜间；跨午夜/跨界按实际重叠拆分。
function sleepDayNight(records, day) {
  const s = dayStart(day), dayFrom = s + 7 * 36e5, dayTo = s + 19 * 36e5;
  let dayMin = 0, total = 0;
  for (const r of records || []) {
    if (r.type !== "sleep") continue;
    total += sleepOverlapMin(r, s, s + 864e5);
    if (r.startTs && r.endTs) dayMin += sleepOverlapMin(r, dayFrom, dayTo);
    else if (inDay(r.ts, day)) { const h = new Date(r.ts).getHours(); if (h >= 7 && h < 19) dayMin += +r.minutes || 0; }
  }
  dayMin = Math.round(dayMin); total = Math.round(total);
  return { dayMin, nightMin: Math.max(0, total - dayMin), totalMin: total };
}
function sleepTrend(records, endDay, days) {
  const out = [];
  for (let i = (days || 7) - 1; i >= 0; i--) {
    const day = addDays(endDay, -i), dn = sleepDayNight(records, day);
    out.push({ day, label: day.slice(5), totalMin: dn.totalMin, dayMin: dn.dayMin, nightMin: dn.nightMin });
  }
  const max = Math.max(1, ...out.map(x => x.totalMin));
  out.forEach(x => { x.pct = Math.round(x.totalMin / max * 100); });
  return out;
}
function daySummary(records, day, now) {
  const list = (records || []).filter(r => inDay(r.ts, day));
  const feeds = list.filter(r => r.type === "feed" && !["辅食","喝水"].includes(r.kind));
  const diapers = list.filter(r => r.type === "diaper");
  const counts = { "尿": 0, "便": 0, "混合": 0 };
  diapers.forEach(r => { const k = r.kind === "尿+便" ? "混合" : r.kind; if (counts[k] !== undefined) counts[k]++; });
  const allFeeds = (records || []).filter(r => r.type === "feed" && !["辅食","喝水"].includes(r.kind)).sort((a, b) => b.ts - a.ts);
  const lastFeed = allFeeds[0] || null, prevFeed = allFeeds[1] || null;
  return {
    day, feedCount: feeds.length,
    feedMl: require('./feeding').summary(feeds).ml || 0,
    missingMl: feeds.filter(r => r.kind === "奶粉" && (r.mlMissing || !(+r.ml > 0))).length,
    breastMin: require('./feeding').summary(feeds).minutes,
    diaperCounts: counts, diaperTotal: diapers.length,
    sleepMin: sleepMinutes(records, day),
    lastFeed, lastFeedAgoMin: lastFeed ? Math.max(0, Math.round(((now || Date.now()) - lastFeed.ts) / 6e4)) : null,
    feedIntervalMin: lastFeed && prevFeed ? Math.round((lastFeed.ts - prevFeed.ts) / 6e4) : null,
    lastDiaper: (records || []).filter(r => r.type === "diaper").sort((a, b) => b.ts - a.ts)[0] || null,
    recordCount: list.length
  };
}
function growthSeries(records) {
  const rows = (records || []).filter(r => r.type === "growth").slice().sort((a, b) => a.ts - b.ts);
  let lastH = null, lastW = null;
  return rows.map(r => {
    const h = +r.height || null, w = +r.weight || null; // 空值不作零
    const row = { id: r.id, ts: r.ts, day: dayStr(r.ts), height: h, weight: w,
      heightDelta: h !== null && lastH !== null ? +(h - lastH).toFixed(1) : null,
      weightDelta: w !== null && lastW !== null ? +(w - lastW).toFixed(2) : null, note: r.note || "" };
    if (h !== null) lastH = h;
    if (w !== null) lastW = w;
    return row;
  });
}
function monthGroups(records, opts) {
  const sharedOnly = !!(opts && opts.sharedOnly), milestoneOnly = !!(opts && opts.milestoneOnly);
  const map = {};
  for (const r of records || []) {
    const isPhoto = r.type === "photo" || !!r.photoPath;
    const isMilestone = r.type === "note" || r.type === "birth";
    if (milestoneOnly ? !isMilestone : !isPhoto && !isMilestone) continue;
    if (sharedOnly && r.family !== true) continue; // 私密项不进共享视图
    const month = dayStr(r.ts).slice(0, 7);
    (map[month] = map[month] || []).push(r);
  }
  return Object.keys(map).sort().reverse().map(month => {
    const items = map[month].slice().sort((a, b) => b.ts - a.ts);
    return { month, items, photos: items.filter(r => r.photoPath),
      milestones: items.filter(r => r.type === "note" || r.type === "birth") };
  });
}
function handover(db, now, todos) {
  const today = dayStr(now || Date.now());
  const s = daySummary(db.records || [], today, now);
  const sleeping = db.sleepingStart ? { since: db.sleepingStart,
    durMin: Math.max(0, Math.round(((now || Date.now()) - db.sleepingStart) / 6e4)) } : null;
  return { updatedAt: now || Date.now(), today, summary: s, sleeping,
    todos: (todos || []).filter(t => !t.done) };
}
// 提醒中心：items [{key,title,date,done}]，按今天/即将到期(7天内)/逾期分桶并去重
function reminderBuckets(items, today) {
  const seen = new Set(), buckets = { overdue: [], today: [], upcoming: [] };
  for (const it of items || []) {
    const k = it.key + "|" + it.date;
    if (seen.has(k) || it.done) continue;
    seen.add(k);
    if (it.date < today) buckets.overdue.push(it);
    else if (it.date === today) buckets.today.push(it);
    else if (it.date <= addDays(today, 7)) buckets.upcoming.push(it);
  }
  Object.values(buckets).forEach(a => a.sort((x, y) => x.date.localeCompare(y.date)));
  return buckets;
}
function report(records, startDay, endDay) {
  const from = dayStart(startDay), to = dayStart(endDay) + 864e5;
  const list = (records || []).filter(r => r.ts >= from && r.ts < to);
  const feeds = list.filter(r => r.type === "feed" && !["辅食","喝水"].includes(r.kind)), diapers = list.filter(r => r.type === "diaper");
  let sleepMin = 0;
  for (let d = startDay; d <= endDay; d = addDays(d, 1)) sleepMin += sleepMinutes(records, d);
  const growth = growthSeries(list);
  const first = growth[0], last = growth[growth.length - 1];
  return { startDay, endDay, hasFeed: feeds.length > 0, feedCount: feeds.length,
    feedMl: require('./feeding').summary(feeds).ml || 0,
    missingMl: feeds.filter(r => r.kind === "奶粉" && (r.mlMissing || !(+r.ml > 0))).length,
    hasDiaper: diapers.length > 0, diaperTotal: diapers.length,
    hasSleep: (records || []).some(r => r.type === "sleep" && sleepOverlapMin(r, from, to) > 0),
    sleepMin, growthCount: growth.length,
    heightChange: first && last && first.height !== null && last.height !== null ? +(last.height - first.height).toFixed(1) : null,
    weightChange: first && last && first.weight !== null && last.weight !== null ? +(last.weight - first.weight).toFixed(2) : null,
    // 第十轮6：来源按实际重叠，跨日睡眠 ts 在区间外也要出现并标重叠分钟
    sources: (records || []).filter(r => (r.ts >= from && r.ts < to) ||
        (r.type === "sleep" && sleepOverlapMin(r, from, to) > 0))
      .map(r => r.type === "sleep" ? Object.assign({}, r, { overlapMin: Math.round(sleepOverlapMin(r, from, to)) }) : r)
      .sort((a, b) => b.ts - a.ts) };
}
function reportRange(kind, today) {
  if (kind === "week") { const d = new Date(today + "T00:00:00"); const back = (d.getDay() + 6) % 7;
    return [addDays(today, -back), addDays(today, 6 - back)]; }
  if (kind === "month") { const [y, m] = today.split("-").map(Number);
    const last = new Date(y, m, 0).getDate(); return [today.slice(0, 8) + "01", today.slice(0, 8) + pad(last)]; }
  return [today, today];
}
// 纪念卡默认只允许已标家人可见的照片，且卡面数据不带地点/坐标/故事/原图元数据
function keepsakePhotos(records) {
  return (records || []).filter(r => r.photoPath && r.family === true)
    .map(r => ({ id: r.id, photoPath: r.photoPath, day: dayStr(r.ts) }));
}
function ageMonths(birth, day) {
  if (!birth) return null;
  const b = new Date(birth + "T00:00:00"), t = new Date(day + "T00:00:00");
  let m = (t.getFullYear() - b.getFullYear()) * 12 + t.getMonth() - b.getMonth();
  if (t.getDate() < b.getDate()) m--;
  return Math.max(0, m);
}
// 第十轮7：身高/体重趋势曲线点（百分比坐标，空值跳过不作零，y 越小越高）
function growthChart(records) {
  const rows = growthSeries(records);
  const mk = key => {
    const pts = rows.filter(r => r[key] !== null);
    if (!pts.length) return [];
    const vals = pts.map(r => r[key]), min = Math.min(...vals), max = Math.max(...vals);
    const t0 = pts[0].ts, t1 = pts[pts.length - 1].ts;
    return pts.map(r => ({ id: r.id, day: r.day, value: r[key],
      x: t1 > t0 ? Math.round((r.ts - t0) / (t1 - t0) * 100) : 50,
      y: max > min ? Math.round((1 - (r[key] - min) / (max - min)) * 100) : 50 }));
  };
  return { height: mk("height"), weight: mk("weight") };
}
// 第十轮8：报告历史周期锚点平移（月末钳制，跨年准确）
function shiftAnchor(kind, anchor, dir) {
  if (kind === "week") return addDays(anchor, 7 * dir);
  if (kind === "month") {
    const [y, m, d] = anchor.split("-").map(Number);
    const t = new Date(y, m - 1 + dir, 1);
    const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    return t.getFullYear() + "-" + pad(t.getMonth() + 1) + "-" + pad(Math.min(d, last));
  }
  return addDays(anchor, dir);
}
// 第十轮3：纪念卡照片复验——必须仍存在且仍家人可见，否则失效
function validKeepsake(records, id) {
  const r = (records || []).find(x => x.id === id);
  return r && r.photoPath && r.family === true ? { id: r.id, photoPath: r.photoPath, day: dayStr(r.ts) } : null;
}
// 第十轮9：成长足迹（出生+里程碑，按日期倒序，标月龄）
// 第十一轮1：家人可见模式同步过滤，family 不为 true（含无标记）默认私密，不进足迹。
function footprints(records, birth, opts) {
  const sharedOnly = !!(opts && opts.sharedOnly);
  return (records || []).filter(r => (r.type === "note" || r.type === "birth")
    && (!sharedOnly || r.family === true))
    .slice().sort((a, b) => b.ts - a.ts)
    .map(r => ({ id: r.id, day: dayStr(r.ts), title: r.text || (r.type === "birth" ? "宝宝出生了" : "里程碑"),
      monthAge: birth ? ageMonths(birth, dayStr(r.ts)) : null }));
}
module.exports = { commonAmounts, pad, dayStr, addDays, inDay, DEFAULT_FEED_PRESETS, feedPresets,
  sleepMinutes, sleepDayNight, sleepTrend, daySummary, growthSeries, growthChart, monthGroups,
  handover, reminderBuckets, report, reportRange, shiftAnchor, keepsakePhotos, validKeepsake,
  footprints, ageMonths };
