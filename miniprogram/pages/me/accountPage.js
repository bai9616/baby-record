const auth=require('../../utils/session')
const local=require('../../utils/localScope')
function resetViews(){
  if(typeof wx.reLaunch==='function')wx.reLaunch({url:'/pages/me/me'})
}
const {call}=auth
const empty = {familyHeadline:'',previewAvailable:false,pendingCount:0,feedbackOpen:false,feedbackText:'',copying:false,familyTitle:"",familyCount:0,details:false,profile:null,editing:false,nickname:'',avatar:'',busy:false,error:'',security:false,checking:false,pending:[]}
module.exports = {
  data:{...empty,restoring:!!auth.stored(),accountMode:true,dualFamily:!!require('../../utils/accountMode').dual,avatars:['🌱','🌻','🍊','🐳','🐻','🐰']},
  async previewAccess(op){
    const session=auth.token()
    if(!session||!this.active||this.previewBusy)return
    this.previewBusy=true
    try{
      const {result}=await wx.cloud.callFunction({name:'previewToken',config:{env:require('../../utils/accountMode').env},data:{op,session}})
      if(!this.active||session!==auth.token())return
      this.setData({previewAvailable:!!result?.ok})
      if(op==='available')return
      if(!result?.ok)throw Error()
      if(op==='issue'&&/^[a-f0-9]{64}$/.test(result.token)){
        wx.setClipboardData({data:result.token,success:()=>wx.showToast({title:'已复制，10 分钟有效',icon:'none'})})
      }else if(op==='revoke')wx.showToast({title:'已撤销',icon:'none'})
    }catch(_){if(op!=='available')wx.showToast({title:'操作未完成',icon:'none'})}
    finally{this.previewBusy=false}
  },
  issuePreview(){this.previewAccess('issue')},
  revokePreview(){this.previewAccess('revoke')},
  async onPullDownRefresh(){
    try{if(this.session)await this.run(this.pendingClose?'progress':'read')
    else await this.onShow()}finally{wx.stopPullDownRefresh?.()}
  },
  rememberChild(){
    this.childReturn={epoch:typeof getApp==='function'?getApp()?.foregroundEpoch:0,session:auth.token(),time:Date.now()}
  },
  onShow(){
    const child=this.childReturn
    this.childReturn=null
    const epoch=typeof getApp==='function'?getApp()?.foregroundEpoch:0
    this.active=true
    if(this.session&&this.session!==auth.token())this.setData({...empty,restoring:!!auth.stored()})
    if(child&&child.epoch===epoch&&child.session===this.session&&this.session&&this.session===auth.token()&&this.cachedChild&&!auth.invite&&!this.pendingClose){
      this.setData({...this.cachedChild,restoring:false})
      this.cachedChild=null
      this.refreshPendingCount()
      return
    }
    this.cachedChild=null
    this.setData({...empty,restoring:!!(auth.token()||auth.stored())})
    this.pendingClose=false
    this.currentScope=null
    auth.flush().then(()=>{if(this.active)this.setData({logoutPending:auth.pending().length>0})}).catch(()=>{})
    this.setData({invited:!!auth.invite})
    this.session=auth.token()
    if(!this.session){
      const saved=auth.stored()
      if(saved){this.session=saved.token;this.pendingClose=saved.closing}
    }
    if(this.session)return this.run(this.pendingClose?'progress':'read')
  },
  onHide(){
    this.active=false
    this.copyTicket=null
    this.quick=false
    this.ticket=null
    const keep=this.childReturn&&Date.now()-this.childReturn.time<2000&&!this.data.busy&&this.session&&this.session===auth.token()&&this.data.profile&&!this.pendingClose
    this.cachedChild=keep?{profile:this.data.profile,familyHeadline:this.data.familyHeadline,
      familyTitle:this.data.familyTitle,familyCount:this.data.familyCount,bound:this.data.bound,ownLocal:this.data.ownLocal}:null
    if(!keep)this.childReturn=null
    this.setData({...empty,restoring:!!auth.token()})
  },
  onUnload(){this.onHide()},
  async run(op,fields) {
    if(!this.active || this.data.busy)return
    const ticket=this.ticket={}
    this.setData({busy:true,error:''})
    try {
      const login=op==='register'||op==='login'
      const r=await call(op,this.session||'',fields)
      if(ticket!==this.ticket)return
      if(r.loggedOut){
        auth.set(null);this.session=null;this.setData(empty)
        auth.remember(null);resetViews();return
      }
      if(r.unregistered){
        this.setData({busy:false})
        if(this.quick)return this.run('register',{confirm:true})
        this.confirm('创建小陶罐账号','将生成独立编号和默认资料，不建家庭、不上传本机记录。','register')
        return
      }
      if(r.closed){
        this.session=null;auth.set(null)
        auth.remember(null)
        this.pendingClose=false
        this.setData({...empty,error:'账号已注销，本机资料保留'})
        return
      }
      if(op==='progress'){
        this.pendingClose=false
        auth.remember(this.session)
        this.setData({checking:false,busy:false})
        return this.run('read')
      }
      const restoring=!!r.session||!auth.token()
      const token=r.session||this.session
      const before=auth.token()
      const familyOnly=require('../../utils/accountMode').familyOnly
      let h
      if(familyOnly&&!auth.invite&&(login||op==='read')){
        this.session=token
        if(login)auth.remember(token)
        h=r.family||await call('household',token,{command:'status'})
        if(ticket!==this.ticket||before!==auth.token()||token!==this.session)return
        if(!h?.member&&!h?.role)throw Error('暂时无法核对家庭，请联网重试')
      }
      if(restoring){
        this.session=token
        if(login&&!h)auth.remember(token)
        auth.set(token,r.profile.number)
      }
      if(h){
        const active=auth.confirmFamily(h)
        this.currentScope=active?h.scope:null
        if(active){
          this.setData({familyHeadline:require('../../utils/familyHeadline')(h.baby),familyTitle:h.baby+'的家庭',familyCount:(h.members||[]).filter(m=>m.role!=='pending').length})
          if(login||this.quick){
            this.setData({busy:false,profile:r.profile,restoring:false})
            return wx.switchTab({url:'/pages/journey/journey'})
          }
        }else if(h.role==='none'&&require('../../utils/onboarding').guard()){
          this.setData({busy:false})
          return
        }
      }
      if(auth.invite||(this.quick&&r.session&&typeof wx.navigateTo==='function')){
        this.setData({busy:false,profile:r.profile})
        return wx.navigateTo({url:'/pages/family/family'})
      }
      this.refreshPendingCount()
      const bound=local.owner()
      if(restoring&&bound&&typeof wx.reLaunch==='function')return resetViews()
      this.setData({profile:r.profile,restoring:false,busy:false,editing:!!r.conflict,bound:!!bound,ownLocal:bound===r.profile.number,
        error:r.conflict?'其他设备已更新资料。上方为最新资料，请核对输入后再保存。':''})
    } catch(err) {
      if(ticket!==this.ticket)return
      if(err.message==='请重新登录'){
        this.session=null;auth.set(null);this.pendingClose=false;this.setData(empty)
        try{auth.remember(null);resetViews()}catch(_){this.setData({error:'请检查本机存储'})}
      }
      this.setData({busy:false,restoring:!!this.session&&!this.data.profile,error:err.message,checking:!!this.pendingClose})
    }
  },
  confirm(title,content,op){
    const ticket=this.ticket={}
    wx.showModal({title,content,success:r=>{
      if(!r.confirm||this.ticket!==ticket)return
      if(op==='close'){
        try{auth.remember(this.session,true)}
        catch(_){this.setData({error:'保存注销进度失败，未提交'});return}
        this.pendingClose=true
      }
      this.run(op,{confirm:true,version:this.data.profile?.version||0})
    }})
  },
  openFeedback(){this.setData({feedbackOpen:true})},
  keepFeedback(){},
  feedbackInput(e){this.setData({feedbackText:e.detail.value})},
  dismissFeedback(){this.copyTicket=null;this.setData({feedbackOpen:false,feedbackText:'',copying:false})},
  copyFeedback(){
    if(!this.active||!this.data.feedbackOpen||this.data.copying)return
    const ticket=this.copyTicket={}
    const text=this.data.feedbackText.trim()||'（没写内容）'
    this.setData({copying:true})
    const finish=ok=>{
      if(!this.active||this.copyTicket!==ticket)return
      if(ok)this.dismissFeedback()
      else this.setData({copying:false})
      wx.showToast({title:ok?'反馈已复制，发给开发者就行':'复制失败，请重试',icon:'none'})
    }
    try{wx.setClipboardData({data:'【小陶罐反馈】'+text+'\n页面：我的',success:()=>finish(true),fail:()=>finish(false)})}
    catch(_){finish(false)}
  },
  closeAccount(){
    if(!this.data.profile||this.data.busy||this.data.checking)return
    if(this.data.editing||this.data.security)return this.cancel()
    this.setData({details:false,error:''})
  },
  toggleDetails(){this.setData({details:!this.data.details})},
  revokeAll(){this.confirm('退出所有设备','所有设备下次联网时需重新登录。本机记录和家庭资料保留。','revokeAll')},
  startLogin(){this.quick=true;return this.run('login',{confirm:true})},
  login(){
    this.confirm('微信登录','使用当前微信识别账号，首次使用需另行确认注册。昵称和头像保存到账号，家人默认不可见。取消可继续本机使用。','login')
  },
  edit(){
    const {nickname,avatar}=this.data.profile
    this.setData({editing:true,nickname,avatar,error:''})
  },
  input(e){this.setData({nickname:e.detail.value})},
  choose(e){this.setData({avatar:e.currentTarget.dataset.avatar})},
  cancel(){this.setData({editing:false,security:false,error:'',nickname:'',avatar:''})},
  save(){
    const {nickname,avatar,profile}=this.data
    return this.run('edit',{nickname,avatar,version:profile.version})
  },
  retryLogout(){
    return auth.flush().then(()=>{
      if(this.active)this.setData({logoutPending:auth.pending().length>0})
    })
  },
  refreshPendingCount(){
    if(!auth.token()||!local.current())return
    try{
      const ledger=require('../../utils/sharedLedger'),prefix=ledger.prefix()
      const count=wx.getStorageInfoSync().keys.filter(k=>k.startsWith(prefix))
        .reduce((n,k)=>{
          try{
            const {box,isolated}=ledger.open(k.slice(prefix.length)).inspect()
            return n+box.items.length+isolated.length
          }catch(_){return n+1}
        },0)
      this.setData({pendingCount:count})
    }catch(_){this.setData({pendingCount:-1})}
  },
  security(){
    if(!auth.token()||!local.current())return
    if(wx.cloud?.callFunction)this.previewAccess('available')
    const ledger=require('../../utils/sharedLedger')
    const prefix=ledger.prefix(),pending=[]
    try{
      this.pendingItems=[]
      for(const key of wx.getStorageInfoSync().keys.filter(k=>k.startsWith(prefix))){
        const scope=key.slice(prefix.length)
        let result
        try{result=ledger.open(scope).inspect()}catch(_){
          pending.push({index:pending.length,blocked:true,text:'该组待传无法读取，已保留本机原件'})
          this.pendingItems.push(null)
          continue
        }
        for(const isolated of result.isolated){
          pending.push({index:pending.length,blocked:isolated.blocked,
            text:'第 '+(isolated.index+1)+' 笔'+(isolated.blocked?'编号重复':'数据异常')+'，已隔离，未上传'})
          this.pendingItems.push(isolated.blocked?null:{scope,isolated,owner:local.current(),session:auth.token()})
        }
        for(const item of result.box.items){
          const text=item.kind==='add'?ledger.dateTime(item.row.ts)+' · '+ledger.describe(item.row):
            '未确认的更正、接力或撤销操作'
          const label=scope===this.currentScope?'当前家庭':this.currentScope===null?'未确认当前授权':'旧授权'
          pending.push({index:pending.length,text:label+' · '+text})
          this.pendingItems.push({scope,id:item.opId,owner:local.current(),session:auth.token()})
        }
      }
      this.setData({security:true,pending,pendingCount:pending.length})
    }catch(_){this.setData({error:'无法读取待传项，请先检查本机存储'})}
  },
  discardPending(e){
    const item=this.pendingItems?.[e.currentTarget.dataset.index]
    const session=auth.token()
    if(!item||!session||item.owner!==local.current()||item.session!==session)return
    wx.showModal({title:'放弃待传项？',content:'仅移除本机这次提交。不会撤销已同步的内容，未发送的输入无法找回。',success:r=>{
      if(!r.confirm||!this.active||session!==auth.token()||item.owner!==local.current())return
      try{
        const queue=require('../../utils/sharedLedger').open(item.scope)
        if(item.isolated)queue.discardIsolated(item.isolated)
        else queue.drop(item.id)
        this.security()
      }
      catch(_){this.setData({error:'操作未确认，请刷新待传清单'})}
    }})
  },
  bindLocal(){
    const token=auth.token()
    const remove=this.data.ownLocal
    let name
    try{name=require('../../utils/store').load().baby.name||'未命名档案'}
    catch(_){this.setData({error:'本机档案读取失败'});return}
    wx.showModal({title:remove?'解除本机保护':'关联本机档案',content:name+(remove?
      ' 将恢复为本机共用，其他使用此设备的人也可查看。不会上传或删除。':
      ' 将仅由本账号打开。退出后锁定，离线冷启动需重新登录。家庭成员不会看到任何本机内容。'),success:r=>{
        if(!r.confirm||!this.active||!token||token!==auth.token())return
        try{if(remove)local.unbind();else local.bind();resetViews()}
        catch(err){this.setData({error:err.message})}
      }})
  },
  progress(){return this.run('progress')},
  close(){
    try {
      const bound=local.owner()
      if(bound===local.current())return this.setData({error:'请先导出本机资料并核对档案归属，解除本机保护后再注销。'})
      const keys=wx.getStorageInfoSync().keys
      if(keys.some(k=>k.startsWith('local:'+local.current()+':')&&k.endsWith('baby-record-v1'))){
        this.setData({error:'当前账号仍有独立本机资料，请先导出并核对，暂不注销。'})
        return
      }
      const prefix=require('../../utils/sharedLedger').prefix()
      const count=keys.filter(k=>(!bound&&k.startsWith('tinyjar-pending-'))||
        (k.startsWith(prefix)&&wx.getStorageSync(k)?.items?.length)).length
      if(count||(!bound&&require('../../utils/familySync').local())){
        this.setData({error:'本机有共享关联或待传项，请先核对，暂不能注销'})
        return
      }
    } catch(_){this.setData({error:'无法核对待传记录，已停止注销'});return}
    this.confirm('注销小陶罐账号','仅限无家庭账号。本机待传 0 项。删除昵称和头像，所有设备退出，原编号不再可用。本机记录保留，可先从完整备份导出。确定注销？','close')
  },
  logout(){
    const session=this.session
    const queued=auth.queueLogout(session)
    const cleared=auth.clearSaved()
    this.ticket=null
    this.session=null;auth.set(null)
    this.pendingClose=false
    this.setData(empty)
    const result=auth.flush()
    if(!queued||!cleared)wx.showToast?.({title:'存储异常，请联网确认退出',icon:'none'})
    resetViews()
    return result
  }
}
