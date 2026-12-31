const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'../miniprogram')
let component,page
const store=new Map()
let fail=false,now=Date.parse('2026-12-19T12:00:00+08:00')
Date.now=()=>now
global.wx={env:{USER_DATA_PATH:'/test'},getFileSystemManager:()=>({}),
  getStorageSync:k=>structuredClone(store.get(k)),setStorageSync:(k,v)=>{
    if(fail)throw Error('空间不足')
    store.set(k,structuredClone(v))
  }}
global.Component=x=>component=x
global.Page=x=>page=x
require(root+'/components/feeding/index')
const S=require(root+'/utils/store'),F=require(root+'/utils/feeding')
for(const name of ['home','record','settings','timeline']){
  const base=root+'/pages/'+name+'/'+name
  assert.equal(require(base+'.json').usingComponents['tj-feeding'],'/components/feeding/index')
  assert.match(fs.readFileSync(base+'.wxml','utf8'),/tj-feeding .*bind:feeding="onFeeding"/)
  require(base+'.js')
  assert.equal(typeof page.onFeeding,'function')
}
const initial=S.load()
initial.stage='born'
initial.lastFeedMl=150
S.save(initial)
let ui
const p={data:{},onFeeding:page.onFeeding,showRecords(){
  this.setData({feeding:F.view(S.load(),'local')})
},setData(values){
  Object.assign(this.data,values)
  if('feeding' in values){
    ui.properties.feeding=values.feeding
    for(const key of ['mode','timer'])component.observers['feeding.'+key].call(ui,values.feeding[key])
  }
  if('feedingSaved' in values)component.observers.saved.call(ui,values.feedingSaved)
}}
function mount(){
  ui={...component.methods,data:structuredClone(component.data),properties:{variant:'entry'},
    setData(x){Object.assign(this.data,x)},triggerEvent(name,detail){
      assert.equal(name,'feeding')
      p.onFeeding({detail})
    }}
  p.showRecords()
}
const event=dataset=>({currentTarget:{dataset}})
mount()
assert.equal(p.data.feeding.status,'done')
ui.askAdd(event({target:'breast'}))
ui.cancelAdd()
assert.equal(p.data.feeding.mode,'formula')
ui.askAdd(event({target:'breast'}))
ui.confirmAdd()
assert.equal(ui.data.panel,'direct')
assert.equal(ui.data.ml,'')
ui.startSide(event({side:'L'}))
now+=480000
ui.pauseTimer()
now+=120000
mount()
ui.resumeTimer()
ui.switchSide()
now+=360000
ui.finishTimer()
mount()
assert.equal(ui.data.useTimer,true)
assert.equal(ui.data.ml,'')
ui.setData({ml:'60'})
fail=true
ui.saveForm()
assert.equal(ui.data.ml,'60')
assert(p.data.feedingError)
assert.equal(S.load().records.length,0)
fail=false
ui.saveForm()
assert.equal(ui.data.panel,'')
now+=60000
ui.openEntry(event({method:'bottle'}))
ui.setData({supplementMl:'90'})
ui.saveForm()
assert.deepEqual(F.summary(S.load().records),{count:2,leftMs:480000,rightMs:360000,minutes:14,ml:150})
ui.openEntry(event({method:'direct'}))
assert.equal(ui.data.ml+ui.data.supplementMl,'')
ui.setData({leftMin:'5'})
ui.saveForm()
assert.equal(F.summary(S.load().records).ml,150)
assert.equal(p.data.undo.id,S.load().records[2].id)
ui.openEntry(event({method:'bottle'}))
assert.equal(ui.data.supplementMl,'90')
ui.openEntry(event({method:'formula'}))
assert.equal(ui.data.ml,'60')
console.log('R-052 component -> page -> storage OK')
mount()
ui.startSide(event({side:'L'}))
ui.finishTimer()
mount()
assert.equal(ui.data.correctTime,true)
wx.showModal=opts=>opts.success({confirm:false})
ui.discardTimer()
assert.equal(F.view(S.load(),'local').timer.phase,'finished')
wx.showModal=opts=>opts.success({confirm:true})
fail=true
ui.discardTimer()
assert(p.data.feedingError)
assert(F.view(S.load(),'local').timer)
fail=false
ui.discardTimer()
assert.equal(F.view(S.load(),'local').timer,null)
assert.equal(S.load().records.length,3)
const originalStart=now
ui.startSide(event({side:'R'}))
for(const elapsed of [7200000,7200001,43200001]){
 const sample={records:[]}
 const start=now-elapsed
 F.tick(sample,'local','start','L',start)
 F.tick(sample,'local','finish','L',now)
 const save=()=>F.commit(sample,'local',{id:'duration-'+elapsed,useTimer:true,ts:start,items:[],correction:{leftMs:60000,rightMs:0}})
 if(elapsed===7200000)assert.throws(save)
 else {save();assert.equal(sample.records[0].items[0].leftMs,60000)}
}
now+=7200001
ui.finishTimer()
mount()
assert(ui.data.correctTime)
ui.setData({rightMin:'6',ml:'30'})
fail=true
ui.saveForm()
assert.equal(ui.data.rightMin,'6')
assert.equal(F.view(S.load(),'local').timer.start,originalStart)
fail=false
ui.saveForm()
assert.equal(S.load().records[3].ts,originalStart)
assert.equal(F.summary(S.load().records).ml,180)
assert.equal(F.summary(S.load().records).rightMs,720000)
ui.startSide(event({side:'L'}))
assert.throws(()=>F.discardTimer(S.load(),'local',originalStart))
console.log('R-052 timer correction, discard and retry OK')

mount()
ui.properties.day='2026-12-18'
ui.openEntry(event({method:'bottle'}))
ui.changeTime({currentTarget:{dataset:{key:'time'}},detail:{value:'08:17'}})
ui.saveForm()
assert.equal(S.load().records.at(-1).ts,Date.parse('2026-12-18T08:17:00+08:00'))
const original=S.load().records.at(-1)
ui.properties.edit=original
p.feedingBase=JSON.stringify(original)
component.observers.edit.call(ui,original)
ui.changeTime({currentTarget:{dataset:{key:'day'}},detail:{value:'2026-12-17'}})
ui.saveForm()
assert.equal(S.load().records.at(-1).ts,Date.parse('2026-12-17T08:17:00+08:00'))
const legacy=require('../miniprogram/utils/familySync').project(S.load(),0,now)
const daily=require('../cloudfunctions/tinyFamily/daily').clean(legacy,0,now)
assert.equal(daily.rows.length,S.load().records.length)
assert.equal(daily.rows[0].minutes,14)
assert.equal(daily.rows[0].ml,60)
assert.equal(daily.rows.at(-1).kind,'母乳瓶喂')
assert(!daily.rows.some(r=>r.items||r.note||r.id))
console.log('R-052 backdate, edit, legacy daily OK')

const {plan}=require('../miniprogram/pages/family/past')
const {clean}=require('../cloudfunctions/tinyFamily/historyShare')
const pastView=require('../miniprogram/utils/pastView')
const sample=S.load().records[0]
const snapshot=plan({baby:{},records:[{...sample,note:'secret'},{...sample,id:'hidden',family:false}]})
assert.equal(snapshot.rows.length,1)
const archived=clean({...snapshot.rows[0],note:'secret',ml:999},now)
assert.equal(archived.minutes,14)
assert.equal(archived.ml,60)
assert(!JSON.stringify(archived).includes('secret'))
assert.throws(()=>clean({...snapshot.rows[0],items:[{method:'bottle',ml:-1}]},now))
const projected=pastView.care([{id:'test',type:'feeding',ts:sample.ts,items:sample.items}])
assert.deepEqual(F.summary(projected),F.summary([sample]))
console.log('R-052 history confirmation payload and visible summary OK')
