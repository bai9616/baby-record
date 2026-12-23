const {dayStart,clean}=require('./daily')
const key=(gid,epoch,day)=>'d'+gid+epoch.slice(0,16)+day
function check(ok,message){if(!ok)throw Object.assign(Error(message),{userMessage:message})}
async function record(tx,gid,group,me,e,now){
 const s=group.source
 check(s&&((me.approved&&me.role==='viewer'&&me.write===true)||me.role==='admin')&&e.member===me.id&&e.epoch===s.epoch,'记录权限或共享范围已变化')
 check(typeof e.request==='string'&&/^[a-z0-9-]{8,60}$/.test(e.request),'请求无效')
 const day=dayStart(e.row?.ts)
 check(Number.isSafeInteger(day)&&day>=dayStart(s.since)&&day<=dayStart(now),'不在共享时段内')
 const k=key(gid,s.epoch,day)
 const doc=await tx.get(k)||{items:[],ops:[]}
 const op=me.id+'-'+e.request
 if(doc.ops.includes(op))return
 check(doc.ops.length<800,'当天操作已达上限')
 const item=doc.items.find(i=>i.id===e.id)
 const review=me.role==='admin'
 if(e.id)check(item&&(item.owner===me.id||review)&&item.v===e.v,'记录已变化或无权修改，请刷新')
 if(e.undo){
   check(item&&!item.deleted,'已撤销')
   item.deleted=true;item.v++
 }else{
   const row=clean({rows:[e.row]},Math.max(day,s.since),now).rows[0]
   if(row.type==='sleep'){
     check(Number.isInteger(row.minutes)&&row.minutes>0&&row.ts+60000*row.minutes<=now,'请填写已结束睡眠')
     const end=row.ts+60000*row.minutes
     check(!s.timer||end<=s.timer.start,"请先结束家庭计时")
     check(end<=day+86400000,'跨日睡眠请分日填写')
     const list=doc.items.filter(i=>!i.deleted&&i!==item).map(i=>i.row)
     if(group.daily&&dayStart(group.daily.at)===day)list.push(...group.daily.rows)
     check(!list.some(r=>r.type==='sleep'&&r.ts<end&&row.ts<r.ts+r.minutes*60000)&&!(group.daily?.sleeping<end&&group.daily?.sleeping!=null),'与已有睡眠重叠，请核对')
   }
   if(item){
     check(!item.deleted&&item.row.ts===row.ts,'已撤销或时间改变')
     item.row=row;item.v++
   }else{
     check(doc.items.length<400,'当天记录已满')
     doc.items.push({owner:me.id,id:op,row,v:1})
   }
 }
 doc.ops.push(op);doc.at=now
 await tx.set(k,doc)
}
async function view(tx,gid,s,day,base,me){
 if(!s.epoch)return base
 const doc=await tx.get(key(gid,s.epoch,day))
 if(!doc)return base
 const rows=doc.items.filter(i=>!i.deleted).map(i=>{
   const edit=me.role==='admin'||(me.write&&i.owner===me.id)
   return {...i.row,...(edit?{id:i.id,v:i.v}:{}),shared:true}
 })
 return {...base,rows:[...(base?.rows||[]),...rows],at:Math.max(base?.at||0,doc.at),from:Math.max(day,s.since)}
}
function mark(s,day){
  if(!s.days)s.days=[]
  if(!s.days.includes(day))s.days.push(day)
  s.archiveRev=(s.archiveRev||0)+1
}
module.exports={record,view,key,mark}
async function timer(tx,gid,group,me,e,now){
 const s=group.source
 check(s?.epoch&&s.epoch===e.epoch&&me.id===e.member&&(me.role==='admin'||(me.approved&&me.write)),'无计时权限')
 check(e.version===(s.timerVersion||0),'计时状态已变化，请刷新')
 if(e.action==='startSleep'){
   check(!s.timer&&!group.daily?.sleeping,'已有进行中的睡眠')
   s.timer={start:now,owner:me.id}
 }else{
   check(s.timer&&now>s.timer.start,'没有可结束的家庭计时')
   const {start,owner}=s.timer
   const docs=[]
   for(let ts=start;ts<now;){
     check(docs.length<7,'计时超过七个自然日，请先核对')
     const day=dayStart(ts),end=Math.min(now,day+86400000)
     const k=key(gid,s.epoch,day)
     const doc=await tx.get(k)||{items:[],ops:[]}
     check(!doc.items.some(i=>!i.deleted&&i.row.type==='sleep'&&i.row.ts<end&&i.row.ts+i.row.minutes*60000>ts),'与共同睡眠记录重叠')
     check(!group.daily?.rows.some(r=>r.type==='sleep'&&r.ts<end&&r.ts+r.minutes*60000>ts),'与个人睡眠记录重叠')
     const minutes=Math.round((end-start)/60000)-Math.round((ts-start)/60000)
     doc.items.push({id:'timer-'+start+'-'+day,owner,v:1,row:{type:'sleep',ts,minutes}})
     doc.at=now
     docs.push({k,doc,day})
     ts=end
   }
   for(const {k,doc,day} of docs){await tx.set(k,doc);mark(s,day)}
   delete s.timer
 }
 s.timerVersion=(s.timerVersion||0)+1
 s.archiveRev=(s.archiveRev||0)+1
}
module.exports.timer=timer
