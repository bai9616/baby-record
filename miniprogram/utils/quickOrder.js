const key=()=>require('./localScope').key('tinyjar-quick-order-v1')
const defaults=['sleep','feed','diaper']
function read(){
  try{
    const list=wx.getStorageSync(key())
    if(Array.isArray(list)&&list.length===3&&defaults.every(k=>list.includes(k)))return list.slice()
  }catch(e){}
  return defaults.slice()
}
function layout(list,offset={}){
  const styles={}
  list.forEach((k,i)=>{styles[k]='order:'+i+(offset[k]?';transform:translateY('+offset[k]+'px)':'')})
  return styles
}
function preview(rows,id,y){
  const i=rows.findIndex(r=>r.id===id)
  const list=rows.map(r=>r.id)
  const start=rows[i]
  const delta=Math.min(rows[2].bottom-start.bottom,Math.max(rows[0].top-start.top,y))
  const shift={[id]:delta}
  let dest=i
  const gap=(rows[2].bottom-rows[0].top-rows.reduce((n,r)=>n+r.height,0))/2
  for(let j=0;j<rows.length;j++){
    const mid=rows[j].top+rows[j].height/2
    if(j<i&&start.top+delta<mid){dest=Math.min(dest,j);shift[rows[j].id]=start.height+gap}
    if(j>i&&start.bottom+delta>mid){dest=j;shift[rows[j].id]=-start.height-gap}
  }
  const next=list.slice()
  next.splice(i,1);next.splice(dest,0,id)
  return {next,styles:layout(list,shift)}
}
const methods={
  loadQuickOrder(){
    this.dragQuick=null
    this.quickList=read()
    this.setData({quickStyle:layout(this.quickList),movingQuick:''})
  },
  beginQuick(e){
    if(this.dragQuick||e.touches.length!==1)return
    const id=e.currentTarget.dataset.id
    const drag=this.dragQuick={id,y:e.touches[0].clientY,delta:0}
    wx.createSelectorQuery().in(this).selectAll('.quickSortable').boundingClientRect(rows=>{
      if(this.dragQuick!==drag)return
      if(!rows||rows.length!==3||rows.some(r=>!r.height)){this.cancelQuick();return}
      drag.rows=rows.map(r=>({...r,id:r.dataset.id})).sort((a,b)=>a.top-b.top)
      this.paintQuick()
    }).exec()
  },
  paintQuick(){
    const d=this.dragQuick
    if(!d||!d.rows||Math.abs(d.delta)<4&&!d.next)return
    const state=preview(d.rows,d.id,d.delta)
    d.next=state.next
    this.setData({movingQuick:d.id,quickStyle:state.styles})
  },
  moveQuick(e){
    if(!this.dragQuick)return
    if(e.touches.length!==1){this.cancelQuick();return}
    this.dragQuick.delta=e.touches[0].clientY-this.dragQuick.y
    this.paintQuick()
  },
  endQuick(){
    const d=this.dragQuick
    if(!d)return
    if(d.next&&d.next.join()!==this.quickList.join()){
      try{wx.setStorageSync(key(),d.next);this.quickList=d.next}
      catch(e){wx.showToast({title:'排序保存失败，已恢复',icon:'none'})}
    }
    this.cancelQuick()
  },
  cancelQuick(){
    if(!this.dragQuick)return
    this.dragQuick=null
    this.setData({movingQuick:'',quickStyle:layout(this.quickList)})
  }
}
module.exports={methods,layout,defaults,read}
