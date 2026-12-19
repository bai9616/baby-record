const S=require('../../utils/store')
const R=require('../../utils/route')
const P=require('../../utils/photo')
const M=require('../../utils/remind')
const tip=title=>wx.showToast({title,icon:'none'})
const types=[
  ['period','note'],['checkup','kick','note'],['growth','note'],['feed','diaper','vaccine','sleep','growth','note'],
  ['feed','sleep','growth','vaccine','note'],['growth','vaccine','note']
]
const titles={note:'成长日记',vaccine:'疫苗体检'}
const emojis=['🌱','🤰','🎂','🍼','🧸','🎒']
function addDays(d,n){const t=new Date(d+'T00:00:00');t.setDate(t.getDate()+n);return R.dayOf(t)}
function range(db,stop){
  const b=db.baby.birth
  if(stop===2)return b?[b,b]:[null,null]
  if(!b)return stop===0?['0000-01-01',db.due?addDays(db.due,-280):'9999-12-31']:['0000-01-01','9999-12-31']
  if(stop===0)return ['0000-01-01',addDays(b,-281)]
  if(stop===1)return [addDays(b,-280),addDays(b,-1)]
  if(stop===3)return [b,R.dayOf(S.addMonths(b,12))]
  if(stop===4)return [addDays(R.dayOf(S.addMonths(b,12)),1),R.dayOf(S.addMonths(b,36))]
  return [addDays(R.dayOf(S.addMonths(b,36)),1),'9999-12-31']
}
Page({
  data:{reports:[],version:S.VERSION,labels:R.labels,emojis,stop:-1,current:-1,family:false,drafts:[],limit:30,first:false},
  onLoad(){wx.hideShareMenu()},
  onShow(){
    if(this.data.drafts.length||this.data.reports.length)return
    const db=S.load(),today=S.todayStr()
    const current=R.current(db)
    const first=current<0
    const stop=first?-1:(this.data.stop<0?current:this.data.stop)
    this.setData({current,stop,today,first,scrollTo:'st'+Math.max(stop,0)})
    this.draw()
  },
  goTodos(){wx.switchTab({url:'/pages/timeline/timeline'})},
  draw(){
    const db=S.load(),{stop,family,limit}=this.data
    const groups=R.group(db,family)
    const [from,to]=range(db,stop)
    let dates=Object.keys(groups).filter(d=>!from||(d>=from&&d<=to)).sort().reverse()
    if(family)dates=Object.keys(groups).sort().reverse()
    const birth=db.baby.birth, monthDay=birth?R.dayOf(S.addMonths(birth,1)):''
    const today=S.todayStr()
    // Keep distant future appointments below today's records.
    dates=dates.filter(d=>d===today).concat(dates.filter(d=>d>today).reverse(),dates.filter(d=>d<today))
    const cards=dates.slice(0,limit).map(d=>{
      const c=groups[d]
      // 大事节点放大：出生当天、满月、打疫苗/体检那天
      const big=d===birth||d===monthDay||c.plans.length>0
        ||c.logs.some(l=>l.includes('已接种')||l.includes('体检'))
      return {...c,big,open:!!(this.data.openDays||{})[d]}
    })
    const actions=(types[stop]||[]).map(k=>({k,title:titles[k]||S.TYPES[k].label}))
    const pending=family?[]:M.todayTodos(db,S.todayStr()).filter(t=>!t.done)
    const focus=pending.find(t=>t.vaccine) || pending[0]
    this.setData({todoCount:pending.length,focus:focus?(focus.time?focus.time+' ':'')+focus.title:'',actions,cards,more:dates.length>limit,birth:db.baby.birth,
      empty:!cards.length,stageName:R.labels[stop]||''})
  },
  station(e){
    const stop=+e.currentTarget.dataset.i
    if(stop>=2&&!S.load().baby.birth){this.setData({pending:stop,birthday:true,picked:''});return}
    this.visit(stop)
  },
  birthChange(e){this.setData({picked:e.detail.value})},
  cancelBirth(){this.setData({birthday:false})},
  confirmBirth(){
    if(!this.data.picked)return tip('请先选择出生日期')
    const db=S.load();db.baby.birth=this.data.picked;S.save(db)
    this.setData({birthday:false});this.visit(this.data.pending)
  },
  visit(stop){
    const db=S.load();db.stop=stop;db.stage=R.stage(stop);S.save(db)
    this.setData({stop,current:stop,first:false,limit:30,scrollTo:'st'+stop})
    this.draw();wx.pageScrollTo({scrollTop:0,duration:200})
  },
  add(e){
    const k=e.currentTarget.dataset.k
    if(k==='vaccine'){getApp().activeDay=S.todayStr();wx.navigateTo({url:'/pages/vaccine/vaccine'});return}
    wx.navigateTo({url:'/pages/record/record?type='+k+'&day='+S.todayStr()})
  },
  goSettings(){wx.navigateTo({url:'/pages/settings/settings'})},
  toggleDay(e){
    const d=e.currentTarget.dataset.date, openDays={...(this.data.openDays||{})}
    openDays[d]=!openDays[d]; this.setData({openDays}); this.draw()
  },
  openFeedback(){this.setData({feedback:true,feedbackText:''})},
  closeFeedback(){this.setData({feedback:false})},
  fbInput(e){this.setData({feedbackText:e.detail.value})},
  copyFeedback(){
    const text=(this.data.feedbackText||'').trim()
    if(!text)return tip('写一句话再复制')
    wx.setClipboardData({data:M.feedbackText('时光页',text),
      success:()=>{this.setData({feedback:false});tip('已复制，粘贴发微信就行')}})
  },
  switchRole(){
    const family=!this.data.family
    if(family)wx.hideTabBar();else wx.showTabBar()
    this.setData({family,limit:30});this.draw()
    wx.pageScrollTo({scrollTop:0,duration:0})
  },
  older(){this.setData({limit:this.data.limit+30});this.draw()},
  preview(e){
    const urls=[].concat(...this.data.cards.map(c=>c.pics.map(p=>p.path)))
    const current=e.currentTarget.dataset.path
    if(urls.includes(current))wx.previewImage({urls,current})
  },
  updateDrafts(drafts,reports=this.data.reports){
    const readyCount=drafts.filter(d=>d.ready||d.id).length
    this.setData({drafts,reports,readyCount,pendingCount:drafts.length-readyCount,
      skipped:reports.length,today:S.todayStr()})
  },
  diagnose(e){
    const {i,duplicate}=e.currentTarget.dataset
    const row=duplicate?this.data.reports[i]:this.data.drafts[i]
    if(!row)return
    const content='小陶罐 '+S.VERSION+' · '+(duplicate?'重复照片':'导入诊断')+'\n'+row.report
    wx.showModal({title:'照片识别诊断',content,confirmText:'复制诊断',cancelText:'关闭',
      success:r=>{if(r.confirm)wx.setClipboardData({data:content,fail:()=>tip('复制失败，请重试')})}})
  },
  accept(e){
    if(this.busy)return
    const d=this.data.drafts[e.currentTarget.dataset.i]
    if(d.date){d.ready=true;d.label='已确认日期';this.updateDrafts(this.data.drafts)}
  },
  batchDay(e){
    if(this.busy)return
    const date=e.detail.value
    if(!date||date>S.todayStr())return
    this.updateDrafts(this.data.drafts.map(d=>d.ready||d.id?d:{...d,date,ready:true,label:'批量指定日期'}))
  },
  chat(){this.pick('chat')},
  file(){this.pick('file')},
  pick(source){
    if(this.busy||this.data.family)return
    this.busy=true
    const callbacks={
      success:async res=>{
        const rejected={unsupported:0,unreadable:0}
        wx.showLoading({title:'读取拍摄日期',mask:true})
        try{
          const seen=new Set(S.load().records.map(r=>r.photoHash).filter(Boolean)),drafts=[],reports=[]
          for(const f of res.tempFiles){
            if(source==='file'){
              const issue=await P.checkFile(f)
              if(issue){rejected[issue]++;continue}
            }
            const item=await P.inspect({...f,tempFilePath:f.tempFilePath||f.path},S.todayStr(),
              source==='chat'?'聊天图片':source==='file'?'聊天文件':'相册或拍照')
            if(item.hash&&seen.has(item.hash)){reports.push({report:item.report});continue}
            if(item.hash)seen.add(item.hash)
            drafts.push(item)
          }
          this.updateDrafts(drafts,reports)
          wx.pageScrollTo({scrollTop:0,duration:0})
        }catch(_){
          wx.hideLoading();this.busy=false
          return tip('读取异常，请单独选择一张照片重试')
        }
        this.busy=false;wx.hideLoading()
        const reasons=[]
        if(rejected.unsupported)reasons.push(rejected.unsupported+' 个文件未识别为支持的图片。支持 JPEG、PNG、HEIC、HEIF、WebP。')
        if(rejected.unreadable)reasons.push(rejected.unreadable+' 个文件无法读取，请先在微信聊天里打开文件并下载完整后重试。')
        if(reasons.length)wx.showModal({title:'已跳过部分文件',content:reasons.join('\n'),showCancel:false})

      },fail:e=>{this.busy=false;if(!/cancel/.test(e.errMsg))tip('未能选择照片，请检查授权')}}
    if(source==='chat')wx.chooseMessageFile({count:9,type:'image',...callbacks})
    else if(source==='file')wx.chooseMessageFile({count:9,type:'all',...callbacks})
    else wx.chooseMedia({count:9,mediaType:['image'],sourceType:['album','camera'],sizeType:['original'],...callbacks})
  },
  change(e){
    if(this.busy)return
    const {i,k}=e.currentTarget.dataset
    if(k==='date'){
      const d=this.data.drafts[i]
      Object.assign(d,{date:e.detail.value,ready:true,label:'手动指定日期'})
      this.updateDrafts(this.data.drafts)
    }else this.setData({['drafts['+i+'].'+k]:e.detail.value})
  },
  remove(e){if(!this.busy)this.updateDrafts(this.data.drafts.filter((_,i)=>i!==+e.currentTarget.dataset.i))},
  cancel(){if(!this.busy)this.updateDrafts([],[])},
  edit(e){
    const r=S.load().records.find(r=>r.id===e.currentTarget.dataset.id)
    if(!r||this.data.family)return
    this.setData({skipped:0,readyCount:1,pendingCount:0,reports:[],drafts:[{id:r.id,path:r.photoPath,date:r.photoDate||R.dayOf(r.ts),time:r.photoTime??S.fmtTime(r.ts),
      place:r.place||'',gps:r.gps||'',keep:!!r.gps,shared:!!r.family,story:r.story||'',auto:true}]})
    wx.pageScrollTo({scrollTop:0,duration:0})
  },
  async save(){
    if(this.busy||this.data.family)return
    const selected=this.data.drafts.filter(d=>d.ready||d.id)
    if(!selected.length)return tip('请先选择或确认日期')
    const pending=this.data.drafts.filter(d=>!d.ready&&!d.id)
    this.busy=true
    const created=[],db=S.load(),dates=new Set()
    wx.showLoading({title:'保存到本机',mask:true})
    try{
      for(const p of selected){
        if(!p.date||p.date>S.todayStr())throw Error('date')
        const ts=new Date(p.date+'T'+(p.time||'00:00')+':00').getTime()
        let r=db.records.find(r=>r.id===p.id)
        if(!p.id){
          const id=S.uid(),photoPath=await P.savePixels(p.path,id)
          created.push(photoPath)
          r={id,photoPath,photoId:id,type:'photo',photoHash:p.hash};db.records.push(r)
        }
        if(r.type==='photo')r.ts=ts
        Object.assign(r,{photoDate:p.date,photoTime:p.time,place:p.place.trim(),gps:p.keep?p.gps:'',family:p.shared,story:p.story.trim()})
        dates.add(p.date)
      }
      S.save(db)
    }catch(e){
      created.forEach(S.deletePhotoFile)
      wx.hideLoading();this.busy=false
      return tip(e.message==='date'?'请核对照片日期':'保存失败，请检查空间或改选 JPEG')
    }
    wx.hideLoading();this.busy=false;this.updateDrafts(pending,[])
    this.setData({limit:30});this.draw()
    if(pending.length)wx.pageScrollTo({scrollTop:0,duration:0})
    tip('已归入 '+dates.size+' 天'+(pending.length?'，还有 '+pending.length+' 张待核对':''))
  }
})
