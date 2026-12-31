const localScope=require('./localScope')
// 数据层：与网页版相同的数据结构，全部存本机
const KEY = "baby-record-v1";
const VERSION = "1.0.9"; // 体验版版本号，反馈复制时自动带上，升版时同步改这里

// P0 无损升级：未知/损坏格式停写，绝不当空库覆盖。空值才视为首次使用；
// 已有对象保留全部未知字段，只补缺省字段，新增字段一律可选兼容缺省。
function isPlainObject(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
function assertDbShape(d) {
  const stop = m => { throw new Error(m + "，已停止写入以保护原数据"); };
  if (!isPlainObject(d)) stop("本机数据格式异常");
  if (d.schemaVersion !== undefined && (!Number.isInteger(d.schemaVersion) || d.schemaVersion < 0 || d.schemaVersion > 1))
    stop("本机数据版本过新，请升级小程序");
  if (d.records !== undefined) {
    if (!Array.isArray(d.records)) stop("本机记录格式异常");
    const ids = new Set();
    for (const r of d.records) {
      if (!isPlainObject(r) || !Number.isFinite(r.ts) ||
          (r.id !== undefined && typeof r.id !== "string") ||
          (r.type !== undefined && typeof r.type !== "string") ||
          (r.id && ids.has(r.id))) stop("本机记录格式异常");
      if (r.id) ids.add(r.id);
    }
  }
  if (d.baby !== undefined && !isPlainObject(d.baby)) stop("本机档案格式异常");
  for (const k of ["vaccines","checkupsDone","reminderDone","suggestionOff","folic","checklist","vaccinePlan"])
    if (d[k] !== undefined && !isPlainObject(d[k])) stop("本机数据格式异常");
  for (const k of ["reminders","customVaccines","feedPresets"])
    if (d[k] !== undefined && !Array.isArray(d[k])) stop("本机数据格式异常");
  if (d.sleepingStart !== undefined && d.sleepingStart !== null &&
      !(typeof d.sleepingStart === "number" && isFinite(d.sleepingStart)))
    stop("本机睡眠状态异常");
  require('./feeding').validate(d);
  require('./stageTools').validate(d);
  return d;
}
// 部分运行环境返回共享引用，修改前隔离，避免写失败时污染原库。
function copyValue(v) {
  if (Array.isArray(v)) return v.map(copyValue);
  if (isPlainObject(v)) return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copyValue(x)]));
  return v;
}
const snapshots = new WeakMap(), origins = new WeakMap();
function load() {
  const KEY=localScope.key("baby-record-v1");
  const raw = wx.getStorageSync(KEY);
  if (raw === undefined || raw === null || raw === "") {
    if (wx.getStorageInfoSync && wx.getStorageInfoSync().keys.includes(KEY))
      throw new Error("本机数据意外为空，已停止写入以保护原数据");
    const queue = wx.getStorageSync(localScope.key("baby-record-pending-cleanup-v1"));
    if (queue && ((Array.isArray(queue) && queue.length) ||
        (typeof queue === "object" && Object.keys(queue).length)))
      throw new Error("主数据为空但仍有待清理照片，已停止写入以保护原数据，请先恢复备份");
  }
  if (isPlainObject(raw) && !("records" in raw || "baby" in raw))
    throw new Error("本机数据结构未知，已停止写入以保护原数据");
  const original = stableStringify(raw);
  let d = raw === undefined || raw === null || raw === "" ? {} : copyValue(assertDbShape(raw));
  d.baby = d.baby || { name: "", birth: "" };
  d.records = d.records || [];
  d.stage = d.stage || (d.baby.birth ? "born" : "prep");
  d.due = d.due || "";
  d.lmp = d.lmp || "";
  d.cycle = d.cycle || 28;
  d.folic = d.folic || {};
  d.checklist = d.checklist || {};
  d.vaccines = d.vaccines || {};
  d.customVaccines = d.customVaccines || [];
  d.checkupsDone = d.checkupsDone || {};
  d.reminders = d.reminders || [];       // 自定义提醒 [{id,title,time}]
  d.reminderDone = d.reminderDone || {}; // {"2026-12-19|key": true}
  d.suggestionOff = d.suggestionOff || {}; // 关掉的月龄建议 {key:true}
  if (d.sleepingStart === undefined) d.sleepingStart = null; // 正在睡的起点 ts
  origins.set(d,KEY); snapshots.set(d, original);
  return d;
}
function save(db,privateOnly=false) {
  const KEY=localScope.key("baby-record-v1");
  if(origins.has(db)&&origins.get(db)!==KEY) throw Error("Local profile changed");
  assertDbShape(db);
  if (!Array.isArray(db.records)) throw new Error("记录列表缺失，已停止写入以保护原数据");
  if (snapshots.has(db) && snapshots.get(db) !== stableStringify(wx.getStorageSync(KEY)))
    throw new Error("数据已变化，请刷新后重试，已停止写入以保护原数据");
  wx.setStorageSync(KEY, copyValue(db));
  origins.set(db,KEY); snapshots.set(db, stableStringify(db));
  if(!privateOnly)require('./familySync').notify();
}
// 完整业务状态指纹（R-020-D）：稳定序列化全部字段——记录内容、睡眠起点、
// 宝宝资料、疫苗计划、设置等任何变化都改变指纹，不能只比数量和 ID。
function stableStringify(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
  return "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + stableStringify(v[k])).join(",") + "}";
}
function stateFingerprint(db) { return stableStringify(db || {}); }
// 统一最新库增量提交（第四轮设计落地的小步）：重读最新库后由 mutator 做
// 增量变更并同步保存；mutator 返回 false 表示中止不写。异步等待（await/modal）
// 必须在调用前完成，绝不持有旧库跨异步整表保存。详见 docs/第四轮整改交接.md。
function commitLatest(mutator) {
  const db = load();
  if (mutator(db) === false) return null;
  save(db);
  return db;
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function pad(n) { return String(n).padStart(2, "0"); }
function fmtTime(ts) { const d = new Date(ts); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
function fmtDate(d) { return d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日"; }
function todayStr() { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function fmtDay(ts) {
  const d = new Date(ts), today = new Date(), yest = new Date(Date.now() - 864e5);
  const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, today)) return "今天";
  if (same(d, yest)) return "昨天";
  return fmtDate(d);
}
function pregWeek(db) {
  const due = new Date(db.due + "T00:00:00"); const now = new Date(); now.setHours(0, 0, 0, 0);
  const left = Math.round((due - now) / 864e5);
  const gest = 280 - left;
  return { w: Math.floor(gest / 7), d: gest % 7, left };
}
function cycleInfo(db) {
  const periods = db.records.filter(r => r.type === "period").sort((a, b) => b.ts - a.ts);
  let last = null;
  if (periods.length) last = new Date(periods[0].ts);
  else if (db.lmp) last = new Date(db.lmp + "T00:00:00");
  if (!last) return null;
  last.setHours(0, 0, 0, 0);
  const next = new Date(last.getTime() + db.cycle * 864e5);
  const ovu = new Date(next.getTime() - 14 * 864e5);
  const fertileStart = new Date(ovu.getTime() - 5 * 864e5);
  return { last, next, ovu, fertileStart };
}
const TYPES = {
  photo:{ico:"📷",label:"照片",color:"#A44230"},
  feed: { ico: "🍼", label: "喂奶", color: "#e8836b" },
  sleep: { ico: "😴", label: "睡眠", color: "#7b8cde" },
  diaper: { ico: "🧷", label: "尿布", color: "#e0a83c" },
  growth: { ico: "📏", label: "身高体重", color: "#4caf7d" },
  note: { ico: "⭐", label: "里程碑", color: "#b07cc6" },
  exam: { ico: "🩺", label: "体检", color: "#146750" },
  period: { ico: "🌸", label: "经期", color: "#e56b9a" },
  checkup: { ico: "🏥", label: "产检", color: "#e56b9a" },
  kick: { ico: "👣", label: "胎动", color: "#e56b9a" },
  birth: { ico: "🎉", label: "分娩", color: "#e8836b" }
};
function recordTitle(r) {
  if (r.type==='feed' && r.items) return r.items.map(i=>i.method==='direct'
    ? '亲喂 '+Math.round((i.leftMs+i.rightMs)/60000)+' 分钟'
    : (i.method==='bottle'?'母乳瓶喂 ':'奶粉 ')+i.ml+' ml').join(' + ');
  if (r.type==='feed' && !r.kind) r={...r,kind:'奶粉'};
  if(r.type==="photo")return r.story||"成长照片";
  if (r.type === "feed") return r.kind === "母乳" ? "母乳 " + (r.minutes || 0) + " 分钟"
    : require("./drinks").typeOf(r.kind) ? r.kind+" "+r.ml+" ml" : r.kind === "奶粉" ? (r.mlMissing || !(+r.ml > 0) ? "奶粉 · 奶量未记录" : "奶粉 " + r.ml + " ml") : "辅食 " + (r.food || "");
  if (r.type === "sleep") {
    const dur = fmtDuration(r.minutes || 0);
    if (r.startTs && r.endTs) return fmtTime(r.startTs) + "–" + fmtTime(r.endTs) + " · 睡了 " + dur;
    return "睡了 " + dur; // 旧记录只有分钟数
  }
  if (r.type === "diaper") return "换尿布 · " + (r.kind === "尿+便" ? "混合" : (r.kind || ""));
  if (r.type === "exam") return "体检" + (r.text ? " · " + r.text : "");
  if (r.type === "growth") return [r.height ? r.height + " cm" : "", r.weight ? r.weight + " kg" : ""].filter(Boolean).join(" · ");
  if (r.type === "period") return "经期开始";
  if (r.type === "checkup") return "产检" + (r.item ? " · " + r.item : "");
  if (r.type === "kick") return "胎动 " + (r.count || 0) + " 次";
  if (r.type === "birth") return (r.method || "分娩") + (r.hospital ? " · " + r.hospital : "");
  return r.text || "里程碑";
}
function decorate(r) {
  const t = TYPES[r.type] || TYPES.note;
  return Object.assign({}, r, { ico: t.ico, color: t.color, title: recordTitle(r), time: fmtTime(r.ts), day: fmtDay(r.ts) });
}
function fmtDuration(min) {
  min = Math.max(0, Math.round(min || 0));
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return m + " 分钟";
  return h + " 小时" + (m ? " " + m + " 分钟" : "");
}
// 某天实际睡了多少分钟：新记录按起止与当天的重叠拆（跨夜拆到两天），
// 旧记录（只有分钟数）计入它记录那天。
function sleepMinutesOnDay(records, dayStr) {
  const dayStart = new Date(dayStr + "T00:00:00").getTime();
  const dayEnd = dayStart + 864e5;
  let total = 0;
  for (const r of records || []) {
    if (r.type !== "sleep") continue;
    if (r.startTs && r.endTs) {
      const overlap = Math.min(r.endTs, dayEnd) - Math.max(r.startTs, dayStart);
      if (overlap > 0) total += overlap / 6e4;
    } else if (r.ts >= dayStart && r.ts < dayEnd) total += r.minutes || 0;
  }
  return Math.round(total);
}
const BAG_ITEMS = ["身份证、医保卡、产检资料", "手机充电器、充电宝", "产褥垫、计量卫生巾",
  "一次性内裤、哺乳内衣", "洗漱用品、拖鞋", "宝宝衣服、包被、帽子", "NB 纸尿裤一包",
  "奶瓶、奶粉小罐（备用）", "吸管杯、巧克力/功能饮料", "出院衣服（妈妈+宝宝）"];
const MONTH_TIPS = [
  "追视、听声转头，趴着能短暂抬头", "会微笑回应，抬头更稳，发出咕咕声",
  "大笑出声，抓握玩具，尝试翻身", "翻身熟练，伸手抓东西，认人",
  "靠坐、吃手探索，可能出牙流口水", "独坐，添加辅食，咿呀学语",
  "爬行准备，换手拿玩具，认生", "会爬，扶站，拇指食指捏小物",
  "扶走，挥手拜拜，叫爸爸妈妈（无意识）", "独站片刻，听懂简单指令",
  "扶走熟练，模仿动作，玩躲猫猫", "尝试独走，说一两个词，叠积木"
];

const VACCINES = [
  ["hepb1",0,"乙肝①","出生 24 小时内"],["bcg",0,"卡介苗",""],
  ["hepb2",1,"乙肝②",""],
  ["ipv1",2,"脊灰 IPV①",""],["dtap1",2,"百白破①","2025 新程序"],
  ["ipv2",3,"脊灰 IPV②",""],
  ["bopv3",4,"脊灰 bOPV③",""],["dtap2",4,"百白破②",""],
  ["hepb3",6,"乙肝③",""],["dtap3",6,"百白破③",""],["mena1",6,"A 群流脑①",""],
  ["mmr1",8,"麻腮风①",""],["je1",8,"乙脑①","减毒 1 剂 / 灭活 2 剂，二选一"],
  ["mena2",9,"A 群流脑②",""],
  ["mmr2",18,"麻腮风②",""],["dtap4",18,"百白破④",""],["hepa1",18,"甲肝①","减毒 1 剂 / 灭活 2 剂"],
  ["je2",24,"乙脑②","减毒路线；甲肝灭活路线此时打②"],
  ["menac1",36,"A+C 群流脑①",""],
  ["bopv4",48,"脊灰 bOPV④","含 IPV 接种史请交门诊核对"],
  ["dtap5",72,"百白破⑤",""],["menac2",72,"A+C 群流脑②",""]
];
const CHECKUP_NODES = [
  ["c1",1,"满月体检"],["c3",3,"3 月龄体检"],["c6",6,"6 月龄体检"],
  ["c8",8,"8 月龄体检"],["c12",12,"12 月龄体检"],["c18",18,"18 月龄体检"],
  ["c24",24,"24 月龄体检"],["c36",36,"3 岁体检"],["c48",48,"4 岁体检"],
  ["c60",60,"5 岁体检"],["c72",72,"6 岁体检"]
];
function addMonths(d, m) {
  // 月末钳制：1月31日+1月=2月28/29日，不溢到3月（满月/周岁边界 R-028）
  const x = new Date(typeof d === "string" ? d + "T00:00:00" : d);
  const day = x.getDate();
  x.setDate(1); x.setMonth(x.getMonth() + m);
  const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
  x.setDate(Math.min(day, last));
  return x;
}

const FSM = wx.getFileSystemManager();
function photoDir() {
  const dir = wx.env.USER_DATA_PATH + "/photos";
  try { FSM.mkdirSync(dir, true); } catch (e) {}
  return dir;
}
function savePhotoFile(tempPath) {
  return new Promise((resolve, reject) => {
    const id = uid();
    const dest = photoDir() + "/" + id + ".jpg";
    FSM.copyFile({ srcPath: tempPath, destPath: dest,
      success: () => resolve({ photoId: id, photoPath: dest }), fail: reject });
  });
}
function deletePhotoFile(path) {
  return new Promise(resolve => {
    if (!path) return resolve(false);
    FSM.unlink({ filePath: path, success: () => resolve(true),
      // 文件已不存在视为已清理（上次删成功但队列移除未落盘、重启复现时不无限重试）
      fail: e => resolve(/no such file|not exist/i.test((e && e.errMsg) || "")) });
  });
}
function photoFileExists(path) {
  // true=文件仍在，false=明确已不存在，null=无法确认（清理队列据此决定去留，R-021-01）
  return new Promise(resolve => {
    if (!path || !FSM.access) return resolve(null);
    try {
      FSM.access({ path,
        success: () => resolve(true),
        fail: e => resolve(/no such file|not exist/i.test((e && e.errMsg) || "") ? false : null) });
    } catch (e) { resolve(null); }
  });
}
function readPhotoBase64(path) {
  return new Promise(resolve => {
    FSM.readFile({ filePath: path, encoding: "base64",
      success: r => resolve("data:image/jpeg;base64," + r.data), fail: () => resolve(null) });
  });
}
function writePhotoBase64(id, dataUrl) {
  // 失败必须 reject，恢复流程靠它判断是否中止（R-020）
  return new Promise((resolve, reject) => {
    const dest = photoDir() + "/" + id + ".jpg";
    FSM.writeFile({ filePath: dest, data: dataUrl.replace(/^data:image\/\w+;base64,/, ""),
      encoding: "base64", success: () => resolve(dest), fail: reject });
  });
}

module.exports = { VERSION, KEY, load, save, assertDbShape, isPlainObject, stableStringify, stateFingerprint, commitLatest, uid, fmtDuration, sleepMinutesOnDay, savePhotoFile, deletePhotoFile, photoFileExists, readPhotoBase64, writePhotoBase64, pad, fmtTime, fmtDate, fmtDay, todayStr, pregWeek, cycleInfo, TYPES, recordTitle, decorate, BAG_ITEMS, MONTH_TIPS, VACCINES, CHECKUP_NODES, addMonths };
