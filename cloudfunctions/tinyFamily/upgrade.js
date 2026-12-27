const {check,id,digest}=require('./sharedRows')
const {dayStart}=require('./daily')
function role(m){
  if(m.role==='admin')return 'owner'
  check(m.role==='viewer','旧成员角色异常，请先核对')
  return !m.approved?'pending':m.write?'writer':'viewer'
}
// Upgrade the membership index, not the content. The old day documents remain
// canonical for dates before cutover, including snapshots with unknown authors.
module.exports=async function upgrade(tx,gid,old,who,uid,e,now){
  check(!old.cutover&&old.members.length<=12&&old.members.filter(x=>x.role==='admin').length===1&&
    new Set(old.members.map(x=>x.user)).size===old.members.length&&
    new Set(old.members.map(x=>x.id)).size===old.members.length,'旧家庭状态异常')
  const s=old.source, r=role(who)
  const preview=digest(JSON.stringify(old))
  const approvalKey='consent:'+gid
  const previous=await tx.get(approvalKey)
  const approvals=previous?.preview===preview?previous.members:{}
  const ready=m=>approvals[m.id]?.until>now
  const others=old.members.filter(m=>role(m)!=='owner')
  const blocked=!!s?.timer||old.daily?.sleeping!=null||others.some(x=>role(x)==='pending')
  if(e.command==='status'){
    if(r==='pending')return {role:'legacy',legacyRole:r,name:who.name,epoch:''}
    return {role:'legacy',legacyRole:r,name:who.name,epoch:s?.epoch||'',preview,blocked,
      days:s?.days?.length||0,projected:old.daily?.rows?.length||0,
      agreed:ready(who),waiting:others.filter(x=>!ready(x)).length}
  }
  check(['consent','migrate'].includes(e.command)&&e.confirm===true&&e.preview===preview,'旧资料已变化，请刷新重新核对')
  check(!blocked&&e.checked===true,'请先处理待审批、旧机待传和睡眠计时')
  if(e.command==='consent'){
    check(r!=='owner')
    approvals[who.id]={uid,until:now+86400000}
    await tx.set(approvalKey,{preview,members:approvals})
    return {ok:true}
  }
  check(r==='owner'&&e.guardian===true,'仅家庭所有者可确认切换')
  check(!s||(s.epoch&&typeof e.token==='string'&&digest(e.token)===s.digest),'请使用开启共享的原设备确认')
  check(typeof e.baby==='string'&&e.baby.trim()&&e.baby.length<=12,'请确认宝宝昵称')
  const g={id:id(),baby:{id:id(),name:e.baby.trim()},members:[],rows:[],seq:0,stopped:false,
    legacy:{gid,epoch:s?.epoch||'',day:dayStart(now)},consent:{version:1,at:now,actor:who.id}}
  for(const person of old.members){
    const account=await tx.get('identity:'+person.user)
    const index=await tx.get('u'+person.user)
    check(index?.gid===gid&&account?.uid&&
      (person===who?account.uid===uid:ready(person)&&approvals[person.id].uid===account.uid),
      '需所有原成员登录并核对旧设备，确认有效期 24 小时')
    check(!await tx.get('membership:'+account.uid),'成员已有家庭，请核对')
    const profile=await tx.get('profile:'+account.uid)
    check(profile?.owner===person.user,'成员账号异常')
    g.members.push({uid:account.uid,id:id(),legacy:person.user,name:person.name,role:role(person),from:now,epoch:id()})
  }
  check(await tx.get('old-copy:'+gid)===null,'原家庭已有迁移副本，请先核对')
  await tx.set('old-copy:'+gid,old)
  await tx.set('g'+gid,{...old,cutover:{at:now,id:g.id},token:''})
  if(old.token)await tx.remove('i'+old.token)
  for(const person of g.members){
    await tx.set('membership:'+person.uid,{gid:g.id})
    await tx.set('retired:'+person.legacy,{at:now,source:person.role==='owner'?s?.digest||'':''})
    await tx.remove('u'+person.legacy)
  }
  await tx.set('house:'+g.id,g)
  await tx.set('audit:'+id(),{action:'cutover',gid:g.id,at:now,preview})
  return {ok:true}
}
