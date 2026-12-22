Page({
 data:{index:0,roles:['管理员','记录者','观看者'],rights:['管理成员和邀请，发布或撤下家庭留言。','查看和发布家庭留言。','只可查看家人主动分享的留言。'],hiddenMember:false,inviting:false},
 select(e){this.setData({index:Number(e.currentTarget.dataset.i),inviting:false})},
 invite(){this.setData({inviting:!this.data.inviting})},
 change(){this.setData({hiddenMember:!this.data.hiddenMember})}
})