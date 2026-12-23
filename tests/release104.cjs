const assert = require('node:assert/strict')
const fs = require('node:fs')
const app = require('../miniprogram/app.json')
assert(app.pages.includes('pages/family/family'))
let page, redirect
global.Page = def => { page = def }
global.wx = {
  getAccountInfoSync:()=>({miniProgram:{envVersion:'release'}}),
  reLaunch:({url})=>{redirect=url}, getFileSystemManager:()=>({}), env:{USER_DATA_PATH:'/fixture'}
}
require('../miniprogram/pages/backup/backup')
page.onLoad()
assert.equal(redirect,'/pages/journey/journey')
assert.equal(page.service,undefined)
require('../miniprogram/pages/settings/settings')
assert.equal(page.data.devBackup,false)
page.openBackup()
require('../miniprogram/pages/journey/journey')
const db = require('../miniprogram/utils/store').load
const records = [
 {id:'a',type:'photo',ts:1,photoPath:'/fixture/a',family:true},
 {id:'b',type:'photo',ts:2,photoPath:'/fixture/a',family:true},
 {id:'c',type:'photo',ts:3,photoPath:'/fixture/c',family:false},
 {id:'d',type:'photo',ts:4,photoPath:'/fixture/d',family:'true'}
]
wx.getStorageSync=()=>({records})
let shown
wx.previewImage=o=>{shown=o}
page.data.family=true
page.preview({currentTarget:{dataset:{id:'a',path:'/fixture/c'}}})
assert.deepEqual(shown,{urls:['/fixture/a'],current:'/fixture/a'})
const loaded=db()
loaded.records.pop()
assert.equal(records.length,4)
for(const file of app.pages){
 const xml=fs.readFileSync(__dirname+'/../miniprogram/'+file+'.wxml','utf8')
 assert.equal(xml.includes('/pages/family/family'),['pages/timeline/timeline','pages/me/me'].includes(file))
}
records.push({id:'measure',type:'growth',ts:10,height:73,weight:9,family:true},
 {id:'child',type:'photo',ts:11,parentId:'measure',photoPath:'/fixture/child',family:true})
page.setData=patch=>Object.assign(page.data,patch)
page.draw()
assert.equal(page.data.growthList.some(row=>row.id==='measure'),false,'历史测量不因残留标记进入家人预览')
assert.equal(page.data.cards.flatMap(c=>c.pics).filter(p=>p.id==='child').length,1)
console.log('1.0.4 release gates OK')
