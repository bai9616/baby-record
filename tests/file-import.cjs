const assert=require('node:assert/strict')
const fs=require('node:fs')
const jpeg=fs.readFileSync(__dirname+'/metadata.jpg')
// Default fixture: structurally complete HEIC boxes (ftyp+meta+mdat).
// 24 字节纯 ftyp 头按 D-41/42 完整性校验判损坏，不得作为有效图夹具。
const box=(type,payload)=>{const b=Buffer.alloc(8+payload.length)
  b.writeUInt32BE(8+payload.length,0);b.write(type,4,'ascii');payload.copy(b,8);return b}
const heic=process.argv[2]?fs.readFileSync(process.argv[2]):Buffer.concat([
  box('ftyp',Buffer.from('heic\x00\x00\x00\x00mif1heic','binary')),
  box('meta',Buffer.alloc(16)),box('mdat',Buffer.alloc(64,7))])
const files={
  native:heic, renamed:jpeg, fake:Buffer.from('%PDF-1.7'),
  movie:Buffer.from('000000186674797069736f6d000000006d70343269736f6d','hex'),
  png:fs.readFileSync(__dirname+'/../miniprogram/images/tinyjar.png'),
  unreadable:Buffer.alloc(50)
}
let page,options,modal,media
const inspected=[]
global.wx={
  getStorageSync(){},showToast(){},showLoading(){},hideLoading(){},pageScrollTo(){},
  showModal:o=>modal=o,chooseMessageFile:o=>options=o,chooseMedia:o=>media=o,
  getFileSystemManager:()=>({
    stat:o=>o.success({stats:{size:files[o.path].length}}),
    getFileInfo:o=>{
      inspected.push(o.filePath)
      o.success({size:files[o.filePath].length,digest:o.filePath})
    },
    readFile:o=>{
      if(o.filePath==='unreadable')return o.fail()
      const bytes=files[o.filePath].subarray(o.position,o.position+o.length)
      o.success({data:Uint8Array.from(bytes).buffer})
    }
  })
}
global.Page=p=>{page=p;p.setData=x=>Object.assign(p.data,x)}
require('../miniprogram/pages/journey/journey')
async function test(){
  // 模拟空间不足，确认自动导入失败时全部草稿、次序和重复诊断保留。
  require('../miniprogram/utils/photo').savePixels=async()=>{throw Error('full')}
  page.file()
  assert.equal(options.type,'all')
  assert.equal(options.count,9)
  assert(!('extension' in options))
  await options.success({tempFiles:[
    {path:'native',name:'IMG_0001.HEIC',type:'file',size:heic.length},
    {path:'fake',name:'file.HEIC'},{path:'movie',type:'video'},
    {path:'unreadable'},{path:'renamed',name:'x.bin'},
    {path:'png',type:'image'},{path:'native',name:'x.heic'}
  ]})
  assert.deepEqual(inspected,['native','renamed','png','native'])
  const d=page.data
  assert.equal(d.drafts.length,3)
  assert.match(d.drafts[0].report,/聊天文件 · HEIC/)
  assert.match(d.drafts[1].report,/JPEG/)
  assert.match(d.drafts[2].report,/PNG/)
  assert.equal(d.skipped,1)
  assert.match(modal.content,/2 个文件未识别/)
  assert.match(modal.content,/1 个文件无法读取/)
  page.cancel()
  page.file()
  await options.success({tempFiles:[{path:'fake'}]})
  assert.equal(d.drafts.length,0)
  assert.match(modal.content,/1 个文件未识别/)
  page.file();options.fail({errMsg:'cancel'})
  assert.equal(page.busy,false)
  page.chat();assert.equal(options.type,'image')
  options.fail({errMsg:'cancel'})
  page.pick();assert.deepEqual(media.mediaType,['image'])
  console.log('PASS file picker, content filtering, diagnostics, duplicates, cancel and original entry points')
}
test().catch(e=>{console.error(e);process.exitCode=1})
