// Run from the project root. No network, files or real accounts used as fixtures.
const assert=require('node:assert/strict')
const fs=require('node:fs')
let page,modal,toast
global.Page=spec=>{page={...spec,data:{...spec.data},setData(d){Object.assign(this.data,d)}}}
global.wx={getStorageSync:()=>'',getFileSystemManager:()=>({}),showModal:o=>modal=o,showToast:o=>toast=o}
const auth=require('../miniprogram/utils/session')
auth.token=()=>'fixture'
require('../miniprogram/pages/journey/journey')
const date='2026-12-29',tap={currentTarget:{dataset:{date,index:0}}}
page.albumState={token:'fixture',verified:Date.now(),care:[]}
page.setData({family:false,album:true,albumWrite:false,cards:[{date,logs:['07:30 虚构记录'],logLinks:[{id:'shared:1',type:'sleep'}]}]})
page.editLog(tap)
assert.equal(modal.content,'07:30 虚构记录')
assert.equal(modal.showCancel,false)
page.data.albumWrite=true
page.albumState.care=[{id:'1',type:'sleep'}]
modal=null
page.editLog(tap)
assert.equal(modal.content,'07:30 虚构记录')
modal=null
page.albumState.token='changed'
page.editLog(tap)
assert.equal(modal,null)
assert.match(toast.title,/刷新/)
page.albumState.token='fixture'
page.albumState.verified=Date.now()-31000
page.editLog(tap)
assert.equal(modal,null)
const xml=fs.readFileSync('miniprogram/pages/journey/journey.wxml','utf8')
assert.ok(xml.includes('/pages/vaccine/vaccine?day={{(calendar?calendarDate:selectedDay)||today}}'))
assert.ok(xml.includes('{{watchHint}}'))
assert.equal(require('../miniprogram/utils/watch').genericHint,'打完留意发热、接种处红肿，不舒服及时就医')
const confirmed=require('../miniprogram/utils/watch').confirmedCard
for(const date of ['2024-02-29','2026-12-31','2027-01-01']){
 const event={date,done:true,name:'样例'}
 assert.deepEqual(confirmed(event).dates,[date])
 assert.equal(confirmed({...event,done:false}),null)
}
let count=0
for(const f of ['pages/journey/journey','pages/timeline/timeline','pages/me/account','pages/settings/settings','pages/vaccine/vaccine','components/feeding/index','components/stage-tools/index']){
 const src=fs.readFileSync('miniprogram/'+f+'.wxml','utf8')
 for(const tag of src.match(/<(?:input|textarea)\b[^>]*>/g)||[]){
  assert.match(tag,/cursor-spacing="[1-9][0-9]+"/,f)
  count++
 }
}
assert.ok(count>30)
console.log('PASS read-only, ongoing sleep, stale scope, date navigation and confirmed hints. Keyboard spacing declarations:',count)
