const album=require('./album')
const auth=require('../../utils/session')
const accountMode=require('../../utils/accountMode')
const S=require('../../utils/store')
const R=require('../../utils/route')
const P=require('../../utils/photo')
const M=require('../../utils/remind')
const C=require('../../utils/cleanup')
const X=require('../../utils/r045')
const T=require('../../utils/photoTimeline')
const V=require('../../utils/vaccinePlan')
const DRAFT_KEY='baby-record-r045-draft'
const tip=title=>wx.showToast({title,icon:'none'})
const types=[
  ['period','note'],['checkup','kick','note'],['growth','note'],['feed','diaper','vaccine','sleep','growth','note'],
  ['feed','sleep','growth','vaccine','note'],['growth','vaccine','note']
]
const titles={note:'成长日记',vaccine:'疫苗体检'}
const emojis=['🌸','🍑','🎉','👣','🛴','📚']
const range=R.stageRange
Page({
  data:{resumeMessage:'pending',watchHint:require('../../utils/watch').genericHint,reports:[],version:S.VERSION,labels:R.labels,emojis,stop:-1,current:-1,family:false,drafts:[],limit:14,first:false,pendingCleanups:[],pendingCleanup:'',cleanupSaveFailed:false,growthSheet:null,growthList:[],hasDraft:false},
  onLoad(){wx.hideShareMenu();this.refreshCleanup()}, // R-021-01 重启读回待清理队列，提供重试入口
  // D-45 导入代次：切家人预览/取消/卸载都递增代次，旧导入/保存回调凭旧 token 一律失效，
  // 不得把含坐标/故事的私密草稿或诊断写回（尤其家人预览）。不是仅隐藏按钮。
  invalidateImport(){
    this.importGen=(this.importGen||0)+1
    this.busy=false
    this.setData({drafts:[],reports:[],readyCount:0,pendingCount:0,skipped:0})
    if(wx.hideLoading)wx.hideLoading()
  },
  onUnload(){clearTimeout(this.removeTimer);this.removeTimer=null;clearTimeout(this.flightTimer);this.lastBrowse=null;this.resumeTicket=null;album.hide(this);this.invalidateImport()},
  onPageScroll(e){this.lastTop=e.scrollTop},
  onHide(){this.undoRemoval();this.resumeTicket=null;this.span=this.delta=0;clearTimeout(this.flightTimer)
    this.setData({flight:null,pinching:false,compression:0,expansion:0})
    if(this.albumState&&this.data.album)this.lastBrowse={scrollTop:this.lastTop||0,token:this.albumState.token,scope:this.albumState.scope,olderHistory:!!this.data.olderHistory,axisDate:this.data.axisDate||'',stop:this.data.stop,calendar:this.data.calendar,month:this.data.month,legend:this.data.legend,calendarDate:this.data.calendarDate,selectedDay:this.data.selectedDay,limit:this.data.limit,openDays:this.data.openDays,foldAll:this.data.foldAll}
    else if(!this.data.first&&!this.data.family&&!accountMode.familyOnly)this.keepBrowse=true
    this.setData({task:null,cells:[]});
    if(this.albumPicking){clearInterval(this.albumTimer);this.setData({cards:[],growthDays:[],growthList:[],selDetail:null});return}
    const a=this.albumState
    this.warm=a?.verified&&!a.running&&a.token===auth.token()?{scope:a.scope,token:a.token,at:a.verified,care:a.care,cursor:a.cursor}:null
    album.hide(this)
    this.setData({resumeMessage:'pending',slowResume:false,familyHeadline:''})
  },
  async onPullDownRefresh(){
    try{await (this.albumState?album.refresh(this):this.onShow())}
    finally{wx.stopPullDownRefresh?.()}
  },
  photoMenu(){
    if(this.busy||this.albumPicking)return
    this.setData({jarPanel:'photos',task:null,growthSheet:null})
    const ticket=this.resumeTicket
    wx.showActionSheet({itemList:['📸 拍照','📷 从相册选','📁 从文件导入'],
      success:({tapIndex})=>{
        if(ticket!==this.resumeTicket)return
        this.setData({jarPanel:''})
        this.pick(['camera','album','file'][tapIndex])
      },complete:()=>this.setData({jarPanel:''})})
  },
  refreshFamily(){album.refresh(this)},
  recentGrowth(day=S.todayStr()){
    const db=this.data.album?album.database(this):S.load()
    const rows=(db.records||[]).filter(r=>!r.deleted&&!r.review&&R.dayOf(r.ts)<=day).slice().sort((a,b)=>b.ts-a.ts)
    const growth=rows.find(r=>r.type==='growth'),milestone=rows.find(r=>r.milestone),diary=rows.find(r=>r.type==='note'&&!r.milestone&&r.text)
    return {growth,milestone,diary}
  },
  toggleJar(e){
    if(this.data.family)return
    const panel=e.currentTarget.dataset.panel
    if(panel==='growth'){
      try{
        const {growth,milestone,diary}=this.recentGrowth()
        this.setData({lastGrowth:growth?[growth.height&&growth.height+' cm',growth.weight&&growth.weight+' kg'].filter(Boolean).join(' · '):'',lastMilestone:milestone?.text||'',lastDiary:diary?R.dayOf(diary.ts).slice(5):''})
      }catch(_){this.setData({lastGrowth:'',lastMilestone:'',lastDiary:''})}
    }
    this.setData({jarPanel:this.data.jarPanel===panel?'':panel,task:null,growthSheet:null})
  },
  onShow(){
    return require('../../utils/resumeFamily')(this,status=>this.showRecords(status),'journey')
  },
  joinFamily(){
    if(!auth.token())return wx.switchTab({url:'/pages/me/me'})
    wx.navigateTo({url:'/pages/family/family'})
  },
  retryResume(){this.onShow()},
  showRecords(status){
    if(accountMode.familyOnly){
      if(auth.token()&&!auth.invite){
        try{
          const db=S.load()
          if(require('../../utils/onboarding').needed(db)){
            album.hide(this)
            this.setupToken=auth.token()
            this.setData({first:true,needsFamily:false,stop:-1,current:-1,today:S.todayStr(),setup:null,birthday:false})
            return
          }
        }catch(_){this.setData({resumeMessage:'无法读取本机档案，请重试',resumeRetry:true});return}
      }
      const needsFamily=!auth.token()||!auth.selected()
      this.setData({needsFamily})
      if(needsFamily){album.hide(this);return}
    }
    if(accountMode.gate&&!auth.token())return wx.switchTab({url:'/pages/me/me'})
    if(accountMode.gate)auth.select(true)
    this.setData({familyHeadline:require('../../utils/familyHeadline')(status?.baby)})
    if(album.show(this,status))return
    if(this.data.jarPanel)this.setData({jarPanel:""})
    this.refreshCleanup()
    if(this.data.family&&(this.data.drafts.length||this.data.reports.length))this.invalidateImport()
    if(!this.data.family&&(this.data.drafts.length||this.data.reports.length))return
    const db=S.load(),today=S.todayStr()
    const current=R.current(db)
    const first=current<0
    // R-028 回看不改当前阶段：每次进入默认当前阶段；只有从补录页返回才保留浏览位置（R-029 返回原日）
    const keep=this.keepBrowse&&!first&&this.data.stop>=0
    this.keepBrowse=false
    const stop=first?-1:(keep?this.data.stop:current)
    this.setData({current,stop,today,first,scrollTo:'st'+Math.max(stop,0),
      month:keep?this.data.month:'',calendarDate:keep?this.data.calendarDate:'',selectedDay:keep?this.data.selectedDay:''})
    this.draw()
    if(!first)this.consumeGrowth()
  },

  // R-045 成长记录：日记/身高体重/里程碑/独立体检，草稿单独保存，切换不丢。
  growthTitles:{diary:'成长日记',growth:'身高体重',milestone:'成长里程碑',exam:'体检记录'},
  persistDraft(sheet){
    if(this.data.album)return
    try{ if(sheet)wx.setStorageSync(require("../../utils/localScope").key(DRAFT_KEY),sheet); else wx.removeStorageSync(require("../../utils/localScope").key(DRAFT_KEY)); }catch(e){}
    this.setData({hasDraft:!!sheet});
  },
  groupGrowthDays(rows){
    const days=[]
    for(const row of rows){
      let group=days[days.length-1]
      if(!group||group.day!==row.day){
        group={day:row.day,items:[],open:!days.length}
        days.push(group)
      }
      group.items.push(row)
    }
    return days
  },
  toggleGrowthDay(e){
    const day=e.currentTarget.dataset.day
    this.setData({growthDays:this.data.growthDays.map(g=>g.day===day?{...g,open:!g.open}:g)})
  },
  consumeGrowth(scope=''){
    const ticket=require('../../utils/growthHandoff').take(scope)
    if(!ticket)return
    if(this.data.family||this.data.first||this.data.album&&!this.data.albumWrite||this.data.hasDraft||this.data.growthSheet){
      tip(this.data.hasDraft?'请先处理已有成长草稿':'暂时不能新增成长记录')
      return
    }
    this.openGrowth({currentTarget:{dataset:{kind:ticket.kind}},day:ticket.day})
  },
  switchGrowthCard(e){
    const sheet=this.data.growthSheet
    if(!sheet?.fromChooser||sheet.kind===e.currentTarget.dataset.kind)return
    if(this.growthInitial!==S.stableStringify(sheet))return tip('请先保存或取消当前记录，再选择其他')
    this.openGrowth(e)
  },
  openGrowth(e){
    const fromChooser=this.data.jarPanel==='growth'||!!this.data.growthSheet?.fromChooser
    if(this.data.jarPanel)this.setData({jarPanel:""})
    if(this.data.family)return;
    const kind=e.currentTarget.dataset.kind;
    const day=e.day||this.data.selectedDay||S.todayStr();
    const sheet={kind,fromChooser,title:this.growthTitles[kind],date:day,text:'',height:'',weight:'',
      photos:[],removedIds:[],shared:false,error:'',editId:'',base:'',origTs:null,photoBase:{}};
    if(this.data.album){
      if(!this.data.albumWrite||!['diary','growth','milestone'].includes(kind))return
      sheet.draftKey=Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)
    }
    if(kind==='growth'){
      try{
        const recent=this.recentGrowth(day).growth
        if(recent){sheet.height=recent.height?String(recent.height):'';sheet.weight=recent.weight?String(recent.weight):''}
      }catch(_){/* never populate from an unverified or inaccessible history */}
    }
    this.growthInitial=S.stableStringify(sheet);this.setData({growthSheet:sheet});this.persistDraft(sheet);
  },
  resumeDraft(){
    if(this.data.family)return; // 家人面不恢复本人成长草稿
    let sheet=null; try{sheet=wx.getStorageSync(require("../../utils/localScope").key(DRAFT_KEY))}catch(e){}
    if(sheet&&sheet.kind)this.setData({growthSheet:{...sheet,title:this.growthTitles[sheet.kind]||'成长记录'}});
    else this.setData({hasDraft:false});
  },
  discardDraft(){this.persistDraft(null);this.setData({growthSheet:null});tip('草稿已放弃，旧记录和照片未动');},
  closeGrowth(){this.setData({growthSheet:null});this.draw();}, // 关闭保留草稿
  growthInput(e){const sheet={...this.data.growthSheet,[e.currentTarget.dataset.k]:e.detail.value,error:''};
    this.growthInitial=S.stableStringify(sheet);this.setData({growthSheet:sheet});this.persistDraft(sheet);},
  growthShared(e){const sheet={...this.data.growthSheet,shared:!!e.detail.value};
    this.growthInitial=S.stableStringify(sheet);this.setData({growthSheet:sheet});this.persistDraft(sheet);},
  chooseGrowthPhotos(){
    if(this.data.album)return album.pick(this)
    const sheet=this.data.growthSheet; if(!sheet||this.data.family)return;
    const remain=9-(sheet.photos||[]).length;
    if(remain<=0)return tip('最多选 9 张');
    wx.chooseMedia({count:remain,mediaType:['image'],sourceType:['album','camera'],sizeType:['compressed'],
      success:res=>{
        const cur=this.data.growthSheet; if(!cur)return; // 切换后迟到回调不写回已关闭表单
        const photos=(cur.photos||[]).concat(res.tempFiles.map(f=>({path:f.tempFilePath,temp:true})));
        const next={...cur,photos,error:''};this.setData({growthSheet:next});this.persistDraft(next);
      },fail:e=>{if(!/cancel/.test((e&&e.errMsg)||''))tip('未能选择照片，请检查授权');}});
  },
  previewGrowthPhoto(e){
    const sheet=this.data.growthSheet,path=e.currentTarget.dataset.path;
    const urls=(sheet?sheet.photos:[]).map(p=>p.path);
    if(urls.includes(path))wx.previewImage({urls,current:path});
  },
  removeGrowthPhoto(e){
    const i=+e.currentTarget.dataset.i,sheet=this.data.growthSheet;
    const target=sheet.photos[i]; if(!target)return;
    // 只从草稿移除；已有照片保存成功后才清理，取消/关闭不误删旧图
    const next={...sheet,photos:sheet.photos.filter((_,x)=>x!==i),
      removedIds:target.id?(sheet.removedIds||[]).concat(target.id):(sheet.removedIds||[])};
    this.setData({growthSheet:next});this.persistDraft(next);
  },
  editGrowth(e){
    if(this.data.album)return album.edit(this,e.currentTarget.dataset.id)
    if(this.data.family)return;
    const db=S.load(),r=db.records.find(x=>x.id===e.currentTarget.dataset.id);
    if(!r)return tip('记录不存在');
    const kind=r.type==='exam'?'exam':r.type==='growth'?'growth':r.milestone?'milestone':'diary';
    const photos=db.records.filter(x=>x.type==='photo'&&x.parentId===r.id)
      .map(x=>({id:x.id,path:x.photoPath}));
    if(r.photoPath&&!photos.some(p=>p.path===r.photoPath))photos.unshift({id:r.id,path:r.photoPath,legacy:true});
    // 照片基线：保存时按 ID 重验最新共享状态，编辑期间被改私密的照片不得被旧草稿回退共享
    const photoBase={};
    db.records.filter(x=>x.type==='photo'&&x.parentId===r.id)
      .forEach(x=>{photoBase[x.id]={family:x.family===true,path:x.photoPath};});
    const sheet={kind,fromChooser:false,title:this.growthTitles[kind],date:R.dayOf(r.ts),text:r.text||'',
      height:r.height||'',weight:r.weight||'',photos,removedIds:[],shared:r.family===true,
      error:'',editId:r.id,base:S.stableStringify(r),origTs:r.ts,photoBase};
    this.growthInitial=S.stableStringify(sheet);this.setData({growthSheet:sheet});this.persistDraft(sheet);
    wx.pageScrollTo({scrollTop:0,duration:200});
  },
  async saveGrowth(){
    if(this.data.album)return album.save(this)
    const sheet=this.data.growthSheet;
    if(!sheet||this.growthSaving||this.data.family)return;
    const now=Date.now();
    const ts=X.growthTs(sheet,now); // 未改日期保留原始时间戳；今天用当前时刻，不固定12:00
    const v=X.validateGrowthEntry(sheet.kind,{ts,text:sheet.text,height:sheet.height,
      weight:sheet.weight,photoCount:(sheet.photos||[]).length},now);
    if(!v.ok){this.setData({growthSheet:{...sheet,error:v.error}});return;}
    this.growthSaving=true;
    const created=[];
    try{
      const newPhotos=[];
      for(const p of sheet.photos||[]){
        if(!p.temp)continue;
        const saved=await S.savePhotoFile(p.path); // 拍摄/选图副本进自有目录
        created.push(saved.photoPath);newPhotos.push(saved);
      }
      let state='ok';const removedPaths=[];
      S.commitLatest(db=>{
        let main=sheet.editId?db.records.find(r=>r.id===sheet.editId):null;
        if(sheet.editId&&!main){state='gone';return false;}
        if(main&&S.stableStringify(main)!==sheet.base){state='conflict';return false;}
        // 待移除照片路径在编辑期间被改：中止，避免删错文件（草稿保留）
        const photoBase=sheet.photoBase||null;
        for(const id of sheet.removedIds||[]){
          const cur=db.records.find(r=>r.id===id&&r.type==='photo'&&r.parentId===(main&&main.id));
          if(cur&&photoBase&&photoBase[id]&&photoBase[id].path!==cur.photoPath){state='conflict';return false;}
        }
        if(!main){main={id:S.uid(),...v.record};db.records.push(main);}
        else Object.assign(main,v.record);
        if(sheet.kind==='diary'||sheet.kind==='milestone')main.family=sheet.shared===true;
        else delete main.family; // 体检/测量默认私密，不进共享
        for(const saved of newPhotos){
          db.records.push({id:S.uid(),type:'photo',ts,parentId:main.id,
            photoId:saved.photoId,photoPath:saved.photoPath,photoDate:sheet.date,
            story:'',family:(sheet.kind==='diary'||sheet.kind==='milestone')?sheet.shared===true:false});
        }
        for(const id of sheet.removedIds||[]){
          const idx=db.records.findIndex(r=>r.id===id&&r.type==='photo'&&r.parentId===main.id);
          if(idx>=0){removedPaths.push(db.records[idx].photoPath);db.records.splice(idx,1);}
          else if(id===main.id&&main.photoPath){removedPaths.push(main.photoPath);
            delete main.photoId;delete main.photoPath;delete main.photoHash;}
        }
        // P0 防隐私回退：已有照片的共享权限只能由明确针对该照片的操作改变。
        // 日记文字编辑、日记共享开关、打开/保存草稿（含无基线旧草稿、连续多次编辑）
        // 一律不顺带改动已有照片 family——私密照片不得被日记 shared 自动恢复共享，
        // 混合权限各保持最新状态。新照片已按 sheet.shared 写入初始状态。
        // 体检/测量默认私密，仍强制收紧为 false（只收紧、不放宽）。
        if(sheet.kind!=='diary'&&sheet.kind!=='milestone'){
          db.records.forEach(r=>{
            if(r.type==='photo'&&r.parentId===main.id)r.family=false;
          });
        }
      });
      if(state!=='ok'){
        for(const path of created)await S.deletePhotoFile(path);
        this.setData({growthSheet:{...sheet,error:state==='gone'?'记录已被删除，草稿已保留':'记录已被修改（冲突），草稿已保留，请重新打开再编辑'}});
        return;
      }
      for(const path of removedPaths){
        if(path&&!S.load().records.some(r=>r.photoPath===path)){
          if(!(await S.deletePhotoFile(path)))C.enqueue(path);
        }
      }
      this.persistDraft(null);this.setData({growthSheet:null});this.draw();
      tip('已保存到时光');
    }catch(e){
      for(const path of created){
        if(!S.load().records.some(r=>r.photoPath===path))await S.deletePhotoFile(path);
      }
      this.setData({growthSheet:{...sheet,error:'保存失败，草稿已保留，请重试'}});
    }finally{this.growthSaving=false;}
  },
  undoRemoval(){
    clearTimeout(this.removeTimer)
    this.removeTimer=null
    if(this.data.pendingRemoval)this.setData({pendingRemoval:false})
  },
  scheduleRemoval(run){
    if(this.removeTimer)return tip('请先处理上一条删除')
    this.setData({pendingRemoval:true})
    const token=auth.token(),ticket=this.resumeTicket
    this.removeTimer=setTimeout(()=>{
      this.undoRemoval()
      if(token===auth.token()&&ticket===this.resumeTicket)run()
    },5000)
  },
  deleteGrowth(e){
    if(this.data.album)return album.remove(this,e.currentTarget.dataset.id)
    if(this.data.family)return;
    const id=e.currentTarget.dataset.id;
    const base=S.stableStringify(S.load().records.filter(r=>r.id===id||r.parentId===id))
    const ticket=this.resumeTicket
    wx.showModal({title:'删除这条成长记录？',content:'关联照片副本一并删除，不删手机相册原件。',
      confirmText:'删除',confirmColor:'#d93a2b',success:res=>{
        if(!res.confirm||ticket!==this.resumeTicket)return;
        this.scheduleRemoval(()=>{
        const paths=[];
        try{
          S.commitLatest(db=>{
            if(base!==S.stableStringify(db.records.filter(r=>r.id===id||r.parentId===id)))throw Error()
            const main=db.records.find(r=>r.id===id);if(!main)throw Error();
            db.records.filter(r=>r.type==='photo'&&r.parentId===id).forEach(r=>paths.push(r.photoPath));
            if(main.photoPath)paths.push(main.photoPath);
            db.records=db.records.filter(r=>r.id!==id&&!(r.type==='photo'&&r.parentId===id));
          });
        }catch(err){return tip('删除失败，请重试');}
        paths.forEach(path=>{if(path&&!S.load().records.some(r=>r.photoPath===path))
          S.deletePhotoFile(path).then(ok=>{if(!ok)C.enqueue(path);});});
        this.draw();tip('已删除');
        })
      }});
  },
  draw(){
    const db=this.data.album?album.database(this):S.load(),{stop,family,limit}=this.data
    if(this.data.album){
      for(const row of db.records){
        if(row.type==='photo'&&!row.local&&String(row.photoPath).startsWith('data:image/')){
          row.photoPath='moment:'+row.id
        }
      }
    }
    const today=S.todayStr()
    // 复审整改 P1：家人面无选日详情（切换时已清理，这里再兜底），
    // 家人展示模型不带年龄/推导阶段/生日等未授权信息。
    const sel=family||this.data.calendar?'':(this.data.selectedDay||'')
    const [from,to]=this.data.album&&!db.baby.birth?[]:R.browseRange(db,stop,this.data.olderHistory)
    const [loMonth,hiMonth]=[from,to]
    const anchor=loMonth&&loMonth>today?loMonth:hiMonth&&hiMonth<today?hiMonth:today
    const month=this.data.month||anchor.slice(0,7)
    // 复审整改 P1 分页：成长记录与卡片共用 limit 翻页（older 同步扩两处），
    // 不再固定 30 条漏显；选日视图成长记录全量显示当天，不被全部视图 limit 截断。
    // 成长列表只放日记/测量；体检与旧里程碑在里程碑处展示一次。家人严格 family===true，
    // 且不按本人浏览阶段过滤（与家人卡片全日期口径一致，保证可达）。
    const growthAll=db.records.filter(r=>(r.type==='growth'||(r.type==='note'&&!r.milestone))
      &&(!family||(r.type==="note"&&r.family===true))
      &&(family||!from||(R.dayOf(r.ts)>=from&&R.dayOf(r.ts)<=to))
      &&(!sel||R.dayOf(r.ts)===sel))
      .slice().sort((a,b)=>b.ts-a.ts)
    const growthPage=sel?growthAll:this.data.calendar&&!family?growthAll.filter(r=>R.dayOf(r.ts).startsWith(month)):growthAll
    const attached=new Map()
    for(const x of db.records){
      if(x.type!=='photo'||!x.parentId||(family&&x.family!==true))continue
      const key=x.parentId+'@'+(T.isDate(x.photoDate)?x.photoDate:R.dayOf(x.ts))
      if(!attached.has(key))attached.set(key,[])
      attached.get(key).push({id:x.id,path:x.photoPath,archive:/^(archive|moment):/.test(x.photoPath)})
    }
    const growthList=growthPage
      .map(r=>({id:r.id,own:!!r.own,local:!!r.local,type:r.type,day:R.dayOf(r.ts),time:family?'':S.fmtTime(r.ts),
        title:r.type==='growth'?('📏 '+S.recordTitle(r))
          :'📖 成长日记 · '+(r.text||'照片'),
        // 缩略图仅同日子照片；跨日照片只在拍摄日照片墙展示，归属不随翻页改变
        photos:attached.get(r.id+'@'+R.dayOf(r.ts))||[]}));
    // R-045-T01 同日统一组装：照片按拍摄时间升序、日记/测量/体检/接种各一处、
    // 里程碑生成展示不写库、家人严格 family===true（逻辑在 photoTimeline 独立模块）。
    // 去重按实际展示集合：父日记不在当前成长列表页时子照片进照片墙，不漏显不重复。
    const groups=T.dayGroups(db,{supplements:this.data.album?this.albumState?.supplementV1?.rows:db.supplementV1?.rows,linkLogs:true,family,today,events:this.data.album||this.data.calendar?[]:V.calendarEvents(db),
      shownParentIds:growthPage.map(r=>r.id),
      vaccineNames:Object.fromEntries(S.VACCINES.map(v=>[v[0],v[2]])),
      checkupNames:Object.fromEntries(S.CHECKUP_NODES.map(v=>[v[0],v[2]])),
      title:r=>r.ongoing?'睡眠 · 计时中':S.recordTitle(r),fmtTime:ts=>S.fmtTime(ts)})
    for(const g of Object.values(groups))g.entries=[]
    for(const item of growthList)groups[item.day]?.entries.push(item)
    if(this.data.album){
      const localIds=new Set(db.records.filter(r=>r.local).map(r=>r.id))
      const [lo,hi]=db.personalRange||[]
      for(const [date,group] of Object.entries(groups)){
        for(const pic of group.pics){pic.local=localIds.has(pic.id);pic.archive=/^(archive|moment):/.test(pic.path)}
        if(lo&&(date<lo||date>hi)){
          group.milestones=[]
          if(!group.pics.length&&!group.logs.length&&!growthList.some(r=>r.day===date))delete groups[date]
        }
      }
      const standalone=new Map(db.records.filter(r=>r.type==='photo'&&!r.parentId&&r.own).map(r=>[r.id,r.sourceId]))
      for(const group of Object.values(groups))for(const pic of group.pics){
        if(standalone.has(pic.id))pic.sourceId=standalone.get(pic.id)
      }
    }
    if(this.data.calendar&&!family&&!accountMode.gate&&(!this.data.album||this.data.albumWrite)){
      const local=db
      const inStage=date=>date&&date.startsWith(month)&&(!loMonth||date>=loMonth)&&(!hiMonth||date<=hiMonth)
      const daily=date=>groups[date]||(groups[date]={date,entries:[],pics:[],logs:[],plans:[],milestones:[]})
      const watch=require('../../utils/watch')
      const calendarEvents=this.data.album&&!local.personalRange?[]:V.calendarEvents(local)
      for(const event of calendarEvents){
        if(inStage(event.date))daily(event.date).plans.push((event.done?'已接种 · ':'待接种 · ')+event.name)
        const info=watch.confirmedCard(event)
        if(!info)continue
        for(const date of info.dates){
          if(!inStage(date))continue
          const g=daily(date)
          if(!g.watch)g.watch=[]
          g.watch.push(info)
        }
      }
      for(const r of local.reminders||[]){
        const date=r.onceDate
        if(!inStage(date))continue
        const g=daily(date)
        if(!g.tasks)g.tasks=[]
        g.tasks.push({id:r.id,title:r.title,time:r.time,done:!!local.reminderDone[date+'|custom-'+r.id]})
      }
    }
    let dates=Object.keys(groups).filter(d=>!from||(d>=from&&d<=to))
    if(family)dates=Object.keys(groups)
    dates=T.orderDates(dates,today)
    // 复审整改 P2：选日与全部视图互斥——选日时不渲染全部卡片，
    // 照片/里程碑/日志只在选日详情出现一次；回到全部恢复分页。
    const grid=this.data.calendar&&!family?require('../../utils/journeyMonth')(month,dates,groups,this.data.legend,this.data.calendarDate,today):null
    if(grid)dates=grid.matches
    if(grid)dates=dates.filter(d=>{
      const g=groups[d],f=this.data.legend
      const pics=g.pics.length||g.entries.some(x=>x.photos?.length)
      const records=g.logs.length||g.entries.length||g.milestones.length
      return !f?pics||records:f==='photo'?pics:f==='record'&&records
    })
    const win=sel?{dates:[],more:false}:T.pageWindow(dates,limit)
    const cards=win.dates.map(d=>{
      const c=groups[d]
      if(grid){
        c.tasks?.sort((a,b)=>String(a.time).localeCompare(String(b.time)))
        c.entries.sort((a,b)=>Number(!!b.photos.length)-Number(!!a.photos.length))
      }
      // 大事节点放大：有里程碑（出生/满月/周岁/体检/接种/旧里程碑）或接种计划那天
      const big=c.milestones.length>0||c.plans.length>0
      const open=this.data.openDays?.[d]??(typeof this.data.foldAll==='boolean'?!this.data.foldAll:d===today)
      const filter=grid&&this.data.legend
      const visible={...c,big,open,watch:filter&&filter!=='watch'?[]:c.watch||[],tasks:filter&&filter!=="todo"?[]:c.tasks||[],...(filter&&filter!=='plan'?{plans:[]}:{}),
        ...(filter&&filter!=='record'?{logs:[],milestones:[],entries:filter==='photo'?c.entries.filter(x=>x.photos?.length):[]}:{}),
        ...(filter&&filter!=='photo'?{pics:[]}:{} )}
      if(grid){
        const order=require('../../utils/journeyMonth').displayOrder
        visible.entryOrder=visible.entries.map(e=>order(e.time,e.photos?.length))
        visible.logOrder=visible.logs.map(text=>order(text,false))
      }
      visible.itemCount=T.visibleCount(visible,filter)
      return visible
    })
    const agenda=grid?require('../../utils/journeyMonth').agenda(grid.matches,groups,this.data.legend):null
    const actions=family||this.data.album?[]:(types[stop]||[]).map(k=>({k,title:titles[k]||S.TYPES[k].label}))
    const pending=family||this.data.album?[]:M.todayTodos(db,S.todayStr()).filter(t=>!t.done)
    const focus=pending.find(t=>t.vaccine) || pending[0]
    const selGroup=sel?groups[sel]:null
    const selDetail=sel?{date:sel,entries:selGroup?.entries||[],age:selGroup?selGroup.age:T.draftLabel(sel,db.baby.birth,db.due),
      pics:selGroup?selGroup.pics:[],logLinks:selGroup?.logLinks||[],logs:selGroup?selGroup.logs:[],plans:selGroup?selGroup.plans:[],
      milestones:selGroup?selGroup.milestones:[]}:null
    // R-029-01 历史补录范围 = 阶段范围 ∩ 截至今天；空区间（如未来阶段）禁用实际补录
    const hist=family||this.data.olderHistory||loMonth>today?null:this.histRange(db,stop)
    let hasDraft=false; try{hasDraft=!this.data.album&&!family&&!!wx.getStorageSync(require("../../utils/localScope").key(DRAFT_KEY))}catch(e){}
    const shownDates=new Set(win.dates)
    const shownGrowth=sel?growthList:growthList.filter(g=>shownDates.has(g.day))
    const growthDays=this.groupGrowthDays(shownGrowth)
    if(this.data.album)for(const group of growthDays){
      const prev=this.data.growthDays?.find(g=>g.day===group.day)
      if(prev)group.open=prev.open
    }
    const historyAvailable=!!(!family&&db.baby.birth&&T.addMonths(db.baby.birth,72)&&T.addMonths(db.baby.birth,72)<=today)
    this.setData({historyAvailable,month,monthTitle:month.replace('-', ' 年 ')+' 月',agenda,cells:grid?.cells||[],growthList:shownGrowth,growthDays,hasDraft,todoCount:pending.length,focus:focus?(focus.time?focus.time+' ':'')+focus.title:'',actions,cards,
      more:!sel&&win.more,birth:family?'':db.baby.birth,selectedDay:sel,
      futureStage:!!(loMonth&&loMonth>today),empty:!sel&&!cards.length&&!agenda?.length&&(!!grid||!growthList.length),stageName:family?'':(R.labels[stop]||''),selDetail,
      rangeFrom:hist?hist[0]:'',rangeTo:hist?hist[1]:today,canAdd:!!hist,
      browsing:!family&&stop!==this.data.current})
  },
  editTask(e){
    if(this.data.family||accountMode.gate||this.data.album&&!this.data.albumWrite)return
    const task=S.load().reminders.find(r=>r.id===e.currentTarget.dataset.id)
    if(!task)return
    this.taskOwner=auth.token()
    this.setData({task:{id:task.id,title:task.title,date:task.snoozeUntil||task.onceDate||S.todayStr(),time:task.time,base:S.stableStringify(task)}})
  },
  deleteTask(e){
    if(this.data.family||accountMode.gate||this.data.album&&!this.data.albumWrite)return
    const id=e.currentTarget.dataset.id,owner=auth.token(),ticket=this.resumeTicket
    const task=S.load().reminders.find(r=>r.id===id)
    if(!task)return
    wx.showModal({title:'删除这条待办？',content:task.title+' · '+(task.onceDate||task.snoozeUntil||'')+' '+(task.time||''),cancelText:'取消',confirmText:'删除',success:r=>{
      if(!r.confirm||owner!==auth.token()||ticket!==this.resumeTicket)return
      try{
        S.commitLatest(db=>{
          const match=db.reminders.find(x=>x.id===id)
          if(!match||S.stableStringify(match)!==S.stableStringify(task))throw Error()
          db.reminders=db.reminders.filter(x=>x.id!==id)
        })
        this.taskUndo={item:task,owner,local:require('../../utils/localScope').current(),until:Date.now()+60000};this.setData({taskUndoVisible:true})
        this.draw()
      }catch(_){tip('未保存，请稍后重试')}
    }})
  },
  undoTask(){
    const u=this.taskUndo
    if(!u||u.until<Date.now()||u.owner!==auth.token()||u.local!==require('../../utils/localScope').current()||this.data.family||accountMode.gate||this.data.album&&!this.data.albumWrite)return
    try{S.commitLatest(db=>{if(db.reminders.some(x=>x.id===u.item.id))throw Error();db.reminders.push(u.item)})
      this.taskUndo=null;this.setData({taskUndoVisible:false});this.draw()
    }catch(_){tip('待办已发生变化，未覆盖')}
  },
  startTask(){
    if(this.data.family||accountMode.gate||this.data.album&&!this.data.albumWrite)return
    this.taskOwner=auth.token()
    this.setData({jarPanel:'',growthSheet:null,task:{date:(this.data.calendar?this.data.calendarDate:this.data.selectedDay)||S.todayStr(),time:'09:00',title:''}})
  },
  taskField(e){this.setData({task:{...this.data.task,[e.currentTarget.dataset.field]:e.detail.value}})},
  cancelTask(){this.setData({task:null})},
  saveTask(){
    const task=this.data.task
    if(!task||this.taskOwner!==auth.token()||this.data.family||accountMode.gate||this.data.album&&!this.data.albumWrite)return
    if(!task.title.trim()||!T.isDate(task.date))return tip('请填写事项和日期')
    try{
      const db=S.load()
      if(task.id){
        const old=db.reminders.find(r=>r.id===task.id)
        if(!old||S.stableStringify(old)!==task.base)throw Error()
        old.title=task.title.trim()
        old.time=task.time
        if(old.onceDate){old.onceDate=task.date;delete old.snoozeUntil}
        else if(task.date!==S.todayStr())old.snoozeUntil=task.date
      }else db.reminders.push({id:S.uid(),title:task.title.trim(),time:task.time,onceDate:task.date})
      S.save(db)
    }catch(_){return tip('未保存，请稍后重试')}
    this.cancelTask();this.draw();tip('已加到 '+task.date)
  },
  toggleStages(){this.setData({stagesOpen:!this.data.stagesOpen})},
  toggleOlderHistory(){
    if(!this.data.historyAvailable||this.data.family)return
    this.setData({olderHistory:!this.data.olderHistory,stop:5,jarPanel:'',month:'',calendarDate:'',legend:'',selectedDay:'',axisDate:'',limit:14,openDays:{}})
    this.draw()
  },
  toggleCalendar(){
    const calendar=!this.data.calendar
    const axisDate=calendar?this.data.selectedDay:this.data.axisDate
    this.setData({jarPanel:'',task:null,growthSheet:null,calendar,axisDate:axisDate||'',selectedDay:calendar?'':axisDate||'',limit:14});this.draw();if(this.data.album)album.refresh(this)},
  shiftMonth(e){
    const [year,month]=this.data.month.split('-').map(Number)
    const delta=Number(e.currentTarget.dataset.step)
    if(![-1,1].includes(delta))return
    const next=new Date(year,month-1+delta,1)
    if(next.getFullYear()<1900||next.getFullYear()>2099)return
    this.selectMonth({detail:{value:R.dayOf(next).slice(0,7)}})
  },
  selectMonth(e){this.setData({month:e.detail.value,calendarDate:'',limit:14});this.draw()},
  selectCell(e){if(T.isDate(e.currentTarget.dataset.date))this.selectDate(e)},
  selectDate(e){this.setData({calendarDate:e.currentTarget.dataset.date||'',limit:14});this.draw()},
  filterMonth(e){
    const value=e.currentTarget.dataset.value
    this.setData({legend:this.data.legend===value?'':value,limit:14});this.draw()
  },
  pinchStart(e){
    if(this.data.calendar||e.touches.length!==2)return
    this.span=this.distance(e)
    this.delta=0
  },
  distance(e){const [a,b]=e.touches;return a&&b?Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY):0},
  pinchEnd(e){
    if(!this.span||e?.touches?.length>=2)return
    const delta=this.delta
    this.span=this.delta=0
    const patch={pinching:false,compression:0,expansion:0}
    if(Math.abs(delta)>.03)this.ignoreTapUntil=Date.now()+400
    if(e?.type!=='touchcancel'&&Math.abs(delta)>=.22){
      patch.foldAll=delta<0
      patch.openDays={}
    }
    this.setData(patch)
    this.draw()
  },
  pinchMove(e){
    const width=this.distance(e)
    if(!this.span||!width)return
    const raw=(width/this.span-1)*2.1
    this.delta=Math.sign(raw)*Math.max(0,Math.abs(raw)-.015)
    this.setData({pinching:true,compression:Math.min(1,Math.max(0,-this.delta)),expansion:Math.min(1,Math.max(0,this.delta))})
  },
  flyStage(stop){
    if(!this.data.stagesOpen||typeof this.createSelectorQuery!=='function')return
    const q=this.createSelectorQuery()
    q.select('#st'+stop+' .circle').boundingClientRect()
    q.select('.stageTrigger').boundingClientRect()
    q.exec(([a,b])=>{
      if(!a||!b||stop!==this.data.stop)return
      this.setData({flight:{stop,x:a.left,y:a.top,size:a.width,dx:b.left-a.left,dy:b.top-a.top,ratio:b.width/a.width}},()=>{
        this.animate?.('.stageFlight',[{translateX:0,translateY:0,scale:1},{translateX:b.left-a.left,translateY:b.top-a.top,scale:b.width/a.width,ease:'ease-out'}],430)
        clearTimeout(this.flightTimer)
        this.flightTimer=setTimeout(()=>this.setData({flight:null}),450)
      })
    })
  },
  station(e){
    this.flyStage(+e.currentTarget.dataset.i)
    this.setData({olderHistory:false,stagesOpen:false,month:'',calendarDate:'',legend:'',axisDate:''})
    const stop=+e.currentTarget.dataset.i
    if(this.data.album)return this.visit(stop)
    if(this.data.first){
      const db=S.load()
      this.setData({pending:stop,birthday:true,picked:stop===1?db.due||'':db.baby.birth||'',
        setup:{name:db.baby.name||'',relation:db.caregiver||'',gender:db.baby.gender||'',mode:require('../../utils/feeding').view(db,'local','born').mode||''}})
      return
    }
    if(stop>=2&&!S.load().baby.birth){this.setData({pending:stop,birthday:true,picked:''});return}
    this.visit(stop)
  },
  setupField(e){
    if(!this.data.first||!this.data.setup)return
    const {field,value}=e.currentTarget.dataset
    const clear=field==='mode'&&this.data.pending===1&&this.data.setup.mode===value
    this.setData({setup:{...this.data.setup,[field]:clear?'':(value??e.detail.value)}})
  },
  birthChange(e){this.setData({picked:e.detail.value})},
  cancelBirth(){this.setData({birthday:false})},
  confirmBirth(){
    if(this.data.first){
      const {pending:stop,setup:x,picked}=this.data
      if(!Number.isInteger(stop)||stop<0||stop>5)return tip('请先选择阶段')
      if(stop>0&&!T.isDate(picked)){this.setData({setupInvalid:true});return tip(stop===1?'请选择预产期':'请选择出生日期')}
      if(stop>0&&x?.mode&&!['formula','mixed','breast'].includes(x.mode))return tip('请选择喂养方式')
      if(!x?.name.trim()||!x.relation.trim()){this.setData({setupInvalid:true});return tip('请填写昵称和你与宝宝的关系')}
      if(stop>=2&&(!x.mode||picked>S.todayStr())){this.setData({setupInvalid:true});return tip('请核对出生日期和喂养方式')}
      const db=S.load()
      if(R.current(db)>=0||this.data.album||(accountMode.familyOnly?this.setupToken!==auth.token()||!auth.token():auth.selected()))return tip('档案已变化，请重新进入')
      db.baby.name=x.name.trim()
      db.caregiver=x.relation.trim()
      if(stop===1){
        db.due=picked
        if(x.mode)require('../../utils/feeding').configure(db,'local','born',x.mode)
      }
      if(stop>=2){
        db.baby.birth=picked
        if(x.gender)db.baby.gender=x.gender
        require('../../utils/feeding').configure(db,'local','born',x.mode)
      }
      db.stop=stop;db.stage=R.stage(stop)
      try{S.save(db)}catch(_){return tip('保存失败，填写内容已保留')}
      this.setData({birthday:false,setup:null,first:false,current:stop})
      if(accountMode.familyOnly)return this.showRecords()
      return this.visit(stop)
    }
    if(!this.data.picked)return tip('请先选择出生日期')
    const db=S.load();db.baby.birth=this.data.picked;S.save(db)
    this.setData({birthday:false})
    if(this.data.first)this.setCurrent(this.data.pending)
    else this.visit(this.data.pending)
  },
  visit(stop){
    // R-028 只是回看：不写持久状态。首次选站走 setCurrent。
    if(this.data.first){this.setCurrent(stop);return}
    this.setData({stop,limit:14,scrollTo:'st'+stop,selectedDay:''})
    this.draw();wx.pageScrollTo({scrollTop:0,duration:200})
  },
  setCurrent(stop){
    const db=S.load();db.stop=stop;db.stage=R.stage(stop);S.save(db)
    this.setData({stop,current:stop,first:false,limit:14,scrollTo:'st'+stop,selectedDay:''})
    this.draw();wx.pageScrollTo({scrollTop:0,duration:200})
  },
  makeCurrent(){this.setCurrent(this.data.stop);tip('已设为当前阶段')},
  // R-029-01 历史范围：阶段起止与今天取交集，空区间返回 null（与记录表单共用 route 口径）
  histRange(db,stop){return this.data.album?['1900-01-01',this.data.today]:R.histRange(db,stop)},
  pickDay(e){
    // R-029 在所浏览阶段内选任意日期（含无记录日），看当天详情；R-029-01 选择时校验不跨阶段、不进未来
    const d=e.detail.value
    if(!d)return
    const hist=this.histRange(this.data.album?null:S.load(),this.data.stop)
    if(!hist||d<hist[0]||d>hist[1])return tip('只能选这个阶段内、今天以前的日期')
    this.setData({selectedDay:d});this.draw()
  },
  clearDay(){this.setData({selectedDay:''});this.draw()},
  add(e){
    if(this.data.family)return
    if(this.data.jarPanel)this.setData({jarPanel:""})
    const k=e.currentTarget.dataset.k
    const today=S.todayStr()
    // 疫苗是计划，未来日期另行保留，不受历史补录范围限制
    if(k==='vaccine'){
      const day=this.data.selectedDay||today
      this.keepBrowse=true
      getApp().activeDay=day;wx.navigateTo({url:'/pages/vaccine/vaccine?day='+day});return
    }
    // R-029-01 跳转时校验：空区间禁用；今天不在本站时必须先选合法日期
    const hist=this.histRange(S.load(),this.data.stop)
    if(!hist)return tip('这个阶段还没到，不能补录')
    let day=this.data.selectedDay
    if(!day){
      if(today<hist[0]||today>hist[1])return tip('请先选一个日期再补录')
      day=today
    }
    if(day<hist[0]||day>hist[1])return tip('只能补录这个阶段内、今天以前的日期')
    this.keepBrowse=true
    // R-029-01（第二次整改）把浏览站点（非持久当前站）传给表单，表单内改日期/保存都按该站重算拦截
    wx.navigateTo({url:'/pages/record/record?type='+k+'&day='+day+'&stop='+this.data.stop})
  },
  goRecord(){wx.switchTab({url:'/pages/timeline/timeline'})},
  editLog(e){
    if(Date.now()<this.ignoreTapUntil)return
    if(this.data.family)return
    const {date,index}=e.currentTarget.dataset
    const group=this.data.selDetail?.date===date?this.data.selDetail:this.data.cards?.find(c=>c.date===date)
    const link=group?.logLinks?.[index]
    const view=()=>{
      const state=this.albumState
      if(this.data.album&&(!state||state.token!==auth.token()||!state.verified||Date.now()-state.verified>30000))return tip('请刷新后查看')
      const content=group?.logs?.[index]
      if(content)wx.showModal({title:date+' · 记录明细',content,showCancel:false,confirmText:'知道了'})
    }
    if(!link)return view()
    if(this.data.album){
      const state=this.albumState
      if(!state||state.token!==auth.token())return tip('请刷新后查看')
      const source=state.care?.find(r=>'shared:'+r.id===link.id)
      if(!this.data.albumWrite||!link.id.startsWith('shared:')||source?.archived||source?.review||source?.deleted||source?.type==='sleep'&&!source.end)return view()
      return require('../../utils/journeyEdit').open(link.id.slice(7),state)
    }
    if(auth.selected()||accountMode.familyOnly)return tip('请重新核对家庭权限')
    try{
      const row=S.load().records.find(r=>r.id===link.id&&r.type===link.type)
      if(!row||R.dayOf(row.ts)!==date)return tip('记录已变化，请刷新')
      if(row.items||row.ongoing||row.type==='sleep'&&!row.end)return view()
      this.keepBrowse=true
      wx.navigateTo({url:'/pages/record/record?type='+row.type+'&id='+encodeURIComponent(row.id)})
    }catch(_){tip('记录读取失败，请重试')}
  },
  goSettings(){this.keepBrowse=true;wx.navigateTo({url:'/pages/settings/settings'})}, // 78 返回保留回看站/选中日
  toggleDay(e){
    if(Date.now()<this.ignoreTapUntil)return
    const d=e.currentTarget.dataset.date, openDays={...(this.data.openDays||{})}
    openDays[d]=!(openDays[d]??(typeof this.data.foldAll==='boolean'?!this.data.foldAll:d===this.data.today)); this.setData({openDays}); this.draw()
  },
  openFeedback(){this.setData({feedback:true,feedbackText:''})},
  closeFeedback(){this.setData({feedback:false})},
  fbInput(e){this.setData({feedbackText:e.detail.value})},
  copyFeedback(){
    const text=(this.data.feedbackText||'').trim()
    if(!text)return tip('写一句话再复制')
    wx.setClipboardData({data:M.feedbackText('时光页',text),
      success:()=>{this.setData({feedback:false});tip('已复制，粘贴发微信就行')},
      fail:()=>tip('复制失败，请重试')}) // 76 失败不误报，弹窗与文本保留可重试
  },
  switchRole(){
    if(this.data.jarPanel)this.setData({jarPanel:""})
    const family=!this.data.family
    this.invalidateImport() // 进出预览都使旧导入回调失效，草稿/诊断不带进预览、退出也不复活
    if(family)wx.hideTabBar();else wx.showTabBar()
    // 复审整改 P1：切换时清理仅本人选日详情/展开日/成长表单/反馈文本，
    // 私密日期与年龄不残留进家人面；退出后本人重新选日正常查看。
    this.setData({family,task:null,cells:[],calendar:false,limit:14,selectedDay:'',selDetail:null,openDays:{},
      growthSheet:null,feedback:false,feedbackText:''});this.draw()
    wx.pageScrollTo({scrollTop:0,duration:0})
  },
  onReachBottom(){if(!this.data.calendar&&(this.data.more||this.data.albumMore)&&!this.data.albumLoading&&!this.data.family)this.older()},
  older(){if(this.data.album&&!this.data.more&&this.data.albumMore){this.setData({limit:this.data.limit+14});return album.refresh(this,this.albumState.page-1)}this.setData({limit:this.data.limit+14});this.draw()},
  preview(e){
    if(this.data.album)return album.preview(this,e.currentTarget.dataset.id)
    // 第十一轮同类审计：家人预览大图按最新库复验，改私密后旧卡片不得再打开；
    // 预览列表也只含最新仍家人可见的照片。自己看时保持原行为。
    if(this.data.family){
      const db=S.load(),id=e.currentTarget.dataset.id
      const rec=(db.records||[]).find(r=>r.id===id)
      if(!rec||!rec.photoPath||rec.family!==true){tip('这张已改私密或失效');this.draw();return}
      const urls=[...new Set((db.records||[]).filter(r=>r.photoPath&&r.family===true).map(r=>r.photoPath))]
      wx.previewImage({urls,current:rec.photoPath});return
    }
    // 选日视图卡片互斥不渲染，大图列表须含选日详情与成长缩略图照片
    const urls=[...new Set([].concat(...this.data.cards.map(c=>c.pics.map(p=>p.path)),
      ((this.data.selDetail||{}).pics||[]).map(p=>p.path),
      ...this.data.growthList.map(r=>(r.photos||[]).map(p=>p.path))))]
    const current=e.currentTarget.dataset.path
    if(urls.includes(current))wx.previewImage({urls,current})
  },
  updateDrafts(drafts,reports=this.data.reports){
    if(this.data.family){drafts=[];reports=[]} // D-45 预览隔离：私密草稿与诊断一律不进家人预览
    // R-045-T01 草稿按拍摄/指定日期预填阶段+已满月龄+出生天数供核对；
    // 无日期（元数据缺失/时区不明）不编造、不静默用导入日，仍待核对。
    const db=this.data.album?{baby:{}}:S.load()
    drafts=drafts.map(d=>({...d,ageLabel:d.date?T.draftLabel(d.date,db.baby.birth,db.due):''}))
    const readyCount=drafts.filter(d=>d.ready||d.id).length
    this.setData({drafts,reports,readyCount,pendingCount:drafts.length-readyCount,
      skipped:reports.length,today:S.todayStr()})
  },
  shortcutTime(e){
    const i=Number(e.currentTarget.dataset.i),row=this.data.drafts[i]
    if(!this.data.albumLab||!this.data.albumWrite||this.busy||!row||row.date||this.data.family)return
    const raw=String(e.detail.value||'').trim()
    if(!raw)return
    const parsed=/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(raw)&&P.stamp(raw,this.data.today)
    if(!parsed)return tip('请粘贴单张照片的有效时间')
    this.updateDrafts(this.data.drafts.map((d,j)=>j===i?{...d,date:parsed.date,time:parsed.time,
      label:'快捷指令时间，请与照片核对',ready:false}:d))
  },
  fillOriginalTime(e){
    const i=+e.currentTarget.dataset.i,d=this.data.drafts[i],s=this.albumState,gen=this.importGen
    const active=()=>s&&this.albumState===s&&this.importGen===gen&&this.data.albumWrite&&!s.saving&&
      !this.busy&&this.data.drafts[i]?.opId===d?.opId&&!this.data.drafts[i]?.date
    if(!d||!active()||this.albumPicking)return
    this.albumPicking=true
    wx.chooseMessageFile({count:1,type:'file',complete:()=>{this.albumPicking=false},success:async r=>{
      try{
        const f=r.tempFiles[0]
        if(!active())return
        if(await P.checkFile(f))throw Error()
        const info=await P.inspect({...f,tempFilePath:f.path||f.tempFilePath},this.data.today,'原文件')
        if(!active())return
        if(!info.ready)return tip('原文件也未读到可靠拍摄日期')
        this.updateDrafts(this.data.drafts.map((x,j)=>j===i?{...x,date:info.date,time:info.time,
          label:'来自所选原文件，请核对日期',ready:false,report:info.report}:x))
      }catch(_){if(active())tip('请选同一张照片的原文件')}
    }})
  },
  replacePixels(e){
    const i=+e.currentTarget.dataset.i,d=this.data.drafts[i],s=this.albumState
    if(this.busy||!this.data.albumWrite||!d?.processingError||!s||s.saving)return
    this.albumPicking=true
    wx.chooseMedia({count:1,mediaType:['image'],sourceType:['album'],sizeType:['compressed'],
      complete:()=>{this.albumPicking=false},
      success:r=>{
        const path=r.tempFiles[0]?.tempFilePath
        if(!path||this.albumState!==s||this.data.drafts[i]?.opId!==d.opId||this.busy)return
        this.updateDrafts(this.data.drafts.map((x,j)=>j===i?{...x,path,ready:false,
          processingError:'',label:'请核对替换照片和原日期',report:'已更换画面，日期沿用原文件，请核对后确认'}:x))
      }})
  },
  diagnose(e){
    if(this.data.family)return // D-45 诊断含坐标等私密信息，预览中不可见不可复制
    const {i,duplicate}=e.currentTarget.dataset
    const row=duplicate?this.data.reports[i]:this.data.drafts[i]
    if(!row)return
    const content='小陶罐 '+S.VERSION+' · '+(duplicate?'重复照片':'导入诊断')+'\n'+row.report
    wx.showModal({title:'照片识别诊断',content,confirmText:'复制诊断',cancelText:'关闭',
      success:r=>{if(r.confirm)wx.setClipboardData({data:content,fail:()=>tip('复制失败，请重试')})}})
  },
  accept(e){
    if(this.busy||this.data.family)return
    const d=this.data.drafts[e.currentTarget.dataset.i]
    if(d.date){d.ready=true;d.label='已确认日期';this.updateDrafts(this.data.drafts)}
  },
  batchDay(e){
    if(this.busy||this.data.family)return
    const date=e.detail.value
    if(!date||date>S.todayStr())return
    this.updateDrafts(this.data.drafts.map(d=>d.ready||d.id?d:{...d,date,ready:true,label:'批量指定日期'}))
  },
  chat(){this.pick('chat')},
  file(){this.pick('file')},
  pick(source){
    if(this.data.album)return album.batch(this,source==='camera'?'camera':source==='file'?'file':'album')
    if(this.data.jarPanel)this.setData({jarPanel:""})
    if(this.busy||this.data.family)return
    this.busy=true
    const gen=(this.importGen=(this.importGen||0)+1) // D-45 本次导入 token
    const alive=()=>gen===this.importGen&&!this.data.family&&!this.data.album
    const callbacks={
      success:async res=>{
        if(!alive())return // 已切预览/取消/卸载/被新一批取代：迟到回调直接丢弃
        let automatic=false
        const rejected={unsupported:0,unreadable:0,corrupt:0}
        wx.showLoading({title:'读取拍摄日期',mask:true})
        try{
          const seen=new Set(S.load().records.map(r=>r.photoHash).filter(Boolean)),drafts=[],reports=[]
          for(const f of res.tempFiles){
            // D-41/D-42a 三入口统一内容与解码检查：伪装/截断/解码失败不进草稿，
            // 坏图只跳过自身，同批好图继续导入（D-45 代次守卫保留）
            const issue=await P.checkFile(f)
            if(!alive())return
            if(issue){rejected[issue]++;continue}
            const item=await P.inspect({...f,tempFilePath:f.tempFilePath||f.path},S.todayStr(),
              source==='chat'?'聊天图片':source==='file'?'聊天文件':'相册或拍照')
            if(!alive())return
            if(item.hash&&seen.has(item.hash)){reports.push({report:item.report});continue}
            if(item.hash)seen.add(item.hash)
            drafts.push(item)
          }
          if(!alive())return
          automatic=drafts.length>1&&drafts.some(d=>d.auto&&d.ready)
          this.updateDrafts(drafts,reports)
          wx.pageScrollTo({scrollTop:0,duration:0})
        }catch(_){
          if(!alive())return
          wx.hideLoading();this.busy=false
          return tip('读取异常，请单独选择一张照片重试')
        }
        if(gen===this.importGen)this.busy=false
        wx.hideLoading()
        const reasons=[]
        if(rejected.unsupported)reasons.push(rejected.unsupported+' 个文件未识别为支持的图片。支持 JPEG、PNG、HEIC、HEIF、WebP。')
        if(rejected.corrupt)reasons.push(rejected.corrupt+' 个文件图片已损坏或不完整，已跳过，请换原图重试。')
        if(rejected.unreadable)reasons.push(rejected.unreadable+' 个文件无法读取，请先在微信聊天里打开文件并下载完整后重试。')
        if(automatic&&alive()){
          try{await this.save()}catch(_){this.busy=false;wx.hideLoading();tip('未能确认保存结果，请核对后重试')}
        }
        if(reasons.length)wx.showModal({title:'已跳过部分文件',content:reasons.join('\n'),showCancel:false})

      },fail:e=>{if(!alive())return;this.busy=false;if(!/cancel/.test(e.errMsg))tip('未能选择照片，请检查授权')}}
    if(source==='chat')wx.chooseMessageFile({count:9,type:'image',...callbacks})
    else if(source==='file')wx.chooseMessageFile({count:9,type:'all',...callbacks})
    else wx.chooseMedia({count:source==='camera'?1:9,mediaType:['image'],sourceType:[source==='camera'?'camera':'album'],sizeType:['original'],...callbacks})
  },
  change(e){
    if(this.busy||this.data.family)return
    const {i,k}=e.currentTarget.dataset
    if(k==='date'){
      const d=this.data.drafts[i]
      Object.assign(d,{date:e.detail.value,ready:true,label:'手动指定日期'})
      this.updateDrafts(this.data.drafts)
    }else this.setData({['drafts['+i+'].'+k]:e.detail.value})
  },
  remove(e){if(!this.busy&&!this.data.family)this.updateDrafts(this.data.drafts.filter((_,i)=>i!==+e.currentTarget.dataset.i))},
  cancel(){this.invalidateImport()}, // D-45 取消（含导入进行中）使旧回调失效并清草稿/诊断
  edit(e){
    const r=S.load().records.find(r=>r.id===e.currentTarget.dataset.id)
    if(!r||this.data.family)return
    // 编辑基线在进入编辑时锁定：冲突后直接重试不得自动刷新基线静默覆盖对方修改；
    // 重新加载（再次 edit）才刷新基线，取消/移除为明确放弃。
    const editFields=['ts','photoDate','photoTime','place','gps','family','story']
    const base=JSON.stringify(editFields.map(k=>r[k]??null))
    this.setData({skipped:0,readyCount:1,pendingCount:0,reports:[],drafts:[{id:r.id,path:r.photoPath,date:r.photoDate||R.dayOf(r.ts),time:r.photoTime??S.fmtTime(r.ts),
      place:r.place||'',gps:r.gps||'',keep:!!r.gps,shared:!!r.family,story:r.story||'',auto:true,base}]})
    wx.pageScrollTo({scrollTop:0,duration:0})
  },
  deletePhoto(){
    const d=this.data.drafts[0]
    if(this.busy||this.deletingPhoto||!d||!d.id)return // 第五轮：连点不重复弹删除确认
    this.deletingPhoto=true
    wx.showModal({title:'删除这张照片？',
      content:'只删小程序里的副本，不删手机相册原件；同日照护记录不受影响。',
      confirmText:'继续',confirmColor:'#d93a2b',
      fail:()=>{this.deletingPhoto=false},
      success:r=>{
        if(!r.confirm){this.deletingPhoto=false;return} // 取消：无变化，释放可再删
        wx.showModal({title:'真的删除？',content:'删完不能恢复（相册原件还在）。',
          confirmText:'删除',confirmColor:'#d93a2b',
          success:async r2=>{
            if(!r2.confirm){this.deletingPhoto=false;return}
            const db=S.load()
            const plan=R.planPhotoDelete(db,d.id)
            if(!plan){this.deletingPhoto=false;return tip('照片不存在')}
            try{
              db.records=plan.records;S.save(db)
            }catch(e){this.deletingPhoto=false;return tip('删除失败，请重试')} // 保存失败可重试，草稿保留
            this.updateDrafts([],[]);this.draw()
            // R-021-01 首次删除同样先核对归属（与重试一致）：非自有照片路径不触发删除、
            // 也不入队（记录已删，异常路径文件不动）；目录未知不删，入队待目录可知时重试
            if(plan.fileToDelete&&C.photoDir(wx.env.USER_DATA_PATH)&&!C.isOwnPhoto(plan.fileToDelete,wx.env.USER_DATA_PATH)){
              this.deletingPhoto=false;return tip('已删除')
            }
            // R-021-01 等文件删除结果：失败不提示已删除，保留路径可重试（共用文件 plan 已排除）
            if(plan.fileToDelete&&(!C.photoDir(wx.env.USER_DATA_PATH)||!(await S.deletePhotoFile(plan.fileToDelete)))){
              C.enqueue(plan.fileToDelete) // 持久化多项队列，连续失败不互相覆盖
              this.refreshCleanup()
              // R-021-01 落盘失败明确提示：任务只在内存，先别关闭小程序，点重试当次清理
              const saveFailed=C.isSaveFailed()
              wx.showModal({title:'记录已删，副本未清理',
                content:saveFailed
                  ?'照片文件没删掉，待清理任务保存失败（可能空间不足），先别关闭小程序，点重试再清理一次。'
                  :'照片文件没删掉，点重试再清理一次。',
                confirmText:'重试清理',cancelText:'稍后',
                success:r3=>{if(r3.confirm)this.retryCleanup()}})
              this.deletingPhoto=false;return
            }
            this.deletingPhoto=false;tip('已删除')
          }})
      }})
  },
  // R-021-01 待清理队列读回（重启/切页后仍在；落盘失败时内存任务也在），pendingCleanup 保留首项兼容旧界面判断
  refreshCleanup(){
    const list=C.loadQueue().map(x=>x.path)
    this.setData({pendingCleanups:list,pendingCleanup:list[0]||'',cleanupSaveFailed:C.isSaveFailed()})
    return list
  },
  // R-021-01 逐项重试：删前核对自有照片目录与共用引用，非自有路径不删并作废；
  // 成功逐项移除；重复点击不并发重复删
  async retryCleanup(){
    if(this.cleanupBusy)return
    if(!this.refreshCleanup().length)return
    this.cleanupBusy=true
    try{
      const out=await C.retryAll({
        deleteFile:p=>S.deletePhotoFile(p),
        // 删除失败核对文件是否还在：已不存在视为清理完成（队列移除未落盘重启复现也不卡住）
        fileExists:p=>S.photoFileExists(p),
        isReferenced:p=>S.load().records.some(r=>r.photoPath===p),
        userDataPath:wx.env.USER_DATA_PATH
      })
      this.refreshCleanup()
      const cleaned=out.removed.length+(out.gone?out.gone.length:0)
      if(out.saveFailed&&out.remaining.length)tip('待清理任务保存失败，先别关闭小程序，可稍后再试')
      // 文件已清理但队列未保存：明说重启后可能再提示，不让用户找不存在的重试入口
      else if(out.saveFailed)tip('副本已清理，清理记录保存失败，重启后可能再提示一次')
      else if(!out.remaining.length)tip(out.rejected.length?'副本已清理，已跳过非照片路径':'副本已清理')
      else if(cleaned)tip('已清理 '+cleaned+' 张，还有 '+out.remaining.length+' 张未清理')
      else tip('副本仍未清理，可稍后再试')
    }finally{this.cleanupBusy=false}
  },
  async save(){
    if(this.busy||this.data.family)return
    if(this.data.album)return album.publishBatch(this)
    const selected=this.data.drafts.filter(d=>d.ready||d.id)
    if(!selected.length)return tip('请先选择或确认日期')
    const pending=this.data.drafts.filter(d=>!d.ready&&!d.id)
    this.busy=true
    const gen=(this.importGen=(this.importGen||0)+1) // D-45 保存同样受代次约束
    const alive=()=>gen===this.importGen&&!this.data.family&&!this.data.album
    // R-010-D 照片处理是异步的：处理期间绝不持有旧库整表保存。先逐张处理图片、
    // 收集按记录 ID 的增量变更，全部处理完再重新读取最新库提交增量，
    // 保护期间并发新增/修改/删除的数据（旧版在此丢失并发新增的 90mL 喂奶）。
    // D-42b 逐张隔离：一张失败只留该张草稿，好图照常入库，重试不重复。
    const changes=[],failed=[],created=[]
    let appliedDrafts=[] // R-045-T01 只统计真正提交成功的日期/照片
    const editFields=['ts','photoDate','photoTime','place','gps','family','story']
    const fingerprint=r=>r?JSON.stringify(editFields.map(k=>r[k]??null)):''
    const baseDb=S.load() // 仅取编辑对象指纹，不作提交底本
    wx.showLoading({title:'保存到本机',mask:true})
    for(const p of selected){
      let photoPath=''
      try{
        if(!p.date||p.date>S.todayStr())throw Error('date')
        const ts=new Date(p.date+'T'+(p.time||'00:00')+':00').getTime()
        const fields={photoDate:p.date,photoTime:p.time,place:(p.place||'').trim(),
          gps:p.keep?p.gps:'',family:p.shared,story:(p.story||'').trim()}
        if(p.id){
          const base=baseDb.records.find(r=>r.id===p.id)
          if(!base){p.conflict='deleted';throw Error('missing')}
          // 第五轮 P2：草稿缺失原始基线（旧草稿/异常恢复）禁止拿当前库现取
          // 指纹冒充基线直接覆盖已有记录；留草稿并提示重新加载（再次 edit）。
          if(typeof p.base!=='string'||!p.base){p.conflict='no-base';throw Error('no-base')}
          if(base.type==='photo')fields.ts=ts
          changes.push({kind:'edit',id:p.id,fields,base:p.base,draft:p})
        }else{
          const id=S.uid();photoPath=await P.savePixels(p.path,id)
          created.push(photoPath)
          if(!alive()){ // 已切预览/取消/卸载：不提交，清理本次全部副本，静默失效
            created.forEach(x=>S.deletePhotoFile(x))
            wx.hideLoading();if(gen===this.importGen)this.busy=false
            return
          }
          changes.push({kind:'new',draft:p,record:{id,photoPath,photoId:id,type:'photo',
            photoHash:p.hash,photoRawTime:p.rawTime||'',photoTzOffset:p.tzOffset||'',ts,...fields}})
        }
      }catch(e){
        if(photoPath){created.splice(created.indexOf(photoPath),1);S.deletePhotoFile(photoPath)}
        failed.push(p)
      }
    }
    if(!alive()){created.forEach(x=>S.deletePhotoFile(x));wx.hideLoading();if(gen===this.importGen)this.busy=false;return}
    // 提交：重新读取最新库，按 ID 应用增量；编辑对象被并发删除不复活、
    // 被并发修改不覆盖（该张留草稿重试），并发新增/删除其他记录原样保留。
    let saved=0
    if(changes.length){
      const db=S.load(),applied=[]
      for(const c of changes){
        if(c.kind==='new'){
          if(!db.records.some(r=>r.id===c.record.id))db.records.push(c.record)
          applied.push(c)
        }else{
          const cur=db.records.find(r=>r.id===c.id)
          if(!cur||fingerprint(cur)!==c.base){c.draft.conflict=!cur?'deleted':'modified';failed.push(c.draft);continue}
          Object.assign(cur,c.fields);applied.push(c)
        }
      }
      if(applied.length){
        try{S.save(db);saved=applied.length;appliedDrafts=applied.map(c=>c.draft)}
        catch(e){
          // 写库失败：本次新写副本全清理，全部草稿保留可重试，不提示成功
          created.forEach(x=>S.deletePhotoFile(x))
          wx.hideLoading();if(gen===this.importGen)this.busy=false
          this.updateDrafts(pending.concat(selected),[])
          return tip('保存失败，请检查空间后重试')
        }
      }
    }
    wx.hideLoading();if(gen===this.importGen)this.busy=false
    const remain=this.data.drafts.filter(d=>pending.includes(d)||failed.includes(d))
    const summary=T.importSummary(appliedDrafts)
    this.updateDrafts(remain,remain.length?this.data.reports:[])
    // R-045-T01 全部保存成功后回看最新拍摄日：跨阶段只切浏览站，不改当前阶段；
    // 仍有待核对/失败草稿时留在确认页重试，不跳转。
    if(saved&&!remain.length&&summary.latestDate){
      const db=S.load(),[from,to]=range(db,this.data.stop)
      const patch={limit:14,calendar:false,olderHistory:false,selectedDay:summary.latestDate}
      if(from&&(summary.latestDate<from||summary.latestDate>to)){
        const stop=T.stageOf(summary.latestDate,db.baby.birth,db.due)
        if(stop!=null)patch.stop=stop
        else if(db.baby.birth&&summary.latestDate>=T.addMonths(db.baby.birth,72)){patch.stop=5;patch.olderHistory=true}
      }
      this.setData(patch)
    }else this.setData({limit:14})
    this.draw()
    if(remain.length)wx.pageScrollTo({scrollTop:0,duration:0})
    if(saved&&failed.length)tip('已保存 '+saved+' 张，'+failed.length+' 张保存失败保留草稿，可重试')
    else if(failed.some(d=>d.conflict==='no-base'))tip('照片编辑信息不完整，未覆盖已有记录；请关闭后重新打开这张照片再编辑')
    else if(failed.some(d=>d.conflict))tip('照片已被修改或删除，未覆盖对方结果；重新打开可加载最新内容')
    else if(saved)tip('已归入 '+summary.days+' 天'+(pending.length?'，还有 '+pending.length+' 张待核对':''))
    else tip('保存失败，请检查空间或改选 JPEG')
  }
})
