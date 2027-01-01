const fs=require('fs'),assert=require('node:assert/strict'),path=require('path')
const app={}
let page,url
global.wx={env:{USER_DATA_PATH:'/fake'},getFileSystemManager:()=>({}),navigateTo:o=>url=o.url}
global.getApp=()=>app
global.Page=p=>page=p
const p=path.join(__dirname,'../miniprogram/pages/journey/journey')
require(p+'.js')
const xml=fs.readFileSync(p+'.wxml','utf8')
const menu=xml.split('class="growthCards">')[1].split('<button')[0]
assert.match(xml,/aria-label="疫苗" url="\/pages\/vaccine\/vaccine/)
assert.deepEqual([...menu.matchAll(/data-kind="(\w+)"/g)].map(x=>x[1]),['growth','milestone','diary'])
assert.match(xml,/wx:for="{{card.entries}}"/)
assert.match(xml,/wx:for="{{selDetail.entries}}"/)
assert.doesNotMatch(xml,/wx:for="{{growthDays}}"/)
page.setData=d=>Object.assign(page.data,d)
page.data.selectedDay='2026-12-01'
page.add({currentTarget:{dataset:{k:'vaccine'}}})
assert.equal(url,'/pages/vaccine/vaccine?day=2026-12-01')
const rows=[{day:'2026-12-02',type:'note'},{day:'2026-12-02',type:'growth'},{day:'2026-12-01',type:'exam'}]
page.data.growthDays=page.groupGrowthDays(rows)
assert.deepEqual(page.data.growthDays.map(g=>[g.items.length,g.open]),[[2,true],[1,false]])
page.toggleGrowthDay({currentTarget:{dataset:{day:'2026-12-01'}}})
assert(page.data.growthDays[1].open)
assert.deepEqual(page.data.growthDays.flatMap(g=>g.items),rows)
console.log('journey menu and date grouping OK')

// R-052: allow calendar creation, keep the daily checklist on the record tab.
assert.doesNotMatch(xml,/goTodos|todoCount|今日待办/)
assert.match(xml,/aria-label="待办"[^>]*bindtap="startTask">📋/)
assert.match(xml,/bindtap="saveTask"/)
page.data.calendar=true
page.data.calendarDate='2026-12-12'
page.startTask()
assert.equal(page.data.task.date,'2026-12-12')
page.cancelTask()
assert.equal(page.data.task,null)
assert.match(fs.readFileSync(path.join(__dirname,'../miniprogram/pages/timeline/timeline.wxml'),'utf8'),/今日待办/)
