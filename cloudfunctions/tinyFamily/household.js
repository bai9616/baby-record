const Sup=require('./supplements')
function supplementView(g,m,now=Date.now()){
  if(!g.baby||g.stopped||!active(m)||g.clearingAlbum)return {}
  const box=Sup.state(g.supplementV1)
  if(m.role!=='viewer')return {supplementV1:box}
  const rows=box.rows.filter(r=>visible(m,r.ts))
  return {supplementV1:{rev:box.rev,rows,plans:visible(m,now)?box.plans.map(p=>({...p,note:''})):[]}}
}
async function changeSupplement(tx,g,m,e,now){
  check(g.baby&&!g.stopped&&active(m)&&['owner','admin','writer'].includes(m.role),'当前家庭不可写')
  const op=e.operation
  check(op&&Number.isSafeInteger(op.rev))
  if(op.action==='take'||op.action==='edit') check(Number.isSafeInteger(op.ts)&&op.ts>=(g.consent?.at??m.from),'不能登记授权共享之前的补剂记录')
  const box=Sup.state(g.supplementV1)
  const old=box.rows.find(r=>r.id===op.target)
  if(op.action==='edit'&&old){
    check(g.members.every(x=>!active(x)||visible(x,old.ts)===visible(x,op.ts)),'修改不能跨越成员授权边界')
  }
  let next
  if(op.action==='undo'){
    const u=g.supplementUndo
    check(u&&u.by===m.id&&u.scope===e.scope&&u.rev===box.rev&&op.rev===box.rev&&u.until>=now,'已发生变化，不能撤销')
    next=Sup.state({...box,rev:box.rev+1,[u.field]:[...box[u.field].filter(x=>x.id!==u.value.id),u.value]})
  }else next=Sup.apply(box,op,m.id,now)
  const field=op.action==='delete'?'rows':'plans'
  const value=box[field].find(r=>r.id===op.target)
  if(value&&['delete','remove','plan'].includes(op.action)){
    g.supplementUndo={field,value,rev:next.rev,by:m.id,scope:e.scope,until:now+60000}
  }else delete g.supplementUndo
  g.supplementV1=next
  check(Buffer.byteLength(JSON.stringify(g))<900000,'家庭存储空间不足，本次未保存')
  await tx.set('house:'+g.id,g)
  return {supplementV1:next}
}
const {id,digest,check,mutate}=require('./sharedRows')
function label(s){
  check(typeof s==='string'&&s.trim()&&s.trim().length<=12&&!/[\x00-\x1f]/.test(s),'请填写 1 至 12 字的称呼')
  return s.trim()
}
const DAY=86400000
function dayStart(value){
  check(typeof value==='string'&&/^(19|20)\d{2}-\d{2}-\d{2}$/.test(value),'请核对可见日期')
  const ts=Date.parse(value+'T00:00:00+08:00')
  check(Number.isSafeInteger(ts)&&new Date(ts+28800000).toISOString().slice(0,10)===value,'请核对可见日期')
  return ts
}
function readRange(e){
  if(e.startDay===undefined&&e.endDay===undefined)return null
  const from=dayStart(e.startDay)
  const until=e.endDay===''?null:dayStart(e.endDay)+DAY
  check(until===null||until>from,'结束日期不能早于开始日期')
  return {startDay:e.startDay,endDay:e.endDay,from,until}
}
const rangeFields=r=>r?{startDay:r.startDay,endDay:r.endDay}:{}
const visible=(m,ts)=>m.role!=='viewer'||(ts>=(m.range?.from??m.from)&&(m.range?.until==null||ts<m.range.until))
const membership=uid=>'membership:'+uid
const active=m=>!['pending','offered'].includes(m.role)
const manager=m=>['owner','admin'].includes(m.role)
const scope=(g,m)=>[g.id,g.baby?.id||'empty',m.id,m.epoch].join('.')
function info(g,m,now){
  const basic={role:m.role,scope:scope(g,m),member:m.id}
  if(!active(m))return {role:m.role,scope:basic.scope}
  const past=g.past
  const shared=past?.live&&!g.stopped
  return {...basic,...supplementView(g,m,now),
    ...(shared||m.role==='owner'&&past?{past:{id:past.id,live:!!shared,
      pages:past.pages,birth:shared&&m.role!=='viewer'?past.birth:'',
      author:past.author===m.id,removing:!!past.removing}}:{}),
    baby:g.baby?.name||'',name:m.name,from:m.role==='viewer'?(m.range?.from??m.from):(g.consent?.at??m.from),...rangeFields(m.role==='viewer'?m.range:null),stopped:g.stopped,
    archive:m.legacy&&!g.stopped?g.legacy?.epoch||'':'',cutDay:m.legacy?g.legacy?.day||0:0,
    transfer:g.offer===m.id,owner:m.role==='owner',manager:manager(m),
    feedingV1:1,careForm:1,drinksV1:1,memberCount:g.members.filter(active).length,seq:g.seq,write:!!g.baby&&m.role!=='viewer'&&!g.stopped,
    members:manager(m)?g.members.map(({id,name,role,proposed,range})=>({id,name,role,...rangeFields(range),...(proposed?{proposed}:{})})):[]}
}
function pullPage(g,m,e,now){
  const cursor=e.cursor||0
  check(Number.isSafeInteger(cursor)&&cursor>=0&&cursor<=g.seq)
  const rows=g.rows.filter(x=>x.seq>cursor).sort((a,b)=>a.seq-b.seq).slice(0,80)
  const next=rows.length?rows[rows.length-1].seq:g.seq
  return {cursor:next,more:next<g.seq,rows:rows.filter(x=>visible(m,x.ts))
    .map(x=>{
      if(x.deleted)return {id:x.id,deleted:true}
      // 1.0.7 treats every unknown row as measured milk. Keep the raw row unchanged.
      if(e.careSchema!==2){
        if(x.type==='water')return {...x,type:'food',value:'喝水 '+x.value+' ml'}
        if(['expressed','readyMilk'].includes(x.type))return {...x,type:'milk',familyNote:[x.type==='expressed'?'母乳瓶喂':'水奶',x.familyNote].filter(Boolean).join(' · ')}
        if(x.type==='feeding'){
          const {items,...legacy}=x
          const ml=items.reduce((n,i)=>n+(i.ml||0),0)
          const mins=Math.ceil(items.reduce((n,i)=>n+(i.leftMs||0)+(i.rightMs||0),0)/60000)
          return {...legacy,type:ml?'milk':'breast',value:ml||mins,familyNote:'新版喂养记录，请在新版查看明细'}
        }
      }
      const end=m.role==='viewer'?m.range?.until:null
      if(end&&x.type==='sleep'&&now>=end&&(!x.end||x.end>end)){
        const clipped={...x,end}
        delete clipped.endedBy
        return clipped
      }
      return x
    })}
}
async function household(tx,uid,owner,e,now){
  const key=membership(uid), link=await tx.get(key)
  const babyKey='baby:'+uid
  const baby=await tx.get(babyKey)
  const action=e.command
  if(action==='verifyRetired'){
    const old=await tx.get('retired:'+owner)
    return {retired:!!old?.source&&typeof e.token==='string'&&old.source===digest(e.token)}
  }
  if(!link){
    check(link===null)
    const legacy=await tx.get('u'+owner)
    if(legacy!==null){
      check(legacy?.gid,'旧家庭关联异常')
      const group=await tx.get('g'+legacy.gid)
      const member=group?.members?.find(x=>x.user===owner)
      check(member,'旧成员身份异常')
      return require('./upgrade')(tx,legacy.gid,group,member,uid,e,now)
    }
    if(action==='inspectInvite'){
      check(typeof e.code==='string'&&/^[0-9a-f]{32}$/.test(e.code),'请核对邀请码')
      const hash=digest(e.code), invite=await tx.get('ticket:'+hash)
      const group=invite&&invite.until>now&&await tx.get('house:'+invite.gid)
      check(group&&!group.stopped&&group.ticket===hash&&group.members.length<12,'邀请已失效或人数已满')
      return {preset:invite.preset||'',relation:invite.relation||'',...rangeFields(invite.range)}
    }
    if(action==='status')return {role:'none',baby:baby?.name||''}
    if(action==='link'||action==='unlink'){
      check(e.confirm===true)
      if(action==='link')await tx.set(babyKey,{id:baby?.id||id(),name:label(e.baby)})
      else if(baby)await tx.remove(babyKey)
      return {ok:true}
    }
    check(action==='create'||action==='join','家庭关系已失效')
    check(e.confirm===true)
    const m={uid,id:id(),name:label(e.name),epoch:id(),from:now,role:'pending'}
    let g
    if(action==='create'){
      m.role='owner'
      g={id:id(),baby:null,members:[m],rows:[],seq:0,stopped:false}
      if(e.startSharing===true){
        check(e.guardian===true,'请确认监护授权')
        g.baby={id:id(),name:label(e.baby)}
        g.consent={at:now,actor:m.id,version:1}
      }
    }else{
      check(typeof e.code==='string'&&/^[0-9a-f]{32}$/.test(e.code),'请核对邀请码')
      const hash=digest(e.code)
      const invite=await tx.get('ticket:'+hash)
      check(invite&&invite.until>now,'邀请已失效')
      g=await tx.get('house:'+invite.gid)
      check(g&&!g.stopped&&g.ticket===hash&&g.members.length<12,'邀请已失效或人数已满')
      check(!g.members.some(x=>x.name===m.name||x.uid===uid),'家庭称呼已使用')
      if(invite.preset){
        check(e.acceptPreset===invite.preset&&['viewer','writer'].includes(invite.preset),'请重新查看邀请权限')
        m.proposed=invite.preset
        if(invite.preset==='viewer'&&invite.range)m.range=invite.range
      }
      g.members.push(m)
      g.ticket=''
      await tx.remove('ticket:'+hash)
    }
    await tx.set(key,{gid:g.id})
    await tx.set('house:'+g.id,g)
    return info(g,m)
  }
  const g=await tx.get('house:'+link.gid)
  const m=g?.members.find(x=>x.uid===uid)
  check(m,'家庭关系异常，请核对')
  if(action==='status'){
    const state=info(g,m,now)
    if(active(m))state.serverTime=now
    if(state.owner&&!g.baby&&baby?.name)state.suggestedBaby=baby.name
    if(e.startup==='journey'&&state.member&&state.baby&&!g.stopped&&!g.clearingAlbum){
      state.initialMoments=await require('./moments').moments(tx,g,m,{command:'moments'},now)
      if(g.seq)state.initialCare=pullPage(g,m,{careSchema:2},now)
    }
    return state
  }
  check(!g.clearingAlbum||action==='dissolve','解散处理中，请由所有者继续解散')
  check(e.scope===scope(g,m),'家庭授权已变化，请刷新')
  if(action==='supplement')return changeSupplement(tx,g,m,e,now)
  if(['pastRead','pastPhoto','pastBegin','pastAppend','pastFinish','pastRemove'].includes(action)){
    check(active(m))
    return require('./historyShare')(tx,g,m,e,now)
  }
  if(['moments','postMoment','withdrawMoment','editMoment'].includes(action))
    return require('./moments').moments(tx,g,m,e,now)
  const t=g.members.find(x=>x.id===e.member)
  const own=m.role==='owner'
  let result={ok:true}
  if(action==='acceptRange'){
    check(m.role==='offered'&&!g.stopped&&e.confirm===true)
    m.role='viewer'
    m.from=now
    m.epoch=id()
  }else if(action==='share'){
    check(own&&!g.baby&&!g.stopped&&e.confirm===true&&e.guardian===true)
    const name=label(e.baby)
    g.baby={id:id(),name}
    g.consent={at:now,actor:m.id,version:1}
    for(const person of g.members){person.from=now;person.epoch=id()}
  }else if(action==='leave'||action==='remove'){
    const who=action==='leave'?m:t
    check(who&&who.role!=='owner'&&(who===m||manager(m)&&(own||!manager(who))))
    g.members=g.members.filter(x=>x!==who)
    if(g.offer===who.id)g.offer=''
    // Membership removal revokes this household only. Personal sessions remain valid.
    await tx.remove(membership(who.uid))
  }else if(action==='dissolve'){
    check(own&&e.confirm===true&&g.stopped,'请先停止共享并确认解散')
    check(!g.past,'请先撤回共享历史，再解散家庭')
    const remaining=await require('./moments').clear(tx,g)
    if(remaining)return {remaining,clearingAlbum:true}
    for(const person of g.members)await tx.remove(membership(person.uid))
    await tx.remove('house:'+g.id)
    return result
  }else if(action==='stop'||action==='resume'){
    check(own&&e.confirm===true)
    g.stopped=action==='stop'
    g.ticket=''
    g.offer=''
    for(const member of g.members)member.epoch=id()
  }else{
    check(active(m)&&!g.stopped,'共享已暂停或尚未批准')
    if(action==='record'||action==='pull')check(g.baby,'请先由所有者开启宝宝共享')
    if(action==='pull'){
      return pullPage(g,m,e,now)
    }
    if(action==='record'){
      const actor=m.role==='viewer'?m:{...m,from:g.consent?.at??m.from}
      if(e.kind==='edit'){
        const old=g.rows.find(x=>x.id===e.target&&x.ts>=actor.from)
        check(old&&g.members.every(x=>!active(x)||visible(x,old.ts)===visible(x,e.row?.ts)),
          '更正不能跨越成员授权边界')
      }
      result=await mutate(tx,g,actor,e,now)
    }
    else if(action==='invite'||action==='cancelInvite'){
      check(manager(m))
      g.ticket=''
      if(action==='invite'){
        result.code=id()
        g.ticket=digest(result.code)
        const preset=e.preset||'',relation=e.relation||''
        check(['','viewer','writer'].includes(preset)&&['','爸爸','妈妈','爷爷','奶奶','外公','外婆','家人'].includes(relation))
        const range=preset==='viewer'?readRange(e):null
        await tx.set('ticket:'+g.ticket,{gid:g.id,until:now+900000,preset,relation,range})
      }
    }else if(action==='accept'||action==='decline'){
      check(g.offer===m.id&&!own)
      g.offer=''
      if(action==='accept'){
        const prev=g.members.find(x=>x.role==='owner')
        prev.role='admin'
        prev.epoch=id()
        delete m.range
        m.role='owner'
        m.epoch=id()
      }
    }else{
      check(manager(m)&&t&&t!==m&&t.role!=='owner'&&(own||!manager(t)))
      if(action==='approve'){
        check(t.role==='pending')
        if(t.proposed){
          check(!g.stopped&&['viewer','writer'].includes(t.proposed)&&e.preset===t.proposed,'请核对邀请权限')
          t.role=t.proposed
          t.from=now
          delete t.proposed
        }else t.role='offered'
      }else if(action==='offer'){
        check(own&&active(t))
        g.offer=t.id
      }else{
        check(action==='role'&&active(t)&&(['writer','viewer'].includes(e.role)||own&&e.role==='admin'))
        if(e.role==='viewer'){
          const range=readRange(e)
          if(range)t.range=range
          else if(t.role!=='viewer'){delete t.range;t.from=now}
        }else delete t.range
        t.role=e.role
      }
      if(action!=='offer')t.epoch=id()
    }
  }
  if(action!=='record'){
    g.ticket=action==='invite'?g.ticket:''
    await tx.set('audit:'+id(),{gid:g.id,actor:m.id,action,target:t?.id||'',at:now})
  }
  check(Buffer.byteLength(JSON.stringify(g))<800000,'家庭存储达到测试上限，未写入')
  await tx.set('house:'+g.id,g)
  return result
}
module.exports=household
