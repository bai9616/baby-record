const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'../miniprogram')
const app=require('../miniprogram/app.json')
const routes=new Set(app.pages)
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
for(const page of routes){
 for(const ext of ['js','wxml','wxss'])assert.ok(fs.existsSync(path.join(root,page+'.'+ext)),page+'.'+ext)
}
for(const entry of app.tabBar.list)assert.ok(routes.has(entry.pagePath))
for(const file of fs.readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.wxml'))){
 for(const [,target] of read(file).matchAll(/(?:url|data-url)="\/(pages\/[a-zA-Z0-9_/-]+)/g)){
   assert.ok(routes.has(target),file+' -> '+target)
 }
}
const T=require('../miniprogram/utils/photoTimeline')
const records=Array.from({length:1095},(_,i)=>{
 const photoDate=T.addDays('2021-01-01',i)
 return {id:'photo-'+i,ts:Date.parse(photoDate+'T12:00:00'),photoDate,photoPath:'fiction:'+i,type:'photo'}
})
const groups=T.dayGroups({records,baby:{birth:''}},{today:'2024-01-01',family:false})
const dates=T.orderDates(Object.keys(groups),'2024-01-01')
const seen=new Set()
for(let limit=14;limit<1120;limit+=14){
 const page=T.pageWindow(dates,limit)
 for(const date of page.dates.slice(limit-14))for(const pic of groups[date].pics)seen.add(pic.id)
 if(!page.more)break
}
assert.equal(seen.size,1095)
console.log('PASS',routes.size,'pages and 1095 synthetic local photos')
