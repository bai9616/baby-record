// 数据层：与网页版相同的数据结构，全部存本机
const KEY = "baby-record-v1";

function load() {
  let d = wx.getStorageSync(KEY) || {};
  d.baby = d.baby || { name: "", birth: "" };
  d.records = d.records || [];
  d.stage = d.stage || (d.baby.birth ? "born" : "prep");
  d.due = d.due || "";
  d.lmp = d.lmp || "";
  d.cycle = d.cycle || 28;
  d.folic = d.folic || {};
  d.checklist = d.checklist || {};
  return d;
}
function save(db) { wx.setStorageSync(KEY, db); }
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
  feed: { ico: "🍼", label: "喂奶", color: "#e8836b" },
  sleep: { ico: "😴", label: "睡眠", color: "#7b8cde" },
  diaper: { ico: "🧷", label: "尿布", color: "#e0a83c" },
  growth: { ico: "📏", label: "身高体重", color: "#4caf7d" },
  note: { ico: "⭐", label: "里程碑", color: "#b07cc6" },
  period: { ico: "🌸", label: "经期", color: "#e56b9a" },
  checkup: { ico: "🏥", label: "产检", color: "#e56b9a" },
  kick: { ico: "👣", label: "胎动", color: "#e56b9a" },
  birth: { ico: "🎉", label: "分娩", color: "#e8836b" }
};
function recordTitle(r) {
  if (r.type === "feed") return r.kind === "母乳" ? "母乳 " + (r.minutes || 0) + " 分钟"
    : r.kind === "奶粉" ? "奶粉 " + (r.ml || 0) + " ml" : "辅食 " + (r.food || "");
  if (r.type === "sleep") return "睡了 " + Math.floor((r.minutes || 0) / 60) + " 小时 " + ((r.minutes || 0) % 60) + " 分钟";
  if (r.type === "diaper") return "换尿布 · " + (r.kind || "");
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

module.exports = { load, save, uid, pad, fmtTime, fmtDate, fmtDay, todayStr, pregWeek, cycleInfo, TYPES, recordTitle, decorate, BAG_ITEMS, MONTH_TIPS };
