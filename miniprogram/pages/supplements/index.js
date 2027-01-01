const D=require('../../utils/supplements'),C=require('../../utils/supplementClient')
const S=require('../../utils/store'),auth=require('../../utils/session'),mode=require('../../utils/accountMode')
const fresh=()=>({id:S.uid(),name:'',unit:'粒',qty:'1'})
const info=title=>wx.showToast({title,icon:'none'})
Page({
  data:{units:D.units,plans:[],loading:true},
  async onShow(){
    const ticket=this.ticket={}
    try{
      const me=mode.familyOnly||auth.selected()?await auth.request('status'):null
      if(ticket!==this.ticket)return
      this.ctx=C.context(me)
      this.paint()
    }catch(e){if(ticket===this.ticket)this.setData({loading:false,error:e.message})}
  },
  onHide(){this.keepDraft();this.ticket=null;this.ctx=null;this.setData({plans:[],form:null,undo:false,write:false,busy:false,loading:true})},
  onUnload(){this.ticket=null;this.ctx=null;this.formDraft=null},
  keepDraft(){
    const c=this.ctx
    if(c&&C.valid(c)&&this.data.form&&!this.data.busy)this.formDraft={scope:c.scope,member:c.member,token:c.token,owner:c.owner,rev:c.box.rev,form:JSON.parse(JSON.stringify(this.data.form))}
  },
  paint(){
    const ctx=this.ctx,today=S.todayStr()
    this.setData({today,loading:false,write:ctx.write,error:'',plans:ctx.box.plans.map(p=>({...p,
      today:D.due(p,today)?.id||'',items:p.items.map(x=>({...x,label:C.title(x)}))}))})
  },
  open(e){
    if(!this.ctx?.write||this.data.busy)return
    const p=this.ctx.box.plans.find(x=>x.id===e.currentTarget.dataset.id)
    const form=p?JSON.parse(JSON.stringify(p)):{id:S.uid(),start:S.todayStr(),at:'09:00',every:1,note:'',items:[fresh()],shifts:[]}
    const c=this.ctx,d=this.formDraft
    if(d&&C.valid(c)&&d.scope===c.scope&&d.member===c.member&&d.token===c.token&&d.owner===c.owner&&d.rev===c.box.rev&&(e.currentTarget.dataset.id?d.form.id===form.id:!p&&!c.box.plans.some(x=>x.id===d.form.id)))Object.assign(form,d.form)
    this.formDraft=null
    form.items.forEach(x=>x.unitIndex=D.units.indexOf(x.unit));this.setData({form,error:'',undo:false})
  },
  input(e){
    const {field,i}=e.currentTarget.dataset
    const value=e.detail.value
    const form=this.data.form
    if(!form||this.data.busy)return
    if(i!==undefined)form.items[i][field]=field==='unit'?D.units[+value]:value
    else form[field]=value
    if(field==='unit')form.items[i].unitIndex=+value
    this.setData({form,error:''})
  },
  add(){const form=this.data.form;form.items.push(fresh());this.setData({form})},
  cancel(){if(!this.data.busy){this.keepDraft();this.setData({form:null,error:''})}},
  async submit(op,undo=false){
    const ctx=this.ctx
    if(!ctx||!ctx.write||this.data.busy)return
    this.setData({busy:true,error:''})
    try{
      await C.save(ctx,op)
      if(this.ctx!==ctx)return
      this.formDraft=null;this.setData({form:null,undo})
      this.paint()
    }catch(e){if(this.ctx===ctx)this.setData({error:e.message})}
    finally{if(this.ctx===ctx)this.setData({busy:false})}
  },
  save(){
    const f=this.data.form
    try{
      const value=D.plan({...f,every:Number(f.every)})
      return this.submit({action:'plan',value,target:f.id})
    }catch(e){this.setData({error:e.message})}
  },
  remove(e){
    const {id,item}=e.currentTarget.dataset,ctx=this.ctx
    const p=ctx.box.plans.find(x=>x.id===id),rev=ctx.box.rev
    if(!p||!ctx.write)return
    const left=p.items.filter(x=>x.id!==item)
    wx.showModal({title:'删除这项补剂？',content:C.title(p.items.find(x=>x.id===item))+'，已登记的历史会保留。',confirmText:'删除',success:r=>{
      if(!r.confirm||ctx!==this.ctx||ctx.box.rev!==rev)return
      this.submit(left.length?{action:'plan',target:id,value:{...p,items:left}}:{action:'remove',target:id},true)
    }})
  },
  undo(){return this.submit({action:'undo'})},
  shift(e){
    const {id,item}=e.currentTarget.dataset,ctx=this.ctx
    const p=ctx.box.plans.find(x=>x.id===id),rev=ctx.box.rev
    if(!p)return
    wx.showModal({title:'从今天起重新轮换？',content:'今天改为'+C.title(p.items.find(x=>x.id===item))+'，之后按顺序继续。已登记的记录不变。',success:r=>{
      if(ctx===this.ctx&&r.confirm&&rev===ctx.box.rev)this.submit({action:'shift',target:id,item})
    }})
  }
})
