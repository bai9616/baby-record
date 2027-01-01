const S=require('../../utils/store'),B=require('../../utils/backup'),V=require('../../utils/vault')
const scope=require('../../utils/localScope')
const originalCloud=()=>scope.key(S.KEY)===S.KEY&&!!require('../../utils/familySync').local()
const Zip=require('../../utils/portableZip')
function failure(name,e){
  const reason=String(e?.errMsg||'')
  const code=Number.isInteger(e?.errCode)?'（'+e.errCode+'）':''
  if(name==='getRandomValues')return Error('生成加密材料失败，请升级微信后再试'+code)
  const action=({shareFileMessage:'转发文件',chooseMessageFile:'选择备份',showModal:'显示确认框'})[name]||'微信操作'
  if(/cancel/i.test(reason))return Error('已取消'+action)
  if(/gesture|user tap/i.test(reason))return Error('微信要求手动点击，请再次点转发')
  if(/size|too large|exceed/i.test(reason))return Error(action+'失败，文件大小超出微信限制'+code)
  if(/permission|auth deny/i.test(reason))return Error(action+'失败，微信未授权'+code)
  return Error(action+'失败，请重试'+code)
}
const api=(name,args)=>new Promise((resolve,reject)=>{
  try{wx[name]({...args,success:resolve,fail:e=>reject(failure(name,e))})}
  catch(e){reject(failure(name,e))}
})
async function random(length){
  const bytes=new Uint8Array((await api('getRandomValues',{length})).randomValues)
  if(bytes.length!==length)throw Error('加密材料长度异常，已停止备份')
  return bytes
}
async function supplementArchive(){
  const auth=require('../../utils/session')
  if(!auth.token()||(!auth.selected()&&!require('../../utils/accountMode').familyOnly))return null
  const me=await auth.request('status')
  if(!me.write||!me.scope||!me.supplementV1)return null
  const box=require('../../utils/supplements').state(me.supplementV1)
  return box.rev?{scope:me.scope,box}:null
}
Page({
 data:{pw:'',repeat:'',pwHint:'',busy:false,msg:'',preview:null},
 onShow(){if(require('../../utils/onboarding').secondary())return;
   this.visible=true
   try{
     const archives=Object.values(S.load().familyArchives||{})
     const H=require('../../utils/history')
     const lines=archives.flatMap(a=>a.rows.slice().sort((x,y)=>y.ts-x.ts).map(r=>H.date(r.ts)+' '+H.describe([r])[0]).concat(a.sleep?['备份时睡眠中 · '+new Date(a.sleep).toLocaleString()]:[]))
     for(const a of Object.values(S.load().supplementArchives||{})){
       const box=require('../../utils/supplements').state(a.box)
       for(const p of box.plans)lines.push('🍋 '+p.items.map(x=>x.name+' '+x.qty+x.unit).join(' / ')+' · 每 '+p.every+' 天 · '+p.at)
       for(const r of box.rows)lines.push('🍋 '+H.date(r.ts)+' '+S.fmtTime(r.ts)+' '+r.name+' '+r.qty+r.unit)
     }
     this.setData({archived:lines})
   }catch(_){this.setData({archived:[]})}
 },
 onHide(){
   if(this.native&&this.job){this.setData({pw:'',repeat:'',pwHint:''});return}
   this.reset()
 },
 async external(name,args){
   const ticket=this.native={}
   try{return await api(name,args)}finally{if(this.native===ticket)this.native=null}
 },
 onUnload(){this.reset()},
 waitForTap(filePath,fileName,label,alive){
   return new Promise((resolve,reject)=>{
     this.outgoing={filePath,fileName,alive,resolve,reject}
     this.setData({pw:'',repeat:'',pwHint:'',shareLabel:label,sending:false,msg:'已生成并校验，尚未转发。请点上方按钮发送给文件传输助手。'})
   })
 },
 async shareVolume(){
   const item=this.outgoing
   if(!item||item.sending)return
   if(!item.alive()){this.cancelExport();return}
   item.sending=true
   try{
     // Invoke synchronously from bindtap, before any await or setData.
     const result=this.external('shareFileMessage',{filePath:item.filePath,fileName:item.fileName})
     this.setData({sending:true,msg:'等待微信确认转发…'})
     await result
     if(this.outgoing!==item)return
     this.outgoing=null
     this.setData({shareLabel:'',sending:false,msg:'转发完成，正在核对备份…'})
     item.resolve()
   }catch(e){
     if(this.outgoing!==item)return
     item.sending=false
     this.setData({sending:false,msg:e.message+'。本卷仍在，点转发即可重试。'})
   }
 },
 cancelExport(){
   const item=this.outgoing
   if(!item||item.sending)return
   this.outgoing=null
   this.setData({shareLabel:'',sending:false})
   item.reject(Error('已停止导出，原资料未动。未集齐的分卷不可恢复。'))
 },
 reset(){
   if(this.outgoing)this.outgoing.reject(Error('已离开备份页'))
   this.outgoing=null
   this.setData({shareLabel:'',sending:false})
   this.native=null;this.setData({archived:[]});this.visible=false;this.job=null;this.pending=null;this.setData({pw:'',repeat:'',pwHint:'',preview:null,busy:false})},
 input(e){
   const key=e.currentTarget.dataset.k,value=e.detail.value
   if(this.job||!this.visible||!['pw','repeat'].includes(key)||typeof value!=='string'||this.data[key]===value)return
   this.setPasswords({...this.data,[key]:value})
 },
 setPasswords({pw,repeat}){
   this.pending=null
   const pwHint=!pw?'请输入备份密码':pw.trim().length<10?'密码至少需要 10 个字符':
     !repeat?'已输入密码。导出请再输入一次':pw===repeat?'两次密码一致':'两次密码不一致，请核对'
   this.setData({pw,repeat,pwHint,preview:null,msg:''})
 },
 submitBackup(e){
   if(this.job||!this.visible)return
   const values=e.detail.value
   if(typeof values?.pw!=='string'||typeof values?.repeat!=='string'){
     this.setData({msg:'未读取到密码，请重新输入'});return
   }
   this.setPasswords(values)
   return this.exportFile()
 },
 async run(task){
   if(this.job)return
   const job=this.job={},identity=scope.current(),key=scope.key(S.KEY),alive=()=>this.visible&&this.job===job&&identity===scope.current()&&key===scope.key(S.KEY)
   this.setData({busy:true,msg:'处理中，请保持页面打开',preview:null})
   try{await task(alive)}catch(e){if(alive())this.setData({msg:e.message||'操作失败，请检查空间与文件'})}
   finally{if(this.job===job){if(!alive())this.reset();else{this.job=null;this.setData({busy:false})}}}
 },
 exportFile(){
   return this.run(async alive=>{
     this.pending=null
     const {pw,repeat}=this.data
     if(typeof wx.shareFileMessage!=='function')throw Error('当前微信不支持文件转发，请升级微信')
     if(!pw||pw.trim().length<10||pw!==repeat)throw Error(this.data.pwHint||'请填写两次相同密码')
     const db=S.load(),base=V.fingerprint(db)
     this.setData({msg:'正在收集记录和照片…'})
     const {payload}=await B.buildFullBackup(db,S.readPhotoBase64)
     payload.meta.family=originalCloud()?await V.familyArchive(alive):null
     const sup=await supplementArchive()
     if(sup)payload.meta.supplement=sup
     if(!alive())return
     payload.meta.created=Date.now()
     const id=Array.from(await random(16),b=>b.toString(16).padStart(2,'0')).join('')
     const set=V.volumes(payload,id)
     for(let i=0;i<set.count;i++){
     if(!alive())return
     this.setData({msg:'正在加密第 '+(i+1)+' / '+set.count+' 卷…'})
     const buffer=Zip.pack(await V.encrypt(set.part(i),pw,random))
     if(buffer.byteLength>V.MAX)throw Error('单卷过大，请保留本机资料')
     if(!alive())return
     V.guard(base)
     const fs=wx.getFileSystemManager(),fileName='TinyJar-'+new Date(payload.meta.created).toISOString().slice(0,10)+'-'+id.slice(0,10)+'-'+(i+1)+'-of-'+set.count+'.zip',filePath=wx.env.USER_DATA_PATH+'/'+fileName
     try{
       fs.writeFileSync(filePath,buffer)
       const check=new Uint8Array(fs.readFileSync(filePath)),bytes=new Uint8Array(buffer)
       if(check.length!==bytes.length||!check.every((b,i)=>b===bytes[i]))throw Error('文件写入校验失败')
       V.guard(base)
       await this.waitForTap(filePath,fileName,'转发第 '+(i+1)+' / '+set.count+' 卷',alive)
       if(!alive())return
       V.guard(base)
     }finally{try{fs.unlinkSync(filePath)}catch(_){}}
     }
     if(alive()){
       if(payload.meta.family&&V.fingerprint(await V.familyArchive(alive))!==V.fingerprint(payload.meta.family))throw Error('家庭资料已变化，请重新导出')
       V.guard(base);this.setData({pw:'',repeat:'',pwHint:'',msg:'已转发 '+set.count+' 卷，尚未验证。请从微信将每卷存入手机「文件」，再从手机发回文件传输助手选回验证。'})}
   })
 },
 pick(){
   return this.run(async alive=>{
     this.pending=null
     const pw=this.data.pw
     if(!pw)throw Error('请先在第一个框输入导出时的密码')
     const db=S.load(),base=V.fingerprint(db),take=V.collect()
     let p=null
     while(!p){
     const file=(await this.external('chooseMessageFile',{count:1,type:'file',extension:['zip','tjar']})).tempFiles[0]
     if(!alive())return
     if(!file||!file.size||file.size>V.MAX)throw Error('文件为空或超出 32 MB')
     const part=await V.decrypt(Zip.unpack(wx.getFileSystemManager().readFileSync(file.path)),pw)
     if(!alive())return
     p=take(part)
     if(!p){
       const r=await api('showModal',{title:'继续选择剩余分卷',content:'共 '+part.count+' 卷，刚选中第 '+(part.i+1)+' 卷。缺卷不能恢复。'})
       if(!r.confirm||!alive())throw Error('已取消，未写入')
     }
     }
     await V.stage(p,base,false,alive)
     if(!alive())return
     V.guard(base)
     const sameLocal=base===V.fingerprint(p.db)
     const sup=p.meta.supplement
     if(sup&&!sup.box)throw Error('补剂备份不完整')
     if(sup)require('../../utils/supplements').state(sup.box)
     const sameSup=!sup||!!db.supplementArchives?.[V.fingerprint(sup)]||S.stableStringify(sup)===S.stableStringify(await supplementArchive())
     if(!alive())return
     const identical=sameLocal&&sameSup&&(!p.meta.family||originalCloud()||!!db.familyArchives?.[V.fingerprint(p.meta.family)])
     if(identical){
       const copy=await B.buildFullBackup(db,S.readPhotoBase64)
       B.verifyPhotoManifest(copy.payload)
       if(S.stableStringify(copy.payload.photos)!==S.stableStringify(p.photos))throw Error('照片内容不同，请重新备份')
       if(!alive())return
       V.guard(base)
       if(originalCloud()&&V.fingerprint(await V.familyArchive(alive))!==V.fingerprint(p.meta.family||null))throw Error('云端共同记录已变化，请重新导出')
       V.guard(base)
       wx.setStorageSync(scope.key('tinyjar-verified-v1'),base)
     }
     const safe=sameLocal||!wx.getStorageInfoSync().keys.includes(scope.key(S.KEY))
     const info=B.inspectBackup(p.db)
     this.pending=!identical&&safe?{p,base,sameLocal,identity:scope.current(),key:scope.key(S.KEY)}:null
     this.setData({pw:'',repeat:'',pwHint:'',msg:identical?'已验证，和当前资料完全一致，无需恢复。':safe?'试恢复通过，确认后才会替换本机资料。':'备份可读取，但与本机资料不同。已阻止覆盖，请保留两份资料。',preview:{team:p.meta.family?.rows?.length||0,...V.diff(db,p.db),...info,created:new Date(p.meta.created).toLocaleString(),ready:!!this.pending}})
   })
 },
 restore(){
   const pending=this.pending
   if(!pending)return
   this.pending=null
   return this.run(async alive=>{
     const answer=await api('showModal',{title:'确认替换全部本机资料？',content:'包括档案、设置、记录和照片引用。本机独有记录不会合并。请确保原备份可用。',confirmText:'确认替换'})
     if(!answer.confirm||!alive()){if(alive())this.setData({msg:'已取消，原数据未动'});return}
     if(pending.identity!==scope.current()||pending.key!==scope.key(S.KEY))throw Error('档案已切换，请重新选择备份')
     if(pending.sameLocal){
       V.guard(pending.base)
       const a=pending.p.meta.family
       S.commitLatest(db=>{db.familyArchives={...db.familyArchives,[V.fingerprint(a)]:a}})
     }else await V.stage(pending.p,pending.base,true,alive)
     if(alive()){this.onShow();this.setData({msg:'恢复完成，请核对档案和照片。'})}
   })
 }
})
