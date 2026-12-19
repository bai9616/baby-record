const assert=require('node:assert/strict')
// 确定性测试：冻结时钟到夹具日期 2026-12-19 中午，页面「今天」与
// 计时逻辑不随运行日期漂移（旧版硬编码夹具日期、跨零点即失败）。
// 带参数的 Date 构造与 Date.UTC/parse 保持原行为，断言不降低。
const RealDate=Date,FIXED_NOW=new RealDate('2026-12-19T12:00:00').getTime()
global.Date=class extends RealDate{
 constructor(...args){super(...(args.length?args:[FIXED_NOW]))}
 static now(){return FIXED_NOW}
}
let data,clipboard='',modals=[]
const copy=x=>x&&JSON.parse(JSON.stringify(x))
global.wx={
 getStorageSync:k=>copy(data),setStorageSync:(k,x)=>{data=copy(x)},
 removeStorageSync(){},clearStorageSync(){data=undefined},
 getStorageInfoSync:()=>({keys:['baby-record-v1','tmp-key']}),
 getFileSystemManager:()=>({mkdirSync(){},unlink(o){o&&o.fail&&o.fail()}}),
 env:{USER_DATA_PATH:'/test'},
 showToast(){},showModal:o=>{modals.push(o);o.success({confirm:true})},
 setClipboardData:o=>{clipboard=o.data;o.success&&o.success()},
 navigateTo(){},navigateBack(){},reLaunch(){},setNavigationBarTitle(){},
 hideTabBar(){},showTabBar(){},pageScrollTo(){},hideShareMenu(){}
}
let page
global.Page=p=>{page=p;p.data=copy(p.data);p.setData=function(o){Object.assign(this.data,o)}}
const S=require('../miniprogram/utils/store'),M=require('../miniprogram/utils/remind')
const ts=(d,t)=>new Date(d+'T'+t+':00').getTime()

// R-010 跨夜拆分 + 旧分钟记录兼容
const recs=[
 {type:'sleep',ts:ts('2026-12-18','22:00'),startTs:ts('2026-12-18','22:00'),endTs:ts('2026-12-19','06:00'),minutes:480},
 {type:'sleep',ts:ts('2026-12-19','13:00'),minutes:90}, // 旧记录
 {type:'feed',ts:ts('2026-12-19','09:00'),kind:'奶粉',ml:100}
]
assert.equal(S.sleepMinutesOnDay(recs,'2026-12-18'),120)
assert.equal(S.sleepMinutesOnDay(recs,'2026-12-19'),360+90)
assert.equal(S.fmtDuration(450),'7 小时 30 分钟')
assert.equal(S.recordTitle(recs[0]),'22:00–06:00 · 睡了 8 小时')
assert.equal(S.recordTitle(recs[1]),'睡了 1 小时 30 分钟')

// R-013 婴儿期建议 + 自定义提醒 + 打勾 + 关闭
const db={baby:{birth:'2026-10-12'},records:[],vaccines:{},customVaccines:[],checkupsDone:{},
 reminders:[{id:'a',title:'吃 AD',time:'08:30'}],reminderDone:{},suggestionOff:{}}
let todos=M.todayTodos(db,'2026-12-19')
assert(todos.some(t=>t.title==='吃 AD'&&t.custom))
assert(todos.some(t=>t.key==='vitd'))
assert(todos.some(t=>t.key==='tummy'))           // 2 月龄
assert(!todos.some(t=>t.key==='food'))           // 还没到辅食
assert(todos.some(t=>t.key.startsWith('vaccine-'))) // 2 月龄针已到日子
db.reminderDone['2026-12-19|vitd']=true
db.suggestionOff['tummy']=true
todos=M.todayTodos(db,'2026-12-19')
assert(todos.find(t=>t.key==='vitd').done)
assert(!todos.some(t=>t.key==='tummy'))
assert.equal(M.todayTodos(db,'2027-12-19').filter(t=>t.sug).length,0) // 过婴儿期无建议

// R-011 反馈文字带页面+版本，不带记录数据
const fb=M.feedbackText('记录页','睡眠点醒了没反应',new Date('2026-12-19T12:00:00'))
assert(fb.includes('睡眠点醒了没反应')&&fb.includes('记录页')&&fb.includes(S.VERSION))

// R-010 页面：开始睡/醒了、补记校验、改旧记录
data={baby:{name:'',birth:'2026-10-12'},records:[{id:'old1',type:'sleep',ts:ts('2026-12-19','13:00'),minutes:90,note:''}],
 stage:'born',stop:3,vaccines:{},customVaccines:[],checkupsDone:{}}
require('../miniprogram/pages/timeline/timeline');const tl=page
tl.onShow();assert.equal(tl.data.sleepToday,'1 小时 30 分钟')
tl.toggleSleep();assert(data.sleepingStart)
data.sleepingStart=Date.now()-3600e3;tl.toggleSleep()
assert.equal(data.sleepingStart,null)
assert(data.records.some(r=>r.type==='sleep'&&r.startTs&&r.minutes>=59))
;(async()=>{
require('../miniprogram/pages/record/record');const rp=page
rp.onLoad({type:'sleep'})
Object.assign(rp.data,{startDate:'2026-12-18',startTime:'22:00',endDate:'2026-12-19',endTime:'06:00',note:''})
rp.sleepDur();assert.equal(rp.data.sleepText,'睡了 8 小时')
const before=data.records.length
await rp.submit();assert.equal(data.records.length,before+1)
Object.assign(rp.data,{editId:'',startDate:'2026-12-19',startTime:'10:00',endDate:'2026-12-19',endTime:'09:00'})
await rp.submit();assert.equal(data.records.length,before+1) // 结束早于开始不保存
rp.onLoad({type:'sleep',id:'old1'})
assert.equal(rp.data.startTime,'11:30') // 旧记录以终点往前推
Object.assign(rp.data,{endTime:'14:00'});await rp.submit()
const old=data.records.find(r=>r.id==='old1')
assert.equal(old.minutes,150);assert(old.startTs&&old.endTs)

// R-012 清缓存保留数据 / 清全部回到首次
require('../miniprogram/pages/settings/settings');const sp=page
sp.clearCache();assert(data.records.length>0)
sp.clearAll();assert.equal(data,undefined)
assert(modals.some(m=>/条记录/.test(m.content||'')))
console.log('PASS batch: sleep split/old-compat/timer/edit, todos/suggestions, feedback text, clear cache/all')
})().catch(e=>{console.error(e);process.exit(1)})
