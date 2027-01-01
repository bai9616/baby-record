const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const ctx={window:{},console}
vm.runInNewContext(fs.readFileSync('../.tj-final-wxml.js','utf8'),ctx)
const render=(name,data)=>ctx.$gwx('./pages/'+name+'/'+name+'.wxml')(data,{},{})
const text=n=>typeof n==='string'?n:(n?.children||[]).map(text).join('')
for(const mode of [null,'breast','formula','mixed']){
 const tree=render('timeline',{feeding:{mode},summary:{},quickStyle:{},sharedMode:true,sharedView:{},house:{write:true},isToday:true,lastFeedMl:150,feedPresets:[150]})
 const body=text(tree)
 assert.ok(body.includes('今日待办')&&!body.includes('今日待办（个人）'))
 assert.equal(body.includes('上次奶粉'),['formula','mixed'].includes(mode))
 assert.ok(body.includes('喝水'))
 assert.equal(body.includes('水奶'),['formula','mixed'].includes(mode))
 const sheet=text(render('timeline',{feeding:{mode},summary:{},quickStyle:{},late:{tab:'feed',feedKind:'母乳'}}))
 assert.equal(sheet.includes('水奶'),['formula','mixed'].includes(mode))
 assert.equal(body.includes('批量补录喂奶'),['formula','mixed'].includes(mode))
}
const todo=text(render('timeline',{feeding:{},summary:{},quickStyle:{},panel:'todo',todos:[{title:'复测',overdue:true,date:'2024-02-29'}]}))
assert.match(todo,/已逾期 · 2024-02-29/)
const account=text(render('me',{accountMode:true}))
assert.ok(!account.includes('记住登录')&&!account.includes('90 天'))
assert.ok(text(render('me',{accountMode:true,profile:{},details:true})).includes('退出所有设备'))
console.log('PASS compiled WXML: feeding modes, task label, persistent login, revoke button')

const hint=require('../miniprogram/utils/watch').genericHint
const shown=text(render('vaccine',{watchHint:hint,savedWatch:[{name:'样例'}]}))
assert.ok(shown.includes(hint))
assert.ok(!text(render('vaccine',{watchHint:hint,savedWatch:[]})).includes(hint))
const calendar=text(render('journey',{watchHint:hint,calendar:true,agenda:[{kind:'watch',rows:[{date:'2026-12-29',text:'样例'}]}]}))
assert.ok(calendar.includes(hint))
console.log('PASS R4 vaccine and calendar use the same generic reminder')

const legend=text(render('journey',{calendar:true,agenda:[]}))
assert.ok(legend.includes('接种当天')&&!legend.includes('打完观察期'))
assert.ok(text(render('me',{accountMode:true,profile:{},pendingCount:1})).includes('处理本人待传'))
console.log('PASS same-day legend, pending action and ready milk modes')

for(const [mode,originalFormula,visible] of [[null,false,false],['breast',false,false],['breast',true,true],['mixed',false,true],['formula',false,true]]){
 const tree=ctx.$gwx('./components/feeding/index.wxml')({feeding:{mode,amounts:{},status:'done'},panel:'edit',originalFormula},{},{})
 assert.equal(text(tree).includes('奶粉（ml）'),visible,mode+' label')
 assert.equal(JSON.stringify(tree).includes('奶粉 ml'),visible,mode+' input')
}
