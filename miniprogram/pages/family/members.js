const auth=require('../../utils/session')
const today=()=>new Date(Date.now()+28800000).toISOString().slice(0,10)
const rangeText=x=>x.startDay?x.startDay+' 至 '+(x.endDay||'以后不限'):(x.preset||x.proposed||x.role)==='viewer'?'从批准时起':'全部家庭历史及今后内容'
const initial={startDay:'',endDay:'',editStart:'',editEnd:'',showInvite:false,manual:false,manage:false,custom:false,expanded:'',preview:null,preset:'viewer',relation:'爸爸',family:null,baby:'',name:'',code:'',invite:'',error:'',busy:false}
const prompts={
  consent:'确认已检查所有旧设备，没有待传或进行中计时。切换后旧机停止同步，旧记录只在原授权范围回看。本人同意保留当前称呼及权限，确认有效期 24 小时。',
  migrate:'确认拥有监护授权且所有旧设备已处理待传和计时。切换后旧版停止同步，新版从现在起共享喂奶、尿布及睡眠。旧记录分开回看，不重复统计。不会上传本机历史。',
  link:'只关联填写的宝宝昵称。照片、日记、历史记录和本机档案均不上传。',
  unlink:'解除账号与昵称的关联，本机档案和记录保留。',
  create:'确认你有监护授权。家人加入后可按权限查看或填写新的照护记录和主动发布的时光。本机历史和照片不会上传。',
  share:'确认你有监护授权。从现在起，获批成员可按权限查看新登记的喂奶、尿布、睡眠和主动发布的时光。仅同步宝宝昵称和家庭照护数据，不上传本机历史或照片。',
  join:'仅提交家庭称呼，等待对方核实身份。不会上传个人资料和历史记录。',
  approve:'请核实申请人。对方接受范围后，仅可查看从接受时起的家庭记录。',
  acceptRange:'接受后默认只读。仅能查看从接受起、且已开启共享的喂奶、尿布和睡眠。家庭称呼将用于记录署名。',
  role:'更改权限后旧授权失效，原待传记录不会自动补发。',
  leave:'取消申请或退出家庭，保留账号和本机资料。退出后无法查看家庭记录。',
  remove:'拒绝申请或移除成员后，对方不能再查看或填写这个家庭的资料。对方的个人账号保持登录，本机记录保留。',
  stop:'所有成员暂时无法查看或新增，未提交记录将隔离。已同步记录保留。',
  resume:'重新开放家庭共享。旧待传记录不自动上传。',
  offer:'向此成员发出所有者转让请求，对方接受后你将成为管理员。',
  accept:'接受家庭管理和所有者责任。',decline:'拒绝本次转让。',
  dissolve:'永久删除本家庭全部共同记录并解除所有成员关联。未保存在本机的内容将丢失，请先保留所需资料。'
}
module.exports={
  sharePast(){return require('./past').share(this)},
  removePast(){return require('./past').remove(this)},
  data:{...initial,membersMode:true,icons:{owner:'👑',admin:'🛡️',writer:'✍️',viewer:'👁️',pending:'⌛',offered:'💌'},
    relations:['爸爸','妈妈','爷爷','奶奶','外公','外婆','家人'],roles:{offered:'待本人接受',pending:'待批准',owner:'所有者',admin:'管理员',writer:'记录者',viewer:'只读'}},
  onLoad(options){
    if(/^[0-9a-f]{32}$/.test(options?.invite||''))auth.invite=options.invite
  },
  onShareAppMessage(){
    const code=this.data.invite
    if(code)this.watchUntil=Date.now()+900000
    return {title:'一起照顾宝宝 · 小陶罐家庭邀请',imageUrl:'/images/family-invite.jpg',
      path:code?'/pages/family/family?invite='+code:'/pages/me/me'}
  },
  toggle(e){
    const key=e.currentTarget.dataset.key
    this.setData({[key]:!this.data[key]})
  },
  watchRequests(ticket){
    clearTimeout(this.watch)
    if(!this.visible||!this.data.family?.manager||this.data.family.stopped||!(this.watchUntil>Date.now()))return
    this.watch=setTimeout(async()=>{
      if(ticket!==this.ticket||!this.visible)return
      try{
        const state=await auth.request('status')
        if(ticket!==this.ticket||!this.visible)return
        if(state.scope!==this.data.family.scope||state.stopped||!state.manager)return this.refresh()
        if(state.members.some(x=>x.role==='pending'&&!this.data.family.members.some(y=>y.id===x.id))){
          this.watchUntil=0
          return this.refresh()
        }
      }catch(_){if(ticket===this.ticket&&this.visible)return this.refresh()}
      this.watchRequests(ticket)
    },6000)
  },
  setRange(e){
    if(this.data.busy)return
    const {edit,finish}=e.currentTarget.dataset
    const startKey=edit?'editStart':'startDay',endKey=edit?'editEnd':'endDay'
    const value=e.detail.value||''
    if(finish&&value&&value<this.data[startKey])return this.setData({error:'结束日期不能早于开始日期'})
    const patch={[finish?endKey:startKey]:value,error:''}
    if(!finish&&this.data[endKey]&&this.data[endKey]<value)patch[endKey]=value
    if(!edit)patch.invite=''
    this.setData(patch)
  },
  choose(e){
    const {key,value}=e.currentTarget.dataset
    if(key==='expanded'&&value){
      const item=this.data.family.members.find(x=>x.id===value)
      this.setData({editStart:item?.startDay||today(),editEnd:item?.endDay||''})
    }
    if(!this.data.busy)this.setData({[key]:value,...(key==='expanded'?{}:{invite:''})})
  },
  onShow(){
    this.visible=true
    if(!auth.token())return this.login()
    this.incoming=auth.invite||this.incoming||''
    auth.invite=''
    this.refresh()
  },
  onHide(){this.albumState=null;this.setData({pastProgress:'',pastBusy:false});clearTimeout(this.watch);clearTimeout(this.timer);this.visible=false;this.ticket=null;this.setData(initial)},
  onUnload(){this.onHide()},
  input(e){this.setData({[e.currentTarget.dataset.key]:e.detail.value})},
  async onPullDownRefresh(){
    try{if(!this.data.preview&&!this.data.busy)await this.refresh()}finally{wx.stopPullDownRefresh?.()}
  },
  async refresh(command='status',args={}){
    if(typeof command!=='string')command='status'
    if(this.data.busy)return
    const ticket=this.ticket={}
    clearTimeout(this.timer)
    const waiting=this.waiting||this.data.family?.role==='pending'
    this.setData({busy:true,error:''})
    try{
      let r=await auth.request(command,args)
      while(command==='dissolve'&&r.clearingAlbum&&ticket===this.ticket){
        this.setData({error:'正在解散家庭，剩余 '+r.remaining+' 页。如中断请继续解散。'})
        r=await auth.request(command,args)
      }
      if(ticket!==this.ticket)return
      const family=command==='status'?r:await auth.request('status')
      if(ticket!==this.ticket)return
      if(family.archive)await require('../../utils/familySync').verifyRetired(auth)
      if(ticket!==this.ticket)return
      if(!family.member||family.stopped)auth.select(false)
      const code=family.role==='none'?this.incoming:''
      const preview=code?await auth.request('inspectInvite',{code}):null
      if(ticket!==this.ticket)return
      if(preview)preview.rangeLabel=preview.preset?rangeText(preview):'从确认加入时起'
      if(family.role==='pending')family.checkId=family.scope.split('.')[2].slice(-6)
      for(const item of family.members||[])if(item.role==='pending')item.checkId=item.id.slice(-6)
      this.waiting=family.role==='pending'||!!(family.member&&!family.owner&&!family.baby&&!family.stopped)
      const arriving=command==='share'||!!this.incoming||waiting||command==='acceptRange'
      this.incoming=code
      const used=(family.members||[]).map(x=>x.name)
      const available=this.data.relations.filter(x=>!used.includes(x))
      family.members?.sort((a,b)=>Number(b.role==='pending')-Number(a.role==='pending'))
      const relation=r.code?this.data.relation:available[0]||'家人'
      this.setData({family,busy:false,startDay:this.data.startDay||today(),invite:r.code||'',baby:auth.babySuggestion(family),code,preview,
        available:available.length?available:['家人'],relation,name:preview?.relation||'',expanded:'',manage:false})
      if(family.member&&family.baby&&!family.stopped&&family.role!=='pending')auth.select(true)
      if(r.code)this.watchUntil=Date.now()+900000
      if(command==='cancelInvite')this.watchUntil=0
      this.watchRequests(ticket)
      if(this.waiting){
        this.timer=setTimeout(()=>{if(this.visible&&ticket===this.ticket)this.refresh()},Math.min(30000,5000+1000*(this.polls||0)))
        this.polls=(this.polls||0)+1
      }else if(arriving&&family.member&&family.baby&&!family.stopped)this.open()
    }catch(err){
      if(ticket===this.ticket)this.setData({error:err.message,busy:false,family:['join','create','share'].includes(command)?this.data.family:null,invite:''})
    }
  },
  act(e){
    const {cmd,member,role}=e.currentTarget.dataset
    const {name,baby,code,family,busy}=this.data
    if(busy||!family)return
    const ticket=this.ticket
    const args={scope:family.scope||'',member:member||'',role:role||'',confirm:true}
    if(cmd==='migrate'||cmd==='consent'){
      try{
        if(require('../../utils/localScope').key('baby-record-v1')!=='baby-record-v1')throw Error('非原档案')
        const db=require('../../utils/store').load()
        if(db.sleepingStart||wx.getStorageInfoSync().keys.some(k=>k.startsWith('tinyjar-pending-')&&wx.getStorageSync(k))){
          this.setData({error:'请在原版本处理未结束计时和待传记录，再重新核对'})
          return
        }
        args.checked=true
        args.preview=family.preview
        if(cmd==='migrate'){
          args.token=require('../../utils/familySync').local()
          args.guardian=true
          args.baby=baby
        }
      }catch(_){this.setData({error:'无法核对本机状态，暂停升级'});return}
    }
    if(cmd==='create'){
      if(!baby.trim()||!name.trim())return this.setData({error:'请填写宝宝昵称和你的称呼'})
      args.baby=baby.trim()
      args.guardian=true
      args.startSharing=true
    }
    if(cmd==='link'||cmd==='share')args.baby=baby
    if(cmd==='share')args.guardian=true
    if(cmd==='invite'){
      args.preset=this.data.preset
      args.relation=this.data.relation
    }
    if(cmd==='invite'&&args.preset==='viewer'){
      args.startDay=this.data.startDay
      args.endDay=this.data.endDay
    }
    if(cmd==='role'&&role==='viewer'){
      args.startDay=this.data.editStart
      args.endDay=this.data.editEnd
    }
    if(cmd==='approve')args.preset=family.members.find(x=>x.id===member)?.proposed||''
    if(cmd==='join'){
      if(!this.data.preview){
        this.incoming=code.trim()
        if(!this.incoming)return this.setData({error:'请先填写邀请码'})
        return this.refresh()
      }
      args.code=code.trim()
      args.acceptPreset=this.data.preview.preset
    }
    if(cmd==='create'||cmd==='join')args.name=name
    const run=()=>{if(this.visible&&this.ticket===ticket)this.refresh(cmd,args)}
    if(cmd==='join'||!prompts[cmd])return run()
    const target=family.members?.find(x=>x.id===member)
    const content=cmd==='approve'&&args.preset?'请与本人核对申请。批准后可见：'+rangeText(target)
      :cmd==='role'?'照护记录与时光可见范围：'+rangeText(args)+'。'+prompts.role:prompts[cmd]
    wx.showModal({title:cmd==='create'?'为'+args.baby+'创建家庭':cmd==='share'?'开启共享 · '+baby:'确认家庭操作',content,success:r=>{if(r.confirm)run()}})
  },
  open(){auth.select(true);wx.switchTab({url:'/pages/timeline/timeline'})},
  dismiss(){this.incoming='';this.refresh()},
  login(){wx.switchTab({url:'/pages/me/me'})}
}
