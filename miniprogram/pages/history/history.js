const H=require('../../utils/history'),F=require('../../utils/familySync'),S=require('../../utils/store')
Page({
 data:{rows:[],preview:null,busy:false,date:'',error:'',ready:false},
 onLoad(q){if(require('../../utils/onboarding').secondary())return;this.oldRoute=q.source==='old'&&!q.cut;this.epoch=q.epoch;this.day=Number(q.cut)||Date.parse(H.date(Date.now())+'T00:00:00+08:00')-H.DAY;this.setData({archive:!!q.cut,end:H.date(this.day)})},
 onShow(){if(require('../../utils/onboarding').secondary())return;this.visible=true;this.read();this.timer=setInterval(()=>{if(!this.data.busy&&!this.dialog)this.read()},60000)},
 onHide(){clearInterval(this.timer);this.visible=false;this.seq++;this.pending=null;this.setData({rows:[],preview:null,ready:false,busy:false})},
 onUnload(){this.onHide()},
 pick(e){this.day=Date.parse(e.detail.value+'T00:00:00+08:00');this.read()},
 move(e){const d=this.day+Number(e.currentTarget.dataset.n)*H.DAY;if(d>=0&&H.date(d)<=this.data.end){this.day=d;this.read()}},
 async read(action='history',extra={}){
   if(!this.visible)return
   const seq=this.seq=(this.seq||0)+1
   this.pending=null
   this.setData({date:H.date(this.day),busy:true,error:'',rows:[],preview:null,ready:false})
   try{
     const auth=require('../../utils/session'),token=auth.token()
     const mode=require('../../utils/accountMode')
     const result=mode.enabled&&!(mode.dual&&this.oldRoute)?
       await auth.call('legacy',token,{command:action,day:this.day,epoch:this.epoch,...extra}):
       await F.call(action,{day:this.day,epoch:this.epoch,token:F.local()||'',...extra})
     if(token!==auth.token())return
     if(seq!==this.seq)return
     this.rev=result.rev
     this.setData({ready:true,admin:result.admin,canPublish:result.canPublish,published:result.published,rows:H.describe(result.daily?.rows||[])})
   }catch(e){if(seq===this.seq)this.setData({error:e.message||'请检查网络后重试'})}
   finally{if(seq===this.seq)this.setData({busy:false})}
 },
 refresh(){this.read()},
 preview(){
   try{
     const p=H.project(S.load(),this.day)
     this.pending=p
     this.setData({preview:H.describe(p.rows),error:''})
   }catch(_){this.setData({error:'读取本机资料失败，已停止共享操作'})}
 },
 change(e){
   if(this.dialog||!this.data.ready)return
   const seq=this.seq,drop=e.currentTarget.dataset.drop==='yes',p=this.pending
   if(!drop&&!p)return
   this.dialog=true
   wx.showModal({title:drop?'撤回当天共享快照？':'确认共享 '+this.data.date+'？',content:drop?'不会删除本机资料或家人的共同记录。':'仅同步预览中的记录，覆盖这一天此前共享的本机记录快照。当前和以后获批成员可查看。',complete:()=>{this.dialog=false},success:r=>{
     if(!r.confirm||seq!==this.seq||!this.visible)return
     if(drop)return this.read('withdrawDay',{rev:this.rev})
     try{
       if(JSON.stringify(p)!==JSON.stringify(H.project(S.load(),this.day)))throw Error()
       this.read('publishDay',{daily:p,rev:this.rev,confirm:true})
     }catch(_){this.setData({preview:null,error:'本机数据已变化，请重新预览'});this.pending=null}
   }})
 }
})
