const assert=require('node:assert/strict')
const fs=require('node:fs')
const crypto=require('node:crypto')
const memory=new Map(),disk=new Map(),sent=[]
let page
global.Page=p=>{page=p;p.setData=o=>Object.assign(p.data,o)}
const fsm={
 writeFileSync:(k,v)=>disk.set(k,v),readFileSync:k=>disk.get(k),unlinkSync:k=>disk.delete(k),
 mkdirSync(){},readFile:o=>o.success({data:disk.get(o.filePath)}),
 writeFile:o=>{disk.set(o.filePath,o.data);o.success()},unlink:o=>{disk.delete(o.filePath);o.success()}
}
global.wx={getStorageSync:k=>structuredClone(memory.get(k)),setStorageSync:(k,v)=>memory.set(k,structuredClone(v)),
 getStorageInfoSync:()=>({keys:[...memory.keys()]}),env:{USER_DATA_PATH:'/test'},getFileSystemManager:()=>fsm,
 getImageInfo:o=>o.success({width:2,height:2}),getRandomValues:o=>o.success({randomValues:crypto.randomBytes(o.length)}),
 shareFileMessage:o=>{page.onHide();sent.push(disk.get(o.filePath));page.onShow();o.success({})},
 chooseMessageFile:o=>{page.onHide();page.onShow();o.success({tempFiles:[{path:'in',size:disk.get('in').byteLength}]})}}
const S=require('../miniprogram/utils/store'),Z=require('../miniprogram/utils/portableZip')
const pw='fixture-2026-12'
async function test(){
 if(process.env.TJ_IMPORT_105){
   const source=fs.readFileSync(process.env.TJ_IMPORT_105)
   disk.set('in',Uint8Array.from(source).buffer)
   require('../miniprogram/pages/vault/vault')
   page.onShow()
   page.setData({pw})
   await page.pick()
   assert.ok(page.pending,page.data.msg)
   assert.ok(!memory.has(S.KEY))
   wx.showModal=o=>o.success({confirm:true})
   await page.restore()
   assert.ok(memory.has(S.KEY),page.data.msg)
   const restored=S.load()
   assert.equal(restored.extra,'future')
   assert.equal(restored.sleepingStart,1700000000000)
   assert.equal(restored.records[0].id,'p')
   assert.equal(restored.records[0].family,false)
   assert.equal(disk.get(restored.records[0].photoPath),fs.readFileSync(__dirname+'/metadata.jpg').toString('base64'))
   restored.records.push({type:'feed',id:'after',ts:1700000001000,ml:110})
   S.save(restored)
   page.setData({pw})
   await page.pick()
   assert.ok(!page.pending)
   assert.deepEqual(S.load(),restored)
   console.log('1.0.5 ZIP restored, photo bytes and sleep preserved, stale import refused')
   return
 }
 const db=S.load()
 Object.assign(db,{extra:'future',sleepingStart:1700000000000,records:[{id:'p',type:'photo',ts:1700000000000,photoPath:'fiction',photoId:'p',family:false}]})
 disk.set('fiction',fs.readFileSync(__dirname+'/metadata.jpg').toString('base64'))
 memory.set(S.KEY,db)
 require('../miniprogram/pages/vault/vault')
 page.onShow()
 const input=(k,value)=>page.input({currentTarget:{dataset:{k}},detail:{value}})
 input('pw',pw)
 input('repeat',pw.slice(0,-1))
 assert.match(page.data.pwHint,/不一致/)
 await page.submitBackup({detail:{value:{pw,repeat:'wrong'}}})
 assert.equal(sent.length,0)
 const submit=()=>page.submitBackup({detail:{value:{pw,repeat:pw}}})
 const random=wx.getRandomValues,share=wx.shareFileMessage
 wx.getRandomValues=o=>o.fail({errMsg:'failure'})
 await submit()
 assert.match(page.data.msg,/加密材料/)
 wx.getRandomValues=random
 const pending=submit()
 async function ready(){
   for(let i=0;i<1200&&!page.outgoing&&page.job;i++)await new Promise(r=>setTimeout(r,10))
   assert.ok(page.outgoing,page.data.msg)
 }
 await ready()
 assert.equal(sent.length,0)
 const path=page.outgoing.filePath
 let tapped=false
 wx.shareFileMessage=o=>{assert.ok(tapped);o.fail({errMsg:'shareFileMessage:fail can only be invoked by user TAP gesture'})}
 tapped=true
 const result=page.shareVolume()
 tapped=false
 await result
 assert.match(page.data.msg,/手动点击/)
 wx.shareFileMessage=o=>o.fail({errMsg:'shareFileMessage:fail cancel'})
 await page.shareVolume()
 assert.match(page.data.msg,/已取消转发文件/)
 assert.ok(disk.has(path))
 wx.shareFileMessage=share
 await Promise.all([page.shareVolume(),page.shareVolume()])
 await pending

 assert.equal(sent.length,1,page.data.msg)
 assert.ok(!page.data.pw)
 assert.equal(disk.size,1)
 const zip=sent[0],raw=Z.unpack(zip)
 assert.equal(Z.unpack(raw),raw)
 assert.ok(!Buffer.from(zip).includes(Buffer.from('future')))
 const corrupt=zip.slice(0);new Uint8Array(corrupt)[55]^=1
 assert.throws(()=>Z.unpack(corrupt))
 assert.throws(()=>Z.unpack(zip.slice(0,-1)))
 disk.set('in',zip)
 page.setData({pw})
 await page.pick()
 assert.match(page.data.msg,/完全一致/)
 assert.deepEqual(memory.get(S.KEY),db)
 assert.ok(!page.pending)
 if(process.env.TJ_FIXTURE_OUT)fs.writeFileSync(process.env.TJ_FIXTURE_OUT,Buffer.from(zip),{flag:'wx'})
 console.log('portable encrypted ZIP page export, hide, import and verification passed')
}
test().catch(e=>{console.error(e);process.exitCode=1})
