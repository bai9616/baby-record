// 小陶罐 2026 UI 前端（Muse 交付，2026-12-31）
// 边界：本文件只含虚构数据与纯前端逻辑，零生产写入；不读写生产存储，
// 不调云函数。Codex 接入时按 .ai/handover/current.md 的接口契约替换数据来源，
// 不得改布局/文案/默认值（.ai/rules/ui.md 第3条）。
const STAGES = [
  { key: 'preparing', name: '备孕', icon: '🌱' },
  { key: 'pregnancy', name: '孕期', icon: '🤰' },
  { key: 'birth', name: '出生', icon: '🎂' },
  { key: 'infant', name: '婴儿期', icon: '🍼' },
  { key: 'toddler', name: '幼儿期', icon: '🧸' },
  { key: 'preschool', name: '学龄前', icon: '🎒' }
]
// 喂养方式大类只有三种（PF 2026-12-30 确认）
const FEEDING_MODES = ['奶粉', '混合喂养', '母乳']
// 单条记录类型按喂养方式过滤：选奶粉绝不出现亲喂/吸奶/母乳瓶喂
function feedTypes(mode) {
  if (mode === '奶粉') return ['奶粉', '水奶', '喝水']
  if (mode === '母乳') return ['亲喂', '母乳瓶喂', '水奶', '喝水']
  return ['奶粉', '母乳瓶喂', '亲喂', '水奶', '喝水'] // 混合喂养
}
function showPumping(mode) { return mode !== '奶粉' } // 吸奶入口
function showBreastTimer(mode) { return mode !== '奶粉' } // 亲喂计时

function pad(n) { return String(n).padStart(2, '0') }
function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return fmt(d) }
function diffDays(a, b) { return Math.round((parse(b) - parse(a)) / 86400000) }

// 阶段边界：出生=出生当天，婴儿期出生~1岁，幼儿期1~3岁，学龄前3~6岁
function stageOfDate(date, birth) {
  if (!birth) return 'preparing'
  const days = diffDays(birth, date)
  if (days < 0) return 'pregnancy'
  if (days === 0) return 'birth'
  if (days < 365) return 'infant'
  if (days < 365 * 3) return 'toddler'
  return 'preschool'
}
function ageText(date, birth) {
  if (!birth) return ''
  const days = diffDays(birth, date)
  if (days < 0) return '出生前 ' + (-days) + ' 天'
  const months = Math.floor(days / 30.44)
  return '出生第 ' + (days + 1) + ' 天 · 已满 ' + months + ' 个月'
}

// 疫苗打完观察：按疫苗方案每针常见反应预先标注给用户看，不让用户自己记。
// 内容源：仓库 docs/vaccine-v3 清单 5.8 节（版本待 Codex 核对，见交接待核项）。
const VAC_WATCH = {
  '乙肝': { win: '前1–2天', may: '针口疼痛，可能发热或疲倦', care: '多抱抱、正常喂奶，体温高了物理降温' },
  '脊灰': { win: '前1–2天', may: '可能发热、烦躁，口服后大便稍稀', care: '观察吃奶和精神，口服后半小时内别喂热水' },
  '百白破': { win: '前1–3天', may: '针口红肿硬结，可能发热', care: '红肿处冷敷，体温超过38.5℃按医嘱退热' },
  '五联': { win: '前1–3天', may: '针口红肿，可能发热、哭闹', care: '同百白破，留意吃奶量' },
  '麻腮风': { win: '第5–12天', may: '可能发热、起疹子', care: '疹子一般不痒、几天退，多喝水' },
  '卡介苗': { win: '2–4周', may: '针口红肿、化脓结痂', care: '不要挤、不要涂药，保持干燥' },
  '轮状': { win: '前2–3天', may: '大便稍稀，可能轻微呕吐', care: '少量多次喂，留意脱水' },
  '水痘': { win: '第5–12天', may: '可能发热、针口附近起疹', care: '疹子别抓破，保持清洁' },
  '流脑': { win: '前1–2天', may: '针口疼痛，可能发热', care: '多观察精神状态' },
  '乙脑': { win: '前1–2天', may: '可能发热、针口红肿', care: '体温高了物理降温' },
  '甲肝': { win: '前1–2天', may: '针口疼痛，可能疲倦', care: '正常作息即可' }
}
const VAC_DANGER = '留观30分钟再走。出现高热不退、抽搐、呼吸困难、全身大片疹子或精神很差，马上就医。'
function watchOf(name) {
  for (const k in VAC_WATCH) if (name.indexOf(k) >= 0) return VAC_WATCH[k]
  return { win: '前1–2天', may: '针口可能红肿，可能发热', care: '多观察吃奶和精神' }
}
function inWatch(date, vaccines) {
  return vaccines.some(v => v.done && date >= v.date && date <= addDays(v.date, 2))
}

// ---- 虚构数据（Codex 接入时整体替换，字段名即接口契约）----
const state = {
  profile: { done: true, stage: 'infant', nickname: '陶陶', birth: '2026-10-01', due: '', role: '妈妈', gender: '', feeding: '奶粉' },
  family: { name: '陶陶的家庭', members: ['妈妈', '爸爸'] },
  records: [], // {id,date,time,type:'feed|diaper|sleep|water|growth|note',sub,amount,minutes,note}
  photos: [], // {id,date,color}
  todos: [
    { id: 't1', date: '2026-12-29', time: '09:00', text: '给陶陶剪指甲', done: false },
    { id: 't2', date: '2026-12-31', time: '09:00', text: '买尿布', done: false }
  ],
  vaccines: [
    { id: 'v1', name: '乙肝 · 第2针', date: '2026-12-02', done: true },
    { id: 'v2', name: '脊灰 · 第1针', date: '2026-12-02', done: true },
    { id: 'v3', name: '百白破 · 第1针', date: '2027-01-05', done: false }
  ],
  lastFeed: { sub: '奶粉', amount: 150 },
  night: false
}
;(function seed() {
  let id = 0
  const add = (date, time, type, sub, amount, minutes) =>
    state.records.push({ id: 'r' + (++id), date, time, type, sub: sub || '', amount: amount || 0, minutes: minutes || 0 })
  // 备孕/孕期/出生各阶段虚构内容，验证阶段过滤
  add('2025-11-08', '20:00', 'note', '开始吃叶酸')
  add('2026-03-15', '10:00', 'note', '产检一切顺利')
  add('2026-10-01', '08:30', 'note', '陶陶出生啦')
  for (let d = 22; d <= 29; d++) {
    const date = '2026-12-' + pad(d)
    add(date, '07:30', 'feed', '奶粉', 150); add(date, '11:30', 'feed', '奶粉', 150)
    add(date, '15:30', 'feed', '奶粉', 180); add(date, '19:55', 'feed', '奶粉', 190)
    add(date, '09:00', 'diaper', '小便'); add(date, '13:00', 'diaper', '大便')
    add(date, '17:00', 'diaper', '小便'); add(date, '21:00', 'diaper', '混合')
    add(date, '12:00', 'sleep', '', 0, 95); add(date, '20:30', 'sleep', '', 0, 570)
    state.photos.push({ id: 'p' + d, date, color: ['#F3C6A5', '#C9D8B6', '#B7CCE0', '#E8B4B8'][d % 4] })
  }
})()

function recordsOn(date) { return state.records.filter(r => r.date === date) }
function summary(date) {
  const rs = recordsOn(date)
  const milk = rs.filter(r => r.type === 'feed' && r.sub !== '喝水').reduce((s, r) => s + r.amount, 0)
  const diaper = rs.filter(r => r.type === 'diaper').length
  const sleepMin = rs.filter(r => r.type === 'sleep').reduce((s, r) => s + r.minutes, 0)
  return { milk, diaper, sleepMin, sleepText: Math.floor(sleepMin / 60) + '时' + pad(sleepMin % 60) + '分' }
}
// 趋势：尿布分小便/大便堆叠，混合两边都算
function trend(dates) {
  return dates.map(date => {
    const rs = recordsOn(date)
    const wet = rs.filter(r => r.type === 'diaper' && (r.sub === '小便' || r.sub === '混合')).length
    const dirty = rs.filter(r => r.type === 'diaper' && (r.sub === '大便' || r.sub === '混合')).length
    return {
      date, label: date.slice(5),
      milk: rs.filter(r => r.type === 'feed' && r.sub !== '喝水').reduce((s, r) => s + r.amount, 0),
      wet, dirty,
      sleepH: Math.round(rs.filter(r => r.type === 'sleep').reduce((s, r) => s + r.minutes, 0) / 6) / 10
    }
  })
}
function dueTodos(today) { return state.todos.filter(t => !t.done && t.date <= today) }
function dayMarks(date) {
  return {
    vaccine: state.vaccines.some(v => v.date === date),
    record: state.records.some(r => r.date === date),
    photo: state.photos.some(p => p.date === date),
    todo: state.todos.some(t => t.date === date && !t.done),
    watch: inWatch(date, state.vaccines)
  }
}
module.exports = {
  STAGES, FEEDING_MODES, feedTypes, showPumping, showBreastTimer,
  pad, fmt, parse, addDays, diffDays, stageOfDate, ageText,
  VAC_WATCH, VAC_DANGER, watchOf, inWatch,
  state, recordsOn, summary, trend, dueTodos, dayMarks
}
