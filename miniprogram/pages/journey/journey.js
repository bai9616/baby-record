const S=require('../../utils/store')
const R=require('../../utils/route')
const P=require('../../utils/photo')
const tip=title=>wx.showToast({title,icon:'none'})
const types=[
  ['period','note'],['checkup','kick','note'],['growth','note'],['feed','diaper','vaccine','sleep','growth','note'],
  ['feed','sleep','growth','vaccine','note'],['growth','vaccine','note']
]
const titles={note:'成长日记',vaccine:'疫苗体检'}
Page({
  data:{labels:R.labels,week:'一二三四五六日'.split(''),stop:-1,family:false,album:false,drafts:[],limit:20},
  onLoad(){wx.hideShareMenu()},
  onShow(){
    if(this.data.drafts.length)return
    const db=S.load(),today=S.todayStr()
    const current=R.current(db)
    const stop=current!==this.data.current||this.data.stop<0?current:this.data.stop
    this.setData({current,stop,today,day:this.data.day||today,ym:this.data.ym||today.slice(0,7)})
    this.draw()
  },
  draw(){
    const db=S.load(),{stop,family,day,ym,limit,album}=this.data
    const groups=R.group(db,family)
    const dates=Object.keys(groups).sort().reverse()
    const cards=album?dates.slice(0,limit).map(d=>groups[d]):[groups[day]||{date:day,age:R.age(day,db.baby.birth),pics:[],logs:[],plans:[]}]
    const actions=(types[stop]||[]).map(k=>({k,title:titles[k]||S.TYPES[k].label}))
    const plans=db.customVaccines.filter(c=>c.plan&&!c.date).sort((a,b)=>a.plan.localeCompare(b.plan))
    this.setData({actions,cards,more:dates.length>limit,cells:family?[]:R.calendar(ym,groups),next:family?null:plans[0]||null,birth:db.baby.birth})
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
    this.setData({stop,album:false})
    if(this.data.current<0)this.makeCurrent()
    this.selectDay(stop===2?S.load().baby.birth:S.todayStr())
  },
  makeCurrent(){
    const db=S.load();db.stop=this.data.stop;db.stage=R.stage(db.stop)
    S.save(db);this.setData({current:db.stop});this.draw()
  },
  selectDay(day){this.setData({day,ym:day.slice(0,7),album:false});this.draw()},
  tapDay(e){const d=e.currentTarget.dataset.day;if(d)this.selectDay(d)},
  month(e){this.selectDay(e.detail.value===S.todayStr().slice(0,7)?S.todayStr():e.detail.value+'-01')},
  step(e){const [y,m]=this.data.ym.split('-').map(Number);this.selectDay(R.dayOf(new Date(y,m-1+Number(e.currentTarget.dataset.n),1)))},
  today(){this.selectDay(S.todayStr())},
  add(e){
    const k=e.currentTarget.dataset.k
    if(k==='vaccine'){getApp().activeDay=this.data.day;wx.navigateTo({url:'/pages/vaccine/vaccine'});return}
    wx.navigateTo({url:'/pages/record/record?type='+k+'&day='+this.data.day})
  },
  overview(){wx.navigateTo({url:'/pages/home/home'})},
  goGrowth(){wx.navigateTo({url:'/pages/growth/growth'})},
  goVaccine(){wx.navigateTo({url:'/pages/vaccine/vaccine'})},
  goSettings(){wx.navigateTo({url:'/pages/settings/settings'})},
  openAlbum(){this.setData({album:!this.data.album,limit:20});this.draw()},
  switchRole(){
    const family=!this.data.family
    if(family)wx.hideTabBar();else wx.showTabBar()
    this.setData({family,album:true,limit:20});this.draw()
    wx.pageScrollTo({scrollTop:0,duration:0})
  },
  older(){this.setData({limit:this.data.limit+20});this.draw()},
  preview(e){
    const urls=[].concat(...this.data.cards.map(c=>c.pics.map(p=>p.path)))
    const current=e.currentTarget.dataset.path
    if(urls.includes(current))wx.previewImage({urls,current})
  },
  chat(){this.pick('chat')},
  pick(source){
    if(this.busy||this.data.family)return
    this.busy=true
    const callbacks={
      success:async res=>{
        wx.showLoading({title:'读取拍摄日期',mask:true})
        try{
          const seen=new Set(S.load().records.map(r=>r.photoHash).filter(Boolean)),drafts=[]
          for(const f of res.tempFiles){
            const item=await P.inspect({...f,tempFilePath:f.tempFilePath||f.path},S.todayStr(),this.data.album?S.todayStr():this.data.day)
            if(item.hash&&seen.has(item.hash))continue
            if(item.hash)seen.add(item.hash)
            drafts.push(item)
          }
          this.setData({drafts,skipped:res.tempFiles.length-drafts.length})
          wx.pageScrollTo({scrollTop:0,duration:0})
        }finally{this.busy=false;wx.hideLoading()}
        if(!this.data.drafts.length)tip('这些照片已导入')
      },fail:e=>{this.busy=false;if(!/cancel/.test(e.errMsg))tip('未能选择照片，请检查授权')}}
    if(source==='chat')wx.chooseMessageFile({count:9,type:'image',...callbacks})
    else wx.chooseMedia({count:9,mediaType:['image'],sourceType:['album','camera'],sizeType:['original'],...callbacks})
  },
  change(e){
    if(this.busy)return
    const {i,k}=e.currentTarget.dataset
    this.setData({['drafts['+i+'].'+k]:e.detail.value})
  },
  remove(e){if(!this.busy)this.setData({drafts:this.data.drafts.filter((_,i)=>i!==+e.currentTarget.dataset.i)})},
  cancel(){if(!this.busy)this.setData({drafts:[],skipped:0})},
  edit(e){
    const r=S.load().records.find(r=>r.id===e.currentTarget.dataset.id)
    if(!r||this.data.family)return
    this.setData({skipped:0,drafts:[{id:r.id,path:r.photoPath,date:r.photoDate||R.dayOf(r.ts),time:r.photoTime??S.fmtTime(r.ts),
      place:r.place||'',gps:r.gps||'',keep:!!r.gps,shared:!!r.family,story:r.story||'',auto:true}]})
    wx.pageScrollTo({scrollTop:0,duration:0})
  },
  async save(){
    if(this.busy||this.data.family)return
    this.busy=true
    const created=[],db=S.load(),dates=new Set()
    wx.showLoading({title:'保存到本机',mask:true})
    try{
      for(const p of this.data.drafts){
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
    wx.hideLoading();this.busy=false;this.cancel()
    this.setData({limit:20})
    if(dates.size===1&&!this.data.album&&this.data.stop>=0)this.selectDay([...dates][0])
    else {this.setData({album:true});this.draw()}
    tip('已归入 '+dates.size+' 天')
  }
})
