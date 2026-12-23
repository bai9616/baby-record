const S=require('../../utils/store'),B=require('../../utils/backup'),V=require('../../utils/vault')
const api=(name,args)=>new Promise((resolve,reject)=>wx[name]({...args,success:resolve,fail:()=>reject(Error('已取消或微信未能完成操作'))}))
const random=async length=>new Uint8Array((await api('getRandomValues',{length})).randomValues)
Page({
 data:{pw:'',repeat:'',busy:false,msg:'',preview:null},
 onShow(){this.visible=true},
 onHide(){this.reset()},
 onUnload(){this.reset()},
 reset(){this.visible=false;this.job=null;this.pending=null;this.setData({pw:'',repeat:'',preview:null,busy:false})},
 input(e){this.pending=null;this.setData({[e.currentTarget.dataset.k]:e.detail.value,preview:null})},
 async run(task){
   if(this.job)return
   const job=this.job={},alive=()=>this.visible&&this.job===job
   this.setData({busy:true,msg:'处理中，请保持页面打开',preview:null})
   try{await task(alive)}catch(e){if(alive())this.setData({msg:e.message||'操作失败，请检查空间与文件'})}
   finally{if(alive()){this.job=null;this.setData({busy:false})}}
 },
 exportFile(){
   return this.run(async alive=>{
     this.pending=null
     const {pw,repeat}=this.data
     if(!pw||pw!==repeat)throw Error('请填写两次相同密码')
     const db=S.load(),base=V.fingerprint(db)
     const {payload}=await B.buildFullBackup(db,S.readPhotoBase64)
     payload.meta.created=Date.now()
     const buffer=await V.seal(payload,pw,random)
     if(!alive())return
     V.guard(base)
     const fs=wx.getFileSystemManager(),fileName='TinyJar-'+S.uid()+'.tjar',filePath=wx.env.USER_DATA_PATH+'/'+fileName
     try{
       fs.writeFileSync(filePath,buffer)
       const check=new Uint8Array(fs.readFileSync(filePath)),bytes=new Uint8Array(buffer)
       if(check.length!==bytes.length||!check.every((b,i)=>b===bytes[i]))throw Error('文件写入校验失败')
       V.guard(base)
       this.setData({msg:'请发送至文件传输助手并独立保存，再选回文件验证。尚未验证。'})
       await api('shareFileMessage',{filePath,fileName})
     }finally{try{fs.unlinkSync(filePath)}catch(_){}}
   })
 },
 pick(){
   return this.run(async alive=>{
     this.pending=null
     const pw=this.data.pw
     const file=(await api('chooseMessageFile',{count:1,type:'file',extension:['tjar']})).tempFiles[0]
     if(!alive())return
     if(!file||!file.size||file.size>V.MAX)throw Error('文件为空或超出 32 MB')
     const db=S.load(),base=V.fingerprint(db)
     const p=await V.open(wx.getFileSystemManager().readFileSync(file.path),pw)
     await V.stage(p,base,false,alive)
     if(!alive())return
     V.guard(base)
     const identical=base===V.fingerprint(p.db)
     if(identical){
       const copy=await B.buildFullBackup(db,S.readPhotoBase64)
       B.verifyPhotoManifest(copy.payload)
       if(S.stableStringify(copy.payload.photos)!==S.stableStringify(p.photos))throw Error('照片内容不同，请重新备份')
       if(!alive())return
       V.guard(base)
       wx.setStorageSync('tinyjar-verified-v1',base)
     }
     const safe=wx.getStorageSync('tinyjar-verified-v1')===base||!wx.getStorageInfoSync().keys.includes(S.KEY)
     const info=B.inspectBackup(p.db)
     this.pending=!identical&&safe?{p,base}:null
     this.setData({pw:'',repeat:'',msg:identical?'已验证，和当前资料完全一致，无需恢复。':safe?'试恢复通过，确认后才会替换本机资料。':'请先导出本机完整备份并选回验证，再选择目标文件。',preview:{...V.diff(db,p.db),...info,created:new Date(p.meta.created).toLocaleString(),ready:!!this.pending}})
   })
 },
 restore(){
   const pending=this.pending
   if(!pending)return
   this.pending=null
   return this.run(async alive=>{
     const answer=await api('showModal',{title:'确认替换全部本机资料？',content:'包括档案、设置、记录和照片引用。本机独有记录不会合并。请确保原备份可用。',confirmText:'确认替换'})
     if(!answer.confirm||!alive()){if(alive())this.setData({msg:'已取消，原数据未动'});return}
     await V.stage(pending.p,pending.base,true,alive)
     if(alive())this.setData({msg:'恢复完成，请核对档案和照片。'})
   })
 }
})
