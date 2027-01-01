const assert=require('node:assert/strict')
const cache=new Map(), tips=[], copies=[]
global.wx={getFileSystemManager:()=>({}),getStorageSync:k=>cache.get(k),setStorageSync:(k,v)=>cache.set(k,v),
  showToast:o=>tips.push(o.title),setClipboardData:o=>copies.push(o),env:{USER_DATA_PATH:'mock'}}
let page
function mount(x){
  return {...x,data:structuredClone(x.data),setData(d,cb){Object.assign(this.data,d);cb?.()}}
}
global.Page=x=>{page=mount(x)}
const me=mount(require('../miniprogram/pages/me/accountPage'))
me.active=true
me.openFeedback()
me.feedbackInput({detail:{value:'  示例反馈  '}})
me.copyFeedback();me.copyFeedback()
assert.equal(copies.length,1)
assert.equal(copies[0].data,'【小陶罐反馈】示例反馈\n页面：我的')
copies[0].fail()
assert.equal(me.data.feedbackText,'  示例反馈  ')
me.copyFeedback()
me.onHide()
me.active=true
me.openFeedback()
copies[1].success()
assert.equal(me.data.feedbackOpen,true)
assert.equal(me.data.feedbackText,'')
me.copyFeedback();copies[2].success()
assert.equal(me.data.feedbackOpen,false)
require('../miniprogram/pages/journey/journey')
const S=require('../miniprogram/utils/store'),F=require('../miniprogram/utils/feeding')
let saved
S.load=()=>({baby:{},records:[],stop:-1})
S.save=db=>{saved=db}
page.visit=()=>{}
for(const mode of ['','mixed']){
  page.setData({first:true,pending:1,picked:'2027-02-01',setup:{name:'示例',relation:'家人',mode}})
  page.confirmBirth()
  assert.equal(saved.due,'2027-02-01')
  assert.equal(F.view(saved,'local','born').mode||'',mode)
}
page.setData({first:true,setup:{name:'示例',relation:'家人',mode:'mixed'}})
page.setupField({currentTarget:{dataset:{field:'mode',value:'mixed'}}})
assert.equal(page.data.setup.mode,'')
saved=null
page.setData({pending:3,picked:'2020-01-01'})
page.confirmBirth()
assert.equal(saved,null)
require('../miniprogram/pages/timeline/timeline')
require('../miniprogram/utils/resumeFamily')
require.cache[require.resolve('../miniprogram/utils/resumeFamily')].exports=()=>{}
page.toggleNight()
assert.equal(cache.get('tinyjar-record-night-v1'),true)
page.setData({night:false})
page.onShow()
assert.equal(page.data.night,true)
wx.setStorageSync=()=>{throw Error('quota')}
page.toggleNight()
assert.equal(page.data.night,false)
assert.match(tips.at(-1),/未保存/)
console.log('PASS feedback retry, stale callbacks, feeding rules, night persistence and quota')

const count=require('../miniprogram/utils/photoTimeline').visibleCount
const day={logs:[{}],entries:[{photos:[{},{}]}],pics:[{}],tasks:[{}],watch:[{}],plans:[{}],milestones:[{}]}
assert.equal(count(day),5)
assert.equal(count({...day,pics:[]},'record'),2)
assert.equal(count({...day,logs:[]},'photo'),3)

const xml=require('node:fs').readFileSync(require('node:path').join(__dirname,'../miniprogram/pages/timeline/timeline.wxml'),'utf8')
assert.equal(xml.split('data-panel="todo"').length,2)
assert.ok(xml.indexOf('今日待办')>=0&&xml.indexOf('今日待办')<xml.indexOf('今日汇总')&&xml.indexOf('今日汇总')<xml.indexOf('quickStack'))
assert.ok(xml.includes('!sharedMode||house.write'))

const {confirmedCard}=require('../miniprogram/utils/watch')
const shot={id:'test',name:'示例',date:'2024-02-29',done:true}
assert.deepEqual(confirmedCard(shot).dates,['2024-02-29'])
assert.deepEqual(confirmedCard({...shot,date:'2024-03-01'}).dates,['2024-03-01'])
assert.equal(confirmedCard({...shot,done:false}),null)
assert.equal(confirmedCard({...shot,date:'2023-02-29'}),null)

const bridge=require('../miniprogram/utils/journeyEdit')
const session={scope:'A',token:'fiction',me:{write:true,member:'writer'},rows:new Map([['r',{author:'writer',type:'milk'}]])}
wx.switchTab=()=>{}
bridge.open('r',session)
assert.equal(bridge.take('other'),null)
bridge.open('r',session)
const ticket=bridge.take('fiction')
assert.equal(bridge.take('fiction'),null)
assert.ok(bridge.allowed(ticket,session))
for(const patch of [{scope:'B'},{me:{write:false,member:'writer'}},{me:{write:true,member:'other'}},{rows:new Map()},{problem:'offline'}]){
  assert.equal(bridge.allowed(ticket,{...session,...patch}),false)
}
assert.equal(bridge.allowed({...ticket,until:0},session),false)
