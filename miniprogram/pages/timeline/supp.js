const D=require('../../utils/supplements'),C=require('../../utils/supplementClient'),S=require('../../utils/store')
const tip=title=>wx.showToast({title,icon:'none'})
function paint(p,me){
  let ctx
  try{ctx=C.context(me)}catch(_){clear(p);return}
  const prev=p.suppCtx
  if(prev&&C.valid(prev)&&prev.write===ctx.write&&prev.scope===ctx.scope&&prev.member===ctx.member&&prev.box.rev>=ctx.box.rev){
    if(prev.scope&&prev.box.rev>ctx.box.rev)me.supplementV1=prev.box
    if(prev.scope)prev.me=me
    ctx=prev
  }
  if(prev!==ctx)p.setData({supBusy:false})
  p.suppCtx=ctx
  const sup=C.view(ctx,p.data.selectedDay||S.todayStr())
  p.setData({sup,supUndo:p.data.supUndo===ctx.box.rev?ctx.box.rev:null,supUnits:D.units})
}
function clear(p){p.suppCtx=null;p.setData({sup:null,supUndo:null,supBusy:false})}
function active(p,ctx){
  return C.valid(ctx)&&p.suppCtx===ctx&&(!ctx.scope||p.ledger?.scope===ctx.scope&&p.data.house?.write)
}
async function send(p,op,late,keep){
  const ctx=p.suppCtx
  if(!active(p,ctx)||p.data.supBusy||!ctx.write)return
  p.setData({supBusy:true})
  try{
    await C.save(ctx,op)
    if(!active(p,ctx))return
    if(ctx.scope)p.ledger.me.supplementV1=ctx.box
    if(late)p.setData({late:keep&&!late.editId?{...late,savedMsg:'已登记',error:'',revision:ctx.box.rev}:null})
    p.setData({supUndo:op.action==='delete'?ctx.box.rev:null})
    paint(p,ctx.me)
    if(p.data.detail)p.refreshDetail()
  }catch(e){
    if(!active(p,ctx))return
    if(late)p.setData({late:{...late,error:e.message}})
    else tip(e.message)
  }finally{if(p.suppCtx===ctx)p.setData({supBusy:false})}
}
function choices(ctx){
  return ctx.box.plans.flatMap(p=>p.items.map(x=>({...x,plan:p.id,item:x.id,label:C.title(x)})))
}
function choose(late,x){
  return {...late,tab:'supp',supName:x.name,plan:x.plan,item:x.item,qty:x.qty,unit:x.unit,unitIndex:D.units.indexOf(x.unit),error:'',savedMsg:''}
}
function save(p,l,keep){
  const ctx=p.suppCtx
  if(!ctx||l.revision!==ctx.box.rev)return p.setData({late:{...l,error:'补剂有变化，请重新打开'}})
  const ts=D.stamp(l.date,l.time)
  return send(p,{action:l.editId?'edit':'take',target:l.editId||S.uid(),plan:l.plan,item:l.item,ts,qty:l.qty,unit:l.unit},l,keep)
}
function detail(p,d,from,to){
  const ctx=p.suppCtx
  const rows=(ctx?.box.rows||[]).filter(r=>r.ts>=from&&r.ts<to).sort((a,b)=>b.ts-a.ts).map(r=>({...r,
    dayText:D.day(r.ts),timeText:D.time(r.ts),title:C.title(r),canChange:ctx.write&&r.author===ctx.member}))
  return {rows,visibleRows:rows,stats:{count:rows.length},error:''}
}
const methods={
  takeSup(e){
    const id=e.currentTarget.dataset.id,ctx=this.suppCtx
    if(!active(this,ctx)||this.data.supBusy||this.data.selectedDay&&this.data.selectedDay!==S.todayStr())return
    const tile=C.view(ctx,S.todayStr()).tiles.find(t=>t.id===id)
    if(!tile||tile.item!==e.currentTarget.dataset.item||tile.hit!==(e.currentTarget.dataset.hit||''))return paint(this,ctx.me)
    if(!tile.mine)return tip('请由登记人撤销')
    if(tile.hit)return send(this,{action:'delete',target:tile.hit})
    return send(this,{action:'take',target:S.uid(),plan:id,item:tile.item,ts:Date.now()})
  },
  undoSup(){if(this.suppCtx?.box.rev===this.data.supUndo)return send(this,{action:'undo'})},
  lateSup(){
    const ctx=this.suppCtx
    if(!active(this,ctx)||!ctx.write||this.data.late?.editId)return
    const options=choices(ctx)
    const date=this.data.late.date
    const x=options.find(o=>D.due(ctx.box.plans.find(p=>p.id===o.plan),date)?.id===o.item)||options[0]
    if(x)this.setData({late:choose({...this.data.late,revision:ctx.box.rev,options},x)})
  },
  supPick(e){
    const l=this.data.late,x=l.options[e.detail.value]
    if(x)this.setData({late:choose(l,x)})
  },
  supUnit(e){this.setData({late:{...this.data.late,unit:D.units[e.detail.value],unitIndex:+e.detail.value}})},
  editSup(e){
    const ctx=this.suppCtx,r=ctx?.box.rows.find(x=>x.id===e.currentTarget.dataset.id)
    if(!r||!active(this,ctx)||r.author!==ctx.member)return
    const options=choices(ctx)
    this.setData({late:choose({options,editId:r.id,revision:ctx.box.rev,date:D.day(r.ts),time:D.time(r.ts)},r)})
  },
  deleteSup(e){
    const ctx=this.suppCtx,r=ctx?.box.rows.find(x=>x.id===e.currentTarget.dataset.id)
    if(!r||!active(this,ctx)||r.author!==ctx.member)return
    const rev=ctx.box.rev
    wx.showModal({title:'删掉这条吗？',content:C.title(r)+' · '+D.day(r.ts)+' '+D.time(r.ts),confirmText:'删除',success:v=>{
      if(v.confirm&&active(this,ctx)&&rev===ctx.box.rev)send(this,{action:'delete',target:r.id})
    }})
  }
}
module.exports={methods,paint,clear,save,detail}
