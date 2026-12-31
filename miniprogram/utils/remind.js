// 提醒（R-013）与反馈（R-011）的纯逻辑，页面只负责渲染和点击。
// 微信订阅消息要小程序正式发布后才能弹通知：requestSubscribe 预留接口，
// 发布后填模板 ID 并在用户点击「开启微信提醒」时调用即可，今日待办逻辑不用改。
const S = require("./store.js");

const SUBSCRIBE_TEMPLATE_ID = ""; // TODO 正式发布后在小程序后台申请订阅消息模板，填到这里
function requestSubscribe() {
if (!SUBSCRIBE_TEMPLATE_ID || typeof wx.requestSubscribeMessage!== "function") {
return Promise.resolve(false); // 体验版/未发布：先用页面内今日待办
}
return new Promise(resolve => {
wx.requestSubscribeMessage({
tmplIds: [SUBSCRIBE_TEMPLATE_ID],
success: res => resolve(res[SUBSCRIBE_TEMPLATE_ID] === "accept"),
fail: () => resolve(false)
});
});
}

function ageDays(birth, dayStr) {
if (!birth) return -1;
return Math.round((Date.parse(dayStr + "T00:00:00Z") - Date.parse(birth + "T00:00:00Z")) / 864e5);
}
function addDays(dayStr, n) {
const t = new Date(dayStr + "T00:00:00"); t.setDate(t.getDate() + n);
return t.getFullYear() + "-" + S.pad(t.getMonth() + 1) + "-" + S.pad(t.getDate());
}
function dayOfDate(d) {
return d.getFullYear() + "-" + S.pad(d.getMonth() + 1) + "-" + S.pad(d.getDate());
}

// 每月锚点：按出生日原始锚点逐月算，目标月无该日取月末，下月恢复锚点日
// （1/31 出生：2/28 或 2/29、3/31；跨年同理）。addMonths 本身即月末钳制。
function monthlyDue(birth, today) {
if (!birth || !today || today <= birth) return false;
const b = new Date(birth + "T00:00:00"), t = new Date(today + "T00:00:00");
const months = (t.getFullYear() - b.getFullYear()) * 12 + (t.getMonth() - b.getMonth());
if (months < 1) return false;
return dayOfDate(S.addMonths(birth, months)) === today;
}
// 婴儿期月龄建议模板（需求记录附录）：建议不是医嘱，每条可关（db.suggestionOff）。
// 只在婴儿期（出生后 12 个月内）出现；其他阶段建议后续收集再加。
function suggestions(db, today) {
const birth = db.baby && db.baby.birth;
const days = ageDays(birth, today);
if (days < 0 || days >= 366) return [];
const out = [];
const add = (key, title, time) => { if (!db.suggestionOff[key]) out.push({ key, title, time: time || "", sug: true});};
add("vitd", "维生素 D / AD（按医生交代的种类）", "09:00");
if (days < 183) add("tummy", "俯卧抬头练习（清醒有人看护时）", "");
if (days >= 165 && days < 200) add("food-prep", "辅食添加准备：约 6 月龄开始，从一种富铁泥糊试起", "");
if (days >= 183 && days < 274) add("food", "辅食 1–2 次/天", "");
if (days >= 274) add("food", "辅食 2–3 次/天", "");
if (days >= 183) add("teeth", "清洁牙齿（纱布/指套牙刷，早晚）", "");
add("safe-sleep", "安全睡眠：仰睡、床面无松软物品", "21:00");
if (monthlyDue(birth, today)) add("monthly", "每月成长照 + 记身高体重", "");
// 儿保：节点在 3 天内（含已到日子未记）
for (const [id, months, name] of S.CHECKUP_NODES) {
if (db.checkupsDone[id] && db.checkupsDone[id].date) continue;
const due = dayOfDate(S.addMonths(birth, months));
if (due <= addDays(today, 3)) { add("checkup-" + id, "儿保：" + name + "（预计 " + due + "）", ""); break;}
}
return out;
}

// 第十轮5：统一待办来源——记录首页/家庭交接/提醒中心共用 reminderItems，
// 改期(snoozeUntil)后的自定义提醒日期为改期日，今天不再出现。
function reminderItems(db, today) {
const done = db.reminderDone || {};
const completed=new Map()
for(const key of Object.keys(done)){
  if(!done[key]||key.slice(0,10)>=today)continue
  const id=key.slice(11),day=key.slice(0,10)
  if(day>(completed.get(id)||''))completed.set(id,day)
}
const custom=(db.reminders||[]).map(r=>({
  key:'custom-'+r.id,id:r.id,title:r.title,time:r.time||'',custom:true,once:!!r.onceDate,
  date:r.snoozeUntil>(r.onceDate||today)?r.snoozeUntil:(r.onceDate||today)
})).filter(t=>!t.once||!completed.has(t.key)||completed.get(t.key)<t.date)
const V=require('./vaccinePlan')
const vaccines = (db.immunization?V.calendarEvents(db):V.events(db)).filter(e=>!e.done &&
  e.date && e.date<=addDays(today,7) &&
  (db.immunization || db.vaccinePlan || e.kind==='custom' || ageDays(db.baby.birth,today)<366))
  .map(e=>({key:'vaccine-'+e.id+'-'+e.date,vaccine:true,date:e.date,
    title:(e.date<today?'待核对':e.date===today?'今日计划':'临近')+' · '+e.name+' '+e.date}))
  .filter(e=>!db.suggestionOff[e.key] && !db.suggestionOff[e.key.slice(0,-11)])
return vaccines.concat(custom,suggestions(db, today).map(t => Object.assign({ date: today }, t)))
.map(t => {
  const checked=!!done[today+'|'+t.key]
  return {...t,done:checked,overdue:!!((t.custom||t.vaccine)&&!checked&&t.date<today)}
})
.sort((a, b) => Number(b.overdue)-Number(a.overdue) || (a.overdue?a.date.localeCompare(b.date):0) || (a.time || "99:99").localeCompare(b.time || "99:99"));
}
// 今日待办 = 统一来源中日期不晚于今天的（已延期自定义提醒不出现）
function todayTodos(db, today) {
return reminderItems(db, today).filter(t => !t.custom || t.date <= today);
}

function feedbackText(pageName, text, now) {
const d = now || new Date();
const stamp = d.getFullYear() + "-" + S.pad(d.getMonth() + 1) + "-" + S.pad(d.getDate())
+ " " + S.fmtTime(d.getTime());
return "" + (text || "").trim()
+ "\n页面：" + pageName + " · 版本 " + S.VERSION + " · " + stamp;
}

module.exports = { requestSubscribe, suggestions, todayTodos, reminderItems, feedbackText, ageDays, monthlyDue};
