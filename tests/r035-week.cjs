const assert=require('assert/strict')
let page,db={stage:'born',baby:{birth:'2024-01-01'},records:[]},app={recordDay:'2026-01-02'}
global.Page=d=>page=d;global.getApp=()=>app
global.wx={env:{USER_DATA_PATH:'/mock'},getStorageSync:()=>structuredClone(db),getFileSystemManager:()=>({mkdirSync(){}}),pageScrollTo:o=>assert.equal(o.selector,'#week-summary')}
require('../miniprogram/pages/timeline/timeline.js')
page.setData=(o,cb)=>{Object.assign(page.data,o);if(cb)cb()}
page.onShow()
assert.equal(page.data.week.rows.length,7);assert.equal(page.data.week.rows[0].day,'2025-12-27');assert.equal(page.data.week.total.ml,0)
function add(day,type,kind,ml,minutes){const ts=Date.parse(day+'T12:00:00');db.records.push({id:String(db.records.length),ts,type,kind,ml,minutes})}
add('2025-12-26','feed','奶粉',999);add('2026-01-03','feed','奶粉',999)
add('2025-12-27','feed','奶粉',120);add('2026-01-02','feed','奶粉',90);add('2026-01-02','feed','母乳',100,18);add('2026-01-02','feed','辅食',77)
for(const kind of ['尿','便','尿+便','混合'])add('2026-01-02','diaper',kind)
page.onShow()
assert.deepEqual(page.data.week.total,{ml:210,feeds:3,minutes:18,diapers:4,urine:1,stool:1,mixed:2})
assert.equal(page.data.summary.feedMl,90);assert.equal(page.data.summary.diaperCounts['混合'],2)
for(let tab of ['milk','diaper','sleep']){page.openTrend({currentTarget:{dataset:{tab}}});assert.equal(page.data.trendTab,tab);assert.equal(page.data.panel,'trend')}
db.records.pop();page.onShow();assert.equal(page.data.week.total.diapers,3)
console.log('week checks OK')

