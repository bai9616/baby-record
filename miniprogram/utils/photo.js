// 第 39 项拍摄当地日期优先：明确偏移保留当地日期（不换算到设备时区）；
// Z 时间优先已知拍摄时区（EXIF OffsetTimeOriginal），未知默认北京时间；
// 无偏移按相机墙钟。原始时间与偏移保留在 raw/offset 供手动纠正，不迁移旧数据。
function stamp(raw,today,knownOffset) {
  const s=String(raw||'').trim()
  const m=s.match(/^(\d{4})[:-](\d\d)[:-](\d\d)(?:[T ]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,9}))?)?)?\s*(Z|[+-]\d\d:?\d\d)?$/)
  if(!m)return null
  const wall=m.slice(1,4).join('-')
  if(wall<'1900-01-01'||new Date(Date.UTC(+m[1],m[2]-1,+m[3])).toISOString().slice(0,10)!==wall)return null
  const time=m[4]?m[4]+':'+m[5]:''
  const off=m[8]||''
  if(off&&off!=='Z'){const d=off.replace(':','');if(+d.slice(1,3)>14||+d.slice(3,5)>59)return null}
  let date=wall,outTime=time,offset=off
  if(off==='Z'&&time){
    const known=/^[+-](?:0\d|1[0-4]):?[0-5]\d$/.test(knownOffset||'')?knownOffset:'+08:00'
    const sign=known[0]==='-'?-1:1,digits=known.replace(':','')
    const mins=sign*(+digits.slice(1,3)*60+ +digits.slice(3,5))
    const utc=Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0))+mins*6e4
    const d=new Date(utc),pad=n=>String(n).padStart(2,'0')
    date=d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())
    outTime=pad(d.getUTCHours())+':'+pad(d.getUTCMinutes())
    offset=known
  }
  if(date>today)return null
  return {date,time:outTime,raw:s,offset}
}
// File picker names and suffixes can be rewritten by WeChat. Inspect magic bytes first.
function format(buf){
  const b=new Uint8Array(buf,0,Math.min(buf.byteLength,128))
  if(b[0]===255&&b[1]===216&&b[2]===255)return 'JPEG'
  const s=String.fromCharCode(...b)
  if(s.startsWith('\x89PNG\r\n\x1a\n')&&s.slice(12,16)==='IHDR')return 'PNG'
  if(s.startsWith('RIFF')&&s.slice(8,12)==='WEBP'&&/^VP8[ LX]$/.test(s.slice(12,16)))return 'WebP'
  if(b.length>=16&&s.slice(4,8)==='ftyp'){
    // MP4/MOV share this box with HEIF, so only accept image brands.
    const end=Math.min(b.length,new DataView(buf).getUint32(0))
    const brand=s.slice(8,12)
    if(end>=16&&/^(heic|heix|hevc|hevx|heim|heis|hevm|hevs)$/.test(brand))return 'HEIC'
    if(end>=16&&/^(mif1|msf1|heif)$/.test(brand)){
      for(let i=16;i+4<=end;i+=4){
        if(/^(heic|heix|hevc|hevx)$/.test(s.slice(i,i+4)))return 'HEIC'
      }
      return 'HEIF'
    }
  }
  return '未知格式'
}
// D-42a 结构完整性：走完整文件段/块结构，截断（无 EOI/IEND、段长越界）判损坏。
// 与备份恢复的严格校验不同，导入允许 EOI/IEND 后有尾随元数据（部分相机/软件会追加），
// 只要求图像本体完整到达结束标记；能否真正显示再由下方解码检查确认。
function completeJpeg(b){
  if(b.length<4||b[0]!==255||b[1]!==216)return false
  let i=2,sawSof=false,sawSos=false
  while(i<b.length){
    if(b[i]!==255)return false
    let marker=b[i+1]
    while(marker===255){i++;marker=b[i+1]}
    if(marker===0xd9)return sawSof&&sawSos
    if(marker===0x01||(marker>=0xd0&&marker<=0xd7)){i+=2;continue}
    if(i+4>b.length)return false
    const len=(b[i+2]<<8)|b[i+3]
    if(len<2||i+2+len>b.length)return false
    if(marker>=0xc0&&marker<=0xcf&&marker!==0xc4&&marker!==0xc8&&marker!==0xcc)sawSof=true
    i+=2+len
    if(marker===0xda){
      sawSos=true
      while(i<b.length){
        if(b[i]!==255){i++;continue}
        const m2=b[i+1]
        if(m2===0x00||(m2>=0xd0&&m2<=0xd7)){i+=2;continue}
        break
      }
    }
  }
  return false
}
function completePng(b){
  const sig=[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]
  if(b.length<8||sig.some((v,i)=>b[i]!==v))return false
  let i=8,sawIhdr=false,sawIdat=false
  while(i+8<=b.length){
    const len=(b[i]*16777216)+(b[i+1]<<16)+(b[i+2]<<8)+b[i+3]
    const type=String.fromCharCode(b[i+4],b[i+5],b[i+6],b[i+7])
    if(i+12+len>b.length)return false
    if(!sawIhdr&&type!=='IHDR')return false
    if(type==='IHDR')sawIhdr=true
    if(type==='IDAT')sawIdat=true
    i+=12+len
    if(type==='IEND')return sawIhdr&&sawIdat
  }
  return false
}
function completeWebp(b){
  if(b.length<20)return false
  const tag=(o,n)=>String.fromCharCode(...b.subarray(o,o+n))
  if(tag(0,4)!=='RIFF'||tag(8,4)!=='WEBP')return false
  const riffSize=b[4]|(b[5]<<8)|(b[6]<<16)|(b[7]*16777216)
  if(riffSize>b.length-8)return false // 声明长度超过实际：截断
  const end=8+riffSize
  let i=12,sawImage=false
  while(i+8<=end){
    const type=tag(i,4)
    const len=b[i+4]|(b[i+5]<<8)|(b[i+6]<<16)|(b[i+7]*16777216)
    if(i+8+len>end)return false
    if(type==='VP8 '||type==='VP8L'||type==='VP8X')sawImage=true
    i+=8+len+(len%2)
  }
  return sawImage
}
// D-41/42 HEIC/HEIF 完整性：走 ISOBMFF 顶层 box 结构。仅 ftyp 文件头（如 24 字节）
// 无 meta/mdat 判损坏；box 声明长度越过文件尾（截断）判损坏；mdat 须有实际载荷。
// 不强制 getImageInfo 解码（部分机型 HEIC 支持不一，避免误拦真图），结构完整即放行，
// 保存时 canvas 解码再兜底。bytes 为已读部分，size 为文件总长（大文件只读头部时
// 仅核对已读范围内 box 头，mdat 载荷以总长与声明长度核对）。
function completeHeif(b,size){
  const total=size||b.length
  if(total<32||b.length<16)return false
  const tag=(o,n)=>String.fromCharCode(...b.subarray(o,o+n))
  let i=0,sawFtyp=false,sawMeta=false,sawMdat=false
  while(i+8<=b.length){
    let len=(b[i]*16777216)+(b[i+1]<<16)+(b[i+2]<<8)+b[i+3]
    const type=tag(i+4,4);let head=8
    if(len===1){ // 64 位 largesize
      if(i+16>b.length)return false
      const hi=(b[i+8]*16777216)+(b[i+9]<<16)+(b[i+10]<<8)+b[i+11]
      const lo=(b[i+12]*16777216)+(b[i+13]<<16)+(b[i+14]<<8)+b[i+15]
      if(hi>0)return false // 超大 box 与照片不符，按损坏处理
      len=lo;head=16
    }else if(len===0){len=total-i} // box 延伸到文件尾（常见于 mdat）
    if(len<head)return false
    if(i+len>total)return false // 声明长度越过文件尾：截断
    if(!sawFtyp&&type!=='ftyp')return false
    if(type==='ftyp')sawFtyp=true
    if(type==='meta')sawMeta=true
    if(type==='mdat'){if(len<=head)return false;sawMdat=true}
    if(i+len>b.length)break // 大文件头部已核到此 box，剩余载荷以总长核对通过
    i+=len
    if(i>=total)break
  }
  return sawFtyp&&sawMeta&&sawMdat
}
function decodeOk(path){
  // 实际解码确认能显示；环境无 getImageInfo 时跳过（结构完整性已查），真机微信恒有此接口
  if(typeof wx==='undefined'||typeof wx.getImageInfo!=='function')return Promise.resolve(true)
  return new Promise(resolve=>{
    let done=false
    const timer=setTimeout(()=>finish(false),10000)
    const finish=v=>{if(!done){done=true;clearTimeout(timer);resolve(v)}}
    try{
      wx.getImageInfo({src:path,
        success:r=>finish(!!(r&&r.width>0&&r.height>0)),
        fail:()=>finish(false)})
    }catch(_){finish(false)}
  })
}
// 三入口（相册/聊天/文件）统一内容与解码检查（D-41/D-42a）：
// 返回 '' 放行；'unsupported' 魔数未知（伪装图）；'corrupt' 截断/解码失败；'unreadable' 读不到。
// HEIC/HEIF 查 ISOBMFF box 完整性（纯文件头/截断判损坏），不强制解码以免误拦真图。
async function checkFile(f){
  const path=f.tempFilePath||f.path
  if(!path)return 'unreadable'
  try{
    let size=Number(f.size)||0
    if(!size){try{size=Number((await fileCall('stat',{path})).stats.size)||0}catch(_){}}
    const {data:head}=await fileCall('readFile',{filePath:path,position:0,length:size?Math.min(size,128):128})
    if(!head||!head.byteLength)return 'unreadable'
    const kind=format(head)
    if(kind==='未知格式')return 'unsupported'
    if(kind==='JPEG'||kind==='PNG'||kind==='WebP'){
      const limit=32*1024*1024
      if(!size||size<=limit){
        const {data:full}=await fileCall('readFile',{filePath:path,position:0,length:size||limit})
        if(!full||!full.byteLength)return 'unreadable'
        const bytes=new Uint8Array(full)
        if(size&&bytes.length<size)return 'corrupt' // 实际读到的比声明短：截断
        const complete=kind==='JPEG'?completeJpeg(bytes):kind==='PNG'?completePng(bytes):completeWebp(bytes)
        if(!complete)return 'corrupt'
      }
      if(!(await decodeOk(path)))return 'corrupt'
    }
    if(kind==='HEIC'||kind==='HEIF'){
      const limit=32*1024*1024
      const want=size&&size<=limit?size:Math.min(size||limit,1024*1024)
      const {data:full}=await fileCall('readFile',{filePath:path,position:0,length:want})
      if(!full||!full.byteLength)return 'unreadable'
      const bytes=new Uint8Array(full)
      if(size&&size<=limit&&bytes.length<size)return 'corrupt'
      if(!completeHeif(bytes,size||bytes.length))return 'corrupt'
    }
    return ''
  } catch(_){return 'unreadable'}
}
// more=true 表示本块之后还有未读字节（分块读取）：贴着块尾结束的字段
// 可能是被读取块截断的半截值，不得当完整值采集抢占后续重叠扫描的
// 完整值（R-039-G）；先记 pending，重叠块读到完整值后清除。读到
// 上限/读失败仍未补全的 pending 由 finalize 标 invalid 转手动确认，
// 绝不拿半截值自动归档。readMeta 整段传入，more=false，块尾即文件尾。
function scan(buffer,today,out,more) {
  const v=new DataView(buffer), end=v.byteLength, bytes=new Uint8Array(buffer)
  // JPEG APP13 IPTC IIM record 2:55 / 2:60. Only suggest a date, never
  // auto-publish or substitute a file modification timestamp.
  if(bytes[0]===255&&bytes[1]===216){
    for(let pos=2;pos+4<=end&&bytes[pos]===255;){
      const marker=bytes[pos+1],len=v.getUint16(pos+2),stop=pos+2+len
      if(marker===218||len<2||stop>end)break
      if(marker===237){
        let date='',time=''
        for(let j=pos+4;j+5<=stop;j++){
          if(bytes[j]!==28||bytes[j+1]!==2)continue
          const n=v.getUint16(j+3)
          if(j+5+n>stop||n>11)continue
          const value=String.fromCharCode(...bytes.subarray(j+5,j+5+n))
          if(bytes[j+2]===55&&/^\d{8}$/.test(value))date=value.slice(0,4)+'-'+value.slice(4,6)+'-'+value.slice(6)
          if(bytes[j+2]===60&&/^\d{6}([+-]\d{4})?$/.test(value))time=' '+value.slice(0,2)+':'+value.slice(2,4)+':'+value.slice(4)
        }
        if(date)out.iptc=stamp(date+time,today)
      }
      pos=stop
    }
  }
  // Read small windows around tag names. No dependency on WebView TextDecoder.
  for(let base=0;base+8<=end;base++){
    const sig=v.getUint32(base)
    if(sig===0x44617465||sig===0x43726561||sig===0x4d6f6469){
      const raw=String.fromCharCode(...bytes.subarray(base,base+100))
      // 第五轮 P1：完整捕获毫秒与 Z/正负偏移，禁止在 . / Z / + / - 处提前截断
      const m=raw.match(/^(DateTimeOriginal|CreateDate|DateCreated|ModifyDate)\s*(?:=\s*["']|>)\s*(\d{4}[-:]\d\d[-:]\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d{1,9})?)?)?(?:Z|[+-]\d\d:?\d\d)?)(?=[<"'\s]|$)/)
      if(m){
        const key={DateTimeOriginal:'xmp',CreateDate:'created',DateCreated:'created',ModifyDate:'modified'}[m[1]]
        out.hasXmp=true
        // 第六轮 R-039-F：扫描阶段只采集原始值，不用临时时区判定/丢弃，
        // EXIF OffsetTimeOriginal 可能在 XMP 之后才出现，顺序不得影响结果。
        out.raws=out.raws||{}
        if(!out.raws[key]){
          // 匹配贴到块尾且后面还有数据：真实字段结束与块截断无法区分
          // （如 Z/偏移/毫秒正好在下一块），暂存 pending 等重叠扫描补全。
          if(more&&base+m[0].length>=end){out.pending=out.pending||{};out.pending[key]=m[2]}
          else{out.raws[key]=m[2];if(out.pending)delete out.pending[key]}
        }
      }
    }
    if(sig!==0x49492a00 && sig!==0x4d4d002a)continue
    out.tiff=true
    try {
      const le=sig===0x49492a00
      const u16=i=>v.getUint16(base+i,le),u32=i=>v.getUint32(base+i,le)
      const dir=i=>{
        const count=u16(i),out={}
        if(count>512 || i+2+12*count>end-base)throw Error('directory')
        for(let j=0;j<count;j++){const k=i+2+12*j;out[u16(k)]=k+8}
        return out
      }
      // 目录本身跨块（条目数合理但读不全）才记 pending，随机签名不误拦
      const dirCross=i=>{try{const c=u16(i);return c<=512&&i+2+12*c>end-base}catch(_){return true}}
      const d=dir(u32(4));delete out.pendingTiff
      // Some exports flatten DateTimeOriginal into IFD0. Never infer it from
      // TIFF DateTime (0x0132), which can be the last edit.
      if(!d[0x8769]&&d[0x9003]){
        const k=d[0x9003],start=base+u32(k)
        if(u16(k-6)===2&&u32(k-4)===20&&start>=base+8&&start+20<=end&&bytes[start+19]===0){
          const raw=String.fromCharCode(...bytes.subarray(start,start+19))
          if(/^\d{4}:\d\d:\d\d \d\d:\d\d:\d\d$/.test(raw)&&stamp(raw,today)){
            out.exif=true
            out.flatOriginal=raw
          }
        }
      }
      if(d[0x8769]||d[0x8825])out.exif=true
      if(d[0x8769])try{
        const e=dir(u32(d[0x8769]));delete out.pendingExif
        out.exifDirectory=true
        if(e[0x9003])out.originalTag=true
        // EXIF 字符串跨块时同样不得采集半截值抢占重叠扫描的完整值。
        // 偏移跨块未补全（读失败/到上限）必须记 pending（R-039-H）：否则
        // finalize 会拿默认北京时间判定 Z 时间并错误自动归档。完整读到后解除。
        if(e[0x9011]&&!out.offset){
          const start=base+u32(e[0x9011])
          if(start+6>end)out.pendingOffset=String.fromCharCode(...bytes.subarray(Math.min(start,end),end)).replace(/\0.*$/,'')
          else{out.offset=String.fromCharCode(...bytes.subarray(start,start+6)).replace(/\0.*$/,'');delete out.pendingOffset}
        }
        for(const [tag,key] of [[0x9003,'original'],[0x9004,'digitized']]){
          out.raws=out.raws||{}
          if(!e[tag]||out.raws[key])continue
          if(more&&base+u32(e[tag])+19>end){out.pending=out.pending||{};out.pending[key]=String.fromCharCode(...bytes.subarray(base+u32(e[tag]),end)).replace(/\0.*$/,'');continue}
          out.raws[key]=String.fromCharCode(...bytes.subarray(base+u32(e[tag]),base+u32(e[tag])+19)).replace(/\0.*$/,'')
          if(out.pending)delete out.pending[key]
        }
      }catch(_){if(dirCross(u32(d[0x8769]))){out.pendingExif=true;if(!more)out.invalid=true}else delete out.pendingExif}
      if(d[0x8825])try {
        const g=dir(u32(d[0x8825]))
        const coord=k=>{
          const p=u32(g[k]),q=i=>u32(p+i)/u32(p+i+4)
          const ref=String.fromCharCode(v.getUint8(base+g[k-1]))
          if(!(k===2?'NS':'EW').includes(ref))throw Error('ref')
          return (q(0)+q(8)/60+q(16)/3600)*('SW'.includes(ref)?-1:1)
        }
        const lat=coord(2),lng=coord(4)
        if(Math.abs(lat)<=90 && Math.abs(lng)<=180)out.gps=lat.toFixed(5)+', '+lng.toFixed(5)
      } catch (_) {}
    } catch (_) {try{const le2=sig===0x49492a00,off=v.getUint32(base+4,le2);let cross;try{const c=v.getUint16(base+off,le2);cross=c<=512&&off+2+12*c>end-base}catch(__){cross=true}if(cross)out.pendingTiff=true;else delete out.pendingTiff}catch(__){}}
  }
  // R-039-I：TIFF 签名贴在块尾、8 字节头部未完整时上面的循环（base+8<=end）
  // 会整体漏掉该签名，EXIF 时区未知却按默认北京时间自动归档。可识别签名
  // （含 3 字节签名头 II*/MM\0）但头部不全时记 pendingTiff：重叠扫描补全
  // 后由目录解析成功（或确定非目录跨块）解除；读失败/到上限未补全时
  // finalize 禁止 Z 时间默认时区自动归档。明确偏移/墙钟不受影响，
  // 无签名普通照片不触发。
  for(let remain=7;remain>=3;remain--){
    const base=end-remain
    if(base<0)continue
    const head=String.fromCharCode(...bytes.subarray(base,base+Math.min(4,remain)))
    if(head==='II*\0'||head==='MM\0*'||head==='II*'||head==='MM\0'){
      out.tiff=true;out.pendingTiff=true;break
    }
  }
}
// 第六轮 R-039-F：原始元数据采集（scan）与时区解析/最终日期校验（finalize）分离。
// 全部块扫完后才用最终已知时区统一判定：已知时区重算不合法（未来/非法）时
// 不保留任何临时默认结果；readMeta 与 inspect 共用此判定，顺序无关。
function finalize(fields,today){
  const raws=fields.raws||{}
  if(!raws.original&&fields.flatOriginal&&!fields.pendingExif&&!fields.pendingTiff&&!fields.pending?.original)raws.original=fields.flatOriginal
  // 块边界截断后始终未补全（读到上限/读失败）：半截值不参与判定，
  // 标 invalid 转手动确认，pending 原始片段仅供展示核对。
  for(const key of Object.keys(fields.pending||{}))if(!raws[key])fields.invalid=true
  // R-039-H：EXIF 偏移（或含偏移的目录）跨块未补全时，拍摄时区未知，
  // Z 时间禁止按默认北京时间判定/自动归档，保留原始值转手动确认；
  // 明确偏移与墙钟时间不依赖 EXIF 偏移，不受影响。
  const tzPending=!fields.offset&&(fields.pendingOffset!==undefined||fields.pendingExif||fields.pendingTiff)
  for(const key of ['original','xmp','digitized','created','modified']){
    if(!raws[key])continue
    if(tzPending&&/Z$/i.test(String(raws[key]).trim())){
      delete fields[key];fields.invalid=true
      fields.tzBlockedKeys=fields.tzBlockedKeys||[];fields.tzBlockedKeys.push(key)
      if(!fields.tzBlocked)fields.tzBlocked=raws[key]
      continue
    }
    const value=stamp(raws[key],today,fields.offset)
    if(value&&((key!=='original'&&key!=='digitized')||value.time))fields[key]=value
    else{delete fields[key];fields.invalid=true}
  }
  return fields
}
function readMeta(buffer,today){
  const fields={}
  scan(buffer,today,fields)
  finalize(fields,today)
  const meta={...(fields.original||fields.xmp||{})}
  if(fields.gps)meta.gps=fields.gps
  return meta
}
function fileCall(op,options){
  const fs=wx.getFileSystemManager()
  return new Promise((resolve,reject)=>fs[op]({...options,success:resolve,fail:reject}))
}
function filenameDate(name,today){
  const m=String(name||'').match(/(?:^|\D)((?:19|20)\d{2})[-_]?(\d\d)[-_]?(\d\d)(?!\d)/)
  return m?stamp(m.slice(1,4).join('-'),today):null
}
const show=d=>d?(d.date+' '+d.time).trim():'未读到'
async function inspect(f,today,source) {
  const path=f.tempFilePath
  let fields={}
  let hash='',size=Number(f.size)||0,kind='未知格式',scanned=0,failed=false
  try{
    const stat=await fileCall('getFileInfo',{filePath:path,digestAlgorithm:'sha1'})
    hash=stat.digest||''
    size=Number(stat.size)||size
  }catch(_){}
  // Scan sequential chunks with overlap for TIFF directories crossing a read boundary.
  const chunk=4*1024*1024,limit=32*1024*1024
  try{
    if(!size){
      const stat=await fileCall('stat',{path})
      size=Number(stat.stats.size)||0
    }
  }catch(_){}
  try{
    do{
      const position=scanned?scanned-65536:0
      const opts={filePath:path}
      if(size)Object.assign(opts,{position,length:Math.min(chunk,size-position,limit-position)})
      const {data}=await fileCall('readFile',opts)
      if(!data||!data.byteLength||position+data.byteLength<=scanned)throw Error('read')
      if(!scanned)kind=format(data)
      if(!size)size=data.byteLength
      scan(data,today,fields,position+data.byteLength<size)
      scanned=position+data.byteLength
      if(fields.raws&&fields.raws.original&&fields.gps)break
    }while(scanned<size&&scanned<limit&&scanned>=65536)
  }catch(_){failed=true}
  // HEIF metadata can straddle a read boundary with offsets beyond the
  // overlap. Only retry a bounded, complete file, never a truncated prefix.
  if(size>0&&size<=16*1024*1024&&(failed||fields.pendingExif||fields.pendingTiff||
      fields.pendingOffset!==undefined||fields.pending?.original!==undefined)){
    try{
      const {data}=await fileCall('readFile',{filePath:path})
      if(data&&data.byteLength===size){
        const complete={}
        scan(data,today,complete,false)
        fields=complete
        kind=format(data)
        scanned=size
        failed=false
      }
    }catch(_){}
  }
  finalize(fields,today)
  const named=filenameDate(f.name,today)
  const candidates=[['EXIF 拍摄时间',fields.original],['XMP 拍摄时间',fields.xmp],
    ['IPTC 日期待确认',fields.iptc],['数字化时间',fields.digitized],['创建日期',fields.created],['文件名日期',named]]
  const idx=candidates.findIndex(pair=>pair[1])
  const [label,picked]=candidates[idx]||['未识别日期',{}]
  let auto=idx===0||idx===1
  // 未补全的更高优先级原始值/时区（R-039-H）不得仅提示异常却仍自动归档：
  // 降为手动确认，候选日期仅作参考展示。
  const order=['original','xmp','digitized','created']
  if(auto&&order.slice(0,idx).some(k=>(fields.pending&&fields.pending[k]&&!(fields.raws&&fields.raws[k]))||(fields.tzBlockedKeys||[]).includes(k)))auto=false
  const notes=[]
  if(fields.tzBlocked&&!auto)notes.push('拍摄时区信息不完整，请手选日期确认')
  if(!auto)notes.push(idx<0?'未读到拍摄日期，请手选日期':'只有参考日期，请核对后确认')
  if(idx<0&&!failed&&scanned===size&&!fields.invalid&&source==='相册')notes.push('可改选以文件形式收到的原图，或手动指定日期')
  if(fields.modified)notes.push('已忽略修改时间')
  if(fields.invalid)notes.push('部分日期无效、超出今天或字段不完整')
  if(failed)notes.push('文件读取失败或中断，可改用原文件重试')
  else if(scanned<size&&!fields.original)notes.push('只检查了部分文件')
  if(!hash)notes.push('未取得摘要，无法查重')
  if(!scanned)kind='无法读取'
  const report=[
    source+' · '+kind+' · 已读 '+scanned+'/'+(size||'未知')+' 字节',
    'EXIF '+(fields.exif?'已检测':fields.tiff?'仅检测到 TIFF 头':'未检测到')+' · GPS '+(fields.gps?'已读到':'未读到'),
    'EXIF 拍摄时间 '+show(fields.original),'XMP 拍摄时间 '+show(fields.xmp),
    ...(fields.exifDirectory&&!fields.original?['拍摄标签 0x9003 '+(fields.originalTag?'存在但无法解析':'未提供')]:[]),
    ...(fields.iptc?['IPTC 日期 '+show(fields.iptc)]:[]),
    '数字化时间 '+show(fields.digitized),'创建日期 '+show(fields.created),
    '文件名日期 '+show(named),'判定结果 '+label,...notes
  ].join('\n')
  return {path,hash,date:picked.date||'',time:(auto||picked===fields.iptc)?picked.time:'',rawTime:(!auto&&fields.tzBlocked)||picked.raw||(fields.raws&&(fields.raws.original||fields.raws.xmp))||(fields.pending&&(fields.pending.original||fields.pending.xmp))||'',tzOffset:(!auto&&fields.tzBlocked)?'':picked.offset||fields.offset||'',auto,ready:auto,label,report,
    gps:fields.gps||'',keep:false,place:'',story:'',shared:false}
}
// A new JPEG contains pixels only, never the original GPS/EXIF block.
async function savePixels(path,id) {
  const canvas=await new Promise((ok,no)=>wx.createSelectorQuery().select('#pixels').node().exec(a=>a[0]?.node?ok(a[0].node):no(Error('canvas'))))
  const img=canvas.createImage()
  await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=path})
  const ratio=Math.min(1,1600/Math.max(img.width,img.height))
  canvas.width=Math.max(1,Math.round(img.width*ratio))
  canvas.height=Math.max(1,Math.round(img.height*ratio))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  const file=await new Promise((ok,no)=>wx.canvasToTempFilePath({canvas,fileType:'jpg',quality:0.84,success:ok,fail:no}))
  canvas.width=canvas.height=1
  const dir=wx.env.USER_DATA_PATH+'/photos'
  try{wx.getFileSystemManager().mkdirSync(dir,true)}catch(_){}
  const dest=dir+'/'+id+'.jpg'
  await fileCall('copyFile',{srcPath:file.tempFilePath,destPath:dest})
  return dest
}
module.exports={readMeta,inspect,savePixels,checkFile,stamp}
