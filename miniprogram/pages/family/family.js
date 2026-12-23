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
      text=r.kind+(r.ml?' '+r.ml+' ml':r.minutes?' '+r.minutes+' 分钟':' · 未记量')
    }else if(r.type==='diaper'){
      totals.diapers++
      text='尿布 · '+r.kind
    }else{
      totals.minutes+=r.minutes
      text='睡眠 '+r.minutes+' 分钟'
    }
    return {time:clock(r.ts),text}
  })
  return {...totals,items,start:clock(d.from),time:clock(d.at),sleep:d.sleeping?clock(d.sleeping):''}
}
Page({
  data:{info:null,busy:false,error:'',name:'',code:'',text:'',roles},
  onShow(){this.visible=true;this.run('status')
  },
  onHide(){clearInterval(this.timer);this.visible=false;this.seq=(this.seq||0)+1;this.setData({info:null,busy:false,code:'',name:'',text:''})},
  onUnload(){clearInterval(this.timer);this.visible=false;this.seq=(this.seq||0)+1},
  input(e){const k=e.currentTarget.dataset.k;this.setData({[k]:e.detail.value});if(k==='text')this.requestId=null},
  async run(action,extra={}){
    if(this.data.busy||!this.visible)return
    const seq=this.seq=(this.seq||0)+1
    this.setData({busy:true,error:''})
    try{
      let result=action==='status'&&F.local()?await F.refresh():await F.call(action,extra)
      if(action==='disable')wx.removeStorageSync(F.KEY)
      if(seq!==this.seq)return
      if(action==='enable'){
        if(!result.token)throw Error('服务尚未更新')
        wx.setStorageSync(F.KEY,result.token)
        result=await F.refresh()
        if(seq!==this.seq)return
      }
      if(result.daily)result.summary=describe(result.daily)
      delete result.token
      delete result.daily
      result.notes=(result.notes||[]).map(n=>({...n,time:new Date(n.ts).toLocaleString()}))
      clearInterval(this.timer)
      if(result.role==='viewer')this.timer=setInterval(()=>{if(this.visible&&!this.dialog)this.run('status')},60000)
      const patch={info:result,code:''}
      if(action==='note'&&this.requestId===extra.requestId){patch.text='';this.requestId=null}
      this.setData(patch)
    }catch(e){if(seq===this.seq)this.setData({info:null,error:(e.message||'无法连接家庭服务，请刷新')+'。本机记录不受影响。'})}
    finally{if(seq===this.seq)this.setData({busy:false})}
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
    if(action==='enable')payload.includeToday=e.currentTarget.dataset.scope==='today'
    const msg={enable:(payload.includeToday?'包含今天零点起已有记录':'仅从现在起')+'，并在之后每天自动共享喂奶、尿布及睡眠。已批准的家人能查看当天时间、类型、奶量和时长。早于起点的睡眠不共享。确认这是宝宝的记录设备？',
      disable:'停止同步并清除云端今日共享记录，保留本机原件。',approve:'已核实是家人本人？同意后对方能只读查看今日及今后共享的日常记录。',create:'使用微信身份创建家庭并保存称呼。不会上传历史记录。',join:'申请加入后需管理员批准才能查看日常记录。请确认邀请码来自家人。',invite:'生成'+roles[role]+'邀请码。原码失效。核实并批准后，家人可查看当天共享记录。',cancelInvite:'立即作废未使用的邀请码？',revoke:'移除此成员并作废未用邀请码？移除后对方无法再获取共享记录。',note:'这条留言将保存到云端，当前和以后加入的成员均可看到。',withdraw:'从家庭留言中移除这条内容？'}
    const seq=this.seq
    this.dialog=true
    wx.showModal({title:'家庭空间',content:msg[action],success:r=>{
      if(r.confirm&&this.visible&&seq===this.seq)this.run(action,payload)
    },complete:()=>{this.dialog=false}})
  }
})