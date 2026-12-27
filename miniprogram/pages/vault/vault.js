const S=require('../../utils/store'),B=require('../../utils/backup'),V=require('../../utils/vault')
const scope=require('../../utils/localScope')
const originalCloud=()=>scope.key(S.KEY)===S.KEY&&!!require('../../utils/familySync').local()
const Zip=require('../../utils/portableZip')
const api=(name,args)=>new Promise((resolve,reject)=>wx[name]({...args,success:resolve,fail:()=>reject(Error('已取消或微信未能完成操作'))}))
const random=async length=>new Uint8Array((await api('getRandomValues',{length})).randomValues)
Page({
 data:{pw:'',repeat:'',busy:false,msg:'',preview:null},
 onShow(){
   this.visible=true
   try{
     const archives=Object.values(S.load().familyArchives||{})
     const H=require('../../utils/history')
     const lines=archives.flatMap(a=>a.rows.slice().sort((x,y)=>y.ts-x.ts).map(r=>H.date(r.ts)+' '+H.describe([r])[0]).concat(a.sleep?['备份时睡眠中 · '+new Date(a.sleep).toLocaleString()]:[]))
     this.setData({archived:lines})
   }catch(_){this.setData({archived:[]})}
 },
 onHide(){
   if(this.native&&this.job){this.setData({pw:'',repeat:''});return}
   this.reset()
 },
 async external(name,args){
   const ticket=this.native={}
   try{return await api(name,args)}finally{if(this.native===ticket)this.native=null}
 },
 onUnload(){this.reset()},
 reset(){this.native=null;this.setData({archived:[]});this.visible=false;this.job=null;this.pending=null;this.setData({pw:'',repeat:'',preview:null,busy:false})},
 input(e){this.pending=null;this.setData({[e.currentTarget.dataset.k]:e.detail.value,preview:null})},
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
     if(!pw||pw!==repeat)throw Error('请填写两次相同密码')
     const db=S.load(),base=V.fingerprint(db)
     const {payload}=await B.buildFullBackup(db,S.readPhotoBase64)
     payload.meta.family=originalCloud()?await V.familyArchive(alive):null
     payload.meta.created=Date.now()
     const id=Array.from(await random(16),b=>b.toString(16).padStart(2,'0')).join('')
     const set=V.volumes(payload,id)
     for(let i=0;i<set.count;i++){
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
       this.setData({msg:'第 '+(i+1)+' / '+set.count+' 卷，请逐卷发送到文件传输助手并另存。'})
       await this.external('shareFileMessage',{filePath,fileName})
     }finally{try{fs.unlinkSync(filePath)}catch(_){}}
     }
     if(alive()){
       if(payload.meta.family&&V.fingerprint(await V.familyArchive(alive))!==V.fingerprint(payload.meta.family))throw Error('家庭资料已变化，请重新导出')
       V.guard(base);this.setData({pw:'',repeat:'',msg:'已转发 '+set.count+' 卷，尚未验证。请从微信将每卷存入手机「文件」，再从手机发回文件传输助手选回验证。'})}
   })
 },
 pick(){
   return this.run(async alive=>{
     this.pending=null
     const pw=this.data.pw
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
     const identical=sameLocal&&(!p.meta.family||originalCloud()||!!db.familyArchives?.[V.fingerprint(p.meta.family)])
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
     this.setData({pw:'',repeat:'',msg:identical?'已验证，和当前资料完全一致，无需恢复。':safe?'试恢复通过，确认后才会替换本机资料。':'备份可读取，但与本机资料不同。已阻止覆盖，请保留两份资料。',preview:{team:p.meta.family?.rows?.length||0,...V.diff(db,p.db),...info,created:new Date(p.meta.created).toLocaleString(),ready:!!this.pending}})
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
