const roles={admin:'管理员',writer:'记录者',viewer:'观看者'}
const F=require('../../utils/familySync')
const clock=t=>new Date(t+28800000).toISOString().slice(11,16)
function describe(d){
  const totals={feeds:0,ml:0,diapers:0,minutes:0}
  const items=d.rows.slice().sort((a,b)=>b.ts-a.ts).map(r=>{
    let text
    if(r.type==='feed'){
      totals.feeds++
      totals.ml+=r.ml||0
      text=r.kind+(r.ml?' '+r.ml+' ml':'')+(r.minutes?' '+r.minutes+' 分钟':'')+(!r.ml&&!r.minutes?' · 未记量':'')
    }else if(r.type==='diaper'){
      totals.diapers++
      text='尿布 · '+r.kind
    }else{
      totals.minutes+=r.minutes
      text='睡眠 '+r.minutes+' 分钟'
    }
    return {time:clock(r.ts),text,row:r}
  })
  return {...totals,items,start:clock(d.from),time:clock(d.at),sleep:d.sleeping?clock(d.sleeping):''}
}
module.exports={
  data:{kinds:['奶粉（ml）','母乳（分钟）','尿','便','混合','已结束睡眠（分钟）'],kind:0,amount:'',editing:null,queued:false,info:null,busy:false,error:'',name:'',code:'',text:'',roles},
  onShow(){this.visible=true;this.run('status')
  },
  onHide(){clearInterval(this.timer);this.visible=false;this.seq=(this.seq||0)+1;this.setData({editing:null,amount:'',queued:false,info:null,busy:false,code:'',name:'',text:''})},
  onUnload(){clearInterval(this.timer);this.visible=false;this.seq=(this.seq||0)+1},
  input(e){const k=e.currentTarget.dataset.k;this.setData({[k]:e.detail.value});if(k==='text')this.requestId=null},
  async run(action,extra={}){
    if(this.data.busy||!this.visible)return
    const seq=this.seq=(this.seq||0)+1
    this.setData({busy:true,error:''})
    try{
      let result=action==='status'&&F.local()?await F.refresh():await F.call(action==='poll'?'status':action,extra)
      if(action==='record'&&extra.request){
        const k='tinyjar-pending-'+extra.member+'-'+extra.epoch
        if(wx.getStorageSync(k)?.request===extra.request)wx.removeStorageSync(k)
      }
      if(action==='disable')wx.removeStorageSync(F.KEY)
      if(seq!==this.seq)return
      if(action==='enable'){
        if(!result.token)throw Error('服务尚未更新')
        wx.setStorageSync(F.KEY,result.token)
        result=await F.refresh()
        if(seq!==this.seq)return
      }
      if(result.serverTime)this.offset=result.serverTime-Date.now()
      if(result.daily)result.summary=describe(result.daily)
      delete result.token
      delete result.daily
      result.notes=(result.notes||[]).map(n=>({...n,time:new Date(n.ts).toLocaleString()}))
      clearInterval(this.timer)
      if(result.role==='viewer'||result.role==='admin')this.timer=setInterval(()=>{if(this.visible&&!this.dialog&&!this.data.editing)this.run('poll')},60000)
      const patch={info:result,code:''}
      if(result.member&&result.epoch){
        this.queueKey='tinyjar-pending-'+result.member+'-'+result.epoch
        patch.queued=!!wx.getStorageSync(this.queueKey)
      }else patch.queued=false
      if(!result.write&&result.role!=='admin'){patch.editing=null;patch.amount=''}
      if(action==='record'){patch.editing=null;patch.amount='';patch.queued=false}
      if(action==='note'&&this.requestId===extra.requestId){patch.text='';this.requestId=null}
      this.setData(patch)
    }catch(e){if(seq===this.seq)this.setData({info:null,editing:null,error:(action==='record'?'待核对，请刷新后重试或放弃。':'')+(e.message||'无法连接家庭服务，请刷新')+'。本机记录不受影响。'})}
    finally{if(seq===this.seq)this.setData({busy:false})}
  },
  select(e){this.setData({kind:+e.detail.value,amount:''})},
  edit(e){
    const row=this.data.info.summary.items[e.currentTarget.dataset.i].row
    const kind=row.type==='sleep'?5:['奶粉','母乳','尿','便','混合'].indexOf(row.kind)
    if(kind<0)return wx.showToast({title:"请在原记录设备更正明细",icon:"none"})
    this.setData({editing:row,kind,amount:String(row.ml||row.minutes||'')})
  },
  cancelEdit(){this.setData({editing:null,amount:''})},
  async saveRow(e){
    if(this.data.busy||this.dialog)return
    const {info,kind,amount,editing,queued}=this.data
    const action=e.currentTarget.dataset.do
    const key=this.queueKey,seq=this.seq
    const n=Number(amount)
    if(!queued&&action!=='undo'&&(kind<2||kind===5)&&(!Number.isInteger(n)||n<1||n>1440))return this.setData({error:'请填写有效的量或时长'})
    const ts=editing?.ts||(Date.now()+(this.offset||0)-(kind===5?n*60000:0))
    const row=kind===5?{type:'sleep',minutes:n,ts}:kind<2?{type:'feed',kind:kind?'母乳':'奶粉',ts,...(kind?{minutes:n}:{ml:n})}:{type:'diaper',kind:['尿','便','混合'][kind-2],ts}
    const similar=!editing&&!queued&&info.summary?.items.some(i=>i.row.type===row.type&&i.row.kind===row.kind&&Math.abs(i.row.ts-ts)<300000)
    this.dialog=true
    wx.showModal({title:similar?'五分钟内已有相似记录':'家庭共同记录',content:action==='drop'?'放弃本机待传请求？已提交的记录不会撤销。':action==='undo'?'撤销这条共同记录？':queued?'使用原请求编号重试，已成功的不会重复记入。':'这笔将保存在家庭空间，家人可见。确认提交？',complete:()=>{this.dialog=false},success:r=>{
      if(!r.confirm||!this.visible||seq!==this.seq)return
      try{
        if(action==='drop'){wx.removeStorageSync(key);this.setData({queued:false});return}
        const payload=queued?wx.getStorageSync(key):{member:info.member,epoch:info.epoch,request:require('../../utils/store').uid(),row:action==='undo'?editing:row,undo:action==='undo',...(editing?{id:editing.id,v:editing.v}:{})}
        if(!payload||payload.member!==info.member||payload.epoch!==info.epoch)throw Error()
        wx.setStorageSync(key,payload)
        this.run('record',payload)
      }catch(_){this.setData({error:'无法保存待传记录，请检查本机空间'})}
    }})
  },
  tap(e){
    if(this.data.busy||this.dialog)return
    const {action,id,role}=e.currentTarget.dataset
    if(action==='status')return this.run(action)
    const payload={}
    if(['join','create'].includes(action)){
      payload.name=this.data.name.trim()
      if(action==='join')payload.code=this.data.code.trim()
    }
    if(action==='invite')payload.role=role
    if(id)payload.id=id
    if(action==='note'){
      payload.text=this.data.text.trim()
      payload.requestId=this.requestId||(this.requestId=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))
    }
    if(action==='startSleep'||action==='endSleep'){
      const {member,epoch,timerVersion}=this.data.info
      Object.assign(payload,{member,epoch,version:timerVersion})
    }
    if(action==='grant')payload.write=e.currentTarget.dataset.write==='yes'
    if(action==='enable')payload.includeToday=e.currentTarget.dataset.scope==='today'
    const msg={startSleep:'开启家庭睡眠计时，其他获准记录的成员也能结束。请勿同时启动个人睡眠。',endSleep:'确认宝宝已醒？将结束家庭计时并按北京时间分日统计。',grant:payload.write?'允许该成员登记日常记录并更正自己的记录？':'恢复只读权限？',enable:(payload.includeToday?'包含今天零点起已有记录':'仅从现在起')+'，并在之后每天自动共享喂奶、尿布及睡眠。已批准的家人能查看当天时间、类型、奶量和时长。早于起点的睡眠不共享。确认这是宝宝的记录设备？',
      disable:'停止共享后，本家庭无法再访问本轮历史及共同记录。云端历史仍保留，本机原件不变。',approve:'已核实是家人本人？同意后对方能只读查看今日及今后共享的日常记录。',create:'使用微信身份创建家庭并保存称呼。不会上传历史记录。',join:'申请加入后需管理员批准才能查看日常记录。请确认邀请码来自家人。',invite:'生成'+roles[role]+'邀请码。原码失效。核实并批准后，家人可查看共同记录和已授权历史。',cancelInvite:'立即作废未使用的邀请码？',revoke:'移除此成员并作废未用邀请码？移除后对方无法再获取共享记录。',note:'这条留言将保存到云端，当前和以后加入的成员均可看到。',withdraw:'从家庭留言中移除这条内容？'}
    const seq=this.seq
    this.dialog=true
    wx.showModal({title:'家庭空间',content:msg[action],success:r=>{
      if(r.confirm&&this.visible&&seq===this.seq)this.run(action,payload)
    },complete:()=>{this.dialog=false}})
  }
}
