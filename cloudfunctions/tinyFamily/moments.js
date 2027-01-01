const {check,id,digest}=require('./sharedRows')
const active=m=>['owner','admin','writer','viewer'].includes(m.role)
const key=(g,n)=>'moments:'+g.id+':'+n
// Each compact index covers 16 original pages. Never copy image bytes into it.
const indexKey=(g,i)=>'albumIndex:'+g.id+':'+i
async function clear(tx,g){
  let end=g.albumPages||0
  const start=Math.max(0,end-6)
  while(end>start){
    end--
    await tx.remove(key(g,end))
    if(end%16===0&&g.hasAlbumIndex)await tx.remove(indexKey(g,end/16))
  }
  g.albumPages=end
  if(end){
    g.clearingAlbum=true
    await tx.set('house:'+g.id,g)
  }
  return end
}
async function savePage(tx,g,n,page){
  const k=indexKey(g,Math.floor(n/16))
  const index=await tx.get(k)||{pages:{}}
  index.pages[n]=page.posts.map(({photo,...post})=>({...post,hasPhoto:!!photo}))
  check(Buffer.byteLength(JSON.stringify(index))<750000,'目录太大，原记录已保留')
  g.hasAlbumIndex=true
  await tx.set(k,index)
  await tx.set(key(g,n),page)
  await tx.set('house:'+g.id,g)
}
async function moments(tx,g,m,e,now){
  check(g.baby&&!g.stopped&&active(m),'家庭时光暂不可用')
  const visible=p=>m.role!=='viewer'||(p.at>=(m.range?.from??m.from)&&(m.range?.until==null||p.at<m.range.until))
  const write=m.role!=='viewer'
  const pages=g.albumPages||0
  const load=async n=>{
    const page=await tx.get(key(g,n))
    check(page&&Array.isArray(page.posts),'时光内容暂时无法读取')
    return page
  }
  if(e.command==='moments'&&e.indexOnly===true){
    const i=e.bucket??Math.max(0,Math.ceil(pages/16)-1)
    check(Number.isInteger(i)&&i>=0&&i<Math.max(1,Math.ceil(pages/16)))
    const index=g.hasAlbumIndex?await tx.get(indexKey(g,i)):null
    const posts=[]
    for(let n=Math.min(pages,(i+1)*16)-1;n>=i*16;n--){
      // Old 1.0.7 books contain at most eight unindexed pages.
      if(!index?.pages?.[n])check(n<8,'相册索引异常，请刷新')
      const rows=index?.pages?.[n]||(await load(n)).posts
      for(const p of rows.filter(visible).reverse()){
        posts.push({page:n,id:p.id,at:p.at,name:p.name,text:p.text,hasPhoto:!!(p.hasPhoto||p.photo),
          own:p.author===m.id,stage:p.stage??3,day:p.day||'',time:p.time||'',kind:p.kind||'story',version:p.version||1})
      }
    }
    return {write,revision:g.albumRevision||0,bucket:i,page:Math.max(0,pages-1),posts}
  }
  if(e.command==='moments'){
    const n=e.page===undefined?Math.max(0,pages-1):e.page
    check(Number.isInteger(n)&&n>=0&&n<Math.max(1,pages))
    const posts=pages?(await load(n)).posts:[]
    return {revision:g.albumRevision||0,write,page:n,posts:posts.filter(visible).reverse().map(p=>({
      id:p.id,at:p.at,name:p.name,text:p.text,photo:p.photo,own:p.author===m.id,
      stage:p.stage??3,day:p.day||'',time:p.time||'',kind:p.kind||'story',version:p.version||1
    }))}
  }
  check(write&&e.confirm===true,'仅可记录成员可以发布和撤回')
  if(e.command==='withdrawMoment'||e.command==='editMoment'){
    check(Number.isInteger(e.page)&&e.page>=0&&e.page<pages)
    const page=await load(e.page)
    const index=page.posts.findIndex(p=>visible(p)&&p.id===e.target&&p.author===m.id)
    check(index>=0,'只能撤回自己发布的时光')
    const old=page.posts[index]
    if(e.version!==undefined)check(e.version===(old.version||1),'时光已更新，请刷新后再试')
    if(e.command==='editMoment'){
      check(e.version===(old.version||1)&&typeof e.text==='string'&&e.text.trim()&&e.text.length<=300,'请核对内容及版本')
      old.text=e.text.trim()
      old.version=e.version+1
    }else page.posts.splice(index,1)
    g.albumRevision=(g.albumRevision||0)+1
    await savePage(tx,g,e.page,page)
    return {ok:true}
  }
  check(e.command==='postMoment'&&typeof e.text==='string'&&typeof e.opId==='string'&&/^[a-z0-9_-]{8,64}$/i.test(e.opId))
  const text=e.text.trim(),photo=e.photo||''
  check(typeof photo==='string'&&(!photo||(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(photo)&&photo.length<=96000)),'请选择较小的照片')
  check((text||photo)&&text.length<=300,'请填写 300 字以内的内容或选择照片')
  const op=digest(m.id+':'+e.opId)
  const seen=g.momentOps||[]
  if(seen.includes(op))return {ok:true}
  const stage=e.stage??3,day=e.day??'',kind=e.kind??'story'
  check(Number.isInteger(stage)&&stage>=0&&stage<=5&&['story','diary','growth','milestone'].includes(kind))
  if(day!==''){
    const stamp=Date.parse(day+'T00:00:00+08:00')
    check(typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(stamp)&&stamp<=now&&
      new Date(stamp+28800000).toISOString().slice(0,10)===day,'请核对补录日期')
  }
  const time=e.time??''
  check(typeof time==='string'&&(!time||day&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)),'请核对拍摄时间')
  const post={id:id(),author:m.id,name:m.name,at:now,text,photo,stage,day,time,kind,version:1}
  let n=Math.max(0,pages-1),page=pages?await load(n):{posts:[]}
  if(page.posts.length>=20||Buffer.byteLength(JSON.stringify(page))+Buffer.byteLength(JSON.stringify(post))>640000){
    n++
    page={posts:[]}
  }
  check(n<256,'家庭相册已满，未保存的照片请保留原件')
  page.posts.push(post)
  g.albumRevision=(g.albumRevision||0)+1
  g.albumPages=n+1
  g.momentOps=[...seen,op].slice(-2048)
  check(Buffer.byteLength(JSON.stringify(g))<800000,'家庭存储达到测试上限')
  await savePage(tx,g,n,page)
  return {ok:true}
}
module.exports={moments,clear}
