// R-039-G 照片读取块边界专项（虚构合成数据，两分支同文件）：
// XMP 时间字符串跨越 4MiB 读取块边界时，半截值不得抢占重叠扫描的
// 完整值。旧版复现（today=2026-06-01，Z 位于偏移 4194304）：
// A 15:30Z+EXIF+09 错误自动归档 6月1日15:30、rawTime 丢 Z；
// B 16:30Z+EXIF-05 归档 6月1日16:30、rawTime 丢 Z。
// 修复后 A 当地 6月2日00:30 未来不自动归档，B 6月1日11:30 自动归档，
// readMeta 与 inspect 判定一致，原始时间与偏移完整保留。
// R-039-H：EXIF OffsetTimeOriginal 跨块未补全（第二次读失败/超 32MiB 上限）
// 时禁止默认北京时间自动归档，auto/ready 均为 false 并提示手动确认。
// R-039-I：TIFF 签名贴块尾、8 字节头部未完整（tiffOffset 在 boundary-4/-7）
// 时旧版 scan 循环整体漏掉签名，同样错误默认时区自动归档；修复后记
// pending，补全解除、未补全禁止自动归档。
const assert=require('node:assert/strict')
let files={},failSecondRead=false,readCount=0
global.wx={getFileSystemManager:()=>({
 getFileInfo(o){const f=files[o.filePath];f?o.success({size:f.length,digest:'h'}):o.fail({errMsg:'no'})},
 stat(o){const f=files[o.path];f?o.success({stats:{size:f.length}}):o.fail({errMsg:'no'})},
 readFile(o){const f=files[o.filePath];if(!f)return o.fail({errMsg:'no'})
   readCount++;if(failSecondRead&&readCount>1)return o.fail({errMsg:'read fail'})
   const s=f.subarray(o.position||0,(o.position||0)+(o.length||f.length))
   o.success({data:s.buffer.slice(s.byteOffset,s.byteOffset+s.length)})}})}
const P=require('../miniprogram/utils/photo.js')
const CHUNK=4*1024*1024,TODAY='2026-06-01'
function tiffOffset(off){const t=Buffer.alloc(64);t.write('II*\0','binary');t.writeUInt32LE(8,4)
 t.writeUInt16LE(1,8);t.writeUInt16LE(0x8769,10);t.writeUInt16LE(4,12);t.writeUInt32LE(1,14);t.writeUInt32LE(26,18)
 t.writeUInt16LE(1,26);t.writeUInt16LE(0x9011,28);t.writeUInt16LE(2,30);t.writeUInt32LE(7,32);t.writeUInt32LE(44,36)
 t.write(off+'\0',44,'binary');return t}
// 把 XMP 值放在 boundary 之前 cut 个字符处（cut=值长即结束符在下一块），
// EXIF 时区放在 boundary 之后读取区域。
function xmpAtCut(raw,off,boundary,cut){
 const tag=' xmp:DateTimeOriginal="'
 const size=boundary+8192,big=Buffer.alloc(size,0x20)
 Buffer.from(tag+raw+'" ').copy(big,boundary-cut-tag.length)
 if(off)tiffOffset(off).copy(big,boundary+4096)
 return big
}
async function inspectBuf(buf,opts){
 files={'/tmp/p.jpg':buf};failSecondRead=!!(opts&&opts.failSecondRead);readCount=0
 return P.inspect({tempFilePath:'/tmp/p.jpg',name:'p.jpg',size:buf.length},TODAY,'文件导入')
}
const metaOf=buf=>P.readMeta(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),TODAY)
async function main(){
 // ===== A/B：Z 位于 4194303 / 4194304 / 4194305 =====
 for(const zPos of [CHUNK-1,CHUNK,CHUNK+1]){
  const cutA='2026-06-01T15:30:00Z'.length-(zPos-CHUNK)-1
  const bufA=xmpAtCut('2026-06-01T15:30:00Z','+09:00',CHUNK,cutA)
  assert.equal(bufA.indexOf('2026-06-01T15:30:00Z')+19,zPos,'A Z 位置 '+zPos)
  const a=await inspectBuf(bufA)
  assert.deepEqual([a.date,a.time,a.auto,a.ready,a.rawTime,a.tzOffset],
    ['','',false,false,'2026-06-01T15:30:00Z','+09:00'],'A inspect Z@'+zPos+' 未来不自动归档原始保留')
  assert.equal(metaOf(bufA).date,undefined,'A readMeta Z@'+zPos+' 一致不归档')
  const bufB=xmpAtCut('2026-06-01T16:30:00Z','-05:00',CHUNK,cutA)
  const b=await inspectBuf(bufB)
  assert.deepEqual([b.date,b.time,b.auto,b.rawTime,b.tzOffset],
    ['2026-06-01','11:30',true,'2026-06-01T16:30:00Z','-05:00'],'B inspect Z@'+zPos)
  const mb=metaOf(bufB)
  assert.deepEqual([mb.date,mb.time,mb.raw,mb.offset],
    ['2026-06-01','11:30','2026-06-01T16:30:00Z','-05:00'],'B readMeta Z@'+zPos+' 一致')
 }
 // ===== 后续读取块边界（第二块尾 8MiB-64KiB，非 4MiB 硬编码）=====
 const B2=2*CHUNK-65536
 const bufB2=xmpAtCut('2026-06-01T16:30:00Z','-05:00',B2,19) // Z 正好在第二块尾之后
 const b2=await inspectBuf(bufB2)
 assert.deepEqual([b2.date,b2.time,b2.auto,b2.rawTime,b2.tzOffset],
   ['2026-06-01','11:30',true,'2026-06-01T16:30:00Z','-05:00'],'第二块边界 B')
 const bufA2=xmpAtCut('2026-06-01T15:30:00Z','+09:00',B2,19)
 const a2=await inspectBuf(bufA2)
 assert.deepEqual([a2.date,a2.auto,a2.rawTime,a2.tzOffset],
   ['',false,'2026-06-01T15:30:00Z','+09:00'],'第二块边界 A')
 // ===== 明确偏移/毫秒/日期字段在任意位置跨块 =====
 const matrix=[
  // [原始值, EXIF偏移, 期望 date,time,offset]
  ['2026-06-01T10:00:00+09:00',null,'2026-06-01','10:00','+09:00'],
  ['2026-06-01T10:00:00-05:30',null,'2026-06-01','10:00','-05:30'],
  ['2026-06-01T16:30:00.500Z','-05:00','2026-06-01','11:30','-05:00'],
  ['2026-06-01T16:30:00.123456789Z','-05:00','2026-06-01','11:30','-05:00'],
 ]
 for(const [raw,off,date,time,offset] of matrix){
  for(const cut of [1,5,10,11,14,16,17,19,20,raw.length-2,raw.length-1,raw.length]){
   if(cut<1||cut>raw.length)continue
   const buf=xmpAtCut(raw,off,CHUNK,cut)
   const d=await inspectBuf(buf)
   assert.deepEqual([d.date,d.time,d.auto,d.rawTime,d.tzOffset],
     [date,time,true,raw,offset],'跨块 '+raw+' cut='+cut)
   const m=metaOf(buf)
   assert.deepEqual([m.date,m.time,m.raw,m.offset],[date,time,raw,offset],
     '跨块 readMeta 一致 '+raw+' cut='+cut)
  }
 }
 // ===== EXIF 原始时间字符串跨块 / EXIF 偏移字符串跨块 =====
 function tiffBoth(){
  const t=Buffer.alloc(96);t.write('II*\0','binary');t.writeUInt32LE(8,4)
  t.writeUInt16LE(1,8);t.writeUInt16LE(0x8769,10);t.writeUInt16LE(4,12);t.writeUInt32LE(1,14);t.writeUInt32LE(26,18)
  t.writeUInt16LE(2,26)
  t.writeUInt16LE(0x9003,28);t.writeUInt16LE(2,30);t.writeUInt32LE(20,32);t.writeUInt32LE(64,36)
  t.writeUInt16LE(0x9011,40);t.writeUInt16LE(2,42);t.writeUInt32LE(7,44);t.writeUInt32LE(56,48)
  t.write('+09:00\0',56,'binary');t.write('2026:06:01 10:00:00\0',64,'binary');return t
 }
 { // 原始时间串（base+64 起 19 字符）跨块：base=CHUNK-74
  const big=Buffer.alloc(CHUNK+8192,0x20);tiffBoth().copy(big,CHUNK-74)
  const d=await inspectBuf(big)
  assert.deepEqual([d.date,d.time,d.auto,d.rawTime,d.tzOffset],
    ['2026-06-01','10:00',true,'2026:06:01 10:00:00','+09:00'],'EXIF 原始时间跨块')
 }
 { // 偏移串（base+56 起）跨块 + XMP Z 在前：半截偏移不得抢占完整偏移
  const big=Buffer.alloc(CHUNK+8192,0x20)
  Buffer.from(' xmp:DateTimeOriginal="2026-06-01T15:30:00Z" ').copy(big,0)
  tiffOffset('+09:00').copy(big,CHUNK-47) // 偏移串在 base+44=CHUNK-3 跨块
  const d=await inspectBuf(big)
  assert.deepEqual([d.date,d.auto,d.rawTime,d.tzOffset],
    ['',false,'2026-06-01T15:30:00Z','+09:00'],'EXIF 偏移跨块 A 不自动归档')
 }
 // ===== R-039-H：EXIF 偏移跨块未补全（读失败/超上限）禁止默认时区自动归档 =====
 // XMP Z 在前，tiffOffset 放在 boundary-47，偏移串（base+44）跨界。
 // 旧版两场景均错误返回 2026-06-01 23:30、+08:00、auto/ready=true；
 // 完整 readMeta（+09:00）判定当地 6月2日00:30 未来，不应自动归档。
 function offsetCross(raw,off,boundary){
  const big=Buffer.alloc(boundary+8192,0x20)
  Buffer.from(' xmp:DateTimeOriginal="'+raw+'" ').copy(big,0)
  tiffOffset(off).copy(big,boundary-47)
  return big
 }
 { // 场景1：boundary=4MiB，第二次 readFile 失败，偏移未补全
  const buf=offsetCross('2026-06-01T15:30:00Z','+09:00',CHUNK)
  const d=await inspectBuf(buf,{failSecondRead:true})
  assert.deepEqual([d.date,d.time,d.tzOffset,d.auto,d.ready,d.rawTime],
    ['','','',false,false,'2026-06-01T15:30:00Z'],'R-039-H 读失败偏移未补全不自动归档')
  assert.ok(/拍摄时区信息不完整，请手选日期确认/.test(d.report),'R-039-H 读失败提示手动确认')
  assert.ok(/文件读取失败或中断/.test(d.report),'R-039-H 读失败有读取提示')
  assert.equal(metaOf(buf).date,undefined,'R-039-H 完整 readMeta 一致不归档')
 }
 { // 场景2：boundary=32MiB，文件实际长度超过上限，偏移未补全
  const buf=offsetCross('2026-06-01T15:30:00Z','+09:00',32*1024*1024)
  const d=await inspectBuf(buf)
  assert.deepEqual([d.date,d.time,d.tzOffset,d.auto,d.ready,d.rawTime],
    ['','','',false,false,'2026-06-01T15:30:00Z'],'R-039-H 超上限偏移未补全不自动归档')
  assert.ok(/拍摄时区信息不完整，请手选日期确认/.test(d.report),'R-039-H 超上限提示手动确认')
  assert.ok(/只检查了部分文件/.test(d.report),'R-039-H 超上限有部分检查提示')
 }
 { // 正常跨块成功对照：偏移补全后解除 pending，按真实时区判定
  const bufA=offsetCross('2026-06-01T15:30:00Z','+09:00',CHUNK)
  const a=await inspectBuf(bufA)
  assert.deepEqual([a.date,a.time,a.tzOffset,a.auto,a.ready,a.rawTime],
    ['','','+09:00',false,false,'2026-06-01T15:30:00Z'],'R-039-H 正常补全 A 未来不自动归档')
  const bufB=offsetCross('2026-06-01T16:30:00Z','-05:00',CHUNK)
  const b=await inspectBuf(bufB)
  assert.deepEqual([b.date,b.time,b.tzOffset,b.auto,b.ready,b.rawTime],
    ['2026-06-01','11:30','-05:00',true,true,'2026-06-01T16:30:00Z'],'R-039-H 正常补全 B 自动归档')
 }
 { // 明确偏移不依赖 EXIF 偏移：未补全也不误拦（非默认时区判定）
  const buf=offsetCross('2026-06-01T10:00:00+09:00','+09:00',CHUNK)
  const d=await inspectBuf(buf,{failSecondRead:true})
  assert.deepEqual([d.date,d.time,d.tzOffset,d.auto,d.ready],
    ['2026-06-01','10:00','+09:00',true,true],'R-039-H 明确偏移不受 EXIF 偏移未补全影响')
 }
 // ===== R-039-I：TIFF 头贴块尾截断（签名可识别、头部未完整）=====
 // tiffOffset 放在 boundary-back：back<8 时签名在块内但 8 字节头部跨界，
 // 旧版 scan 循环（base+8<=end）整体漏掉，读失败/超上限时错误返回
 // 2026-06-01 23:30、+08:00、auto/ready=true。完整 readMeta 为未来不归档。
 function headerCross(raw,off,boundary,back){
  const big=Buffer.alloc(boundary+8192,0x20)
  Buffer.from(' xmp:DateTimeOriginal="'+raw+'" ').copy(big,0)
  tiffOffset(off).copy(big,boundary-back)
  return big
 }
 for(const back of [3,4,5,6,7]){
  const buf=headerCross('2026-06-01T15:30:00Z','+09:00',CHUNK,back)
  const d=await inspectBuf(buf,{failSecondRead:true})
  assert.deepEqual([d.date,d.time,d.tzOffset,d.auto,d.ready,d.rawTime],
    ['','','',false,false,'2026-06-01T15:30:00Z'],'R-039-I 头截断 back='+back+' 读失败不自动归档')
  assert.ok(/拍摄时区信息不完整，请手选日期确认/.test(d.report),'R-039-I back='+back+' 提示手动确认')
  assert.equal(metaOf(buf).date,undefined,'R-039-I back='+back+' 完整 readMeta 一致不归档')
  const ok=await inspectBuf(buf) // 正常补全解除 pending，按真实时区判定
  assert.deepEqual([ok.date,ok.time,ok.tzOffset,ok.auto,ok.ready,ok.rawTime],
    ['','','+09:00',false,false,'2026-06-01T15:30:00Z'],'R-039-I 头截断 back='+back+' 补全 A 未来不归档')
  const bufB=headerCross('2026-06-01T16:30:00Z','-05:00',CHUNK,back)
  const b=await inspectBuf(bufB)
  assert.deepEqual([b.date,b.time,b.tzOffset,b.auto,b.ready,b.rawTime],
    ['2026-06-01','11:30','-05:00',true,true,'2026-06-01T16:30:00Z'],'R-039-I 头截断 back='+back+' 补全 B 自动归档')
  const bf=await inspectBuf(bufB,{failSecondRead:true})
  assert.deepEqual([bf.date,bf.auto,bf.ready,bf.rawTime],
    ['',false,false,'2026-06-01T16:30:00Z'],'R-039-I 头截断 back='+back+' B 读失败不自动归档')
 }
 for(const back of [3,4,7]){ // 32MiB 上限：文件超上限，头部未补全
  const buf=headerCross('2026-06-01T15:30:00Z','+09:00',32*1024*1024,back)
  const d=await inspectBuf(buf)
  assert.deepEqual([d.date,d.time,d.tzOffset,d.auto,d.ready,d.rawTime],
    ['','','',false,false,'2026-06-01T15:30:00Z'],'R-039-I 头截断 back='+back+' 超上限不自动归档')
  assert.ok(/拍摄时区信息不完整，请手选日期确认/.test(d.report),'R-039-I 超上限 back='+back+' 提示手动确认')
 }
 // 系统性扫掠关键截断位置：签名/头部/IFD0 计数与条目/EXIF 目录计数与
 // 条目/偏移字符串各字段边界。正常补全恒按 +09:00 判定未来不归档；
 // 读失败时偏移未完整读到（back<50）一律不自动归档，back>=50 偏移已
 // 完整读到则按真实时区判定。避免逐个补丁式整改。
 for(const back of [8,9,10,14,18,21,22,26,27,28,32,36,39,40,44,45,47,49,50]){
  const buf=headerCross('2026-06-01T15:30:00Z','+09:00',CHUNK,back)
  const ok=await inspectBuf(buf)
  assert.deepEqual([ok.date,ok.tzOffset,ok.auto,ok.rawTime],
    ['','+09:00',false,'2026-06-01T15:30:00Z'],'R-039-I 扫掠 back='+back+' 补全判定')
  const d=await inspectBuf(buf,{failSecondRead:true})
  assert.deepEqual([d.date,d.auto,d.ready,d.rawTime],
    ['',false,false,'2026-06-01T15:30:00Z'],'R-039-I 扫掠 back='+back+' 读失败不自动归档')
  assert.equal(d.tzOffset,back>=50?'+09:00':'','R-039-I 扫掠 back='+back+' 读失败偏移不冒充')
 }
 { // 大端 TIFF（MM\0*）头截断同样处理
  const t=Buffer.alloc(64);t.write('MM\0*','binary');t.writeUInt32BE(8,4)
  t.writeUInt16BE(1,8);t.writeUInt16BE(0x8769,10);t.writeUInt16BE(4,12);t.writeUInt32BE(1,14);t.writeUInt32BE(26,18)
  t.writeUInt16BE(1,26);t.writeUInt16BE(0x9011,28);t.writeUInt16BE(2,30);t.writeUInt32BE(7,32);t.writeUInt32BE(44,36)
  t.write('+09:00\0',44,'binary')
  for(const back of [4,7]){
   const big=Buffer.alloc(CHUNK+8192,0x20)
   Buffer.from(' xmp:DateTimeOriginal="2026-06-01T15:30:00Z" ').copy(big,0)
   t.copy(big,CHUNK-back)
   const d=await inspectBuf(big,{failSecondRead:true})
   assert.deepEqual([d.date,d.auto,d.ready,d.rawTime],
     ['',false,false,'2026-06-01T15:30:00Z'],'R-039-I 大端头截断 back='+back+' 读失败不归档')
   const ok=await inspectBuf(big)
   assert.deepEqual([ok.date,ok.tzOffset,ok.auto],['','+09:00',false],'R-039-I 大端头截断 back='+back+' 补全判定')
  }
 }
 { // 普通无 EXIF 照片不误拦：仅 XMP Z 按默认北京时间自动归档
  const big=Buffer.alloc(CHUNK+8192,0x20)
  Buffer.from(' xmp:DateTimeOriginal="2026-06-01T15:30:00Z" ').copy(big,0)
  const d=await inspectBuf(big)
  assert.deepEqual([d.date,d.time,d.tzOffset,d.auto,d.ready],
    ['2026-06-01','23:30','+08:00',true,true],'R-039-I 无 EXIF 不误拦')
 }
 { // 明确时区照片不误拦：头部未补全也不影响明确偏移判定
  const buf=headerCross('2026-06-01T10:00:00+09:00','+09:00',CHUNK,4)
  const d=await inspectBuf(buf,{failSecondRead:true})
  assert.deepEqual([d.date,d.time,d.tzOffset,d.auto,d.ready],
    ['2026-06-01','10:00','+09:00',true,true],'R-039-I 明确时区不误拦')
 }
 { // 块尾随机签名补全后确定非 TIFF 目录：pending 解除，不误拦无 EXIF 照片
  const big=Buffer.alloc(CHUNK+8192,0x20)
  Buffer.from(' xmp:DateTimeOriginal="2026-06-01T15:30:00Z" ').copy(big,0)
  Buffer.from('II*\0','binary').copy(big,CHUNK-4)
  big.writeUInt32LE(8,CHUNK);big.writeUInt16LE(0xffff,CHUNK+4) // 目录条目数不合理
  const d=await inspectBuf(big)
  assert.deepEqual([d.date,d.time,d.tzOffset,d.auto],
    ['2026-06-01','23:30','+08:00',true],'R-039-I 随机签名补全后解除 pending')
 }
 // ===== 读取上限保留：32MiB 上限处截断不自动归档、不读整个大文件 =====
 {
  const LIMIT=32*1024*1024
  const buf=xmpAtCut('2026-06-01T16:30:00Z','-05:00',LIMIT,19)
  const d=await inspectBuf(buf)
  assert.deepEqual([d.date,d.auto],['',false],'上限截断转手动确认不自动归档')
  assert.ok(/部分日期无效|只检查了部分文件/.test(d.report),'上限截断有提示')
 }
 console.log('r039g-review passed')
}
main().catch(e=>{console.error(e);process.exit(1)})
