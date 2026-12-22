const roles={admin:'管理员',writer:'记录者',viewer:'观看者'}
let initialized=false
Page({
  data:{info:null,busy:false,error:'',name:'',code:'',text:'',roles},
  onShow(){this.visible=true;this.run('status')},
  onHide(){this.visible=false;this.seq=(this.seq||0)+1;this.setData({info:null,busy:false,code:''})},
  onUnload(){this.visible=false;this.seq=(this.seq||0)+1},
  input(e){const k=e.currentTarget.dataset.k;this.setData({[k]:e.detail.value});if(k==='text')this.requestId=null},
  async run(action,extra={}){
    if(this.data.busy||!this.visible)return
    const seq=this.seq=(this.seq||0)+1
    this.setData({busy:true,error:''})
    try{
      if(!initialized){wx.cloud.init({traceUser:false});initialized=true}
      const {result}=await wx.cloud.callFunction({name:'tinyFamily',data:{action,...extra}})
      if(seq!==this.seq)return
      if(!result||result.error){this.setData({info:null,error:result&&result.error||'未收到家庭状态，请刷新'});return}
      result.notes=(result.notes||[]).map(n=>({...n,time:new Date(n.ts).toLocaleString()}))
      const patch={info:result,code:''}
      if(action==='note'&&this.requestId===extra.requestId){patch.text='';this.requestId=null}
      this.setData(patch)
    }catch(e){if(seq===this.seq)this.setData({info:null,error:'无法连接家庭服务，请检查云环境后刷新。本机记录不受影响。'})}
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
    const msg={create:'使用微信身份创建家庭并保存称呼。不会上传历史记录。',join:'加入后家庭成员可看到你的共享留言与署名。请确认邀请码来自家人。',invite:'生成'+roles[role]+'邀请码。原码失效，新成员可查看已有家庭留言。',cancelInvite:'立即作废未使用的邀请码？',revoke:'移除此成员并作废未用邀请码？已发送的留言将保留。',note:'这条留言将保存到云端，当前和以后加入的成员均可看到。',withdraw:'从家庭留言中移除这条内容？'}
    const seq=this.seq
    this.dialog=true
    wx.showModal({title:'家庭空间',content:msg[action],success:r=>{
      if(r.confirm&&this.visible&&seq===this.seq)this.run(action,payload)
    },complete:()=>{this.dialog=false}})
  }
})