const assert=require('node:assert/strict')
let view,reply,requests=[]
global.Page=p=>{view=p;view.setData=d=>Object.assign(view.data,d)}
global.wx={getStorageSync:()=>"",cloud:{init(){},callFunction({data}){requests.push(data);return new Promise(resolve=>{reply=result=>resolve({result})})}},showModal({success,complete}){success({confirm:true});complete()}}
require('../miniprogram/pages/family/family')
const tick=()=>new Promise(resolve=>setImmediate(resolve))
;(async()=>{
  view.onShow()
  assert.deepEqual(requests,[{action:'status'}])
  reply({role:'writer',notes:[]});await tick()
  view.data.text='虚构留言'
  const tap=()=>view.tap({currentTarget:{dataset:{action:'note'}}})
  tap();tap()
  assert.equal(requests.length,2)
  assert.deepEqual(Object.keys(requests[1]).sort(),['action','requestId','text'])
  view.onHide()
  const late=reply
  view.onShow()
  reply({role:''});await tick()
  late({role:'writer',notes:[{text:'late'}]});await tick()
  assert.equal(view.data.info.role,'')
  assert.deepEqual(view.data.info.notes,[])
  console.log('family page payload, lock and late reply OK')
})().catch(e=>{console.error(e);process.exitCode=1})