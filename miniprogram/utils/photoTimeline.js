// R-045-T01 纯逻辑：拍摄日期龄/阶段、生成里程碑、同日去重组装、导入统计。
// 不依赖 wx、不写存储、不迁移数据；页面负责接线与最新库增量提交。
// 里程碑只从已有明确字段生成展示（不重复写库）：出生/满月/周岁按生日算，
// 体检/接种只取实际记录，旧里程碑保留，未记录事件（翻身等）不得猜测。
// 家人预览严格 family===true：生成里程碑（体检/接种/生日推导）不进家人面，
// 仅旧里程碑中明确 family===true 的展示；私密照片/定位/统计一律不带出。
const STAGE_LABELS = ["备孕", "孕期", "出生", "婴儿期", "幼儿期", "学龄前"];
const pad = n => String(n).padStart(2, "0");
function isDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return false;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
function dayOfTs(ts) {
  const t = new Date(ts);
  return t.getFullYear() + "-" + pad(t.getMonth() + 1) + "-" + pad(t.getDate());
}
function addDays(date, n) {
  const t = new Date(date + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
// 月末钳制：1月31日+1月=2月28/29日；2月29日+12月=次年2月28日（与 store.addMonths 同口径）。
function addMonths(date, m) {
  const [y, mo, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, mo - 1 + m, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(Math.min(d, last));
}
function diffDays(a, b) { // b - a（天）
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}
// 已满月龄：addMonths(birth,m) <= date 的最大 m。月底/闰日按钳制口径。
function fullMonths(birth, date) {
  if (!isDate(birth) || !isDate(date) || date < birth) return null;
  const [by, bm] = birth.split("-").map(Number);
  const [y, m] = date.split("-").map(Number);
  let n = (y - by) * 12 + (m - bm);
  if (addMonths(birth, n) > date) n--;
  return Math.max(0, n);
}
// 生日当天进入新阶段，出生当天也在婴儿期视图内。
function stageOf(date, birth, due) {
  if (!isDate(date)) return null;
  if (isDate(birth)) {
    if (date === birth) return 2;
    if (date > birth) {
      if (date < addMonths(birth, 12)) return 3;
      if (date < addMonths(birth, 36)) return 4;
      return date < addMonths(birth,72) ? 5 : null;
    }
    return date >= addDays(birth, -280) ? 1 : 0;
  }
  if (isDate(due)) return date >= addDays(due, -280) ? 1 : 0;
  return null;
}
// 某拍摄日的年龄信息。无生日不编造月龄/天数（days/fullMonths 为 null，label 空）。
// 出生当日为第 1 天。
function ageInfo(date, birth, due) {
  if (!isDate(date)) return null;
  const stageIndex = stageOf(date, birth, due);
  const base = { date, stageIndex, stageLabel: stageIndex == null ? "" : STAGE_LABELS[stageIndex],
    days: null, fullMonths: null, label: "" };
  if (!isDate(birth) || date < birth) return base;
  base.days = diffDays(birth, date) + 1;
  base.fullMonths = fullMonths(birth, date);
  base.label = "出生第 " + base.days + " 天 · 已满 " + base.fullMonths + " 个月";
  return base;
}
function draftLabel(date, birth, due) {
  const info = ageInfo(date, birth, due);
  if (!info) return "";
  return [info.stageLabel, info.label].filter(Boolean).join(" · ");
}
// 生成里程碑（展示用，不写库）。opts: {family, today, vaccineNames, checkupNames}
// vaccineNames/checkupNames 为 id->名称映射（页面从 store 常量传入，保持本模块纯净）。
function milestones(db, opts) {
  const o = opts || {}, family = !!o.family, today = o.today || "9999-12-31";
  const records = (db && db.records) || [];
  const birth = db && db.baby && db.baby.birth;
  const out = [];
  // 旧里程碑保留；家人面仅明确授权（严格 true，字符串/缺失都不算）。
  for (const r of records) {
    if (r.type === "note" && r.milestone) {
      if (family && r.family !== true) continue;
      out.push({ key: "old-" + r.id, date: dayOfTs(r.ts), kind: "old",
        title: "⭐ " + (r.text || "里程碑"), recordId: r.id, generated: false });
    }
  }
  if (family) return sortMilestones(out); // 生成项含体检/接种/生日推导，不进家人面
  if (isDate(birth)) {
    const hasBirthRecord = records.some(r => r.type === "birth" && dayOfTs(r.ts) === birth);
    if (birth <= today && !hasBirthRecord)
      out.push({ key: "birth", date: birth, kind: "birth", title: "🎂 出生", generated: true });
    const full = addMonths(birth, 1), year = addMonths(birth, 12);
    if (full <= today) out.push({ key: "full-month", date: full, kind: "fullMonth", title: "🌕 满月", generated: true });
    if (year <= today) out.push({ key: "first-year", date: year, kind: "firstYear", title: "🎉 周岁", generated: true });
  }
  // 体检只取实际记录；同日已有独立体检记录时，儿保节点完成标记不重复生成。
  const examDates = new Set();
  for (const r of records) {
    if (r.type !== "exam") continue;
    const date = dayOfTs(r.ts); examDates.add(date);
    out.push({ key: "exam-" + r.id, date, kind: "exam",
      title: "🩺 体检" + (r.text ? " · " + r.text : ""), recordId: r.id, generated: true });
  }
  const checkupNames = o.checkupNames || {};
  for (const [id, rec] of Object.entries((db && db.checkupsDone) || {})) {
    if (!rec || !isDate(rec.date) || examDates.has(rec.date)) continue;
    out.push({ key: "checkup-" + id, date: rec.date, kind: "exam",
      title: "🩺 体检 · " + (checkupNames[id] || "儿保体检"), generated: true });
  }
  // 接种只取实际记录（计划日期不算里程碑）。
  const vaccineNames = o.vaccineNames || {};
  for (const [id, rec] of Object.entries((db && db.vaccines) || {})) {
    if (!rec || !isDate(rec.date)) continue;
    out.push({ key: "vaccine-" + id, date: rec.date, kind: "vaccine",
      title: "💉 已接种 · " + (vaccineNames[id] || id), generated: true });
  }
  for (const c of (db && db.customVaccines) || []) {
    if (!c || !isDate(c.date)) continue;
    out.push({ key: "vaccine-custom-" + c.id, date: c.date, kind: "vaccine",
      title: "💉 已接种 · " + (c.name || "自选疫苗"), generated: true });
  }
  return sortMilestones(out);
}
function sortMilestones(list) {
  const rank = { birth: 0, fullMonth: 1, firstYear: 2, old: 3, exam: 4, vaccine: 5 };
  return list.slice().sort((a, b) => b.date.localeCompare(a.date) ||
    (rank[a.kind] - rank[b.kind]) || String(a.key).localeCompare(String(b.key)));
}
// 同日统一组装（去重）：
// - 照片按拍摄时间升序，始终按照片拍摄日归档展示。仅当子照片拍摄日与父记录
//   同日、且该父记录已在成长列表实际展示时，才不在照片墙重复（只在父项缩略图
//   出现一次）；跨日子照片永不被父记录抑制、也不挂父项缩略图，归属不随翻页
//   改变（二次复审 P1）。去重按实际展示集合判断（opts.shownParentIds 为页面
//   当前成长列表页的父记录 ID 集）：父记录在分页外/跨阶段/选日外未展示时，
//   同日子照片进照片墙保证可达；未传该参数时按父类型及权限判断（兼容旧调用）。
//   家人面父记录未授权时，明确授权的照片仍展示，私密照片永不误放。
// - logs 只放照护记录；日记/测量/体检/里程碑/已接种各有唯一展示位，不进 logs。
// - 仅日记/测量日期也成组（本人），保证选日与卡片可达；家人面仅授权日记日期
//   成组，私密日记日期不泄漏存在。家人组不带年龄/阶段推导（可反推生日）。
// opts: {family, today, events(疫苗事件含 done/plan), vaccineNames, checkupNames,
//        shownParentIds, title(record)->string, fmtTime(ts)->string}
const CARE_LOG_TYPES = ["feed", "diaper", "sleep", "period", "checkup", "kick", "birth"];
function dayGroups(db, opts) {
  const o = opts || {}, family = !!o.family;
  const records = (db && db.records) || [];
  const birth = db && db.baby && db.baby.birth, due = db && db.due;
  const title = o.title || (r => r.text || r.type || "");
  const fmtTime = o.fmtTime || (ts => { const t = new Date(ts); return pad(t.getHours()) + ":" + pad(t.getMinutes()); });
  const byId = new Map(records.map(r => [r.id, r]));
  const shownIds = o.shownParentIds == null ? null : new Set(o.shownParentIds);
  const photoDay = r => isDate(r.photoDate) ? r.photoDate : dayOfTs(r.ts);
  // 父记录与子照片同日、且父记录在成长列表实际展示（日记非里程碑/测量；
  // 家人面须父记录明确授权；传了 shownParentIds 时须在当前展示页内）时，
  // 其子照片只在缩略图出现一次。跨日照片不抑制，始终在拍摄日照片墙。
  const parentShown = r => {
    const p = r.parentId && byId.get(r.parentId);
    if (!p) return false;
    if (photoDay(r) !== dayOfTs(p.ts)) return false;
    const shownKind = p.type === "growth" || (p.type === "note" && !p.milestone);
    if (!shownKind) return false;
    if (family && (p.type !== "note" || p.family !== true)) return false;
    return shownIds ? shownIds.has(p.id) : true;
  };
  const groups = {};
  // 家人组不带年龄/阶段推导字段（结合日期可反推未授权生日）。
  const get = d => groups[d] || (groups[d] = { date: d, age: "",
    ageInfo: family ? null : ageInfo(d, birth, due),
    pics: [], logs: [], plans: [], milestones: [] });
  // 仅日记/测量日期成组可达；家人面仅授权日记，私密日期不泄漏。
  for (const r of records) {
    if (r.type === "growth" || (r.type === "note" && !r.milestone)) {
      if (family && !(r.type === "note" && r.family === true)) continue;
      get(dayOfTs(r.ts));
    }
  }
  for (const r of records) {
    if (r.photoPath) {
      if (family && r.family !== true) continue; // 严格授权，缺失/字符串不算
      if (parentShown(r)) continue;
      const day = get(photoDay(r));
      const pic = { id: r.id, path: r.photoPath, story: r.story || "",
        sortTime: r.photoTime == null ? fmtTime(r.ts) : r.photoTime, ts: r.ts };
      if (!family) Object.assign(pic, { time: pic.sortTime, place: r.place || "", shared: r.family === true });
      day.pics.push(pic);
    }
    if (!family && CARE_LOG_TYPES.includes(r.type)) {
      get(dayOfTs(r.ts)).logs.push({ id:r.id,type:r.type,water:r.kind==='喝水',ts: r.ts, text: o.linkLogs&&r.type==='sleep'&&title(r).startsWith(fmtTime(r.ts))?title(r):fmtTime(r.ts) + '  ' + title(r) });
    }
  }
  if (!family) {
    for(const r of o.supplements||[]){
      get(dayOfTs(r.ts)).logs.push({ts:r.ts,type:'supp',text:fmtTime(r.ts)+'  🍋 '+r.name+' '+r.qty+r.unit})
    }
    for (const e of o.events || []) {
      if (!e || !isDate(e.date) || e.done) continue; // 已接种走里程碑，计划才进 plans
      if ((db && db.vaccinePlan) || e.kind === "custom") get(e.date).plans.push(e.name);
    }
  }
  for (const m of milestones(db, o)) get(m.date).milestones.push(m);
  for (const day of Object.values(groups)) {
    day.pics.sort((a, b) => String(a.sortTime).localeCompare(String(b.sortTime)) ||
      a.ts - b.ts || String(a.id).localeCompare(String(b.id)));
    // 排序内部字段不进展示对象（家人面不得带出拍摄时刻等元数据）
    day.pics.forEach(p => { delete p.sortTime; delete p.ts; });
    day.logs.sort((a, b) => a.ts - b.ts);
    if(o.linkLogs){
      day.logs.reverse()
      day.logLinks=day.logs.map(l=>['feed','sleep','diaper'].includes(l.type)&&l.id?{id:l.id,type:l.type,water:l.water}:null)
    }
    day.logs = day.logs.map(l => l.text);
    day.age = day.ageInfo ? day.ageInfo.label : "";
  }
  return groups;
}
// 日期倒序（今天在前、未来计划倒序紧随、过去倒序），与时光页原口径一致。
function orderDates(dates, today) {
  const list = [...new Set(dates || [])];
  return list.filter(d => d === today)
    .concat(list.filter(d => d > today).sort().reverse(), list.filter(d => d < today).sort().reverse());
}
// 分页窗口：超过 limit 天只取前 limit，more 表示还有更早（翻页/重启重算一致）。
function pageWindow(dates, limit) {
  const n = Math.max(0, limit || 30);
  return { dates: (dates || []).slice(0, n), more: (dates || []).length > n };
}
// 导入成功统计：只数真正提交成功的草稿（applied），失败/待核对不计入天数。
function importSummary(appliedDrafts) {
  const list = appliedDrafts || [];
  const dates = [...new Set(list.map(d => d && d.date).filter(isDate))].sort();
  return { count: list.length, dates, days: dates.length,
    latestDate: dates.length ? dates[dates.length - 1] : "" };
}
// Count visible records and photos only. Linked photos are omitted from pics by dayGroups.
function visibleCount(day,filter){
  const entries=day.entries||[]
  const records=filter==='photo'?0:entries.length+day.logs.length
  const attached=filter==='record'?0:entries.reduce((n,r)=>n+(r.photos?.length||0),0)
  return records+day.pics.length+attached
}
module.exports = { visibleCount, STAGE_LABELS, isDate, addDays, addMonths, fullMonths, stageOf,
  ageInfo, draftLabel, milestones, dayGroups, orderDates, pageWindow, importSummary };
