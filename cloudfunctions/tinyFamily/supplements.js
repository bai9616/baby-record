// Shared by the mini program and tinyFamily. Civil dates use Beijing time.
const units=['粒','滴','毫升','片','包','勺','支']
const day=t=>new Date(t+28800000).toISOString().slice(0,10)
const time=t=>new Date(t+28800000).toISOString().slice(11,16)
const stamp=(d,t='00:00')=>Date.parse(d+'T'+t+':00+08:00')
const validDay=d=>typeof d==='string'&&/^(19|20)\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(stamp(d))&&day(stamp(d))===d
const key=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s)
const validTime=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
function check(ok,msg='补剂资料异常，已停止保存'){if(!ok)throw Error(msg)}
function dose(x){
  check(x&&key(x.id)&&typeof x.name==='string'&&x.name.trim()&&x.name.length<=30,'请填写补剂名称')
  const qty=String(x.qty)
  check(/^\d{1,5}(\.\d{1,3})?$/.test(qty)&&+qty>0&&units.includes(x.unit),'请填写正数并选择单位')
  return {id:x.id,name:x.name.trim(),qty,unit:x.unit}
}
function plan(p){
  check(p&&key(p.id)&&validDay(p.start)&&validTime(p.at),'请核对开始日期和提醒时间')
  check(Number.isInteger(p.every)&&p.every>=1&&p.every<=365,'间隔请填 1 到 365 的整数')
  check(typeof p.note==='string'&&p.note.length<=200&&Array.isArray(p.items)&&p.items.length)
  const items=p.items.map(dose)
  check(new Set(items.map(x=>x.id)).size===items.length&&new Set(items.map(x=>x.name)).size===items.length,'同一组内不能重名')
  const shifts=p.shifts===undefined?[]:p.shifts
  check(Array.isArray(shifts)&&shifts.every(x=>validDay(x.date)&&key(x.item)))
  return {id:p.id,start:p.start,at:p.at,every:p.every,note:p.note,items,shifts:shifts.map(x=>({date:x.date,item:x.item}))}
}
function state(v){
  if(v===undefined)return {rev:0,plans:[],rows:[]}
  check(v&&Number.isSafeInteger(v.rev)&&v.rev>=0&&Array.isArray(v.plans)&&Array.isArray(v.rows))
  v.plans.forEach(plan)
  for(const r of v.rows){
    check(key(r.id)&&key(r.plan)&&key(r.item)&&key(r.author)&&Number.isSafeInteger(r.ts)&&validDay(day(r.ts)))
    dose(r)
  }
  check(new Set(v.plans.map(p=>p.id)).size===v.plans.length&&new Set(v.rows.map(r=>r.id)).size===v.rows.length)
  return v
}
function due(p,date){
  if(!validDay(date)||date<p.start)return
  const shift=(p.shifts||[]).filter(x=>x.date<=date&&x.date>=p.start&&p.items.some(i=>i.id===x.item)).sort((a,b)=>b.date.localeCompare(a.date))[0]
  const n=(stamp(date)-stamp(shift?shift.date:p.start))/86400000
  if(n%p.every)return
  const offset=shift?p.items.findIndex(i=>i.id===shift.item):0
  return p.items[(offset+n/p.every)%p.items.length]
}
function apply(source,e,author,now){
  const s=state(source)
  check(e.rev===s.rev,'资料已更新，请刷新后再试')
  const plans=s.plans.slice(),rows=s.rows.slice()
  const i=plans.findIndex(p=>p.id===e.target),j=rows.findIndex(r=>r.id===e.target)
  const today=day(now)
  if(e.action==='plan'){
    const p=plan(e.value)
    check(e.target===p.id)
    if(i<0)plans.push(p)
    else plans[i]=p
  }else if(e.action==='remove'){
    check(i>=0)
    plans.splice(i,1)
  }else if(e.action==='shift'){
    check(i>=0&&plans[i].start<=today&&plans[i].items.some(x=>x.id===e.item))
    plans[i]={...plans[i],shifts:plans[i].shifts.filter(x=>x.date<today).concat({date:today,item:e.item})}
  }else{
    const old=rows[j]
    if(old)check(old.author===author,'只能修改自己登记的补剂')
    if(e.action==='delete'){
      check(old)
      rows.splice(j,1)
    }else{
      check(e.action==='take'||e.action==='edit')
      check((e.action==='edit')===!!old&&key(e.target))
      const ts=e.ts
      check(Number.isSafeInteger(ts)&&ts<=now&&validDay(day(ts)),'时间不能晚于现在')
      const p=plans.find(x=>x.id===e.plan)
      const item=p?.items.find(x=>x.id===e.item)
      const same=old&&old.plan===e.plan&&old.item===e.item
      check(same||item,'种类已变化，请刷新')
      const snap=same?old:item
      const d=dose({id:e.target,name:snap.name,qty:e.qty??snap.qty,unit:e.unit??snap.unit})
      check(!rows.some(r=>r.id!==e.target&&r.plan===e.plan&&r.item===e.item&&day(r.ts)===day(ts)),'当天已登记，请编辑原记录')
      const row={...old,...d,ts,author,plan:e.plan,item:e.item}
      if(old)rows[j]=row
      else rows.push(row)
    }
  }
  return state({...s,rev:s.rev+1,plans,rows})
}
module.exports={units,day,time,stamp,validDay,dose,plan,state,due,apply}
