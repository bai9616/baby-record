const crypto=require('crypto')
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const scope='preview:read:record'
const id=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s)
async function verify(get,owner,sessionHash,pf){
  if(!pf||!owner)return
  const link=await get('identity:'+owner)
  if(!id(link?.uid))return
  const uid=link.uid
  const a=await get('profile:'+uid)
  if(!a||a.owner!==owner||!id(a.number)||hash(a.number)!==pf)return
  const membership=await get('membership:'+uid)
  if(!id(membership?.gid))return
  const g=await get('house:'+membership.gid)
  if(!g||g.id!==membership.gid||g.stopped||!g.baby||!id(g.baby.id))return
  const m=g.members.find(x=>x.uid===uid)
  if(!m||!['owner','admin','writer'].includes(m.role))return
  return {g,m,binding:hash(JSON.stringify([owner,uid,link.epoch||0,g.id,g.baby.id,m.id,m.epoch,m.role,sessionHash]))}
}
function reader(t){
  return async key=>{
    const {data}=await t.collection('tinyjar_private').doc(key).get()
    if(!data||Object.hasOwnProperty.call(data,'_openid'))return null
    return data
  }
}
module.exports={reader,verify,id,scope,hash}
