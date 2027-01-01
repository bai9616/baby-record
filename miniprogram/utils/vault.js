const S=require('./store'), B=require('./backup')
const {gcm,pbkdf2Async,sha256}=require('./vendor/vault')
const MAX=32*1024*1024
const ascii=s=>Uint8Array.from(s,c=>c.charCodeAt(0))
const header=ascii('TinyJar-Full-1')
function fingerprint(db){return Array.from(sha256(encode(S.stableStringify(db)))).join('-')}
function encode(s){
  const text=s.replace(/[^\x00-\x7f]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
  if(text.length>MAX-64)throw Error('超过单文件 32 MB 限制，未生成完整备份')
  const out=new Uint8Array(text.length)
  for(let i=0;i<text.length;i++)out[i]=text.charCodeAt(i)
  return out
}
function decode(bytes){
  const pieces=[]
  for(let i=0;i<bytes.length;i+=8192)pieces.push(String.fromCharCode(...bytes.subarray(i,i+8192)))
  return JSON.parse(pieces.join(''))
}
async function key(password,salt){
  if(typeof password!=='string'||password.trim().length<10||password.length>128)throw Error('密码需 10 至 128 个字符')
  return pbkdf2Async(sha256,encode(JSON.stringify(password)),salt,{c:600000,dkLen:32,asyncTick:8})
}
async function encrypt(payload,password,random){
  const bytes=encode(JSON.stringify(payload)),seed=await random(28)
  if(seed.length!==28)throw Error('随机数不可用')
  const k=await key(password,seed.slice(0,16))
  try{
    const body=gcm(k,seed.slice(16),header).encrypt(bytes)
    const out=new Uint8Array(header.length+28+body.length)
    out.set(header);out.set(seed,header.length);out.set(body,header.length+28)
    return out.buffer
  }finally{k.fill(0)}
}
async function decrypt(buffer,password){
  const raw=new Uint8Array(buffer),n=header.length
  if(raw.length>MAX||raw.length<n+44||!header.every((b,i)=>raw[i]===b))throw Error('文件无效或版本不支持')
  const k=await key(password,raw.slice(n,n+16))
  let p
  try{p=decode(gcm(k,raw.slice(n+16,n+28),header).decrypt(raw.slice(n+28)))}
  catch(_){throw Error('密码不正确或备份文件损坏')}
  finally{k.fill(0)}
  return p
}
function checked(p){
  S.assertDbShape(p.db)
  B.verifyPhotoManifest(p)
  return p
}
async function seal(p,pw,random){return encrypt(checked(p),pw,random)}
async function open(buf,pw){return checked(await decrypt(buf,pw))}
function volumes(payload,id,size=8*1024*1024){
  checked(payload)
  const text=JSON.stringify(payload).replace(/[^\x00-\x7f]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
  const count=Math.ceil(text.length/size)
  if(count>100)throw Error('超出分卷数量上限，请保留原机资料')
  return {count,part:i=>({format:'TJ2',id,count,i,text:text.slice(i*size,(i+1)*size)})}
}
function collect(){
  let id,count,parts=[],read=0
  return p=>{
    if(p?.format!=='TJ2'){
      if(read)throw Error('不同备份不能混用')
      return checked(p)
    }
    if(!Number.isInteger(p.count)||p.count<1||p.count>100||!Number.isInteger(p.i)||p.i<0||p.i>=p.count||typeof p.text!=='string'||!p.id)throw Error('分卷无效')
    if(!read){id=p.id;count=p.count}
    if(p.id!==id||p.count!==count||parts[p.i]!==undefined)throw Error('分卷重复或来自不同备份')
    parts[p.i]=p.text
    if(++read===count)return checked(JSON.parse(parts.join('')))
    return null
  }
}
function diff(a,b){
  const old=new Map(a.records.map(r=>[r.id,r]))
  let added=0,same=0,conflict=0
  for(const r of b.records){
    if(!old.has(r.id))added++
    else if(S.stableStringify(old.get(r.id))===S.stableStringify(r))same++
    else conflict++
    old.delete(r.id)
  }
  return {added,same,conflict,missing:old.size}
}
function guard(base){
  if(fingerprint(S.load())!==base)throw Error('本机数据已变化，请重新校验')
}
async function familyArchive(alive){
  const F=require('./familySync'),token=F.local()
  if(!token)return null
  const state=await F.call('archive',{token})
  const {epoch,rev,days,sleep}=state
  if(!Array.isArray(days)||!epoch)throw Error('云端暂不支持完整备份')
  const rows=[]
  for(const day of days){
    if(!alive()||token!==F.local())throw Error('共享状态变化')
    const part=await F.call('archive',{token,epoch,rev,day})
    rows.push(...part.rows)
  }
  await F.call('archive',{token,epoch,rev})
  return {rows,sleep,rev}
}
async function stage(payload,base,commit,alive){
  B.verifyPhotoManifest(payload)
  guard(base)
  const temp=[]
  try{
    await B.restoreBackup(payload,{
      uid:S.uid,decodeImage:B.wxImageDecoder(wx),
      async writePhoto(id,data){
        if(!alive())throw Error('已取消')
        const path=await S.writePhotoBase64(id,data)
        temp.push(path)
        if(await S.readPhotoBase64(path)!==data)throw Error('照片回读不一致')
        return path
      },
      cleanup:async()=>{},
      commit(db){
        if(!alive())throw Error('已取消')
        guard(base)
        if(commit){
          if(require('./familySync').local())throw Error('请先停止本机家庭共享再恢复')
          if(payload.meta?.family){
            const a=payload.meta.family
            if(!Array.isArray(a.rows))throw Error('家庭档案损坏')
            db.familyArchives={...db.familyArchives,[fingerprint(a)]:a}
          }
          require('./supplementClient').protectRestore(db,S.load())
          if(payload.meta?.supplement){
            const a=payload.meta.supplement
            require('./supplements').state(a.box)
            db.supplementArchives={...db.supplementArchives,[fingerprint(a)]:a}
          }
          S.save(db)
          temp.length=0
        }
      }
    })
  }finally{for(const p of temp)await S.deletePhotoFile(p).catch(()=>{})}
}
module.exports={familyArchive,encrypt,decrypt,volumes,collect,MAX,open,seal,diff,stage,fingerprint,guard}
