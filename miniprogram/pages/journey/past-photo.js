const auth=require('../../utils/session')
Component({
  properties:{path:String,scope:String,small:Boolean},
  data:{image:'',failed:false},
  observers:{'path,scope':function(){if(this.active)this.load()}},
  lifetimes:{
    attached(){this.active=true;this.load()},
    detached(){this.active=false;this.ticket=null}
  },
  methods:{
    async load(){
      const {path,scope}=this.data
      const ticket=this.ticket={}
      this.setData({image:'',failed:false})
      if(!path||!scope)return
      const [,batch,page,index]=path.split(':')
      try{
        const result=await auth.request('pastPhoto',{scope,batch,page:+page,index:+index})
        if(this.ticket===ticket)this.setData({image:result.image})
      }catch(_){if(this.ticket===ticket)this.setData({failed:true})}
    },
    preview(){
      if(this.data.image)wx.previewImage({urls:[this.data.image],current:this.data.image})
    }
  }
})
