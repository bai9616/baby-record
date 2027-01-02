const S=require('./store'),D=require('./supplements'),auth=require('./session'),mode=require('./accountMode'),local=require('./localScope')
const title=r=>r.name+' '+r.qty+r.unit
const empty=()=>D.state()
function context(me){
  if(me){
    if(!me.member||me.stopped||!me.baby||!me.scope)throw Error('请先进入已授权的家庭')
    if(!me.supplementV1)throw Error('家庭服务尚未支持补剂，请稍后再试')
    return {box:D.state(me.supplementV1),scope:me.scope,member:me.member,write:!!me.write,token:auth.token(),me}
  }
  if(mode.familyOnly)throw Error('请先进入家庭')
  return {box:D.state(S.load().supplementV1),member:'local',owner:local.current(),write:true,token:auth.token()}
}
function valid(ctx){
  return ctx&&ctx.token===auth.token()&&(ctx.scope?!!ctx.token:ctx.owner===local.current())
}
async function save(ctx,operation){
  if(!valid(ctx)||!ctx.write)throw Error('请重新核对家庭权限')
  const op={...operation,rev:ctx.box.rev}
  if(ctx.scope){
    const result=await auth.request('supplement',{scope:ctx.scope,operation:op})
    if(!valid(ctx)||!result.supplementV1)throw Error('请刷新核对登记结果')
    ctx.box=D.state(result.supplementV1)
    ctx.me.supplementV1=ctx.box
  }else{
    const before=ctx.box
    const db=S.commitLatest(db=>{
      const current=D.state(db.supplementV1)
      if(op.action==='undo'){
        if(!ctx.undo||ctx.until<Date.now()||current.rev!==op.rev)throw Error('资料已变化，不能撤销')
        db.supplementV1={...ctx.undo,rev:current.rev+1}
      }else db.supplementV1=D.apply(current,op,'local',Date.now())
    })
    ctx.undo=before;ctx.until=Date.now()+60000;ctx.box=db.supplementV1
  }
  return ctx.box
}
function view(ctx,date,now=Date.now()){
  const today=D.day(now),box=ctx.box
  const rows=box.rows.slice().sort((a,b)=>b.ts-a.ts)
  const onDay=rows.filter(r=>D.day(r.ts)===date)
  const plans=box.plans,tiles=[],todos=[]
  for(const p of date===today?plans:[]){
    const item=D.due(p,today)
    if(!item)continue
    const hit=rows.find(r=>r.plan===p.id&&r.item===item.id&&D.day(r.ts)===today)
    tiles.push({id:p.id,item:item.id,name:item.name,status:hit?'已吃 '+D.time(hit.ts):'今天该吃',hit:hit?.id||'',mine:!hit||hit.author===ctx.member})
    if(!hit)todos.push({id:p.id,item:item.id,hit:'',at:p.at,title:title(item),late:D.stamp(today,p.at)<now})
  }
  const last=date===today?rows[0]:onDay[0]
  const scheduled=tiles.map(t=>t.name+(t.hit?' 已吃':' 未吃'))
  for(const r of onDay)if(!tiles.some(t=>t.hit===r.id))scheduled.push(r.name+' 已吃')
  const daySummary=scheduled.join(' · ')||(date===today?'今天不用吃':'当天未记')
  return {active:plans.length>0,tiles,todos,daySummary,summary:onDay.map(r=>r.qty+r.unit).join(' · ')||'0 次',
    last:last?(D.day(last.ts)===date?'':D.day(last.ts).slice(5)+' ')+D.time(last.ts)+' · '+title(last):'还没记过',rows:onDay.map(r=>({...r,title:title(r),time:D.time(r.ts),mine:r.author===ctx.member}))}
}
function protectRestore(db,old){
  if(db.supplementV1!==undefined)D.state(db.supplementV1)
  if(old.supplementV1!==undefined){
    D.state(old.supplementV1)
    if(db.supplementV1===undefined)db.supplementV1=old.supplementV1
    else if(S.stableStringify(old.supplementV1)!==S.stableStringify(db.supplementV1))throw Error('本机补剂记录与备份不同，未覆盖')
  }
  if(old.supplementArchives)db.supplementArchives={...db.supplementArchives,...old.supplementArchives}
  if(old.records?.length){
    const incoming=new Map(db.records.map(r=>[r.id,r]))
    for(const r of old.records){
      const other=incoming.get(r.id)
      if(!other||S.stableStringify(r)!==S.stableStringify(other))throw Error('本机有不同记录，已停止覆盖')
    }
  }
}
module.exports={context,valid,save,view,title,protectRestore,empty}
