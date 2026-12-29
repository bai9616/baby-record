const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../miniprogram')
let page,component,fail=false,nav
const data=new Map()
let scrolled=null
global.wx={getWindowInfo:()=>({windowHeight:700}),pageScrollTo:opts=>{scrolled=opts.scrollTop},getFileSystemManager:()=>({}),env:{USER_DATA_PATH:'/mock'},getStorageInfoSync:()=>({keys:[...data.keys()]}),
  getStorageSync:k=>structuredClone(data.get(k)),setStorageSync:(k,v)=>{if(fail)throw Error('空间不足');data.set(k,structuredClone(v))},
  navigateTo:({url})=>{nav=url}}
Date.now=()=>Date.parse('2026-12-19T11:30:00+08:00')
global.Component=c=>component=c
global.Page=p=>page=p
require(root+'/components/stage-tools/index')
const S=require(root+'/utils/store'),db=S.load()
db.stage='born'
S.save(db)
function mount(name,day){
  const base=root+'/pages/'+name+'/'+name
  assert.equal(require(base+'.json').usingComponents['tj-stage-tools'],'/components/stage-tools/index')
  assert.match(fs.readFileSync(base+'.wxml','utf8'),/tj-stage-tools .*bind:stage="onStage"/)
  require(base+'.js')
  const ui={...component.methods,data:structuredClone(component.data),properties:{},
    createSelectorQuery(){return {
      select:()=>({boundingClientRect(){}}),selectViewport:()=>({scrollOffset(){}}),
      exec:cb=>cb([{top:600,bottom:920},{scrollTop:100}])
    }},
    setData(p,done){Object.assign(this.data,p);done?.()},triggerEvent(type,detail){assert.equal(type,'stage');page.onStage({detail})}}
  page.setData=patch=>{
    Object.assign(page.data,patch)
    for(const [k,v] of Object.entries({stageTools:'tools',stageError:'error',stageSaved:'saved'})){
      if(k in patch){ui.properties[v]=patch[k];component.observers[v]?.call(ui,patch[k])}
    }
  }
  page.loadStageTools(day)
  return ui
}
const ui=mount('timeline','2026-12-18')
const fixture=S.load()
page.data.selectedDay='2026-12-19'
fixture.records.push({id:'edit',ts:Date.now(),type:'feed',kind:'奶粉',ml:120})
S.save(fixture)
page.showRecords()
page.openDetail({currentTarget:{dataset:{type:'feed'}}})
assert.equal(page.data.detail.rows[0].ml,120)
fixture.records[0].ml=135
S.save(fixture)
page.showRecords()
assert.equal(page.data.summary.feedMl,135)
assert.equal(page.data.detail.rows[0].ml,135)
page.closeDetail()
fixture.records=[]
S.save(fixture)
page.data.selectedDay='2026-12-18'
page.loadStageTools('2026-12-18')
ui.openPump()
assert.equal(scrolled,688)
ui.onTime({detail:{value:'23:45'}})
ui.setData({leftMl:'50',rightMl:'70'})
const id=ui.data.formId
page.loadStageTools('2026-12-19')
ui.savePump()
assert.match(page.data.stageError,/日期/)
page.loadStageTools('2026-12-18')
fail=true
ui.savePump()
assert.equal(ui.data.formId,id)
assert.equal(ui.data.leftMl,'50')
assert.equal(ui.properties.error,'空间不足')
fail=false
ui.savePump()
ui.savePump()
assert.equal(ui.data.formId,'')
assert.equal(ui.properties.tools.pump.count,1)
assert.equal(ui.properties.tools.pump.rows[0].timeText,'23:45')
assert.equal(ui.properties.tools.pump.totalMl,120)
assert.equal(S.load().records.length,0)
page.loadStageTools('2026-12-19')
ui.openPump()
ui.setData({leftMl:'1',time:'11:31'})
ui.savePump()
assert.match(ui.properties.error,/晚于/)
assert.equal(ui.properties.tools.pump.count,0)
ui.cancelPump()
const settings=mount('settings','2026-12-19')
settings.moveEntry({currentTarget:{dataset:{id:'vaccine',dir:-1}}})
settings.toggleEntry({currentTarget:{dataset:{id:'pump'}}})
assert.equal(settings.properties.tools.entries[0].id,'vaccine')
assert.equal(settings.properties.tools.entries[1].enabled,false)
settings.openVaccine()
assert.equal(nav,'/pages/vaccine/vaccine')
assert.equal(S.load().privateStageV1.pumps.length,1)
console.log('P1 real component + page event bridge OK')