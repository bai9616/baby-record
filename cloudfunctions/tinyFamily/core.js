const team=require('./team')
const {clean,dayStart}=require('./daily')
const crypto = require('crypto')
const id = () => crypto.randomBytes(16).toString('hex')
const hash = value => crypto.createHash('sha256').update(value).digest('hex')
function check(ok, message='无权操作，请刷新') {
  if (!ok) throw Object.assign(new Error(message), { userMessage: message })
}
// All membership checks and writes execute inside the same server transaction.
exports.handle = async function (tx, identity, e, now=Date.now(), archive=null) {
  check(identity)
  const user = hash(identity)
  if (e.action === 'account') {
    const legacy=async uid=>{
      check(['history','withdrawDay'].includes(e.command))
      const link=await tx.get('membership:'+uid)
      let source=null
      if(link){
        const g=await tx.get('house:'+link.gid)
        const member=g?.members.find(x=>x.uid===uid)
        check(member?.legacy===user&&!g.stopped&&g.legacy?.epoch===e.epoch&&e.day<=g.legacy.day)
        source={...g.legacy,current:g.id}
      }
      const old=await exports.handle(tx,identity,{action:e.command,day:e.day,epoch:e.epoch,rev:e.rev},now,source)
      return {...old,canPublish:false}
    }
    return require('./account')(tx,user,e,now,legacy)
  }
  const key = 'u'+user
  if(!archive)check(!await tx.get('retired:'+user),'家庭已升级，请使用新版')
  const account = archive||await tx.get(key)
  let gid = account && account.gid
  let group, code
  if (e.action === 'create' || e.action === 'join') {
    check(!gid,'已加入家庭，请先刷新')
    const identityDoc=await tx.get('identity:'+user)
    if(identityDoc?.uid)check(!await tx.get('membership:'+identityDoc.uid),'已加入新版家庭，请使用新版')
    const name=String(e.name||'').trim()
    check(name.length>0 && name.length<=12,'称呼请填 1 至 12 个字')
    if(e.action==='create'){
      gid=id()
      group={members:[{user,name,role:'admin',id:id()}],notes:[]}
    } else {
      check(/^[a-f0-9]{32}$/.test(e.code),'请检查邀请码')
      const token=hash(e.code)
      const ticket=await tx.get('i'+token)
      check(ticket && ticket.until>now,'邀请码无效或已过期')
      gid=ticket.gid
      group=await tx.get('g'+gid)
      check(group && group.token===token,'邀请已失效')
      check(group.members.length<12,'家庭人数已满')
      check(!group.members.some(m=>m.name===name),'请换一个家庭称呼')
      group.members.push({user,name,role:ticket.role,id:id()})
      group.token=''
      await tx.remove('i'+token)
    }
    await tx.set(key,{gid})
  } else {
    if(!gid && e.action==='status') return {role:''}
    check(gid)
    group=await tx.get('g'+gid)
    check(group)
  }
  check(!group.cutover||archive?.current===group.cutover.id,'家庭已升级')
  const me=group.members.find(m=>m.user===user)
  check(me)
  const admin=me.role==='admin'
  const source=group.source
  const today=dayStart(now)
  const bound=admin && source && typeof e.token==='string' && hash(e.token)===source.digest
  if(e.action==='archive'){
    check(bound&&source.epoch,'仅管理员原设备可导出')
    const rev=source.archiveRev||0,days=source.days||[]
    if(e.rev!==undefined)check(e.rev===rev&&e.epoch===source.epoch,'家庭资料已变化，请重新导出')
    if(e.day===undefined)return {days,epoch:source.epoch,rev,sleep:source.timer?.start||null}
    check(days.includes(e.day))
    const doc=await tx.get(team.key(gid,source.epoch,e.day))
    return {rows:(doc?.items||[]).filter(i=>!i.deleted).map(i=>({...i.row,ref:hash(i.id),version:i.v}))}
  }
  if(['history','publishDay','withdrawDay'].includes(e.action)){
    check(source?.epoch&&e.epoch===source.epoch&&(admin||(me.role==='viewer'&&me.approved===true)))
    const day=e.day
    check(Number.isSafeInteger(day)&&day===dayStart(day)&&day>=0&&(day<today||day===archive?.day),'请选择北京时间昨天或更早的日期')
    const k='h'+team.key(gid,source.epoch,day)
    let doc=await tx.get(k)
    if(archive&&group.daily&&dayStart(group.daily.at)===day&&!doc){
      doc={rev:0,daily:group.daily}
    }
    if(e.action!=='history'){
      check(admin&&e.rev===(doc?.rev||0),'记录已变化，请刷新')
      const rev=e.rev+1
      if(e.action==='withdrawDay')doc={rev}
      else{
        check(bound&&e.confirm===true,'仅原记录设备可确认共享')
        const daily=clean(e.daily,day,day+86400000-1)
        check(daily.sleeping==null&&daily.rows.every(r=>r.type!=='sleep'||r.ts+r.minutes*60000<=day+86400000),'历史睡眠须按天切分')
        doc={rev,daily:{...daily,at:now,from:day}}
      }
      await tx.set(k,doc)
    }
    const daily=await team.view(tx,gid,source,day,doc?.daily||null,me)
    if(daily)daily.from=doc?.daily?day:Math.max(day,source.since)
    return {daily,rev:doc?.rev||0,published:!!doc?.daily,admin,canPublish:!!bound}
  }
  let token
  switch(e.action){
    case 'startSleep': case 'endSleep':
      await team.timer(tx,gid,group,me,e,now)
      break
    case 'record':
      await team.record(tx,gid,group,me,e,now)
      team.mark(source,dayStart(e.row.ts))
      break
    case 'grant': {
      const target=group.members.find(m=>m.id===e.id)
      check(admin&&target?.role==='viewer'&&target.approved===true)
      target.write=e.write===true
      break
    }
    case 'approve': {
      const target=group.members.find(m=>m.id===e.id)
      check(admin && target && target.role==='viewer')
      target.approved=true
      break
    }
    case 'enable':
      check(admin && !source,'请先停止原设备的共享')
      token=id()
      group.source={epoch:id(),digest:hash(token),since:e.includeToday===true?today:now,version:0}
      break
    case 'disable':
      check(admin)
      delete group.source
      delete group.daily
      break
    case 'sync': {
      check(bound && source.version===e.version,'共享授权已变化，请刷新')
      const from=Math.max(today,source.since)
      check(e.from===from,'日期已变化，请重新同步')
      let daily
      try{daily=clean(e.daily,from,now)}catch(_){check(false,'数据超出范围，请检查日期、时间和记录')}
      check(!source.timer||!daily.sleeping,'个人与家庭计时冲突，请先核对')
      // A foreground refresh of identical rows must not invalidate member consent.
      if(group.daily?.from===from&&group.daily.sleeping===daily.sleeping&&
        JSON.stringify(group.daily.rows)===JSON.stringify(daily.rows))break
      group.daily={...daily,from,at:now}
      source.version++
      break
    }
    case 'status': case 'create': case 'join': break
    case 'invite':
      check(admin && ['viewer','writer'].includes(e.role))
      code=id()
      if(group.token) await tx.remove('i'+group.token)
      group.token=hash(code)
      await tx.set('i'+group.token,{gid,role:e.role,until:now+900000})
      break
    case 'cancelInvite':
      check(admin)
      if(group.token) await tx.remove('i'+group.token)
      group.token=''
      break
    case 'revoke': {
      const target=group.members.find(m=>m.id===e.id)
      check(admin && target && target.role!=='admin')
      group.members=group.members.filter(m=>m!==target)
      await tx.remove('u'+target.user)
      if(group.token) await tx.remove('i'+group.token)
      group.token=''
      break
    }
    case 'note': {
      check(admin || me.role==='writer')
      const text=String(e.text||'').trim()
      check(text.length>0 && text.length<=140,'请填写 1 至 140 字')
      check(/^[0-9a-z-]{8,64}$/.test(e.requestId))
      const nid=hash(me.id+':'+e.requestId)
      if(!group.notes.some(n=>n.id===nid)){
        check(group.notes.length<200,'记录已满，请管理员整理，历史记录不会自动删除')
        group.notes.unshift({id:nid,author:me.name,text,ts:now})
      }
      break
    }
    case 'withdraw':
      check(admin)
      group.notes=group.notes.filter(n=>n.id!==e.id)
      break
    default: check(false)
  }
  if(e.action!=='status') await tx.set('g'+gid,group)
  const active=group.source
  const allowed=admin || (me.role==='viewer' && me.approved===true)
  let daily=allowed && active && group.daily && group.daily.at>=today?group.daily:null
  if(allowed&&active)daily=await team.view(tx,gid,active,today,daily,me)
  if(allowed&&active?.timer)daily={...(daily||{rows:[],from:Math.max(today,active.since),at:now}),sleeping:active.timer.start}
  return {timer:allowed&&!!active?.timer,timerVersion:active?.timerVersion||0,member:me.id,epoch:active?.epoch||'',write:me.write===true,daily,approved:allowed,enabled:!!active,serverTime:now,
    ...(token?{token}:{}),
    ...(bound && active?{from:Math.max(today,active.since),version:active.version}:{}),
    role:me.role,name:me.name,code:code||'',pending:admin && !!group.token,
    members:admin?group.members.map(({id,name,role,approved,write})=>({id,name,role,write:write===true,approved:approved===true})):[],
    notes:group.notes}
}
