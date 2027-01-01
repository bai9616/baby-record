// All reads and writes use the caller's transaction. Never trust client identity fields.
const crypto = require('crypto')
const random = () => crypto.randomBytes(16).toString('hex')
const valid = x => typeof x === 'string' && /^[a-f0-9]{32}$/.test(x)
const avatars = ['🌱','🌻','🍊','🐳','🐻','🐰']
function check(ok, userMessage = '账号数据异常，请稍后重试') {
  if (!ok) throw Object.assign(Error(userMessage), {userMessage})
}
function nameOK(n) {
  return typeof n === 'string' && n.trim() && n.length <= 24 && !/[\x00-\x1f\x7f]/.test(n)
}
function view(a) {
  return {number:a.number,nickname:a.nickname,avatar:a.avatar,version:a.version}
}
module.exports = async function account(tx, owner, e, now, legacy) {
  const key = 'identity:'+owner
  const link = await tx.get(key)
  const op = e.op
  if (link !== null) check(link && valid(link.uid))
  let a = link && await tx.get('profile:'+link.uid)
  if (link) {
    check(a && a.owner === owner && valid(a.number) && nameOK(a.nickname) &&
      avatars.includes(a.avatar) && Number.isSafeInteger(a.version) && a.version > 0)
  }
  if (op === 'login' || op === 'register') {
    if (!link && op === 'login') return {unregistered:true}
    let uid = link && link.uid
    if (!link) {
      check(e.confirm === true,'请先确认创建账号')
      uid = random()
      const number = random()
      check(await tx.get('profile:'+uid) === null && await tx.get('number:'+number) === null)
      a = {owner,number,nickname:'小陶罐用户',avatar:avatars[0],version:1,created:now}
      await tx.set(key,{uid})
      await tx.set('profile:'+uid,a)
      await tx.set('number:'+number,{issued:true})
    }
    const session = random()
    await tx.set('session:'+session,e.persistent===true?{uid,owner,epoch:link?.epoch||0,issuedAt:now,persistent:true}:{uid,owner,epoch:link?.epoch||0,issuedAt:now,until:now+90*86400000,expires:now+86400000,...(typeof e.remember==='boolean'?{remember:e.remember}:{})})
    return {profile:view(a),session}
  }
  check(valid(e.session),'请重新登录')
  const sk = 'session:'+e.session
  const s = await tx.get(sk)
  const receipt = 'closed:'+e.session
  if (op === 'close' || op === 'progress') {
    const done = await tx.get(receipt)
    if (done && done.owner === owner) return {closed:true}
  }
  // Logout receipts are idempotent, including after a lost response.
  if(op==='logout'){
    if(s){
      check(s.owner===owner,'请重新登录')
      await tx.remove(sk)
    }
    return {loggedOut:true}
  }
  // A restore request is never consent. Undated legacy sessions may only
  // finish their existing day; a fresh login is required to opt in.
  const dated=Number.isSafeInteger(s?.issuedAt)&&s.issuedAt<=now
  const until=dated?s.until:Math.min(s?.until??s?.expires,s?.expires)
  const renew=dated&&s.remember===true&&e.remember===true&&(op==='read'||op==='household')
  check(s && s.owner===owner && link && s.uid===link.uid && (s.epoch??0)===(link.epoch??0) &&
    ((dated && s.persistent===true) || (Number.isSafeInteger(until) && until>now && Number.isSafeInteger(s.expires) &&
    (dated
      ? until<=s.issuedAt+90*86400000 && s.expires<=until
      : s.issuedAt===undefined && s.expires<=now+86400000 &&
        (s.until===undefined || Number.isSafeInteger(s.until)&&s.until<=now+90*86400000)) &&
    (s.expires>now || (s.remember===true && renew)))),'请重新登录')
  if(op==='revokeAll'){
    check(e.confirm===true,'请确认退出所有设备')
    await tx.set(key,{...link,epoch:(link.epoch||0)+1})
    await tx.remove(sk)
    return {loggedOut:true}
  }
  const upgrading=e.persistent===true&&e.confirmPersistent===true&&!s.persistent&&op==='read'&&dated
  if(upgrading){
    await tx.set(sk,{uid:s.uid,owner,epoch:s.epoch||0,issuedAt:s.issuedAt,persistent:true})
  }else if(renew && s.expires<=now){
    await tx.set(sk,{...s,until,remember:true,expires:Math.min(until,now+86400000)})
  }
  if(op==='read'){
    const result={profile:view(a),sessionPersistent:!!(s.persistent||upgrading)}
    if(e.startup==='journey'||e.startup==='timeline'){
      result.family=await require('./household')(tx,link.uid,owner,{command:'status',startup:e.startup},now)
    }
    return result
  }
  if (op === 'legacy')return legacy(link.uid)
  if (op === 'household') return require('./household')(tx,link.uid,owner,e,now)

  if (op === 'edit') {
    if (a.version !== e.version) return {conflict:true,profile:view(a)}
    check(nameOK(e.nickname) && avatars.includes(e.avatar),'请填写 1 至 24 个字的昵称并选择头像')
    a = {...a,nickname:e.nickname.trim(),avatar:e.avatar,version:a.version+1}
    await tx.set('profile:'+link.uid,a)
    return {profile:view(a)}
  }
  if (op === 'progress') return {closed:false}
  if (op === 'close') {
    check(e.confirm === true && e.version === a.version,'请重新核对账号资料')
    check(await tx.get('u'+owner) === null,'存在旧家庭关联，请先核对家庭责任')
    check(await tx.get('membership:'+link.uid) === null,'请先退出家庭或完成所有者交接')
    if(await tx.get('baby:'+link.uid))await tx.remove('baby:'+link.uid)
    await tx.remove('profile:'+link.uid)
    await tx.remove(key)
    await tx.remove(sk)
    await tx.set(receipt,{owner,at:now})
    return {closed:true}
  }
  check(false,'不支持的账号操作')
}
