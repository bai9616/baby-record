global.wx={getFileSystemManager:()=>({}),env:{USER_DATA_PATH:'mock'}}
const a=require('node:assert/strict'),U='../miniprogram/utils/'
const D=require(U+'supplements'),C=require(U+'supplementClient'),P=require(U+'carePlot'),B=require(U+'backup'),S=require(U+'store')
const house=require('../cloudfunctions/tinyFamily/household')
const db=new Map(),get=k=>structuredClone(db.get(k)??null),set=(k,v)=>db.set(k,structuredClone(v))
global.wx={getStorageSync:get,setStorageSync:set,removeStorageSync:k=>db.delete(k)}
const date='2027-01-02',now=D.stamp(date,'17:00')
const plan={id:'p',start:date,at:'09:00',every:1,note:'private',items:[{id:'a',name:'AD',qty:'1',unit:'粒'},{id:'b',name:'D3',qty:'2',unit:'滴'}]}
const add={action:'plan',target:'p',value:plan,rev:0},take={action:'take',plan:'p',target:'r',item:'a',ts:now,rev:1}
async function main(){
 const x=D.apply(undefined,add,'m',now),v=box=>C.view({box,member:'m'},date,now)
 a.equal(v(D.state()).active,false)
 a.deepEqual(v(x).tiles.map(t=>t.name),['AD']);a.ok(v(x).todos[0].late);a.equal(v(x).todos[0].item,'a');a.equal(C.view({box:x,member:'m'},'2027-01-01',now).todos.length,0)
 a.equal(D.due(x.plans[0],'2027-01-03').name,'D3')
 a.equal(D.due({...x.plans[0],every:3},'2027-01-03'),undefined)
 const shift=D.apply(x,{action:'shift',target:'p',item:'b',rev:1},'m',now)
 a.equal(v(shift).tiles[0].name,'D3');a.equal(D.due(shift.plans[0],'2027-01-03').name,'AD')
 const y=D.apply(x,take,'m',now)
 a.equal(v(y).todos.length,0);a.match(v(y).last,/AD 1粒/)
 a.throws(()=>D.apply(y,{...take,rev:2,target:'r2'},'m',now))
 const value=structuredClone(plan);Object.assign(value.items[0],{qty:'3',unit:'片'})
 const z=D.apply(y,{...add,value,rev:2},'m',now)
 a.equal(v(z).summary,'1粒')
 a.equal(v(x).daySummary,'AD 未吃')
 a.equal(v(y).daySummary,'AD 已吃')
 const removed=D.apply(z,{action:'remove',target:'p',rev:3},'m',now)
 a.equal(v(removed).active,false);a.equal(v(removed).rows[0].title,'AD 1粒')
 const old={baby:{name:'test',birth:''},records:[],unknown:{key:5}}
 set('baby-record-v1',old)
 S.commitLatest(d=>{d.supplementV1=z})
 const local=S.load();a.deepEqual(local.unknown,old.unknown)
 const {payload}=await B.buildFullBackup(local)
 const copy=B.validateBackup(JSON.parse(JSON.stringify(payload))).db
 a.deepEqual(copy.supplementV1,z)
 C.protectRestore(old,local);a.deepEqual(old.supplementV1,z)
 a.throws(()=>C.protectRestore(copy,{...local,supplementV1:y}))
 a.throws(()=>C.protectRestore(copy,{...local,records:[{id:'new'}]}))
 console.log('PASS rotation, correction, duplicate, snapshots, delete, local upgrade, backup and conflict guards')
 const members=['owner','viewer','writer'].map((role,i)=>({uid:String(i),id:'m'+i,epoch:'e',role,from:role==='viewer'?now+1:now-1,name:'test'}))
 set('house:g',{id:'g',baby:{id:'b',name:'test'},members,rows:[],seq:0})
 members.forEach(m=>set('membership:'+m.uid,{gid:'g'}))
 const call=(i,operation)=>house({get,set},String(i),'u',{command:operation?'supplement':'status',operation,scope:'g.b.m'+i+'.e'},now)
 await call(0,add);await a.rejects(call(0,{...take,ts:now-2}),/授权共享之前/);await call(0,take);await a.rejects(call(0,take))
 a.equal((await call(2)).supplementV1.rows.length,1)
 a.equal((await call(1)).supplementV1.rows.length,0)
 const del={action:'delete',target:'r',rev:2}
 await a.rejects(call(1,del));await a.rejects(call(2,del));await call(0,del)
 a.equal((await call(2)).supplementV1.rows.length,0)
 await call(0,{action:'undo',rev:3});a.equal((await call(2)).supplementV1.rows.length,1)
 console.log('PASS household writes, viewer dates, ownership, revision, undo')
 const from=D.stamp(date),to=from+86400000
 const chart=(type,row)=>P(row,type,from,to+86400000,'custom')
 a.deepEqual(chart('diaper',[{ts:now,kind:'混合'}]).tracks.map(x=>x.points[0].n),[1,1])
 a.equal(chart('feed',[{ts:now,kind:'喝水',ml:30},{ts:now,ml:100}]).tracks[0].points[0].n,100)
 const sleep=[{startTs:to-3600000,endTs:to+1800000}]
 a.deepEqual(chart('sleep',sleep).tracks[0].points.map(p=>p.n),[60,30])
 a.match(P(sleep,'sleep',from,to,'day').segments[0].text,/23:00–24:00/)
 a.equal(chart('supp',y.rows).tracks[0].name,'AD · 1粒')
 console.log('PASS mixed diaper, water, midnight sleep, dose legend')
 let restored
 await B.restoreBackup(payload,{commit:d=>{restored=d}})
 a.deepEqual(restored.supplementV1,z)
 const V=require(U+'vault')
 const archived={scope:'test',box:y}
 const full=structuredClone(payload);full.meta.supplement=archived
 await V.stage(full,V.fingerprint(S.load()),true,()=>true)
 a.deepEqual(S.load().supplementArchives[V.fingerprint(archived)],archived)
 const legacy=structuredClone(payload);delete legacy.db.supplementV1
 await V.stage(legacy,V.fingerprint(S.load()),true,()=>true)
 a.deepEqual(S.load().supplementV1,z)
 a.deepEqual(S.load().supplementArchives[V.fingerprint(archived)],archived)
 console.log('PASS vault family archive and legacy restore preserve doses')
 const T=require(U+'photoTimeline')
 const groups=T.dayGroups(local,{supplements:z.rows,linkLogs:true,today:date,fmtTime:D.time})
 a.ok(Object.values(groups).some(g=>g.logs.some(x=>x.includes('AD 1粒'))))
 const mock={setData(o){Object.assign(this.data,o)}}
 global.Page=p=>Object.assign(mock,p)
 require('../miniprogram/pages/supplements/index')
 const evt=(dataset,value)=>({currentTarget:{dataset},detail:{value}})
 set('baby-record-v1',{baby:{name:'test',birth:''},records:[]})
 await mock.onShow()
 mock.open(evt({}));mock.input(evt({i:0,field:'name'},'AD'));mock.add()
 mock.input(evt({i:1,field:'name'},'D3'));mock.input(evt({i:1,field:'unit'},1))
 await mock.save()
 a.equal(mock.data.plans[0].items[1].label,'D3 1滴')
 const ui=require('../miniprogram/pages/timeline/supp'),page={data:{},setData:mock.setData,...ui.methods}
 ui.paint(page)
 const tile=page.data.sup.tiles[0]
 a.equal(tile.name,'AD')
 await page.takeSup(evt(tile))
 a.equal(page.data.sup.todos.length,0);a.equal(page.data.sup.rows.length,1)
 await page.takeSup(evt(page.data.sup.tiles[0]))
 a.equal(page.data.sup.todos.length,1)
 await page.undoSup()
 a.equal(page.data.sup.rows.length,1)
 const row=page.data.sup.rows[0]
 page.editSup(evt(row))
 await ui.save(page,{...page.data.late,qty:'2'},false)
 a.equal(page.data.sup.summary,'2粒')
 console.log('PASS actual restore callback, timeline day log, management form, quick tap, cancel, undo, edit')
}
main().catch(e=>{console.error(e);process.exitCode=1})
