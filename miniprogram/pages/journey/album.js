// Family data adapter for the original journey page. Its renderer and form stay in journey.js.
const auth=require('../../utils/session')
const mode=require('../../utils/accountMode')
const valid=(p,s)=>!!s&&p.albumState===s&&s.token===auth.token()
const day=t=>new Date(t+28800000).toISOString().slice(0,10)
const empty={albumLoading:false,growthList:[],growthDays:[],cards:[],selDetail:null,actions:[],growthSheet:null,jarPanel:'',hasDraft:false,
  albumWrite:false,albumError:'',albumMore:false,albumOlder:false,albumRange:'',albumBusy:false,empty:false,selectedDay:'',openDays:{},family:false,
  drafts:[],reports:[],pendingCleanups:[],feedback:false,birthday:false,birth:'',first:false,limit:14,cells:[],month:"",olderHistory:false,historyAvailable:false,agenda:null,axisDate:"",calendarDate:"",legend:"",calendar:false,setup:null,task:null}
function hide(p){
  clearInterval(p.albumTimer)
  p.albumState=null
  if(p.data.album)p.setData({...empty,album:false,stop:-1,current:-1,foldAll:false,stagesOpen:false})
}
function database(p){
  let localBirth=''
  if(!mode.gate&&valid(p,p.albumState)){
    try{localBirth=require('../../utils/store').load().baby.birth}catch(_){/* display the scoped shared data only */}
  }
  const records=[]
  for(const post of p.albumState?.posts||[]){
    const d=post.day||day(post.at)
    const birth=p.albumState?.history?.birth||localBirth
    if(birth){
      const [start,end]=require('../../utils/route').browseRange({baby:{birth}},p.data.stop,p.data.olderHistory)
      if(d<start||d>end)continue
    }else if((post.stage??3)!==p.data.stop)continue
    const ts=post.time?Date.parse(d+'T'+post.time+':00+08:00'):Date.parse(d+'T00:00:00+08:00')+(post.at+28800000)%86400000
    const base={id:post.id,ts,own:post.own,name:post.name}
    const note=post.kind!=='story'||!(post.photo||post.hasPhoto)
    if(note)records.push({...base,type:post.kind==='growth'?'growth':'note',milestone:post.kind==='milestone',text:post.text,
      height:post.text.match(/([0-9.]+) cm/)?.[1]||'',weight:post.text.match(/([0-9.]+) kg/)?.[1]||''})
    if(post.photo||post.hasPhoto)records.push({...base,id:post.id+'-pic',type:'photo',photoPath:post.photo||'moment:'+post.id+'-pic',photoDate:d,photoTime:post.time||'',
      sourceId:post.id,parentId:note?post.id:'',story:note?'':post.text})
  }
  const state=p.albumState
  const past=state?.history?.records||[]
  const shared={records,baby:{name:'',birth:state?.history?.birth||''}}
  const [lo,hi]=shared.baby.birth?require('../../utils/route').browseRange(shared,p.data.stop,p.data.olderHistory):[]
  const care=require('../../utils/pastView').care(state?.care||[])
  const originals=new Set(past.map(r=>r.source).filter(Boolean))
  for(const row of [...past,...care]){
    const d=row.photoDate||day(row.ts)
    if(lo&&(d<lo||d>hi))continue
    records.push(row)
  }
  if(mode.gate||!valid(p,p.albumState))return shared
  try{
    const db=require('../../utils/store').load()
    const route=require('../../utils/route')
    const [from,to]=route.browseRange(db,p.data.stop,p.data.olderHistory)
    const seen=new Set(records.map(r=>r.id))
    // Private rows are never added to posts or passed to the publishing API.
    for(const [i,r] of db.records.entries()){
      const id=r.id||'legacy:'+i
      if(originals.has(id))continue
      if(!['photo','growth','note','exam','feed','diaper','sleep','period','checkup','kick','birth'].includes(r.type)||seen.has(id))continue
      const d=r.type==='photo'&&/^\d{4}-\d{2}-\d{2}$/.test(r.photoDate)?r.photoDate:route.dayOf(r.ts)
      if(from&&(d<from||d>to))continue
      seen.add(id)
      records.push({...r,id,own:false,sourceId:'',local:true})
    }
    p.setData({historyError:''})
    return {...db,records,baby:shared.baby.birth?shared.baby:db.baby,personalRange:shared.baby.birth?[lo,hi]:[from,to]}
  }catch(e){
    p.setData({historyError:'原时光读取失败，请保留数据，暂勿恢复备份'})
    return shared
  }
}
async function refresh(p,page,status){
  const s=p.albumState
  if(!valid(p,s))return
  if(s.running){s.again=true;return}
  s.running=true
  try{
    const first=!s.scope&&page===undefined&&!p.data.calendar
    const me=status?.scope?status:await auth.request('status',first?{startup:'journey'}:{})
    if(!valid(p,s))return
    if(me.role==='none'&&!me.member){
      auth.select(false)
      p.lastBrowse=null
      hide(p)
      p.setData({needsFamily:true,archiveScope:'',historyError:'',focus:'',todoCount:0})
      return
    }
    if(!me.member||!me.baby||me.stopped)throw Error('请先加入已开启共享的家庭')
    if(s.scope&&s.scope!==me.scope){
      s.posts=[]
      p.setData(empty)
      page=undefined
    }
    if(s.scope!==me.scope){s.care=[];s.cursor=0;s.history=null}
    const browse=p.lastBrowse
    p.lastBrowse=null
    if(browse&&browse.scope===me.scope&&browse.token===s.token){
      const {stop,calendar,month,legend,calendarDate,selectedDay,limit,openDays,foldAll,olderHistory,axisDate}=browse
      p.setData({stop,calendar,month,legend,calendarDate,selectedDay,limit,openDays,foldAll,olderHistory,axisDate,scrollTo:'st'+stop})
    }
    if(p.warm?.token===s.token&&p.warm.scope===me.scope&&me.seq===p.warm.cursor&&Date.now()-p.warm.at<60000){
      s.care=p.warm.care
      s.cursor=p.warm.cursor
    }
    p.warm=null
    s.scope=me.scope
    // History and the current family ledger are independent reads under the same permission epoch.
    if(!valid(p,s))return
    if(p.data.calendar)page=undefined
    const calendar=!!p.data.calendar
    const displayCache=require('../../utils/familyReadCache')
    if(!s.cursor){
      const cached=displayCache.read(me)
      if(cached){s.care=cached;s.cursor=me.seq}
    }
    const pull=async()=>{
      if(me.seq&&s.cursor!==me.seq){
        const cache=new Map((s.care||[]).map(r=>[r.id,r]))
        let cursor=s.cursor||0
        for(;;){
          const result=first&&!cursor&&me.initialCare?me.initialCare:await auth.request('pull',{scope:s.scope,cursor})
          if(!valid(p,s))return
          for(const row of result.rows)row.deleted?cache.delete(row.id):cache.set(row.id,row)
          if(result.more&&result.cursor<=cursor)throw Error('时光还没读完，请刷新')
          cursor=result.cursor
          if(!result.more)break
        }
        s.care=[...cache.values()]
        s.cursor=cursor
        displayCache.save(me,s.care,cursor)
      }
    }
    // Wait for all reads before clearing state or retrying.
    const settle=promise=>promise.then(value=>({value}),error=>({error}))
    const [past,care,moments]=await Promise.all([
      settle(require('../../utils/pastView').load(s,me,()=>valid(p,s))),
      settle(pull()),
      settle(first&&!calendar&&me.initialMoments?Promise.resolve(me.initialMoments):auth.request('moments',{scope:s.scope,...(p.data.calendar?{indexOnly:true}:{})}))
    ])
    if(past.error)throw past.error
    if(care.error||moments.error)throw care.error||moments.error
    if(calendar!==!!p.data.calendar){s.again=true;return}
    const r=moments.value
    if(!valid(p,s))return
    const indexed=Number.isInteger(r.bucket)
    const posts=r.posts.map(post=>({...post,page:indexed?post.page:r.page}))
    const full=!!p.data.calendar
    if(indexed&&!full){s.again=true;return}
    if(full&&r.revision!==undefined&&s.fullRevision===r.revision&&s.fullScope===s.scope&&s.posts.length){
      posts.push(...s.posts.filter(post=>post.page<(indexed?r.bucket*16:r.page)))
    }else if(full){
      for(let n=(indexed?r.bucket:r.page)-1;n>=0;n--){
        const chunk=await auth.request('moments',{scope:s.scope,...(indexed?{indexOnly:true,bucket:n}:{page:n})})
        if(!valid(p,s)||!p.data.calendar)return
        if(chunk.revision!==r.revision||(indexed?chunk.bucket:chunk.page)!==n||chunk.write!==r.write)throw Error('家庭权限有变化，请刷新')
        posts.push(...chunk.posts.map(post=>({...post,page:indexed?post.page:n})))
      }
    }
    // Keep newer days when paging backwards. A changed revision invalidates all previously read pages.
    let oldest=r.page
    if(!full&&Number.isInteger(page)){
      const target=Math.max(0,Math.min(r.page,page))
      for(let n=r.page-1;n>=target;n--){
        if(s.revision!==undefined&&s.revision===r.revision&&s.page<=n&&s.latest>=n){
          posts.push(...s.posts.filter(x=>x.page===n))
        }else{
          const chunk=await auth.request('moments',{scope:s.scope,page:n})
          if(!valid(p,s))return
          if(chunk.revision!==r.revision)throw Error('时光已更新，请刷新')
          posts.push(...chunk.posts.map(post=>({...post,page:n})))
        }
        oldest=n
      }
    }
    if(!valid(p,s))return
    if(calendar!==!!p.data.calendar){s.again=true;return}
    s.revision=full?undefined:r.revision
    s.latest=r.page
    s.fullRevision=full?r.revision:undefined
    s.fullScope=s.scope
    s.posts=posts
    s.page=oldest
    s.requested=full?undefined:page
    s.supplementV1=me.supplementV1
    s.verified=Date.now()
    p.setData({albumLoading:false,familyHeadline:require('../../utils/familyHeadline')(me.baby),archiveScope:s.scope,albumRange:me.startDay?me.startDay+' 至 '+(me.endDay||'不限'):'',albumWrite:r.write,
      albumMore:!full&&oldest>0,albumOlder:!full&&page!==undefined,albumError:'',today:day(me.serverTime||Date.now())})
    p.draw()
    if(browse?.scrollTop>0&&browse.scope===me.scope&&browse.token===s.token){
      const restore=()=>{if(valid(p,s))wx.pageScrollTo?.({scrollTop:browse.scrollTop,duration:0})}
      if(wx.nextTick)wx.nextTick(restore);else restore()
    }
    p.consumeGrowth?.(s.scope)
  }catch(err){
    if(valid(p,s)){
      s.posts=[];s.care=[];s.cursor=0;s.history=null
      p.setData({...empty,albumError:err.message})
      p.draw()
    }
  }finally{s.running=false;if(s.again&&valid(p,s)){s.again=false;refresh(p)}}
}
function poll(p,s){
  clearInterval(p.albumTimer)
  p.albumTimer=setInterval(()=>{
    if(!valid(p,s)||s.saving)return
    if(Date.now()-s.verified>30000){s.posts=[];s.care=[];s.cursor=0;s.history=null;s.supplementV1=null;p.setData(empty);p.draw()}
    refresh(p,s.requested)
  },12000)
}
function show(p,status){
  if(!mode.enabled)return false
  if(!auth.token()||!auth.selected()){
    hide(p)
    p.setData({canOpenAlbum:!!auth.token()})
    return false
  }
  if(valid(p,p.albumState)){
    poll(p,p.albumState)
    refresh(p,p.albumState.requested)
    return true
  }
  hide(p)
  p.invalidateImport()
  const s=p.albumState={token:auth.token(),posts:[]}
  p.setData({...empty,album:true,albumLoading:true,albumLab:!!mode.gate,stop:3,current:3,scrollTo:'st3',today:day(Date.now()),canOpenAlbum:false})
  if(!mode.gate){
    try{
      const db=require('../../utils/store').load()
      const current=require('../../utils/route').current(db)
      if((mode.familyOnly||db.records.length)&&current>=0)p.setData({stop:current,current,scrollTo:'st'+current})
    }catch(e){/* database reports read errors */}
    p.draw()
  }
  refresh(p,undefined,status)
  poll(p,s)
  return true
}
async function change(p,cmd,args){
  const s=p.albumState
  if(!valid(p,s)||!p.data.albumWrite||s.saving)return
  if(s.running)return wx.showToast({title:'正在同步，请稍后重试',icon:'none'})
  s.saving=true
  p.setData({albumBusy:true})
  try{
    await auth.request(cmd,{scope:s.scope,confirm:true,...args})
    if(!valid(p,s))return
    p.setData({growthSheet:null,jarPanel:'',albumError:''})
    await refresh(p,cmd==='postMoment'?undefined:s.requested)
  }catch(err){
    if(valid(p,s)){
      p.setData({albumError:err.message})
      if(p.data.growthSheet)p.setData({growthSheet:{...p.data.growthSheet,error:err.message}})
    }
  }finally{s.saving=false;if(valid(p,s))p.setData({albumBusy:false})}
}
function save(p){
  const x=p.data.growthSheet
  if(!x||!p.data.albumWrite)return
  let text=x.text.trim()
  const fail=error=>p.setData({growthSheet:{...x,error}})
  const photo=x.photos[0]?.path||''
  if(x.kind==='growth'){
    const h=String(x.height).trim(),w=String(x.weight).trim()
    if(!h&&!w||[h,w].some(v=>v&&(!/^\d{1,3}(?:\.\d{1,2})?$/.test(v)||+v<=0)))return fail('请核对身高或体重')
    text=[h&&h+' cm',w&&w+' kg'].filter(Boolean).join(' · ')
  }
  if(!text&&!photo||text.length>300)return fail('请填写 300 字以内的内容或选择照片')
  if(x.editId)return change(p,'editMoment',{target:x.editId,version:x.version,page:x.page,text})
  return change(p,'postMoment',{text,photo,day:x.date,stage:p.data.stop,kind:x.kind,opId:x.draftKey})
}
async function imageFor(s,post){
  if(!post||!s||s.token!==auth.token())return ''
  if(post.photo||!post.hasPhoto)return post.photo||''
  const result=await auth.request('moments',{scope:s.scope,page:post.page})
  if(result.revision!==s.fullRevision||auth.token()!==s.token)return ''
  return result.posts.find(x=>x.id===post.id)?.photo||''
}
function edit(p,id,loaded){
  const s=p.albumState
  const post=s?.posts.find(x=>x.id===id)
  if(!post?.own||!p.data.albumWrite)return
  if(post.hasPhoto&&!post.photo&&!loaded){
    return imageFor(s,post).then(photo=>{
      if(!valid(p,s)||!s.posts.includes(post))return
      if(!photo)throw Error('照片已更新，请刷新后重试')
      edit(p,id,photo)
    }).catch(()=>{if(valid(p,s))p.setData({albumError:'照片加载失败，请刷新后重试'})})
  }
  const kind=['growth','milestone'].includes(post.kind)?post.kind:'diary'
  p.setData({growthSheet:{kind,title:p.growthTitles[kind],editId:id,version:post.version,page:post.page??s.page,
    date:post.day||day(post.at),text:post.text,height:post.text.match(/([0-9.]+) cm/)?.[1]||'',
    weight:post.text.match(/([0-9.]+) kg/)?.[1]||'',photos:loaded||post.photo?[{path:loaded||post.photo}]:[]}})
}
function remove(p,target){
  const s=p.albumState
  const post=s?.posts.find(x=>x.id===target)
  if(!valid(p,s)||!p.data.albumWrite||!post?.own)return
  const page=post.page??s.page
  wx.showModal({title:'删除这条时光？',content:'家人将无法继续查看，本机原图不受影响。',success:r=>{
    if(r.confirm&&valid(p,s))p.scheduleRemoval(()=>{
      if(valid(p,s)&&p.data.albumWrite)change(p,'withdrawMoment',{target,page,version:post.version})
    })
  }})
}
// Only rendered pixels leave the device. Never upload a path, original file or EXIF.
function timed(run,message){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error(message)),12000)
    const ok=v=>{clearTimeout(timer);resolve(v)}
    const fail=()=>{clearTimeout(timer);reject(Error(message))}
    try{run(ok,fail)}catch(_){fail()}
  })
}
async function pixels(p,s,path){
  const check=()=>{if(!valid(p,s))throw Error('家庭已切换，请重新选择')}
  check()
  const canvas=await timed((ok,no)=>wx.createSelectorQuery().in(p).select('#albumCanvas')
    .fields({node:true}).exec(r=>r?.[0]?.node?ok(r[0].node):no()),'画布未就绪，请重试')
  const decode=src=>timed((ok,no)=>{
    const img=canvas.createImage()
    img.onload=()=>img.width&&img.height?ok(img):no()
    img.onerror=no
    img.src=src
  },'照片解码失败')
  let img
  try{img=await decode(path)}catch(_){
    check()
    const src=await timed((ok,no)=>wx.compressImage({src:path,quality:85,compressedWidth:1280,
      success:r=>r.tempFilePath?ok(r.tempFilePath):no(),fail:no}),'手机转码失败，请改选同一张相册照片')
    img=await decode(src)
  }
  // Only accept a JPEG rendered from pixels. Never send the picker or compressor output.
  const jpeg=v=>typeof v==='string'&&v.startsWith('data:image/jpeg;base64,/9j/')
  let encoded=false
  for(const edge of [640,480,320,224]){
    check()
    const scale=Math.min(1,edge/Math.max(img.width,img.height))
    canvas.width=Math.max(1,Math.round(img.width*scale))
    canvas.height=Math.max(1,Math.round(img.height*scale))
    try{canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)}
    catch(_){throw Error('照片绘制失败，请重试')}
    let direct=false
    for(const q of [.8,.6,.4,.25]){
      let photo
      try{photo=canvas.toDataURL('image/jpeg',q)}catch(_){break}
      if(!jpeg(photo))break
      direct=encoded=true
      if(photo.length<=96000)return photo
    }
    if(!direct&&wx.canvasToTempFilePath){
      const output=await timed((ok,no)=>wx.canvasToTempFilePath({canvas,fileType:'jpg',quality:.65,
        destWidth:canvas.width,destHeight:canvas.height,success:r=>ok(r.tempFilePath),fail:no},p),'画布导出失败，请重试')
      check()
      const data=await timed((ok,no)=>wx.getFileSystemManager().readFile({filePath:output,
        encoding:'base64',success:r=>ok(r.data),fail:no}),'压缩图读取失败')
      const photo='data:image/jpeg;base64,'+data
      if(jpeg(photo)){encoded=true;if(photo.length<=96000)return photo}
    }
  }
  throw Error(encoded?'压缩后图片仍过大':'手机无法导出 JPEG')
}
async function thumbnail(p,s,path){
  const key=s.sheet
  try{
    const photo=await pixels(p,s,path)
    if(valid(p,s)&&key===p.data.growthSheet?.draftKey)p.setData({growthSheet:{...p.data.growthSheet,photos:[{path:photo}]},albumError:''})
  }catch(err){
    if(valid(p,s)&&key===p.data.growthSheet?.draftKey)p.setData({growthSheet:{...p.data.growthSheet,error:err.message}})
  }
}
function batch(p,source){
  const s=p.albumState
  if(!valid(p,s)||!p.data.albumWrite||p.busy||s.saving)return
  p.setData({jarPanel:''})
  const scope=s.scope,gen=p.importGen=(p.importGen||0)+1
  const active=()=>valid(p,s)&&scope===s.scope&&p.importGen===gen&&p.data.albumWrite
  const read=async files=>{
    if(!active())return
    const P=require('../../utils/photo'),drafts=[],seen=new Set()
    let skipped=0
    p.busy=true
    wx.showLoading({title:'读取拍摄日期',mask:true})
    try{
      for(const f of files){
        if(!active())return
        try{
          if(await P.checkFile(f)){skipped++;continue}
          const item=await P.inspect({...f,tempFilePath:f.tempFilePath||f.path},p.data.today,source==='file'?'原文件':'相册')
          if(item.hash&&seen.has(item.hash)){skipped++;continue}
          if(item.hash)seen.add(item.hash)
          drafts.push({path:item.path,date:item.date,time:item.time,ready:item.ready,label:item.label,
            story:'',report:item.report||item.label,batchScope:scope,opId:Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)})
        }catch(_){skipped++}
      }
      if(!active())return
      p.updateDrafts(drafts,[])
    }finally{wx.hideLoading();if(gen===p.importGen)p.busy=false}
    if(!drafts.length)return wx.showToast({title:'未找到可导入的照片',icon:'none'})
    wx.pageScrollTo({scrollTop:0,duration:0})
    if(skipped)wx.showToast({title:'跳过重复或异常照片 '+skipped+' 张',icon:'none'})
  }
  p.albumPicking=true
  const callbacks={success:r=>read(r.tempFiles),complete:()=>{p.albumPicking=false},
    fail:e=>{if(active()&&!/cancel/i.test(e.errMsg||''))wx.showToast({title:'选取失败，请重试',icon:'none'})}}
  if(source==='camera')wx.chooseMedia({count:1,mediaType:['image'],sourceType:['camera'],sizeType:['original'],...callbacks})
  else if(source==='file')wx.chooseMessageFile({count:9,type:'file',...callbacks})
  else if(wx.getDeviceInfo?.().platform==='ios'&&wx.chooseImage){
    // Try the image-only original picker on iOS. Do not invent dates for stripped JPEGs.
    wx.chooseImage({count:9,sourceType:['album'],sizeType:['original'],...callbacks,
      success:r=>read((r.tempFiles?.length?r.tempFiles:r.tempFilePaths.map(path=>({path})))
        .map(f=>({...f,tempFilePath:f.path||f.tempFilePath})))})
  }
  else wx.chooseMedia({count:9,mediaType:['image'],sourceType:['album'],sizeType:['original'],...callbacks})
}
async function publishBatch(p){
  const s=p.albumState
  if(!valid(p,s)||!p.data.albumWrite||s.saving||p.busy)return
  const scope=s.scope,gen=p.importGen
  const active=()=>valid(p,s)&&s.scope===scope&&gen===p.importGen&&p.data.albumWrite
  const list=p.data.drafts.filter(d=>d.ready&&d.batchScope===scope)
    .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
  if(!list.length)return
  const done=new Set()
  p.busy=s.saving=true
  wx.showLoading({title:'保存到时光',mask:true})
  try{
    for(const d of list){
      if(!active())return
      try{
        let photo
        try{photo=await pixels(p,s,d.path);d.processingError=''}
        catch(err){d.processingError=err.message;throw err}
        if(!active())return
        await auth.request('postMoment',{scope,confirm:true,stage:p.data.stop,kind:'story',day:d.date,
          time:d.time||'',photo,text:d.story||'',opId:d.opId})
        done.add(d.opId)
      }catch(err){d.label=err.message||'保存未确认，请重试'}
    }
    if(!active())return
    const remain=p.data.drafts.filter(d=>!done.has(d.opId))
    p.updateDrafts(remain,[])
    if(done.size){
      p.setData({selectedDay:''})
      await refresh(p)
    }
    if(active())wx.showToast({title:'已发布 '+done.size+' 张'+(remain.length?'，另有 '+remain.length+' 张待处理':''),icon:'none'})
  }finally{
    s.saving=false
    if(gen===p.importGen)p.busy=false
    wx.hideLoading()
  }
}

function pick(p){
  const s=p.albumState
  if(!valid(p,s)||!p.data.albumWrite||!p.data.growthSheet)return
  s.sheet=p.data.growthSheet.draftKey
  p.albumPicking=true
  wx.chooseMedia({count:1,mediaType:['image'],sourceType:['album','camera'],
    success:r=>thumbnail(p,s,r.tempFiles[0].tempFilePath),complete:()=>{p.albumPicking=false}})
}
function preview(p,id){
  if(!valid(p,p.albumState))return
  const photo=database(p).records.find(r=>r.photoPath&&r.id===id)?.photoPath
  if(photo)wx.previewImage({urls:[photo],current:photo})
}
module.exports={imageFor,pixels,batch,publishBatch,show,hide,refresh,database,save,edit,remove,pick,preview}
