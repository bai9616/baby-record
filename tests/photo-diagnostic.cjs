const assert=require('node:assert/strict')
const fs=require('node:fs')
const fixture=fs.readFileSync(__dirname+'/metadata.jpg')
let file,clipboard,page,db,readFail=false,digestFail=false
global.wx={
  getStorageSync:()=>structuredClone(db),setStorageSync:(k,x)=>db=structuredClone(x),
  getFileSystemManager:()=>({
    getFileInfo:o=>digestFail?o.fail():o.success({size:file.length,digest:'sample'}),
    readFile:o=>readFail?o.fail():o.success({data:Uint8Array.from(file.subarray(o.position,o.position+o.length)).buffer})
  }),
  showModal:o=>o.success({confirm:true}),setClipboardData:o=>clipboard=o.data,
  showLoading(){},hideLoading(){},showToast(){},pageScrollTo(){}
}
global.Page=p=>{page=p;p.setData=o=>Object.assign(p.data,o)}
const P=require('../miniprogram/utils/photo')
require('../miniprogram/pages/journey/journey')
const tap=i=>({currentTarget:{dataset:{i}}})
async function inspect(data,name=''){
  file=Buffer.from(data)
  return P.inspect({tempFilePath:'/secret/location',name,size:file.length},'2026-12-19','聊天文件')
}
async function test(){
  const changed='xmp:ModifyDate="2026-03-22T11:22:33" '
  const created='xmp:CreateDate="2025-06-01T12:34:56" '
  const original='<exif:DateTimeOriginal>2024-02-29T23:30:00-07:00</exif:DateTimeOriginal>'
  const xmp=await inspect(changed+created+original)
  assert.equal(xmp.date,'2024-02-29');assert.equal(xmp.time,'23:30');assert(xmp.auto)
  const proposal=await inspect(changed+created)
  assert.equal(proposal.date,'2025-06-01');assert(!proposal.ready)
  const missing=await inspect(changed)
  assert.equal(missing.date,'');assert(!missing.ready)
  assert.equal((await inspect('', 'IMG_20230229.jpg')).date,'')
  const named=await inspect('no metadata','IMG_20231102_123456.jpg')
  assert.equal(named.date,'2023-11-02');assert(!named.auto)
  assert.equal((await inspect('xmp:DateTimeOriginal="2025-02-30T22:30:00"')).date,'')
  const big=await inspect(Buffer.concat([Buffer.alloc(4194290),Buffer.from(original)]))
  assert.equal(big.date,xmp.date)
  digestFail=true
  const jpg=await inspect(Buffer.concat([fixture,Buffer.from(original)]))
  assert.equal(jpg.date,'2025-10-27');assert(jpg.gps)
  assert.match(jpg.report,/JPEG/);assert.match(jpg.report,/无法查重/)
  readFail=true
  assert.match((await inspect('x')).report,/读取失败/)
  page.updateDrafts([], [{report:jpg.report}])
  page.diagnose({currentTarget:{dataset:{i:0,duplicate:'1'}}})
  assert.match(clipboard,/重复照片/);assert.doesNotMatch(clipboard,/secret|34\.250|108\.500/)
  P.savePixels=async()=>'/saved'
  page.updateDrafts([jpg,proposal,missing,named],[])
  page.accept(tap(1))
  assert.equal(page.data.readyCount,2)
  await page.save()
  assert.equal(db.records.length,2)
  assert.equal(page.data.pendingCount,2)
  assert(!JSON.stringify(db).includes('report'))
  page.batchDay({detail:{value:'2025-02-15'}})
  assert.equal(page.data.readyCount,2)
  await page.save()
  assert.deepEqual(db.records.map(r=>r.photoDate),['2025-10-27','2025-06-01','2025-02-15','2025-02-15'])
  console.log('PASS photo diagnostics: priority, missing/invalid dates, chunk boundary, file API failures, duplicate report, privacy, batch')
}
test().catch(e=>{console.error(e);process.exitCode=1})
