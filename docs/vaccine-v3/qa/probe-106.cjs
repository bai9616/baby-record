/** TinyJar · 1.0.6 baseline only · Node 20+, synthetic data, no network or disk writes.
 * Run from the repository root, or pass its path. This prints observations, not a pass mark.
 */
'use strict';
const path = require('node:path');
const root = path.resolve(process.argv[2] || '.');
const util = name => require(path.join(root, 'miniprogram/utils', name+'.js'));
const clone = x => structuredClone(x);
const key = 'baby-record-v1';
let spec,db,toast,writes,fail=false;
global.wx={
  getFileSystemManager:()=>({}),env:{USER_DATA_PATH:"mock"},
  getStorageSync:k=>k===key?clone(db):'',
  getStorageInfoSync:()=>({keys:[key]}),
  setStorageSync(k,x){if(k!==key)throw Error('unexpected storage key'); if(fail)throw Error('mock quota');db=clone(x);writes++},
  showToast:x=>{toast=x.title},showModal:x=>x.success({confirm:true})
};
global.getApp=()=>({});
global.Page=x=>spec=x;
const S=util('store'),V=util('vaccinePlan'),T=util('photoTimeline'),M=util('remind'),F=util('familySync'),B=util('backup'),C=util('careReference');
require(path.join(root,'miniprogram/pages/vaccine/vaccine.js'));
function fixture(extend={}){
  db={baby:{birth:'2024-01-31'},records:[],checkupsDone:{},vaccines:{},customVaccines:[],reminderDone:{},suggestionOff:{},...clone(extend)};
  toast='';writes=0;fail=false;
  return {...spec,data:clone(spec.data),setData(x){Object.assign(this.data,x)},refresh(){}};
}
function edit(p,fields){p.data.editing={kind:'vaccine',id:'opt_five',place:'',note:'',date:'2024-04-01',...fields};p.saveEdit()}
const report={};
function probe(name,fn){
  try{report[name]=fn()}catch(e){report[name]={exception:e.name,reason:e.message}}
}
async function main(){
  report.release=S.VERSION;
  probe('P01',()=>{fixture();return [V.due(db.baby.birth,1),V.due(db.baby.birth,2),V.rows(db).length]});
  probe('P02',()=>{fixture({baby:{birth:'2026-01-01'}});return [M.reminderItems(db,'2026-03-01').filter(x=>x.vaccine).length,T.dayGroups(db,{events:V.events(db)})['2026-03-01']?.plans.length||0]});
  probe('P03',()=>{fixture({vaccinePlan:{ids:[],dates:{}}});return V.events(db).length});
  probe('P04',()=>{const p=fixture({vaccinePlan:{ids:['opt_five'],dates:{}}});edit(p,{});p.tapVaccine({currentTarget:{dataset:{id:'opt_five'}}});edit(p,{date:'2024-05-01'});return V.events(db).map(x=>[x.id,x.date])});
  probe('P05',()=>{const p=fixture({vaccinePlan:{hepb2:'2024-03-02'}});edit(p,{id:'hepb2',date:'',plan:'2024-03-03'});return db.vaccinePlan});
  probe('P06',()=>{const p=fixture({vaccinePlan:{ids:['hepb2'],dates:{}}});edit(p,{id:'hepb2',date:'2024-02-31'});return db.vaccines.hepb2});
  probe('P07',()=>{const p=fixture({vaccines:{hepb2:{date:'2024-03-01',note:'early',extra:'keep'}}});
    p.tapVaccine({currentTarget:{dataset:{id:'hepb2'}}});db.vaccines.hepb2.note='other';p.data.editing.place='local';p.saveEdit();return {value:db.vaccines.hepb2,toast}});
  probe('P08',()=>{fixture({vaccines:{other_key:{date:'2024-03-20'}}});return [V.events(db).filter(x=>x.id==='other_key').length,T.milestones(db,{}).filter(x=>x.kind==='vaccine').map(x=>x.title)]});
  probe('P09',()=>{const p=fixture({vaccinePlan:{ids:['opt_five'],dates:{}}});edit(p,{});return T.milestones(db,{vaccineNames:Object.fromEntries(S.VACCINES.map(x=>[x[0],x[2]]))}).filter(x=>x.kind==='vaccine').map(x=>x.title)});
  probe('P10',()=>{fixture({vaccinePlan:{ids:['hepb2'],dates:{hepb2:'2024-03-05'}}});return [7,6,1,0,-1,-7,-8].map(delta=>M.reminderItems(db,new Date(Date.UTC(2024,2,5-delta)).toISOString().slice(0,10)).filter(x=>x.vaccine).length)});
  probe('P11',()=>{const p=fixture({vaccinePlan:{ids:['opt_five'],dates:{}}});fail=true;edit(p,{});const out=[toast,writes];fail=false;p.saveEdit();p.saveEdit();return [...out,writes]});
  probe('P12',()=>{fixture({vaccines:{opt_five:{date:'2024-04-01',note:'private'}}});return [F.project(db,0,Date.UTC(2026,0,1)).rows.length,T.milestones(db,{family:true}).filter(x=>x.kind==='vaccine').length]});
  probe('P13',()=>C.overlap([{id:'opt_four',checked:true},{id:'dtap1',name:'百白破',checked:true}]));
  probe('P14',()=>{const p=fixture({vaccinePlan:{ids:['hepb2'],dates:{},region:['陕西省','西安市','雁塔区']},customVaccines:[]});p.choose();p.data.region=['北京市','北京市','海淀区'];db.customVaccines.push({id:'x',name:'test',date:'2024-05-01'});p.savePlan();return [writes,toast,db.vaccinePlan.region[0],db.customVaccines.length]});
  probe('P15',()=>{const p=fixture({vaccinePlan:{ids:['opt_five'],dates:{}},vaccines:{opt_five:{place:'clinic'}}});p.choose();return [p.data.options.find(x=>x.id==='opt_five').locked,V.rows(db).find(x=>x.id==='opt_five').done]});
  probe('P16',()=>{fixture({vaccinePlan:{ids:['hepb1'],dates:{}}});db.vaccines.hepb1={date:'2024-02-01'};return T.milestones(db,{today:'2024-01-31'}).filter(x=>x.kind==='vaccine').length});
  fixture({vaccinePlan:{ids:['opt_five'],dates:{}},vaccines:{opt_five:{date:'2024-04-01',extra:42}},additional:{n:1}});
  const full=await B.buildFullBackup(db,()=>{throw Error('no photo expected')});
  const check=B.validateBackup(full.payload);
  report.P17=[check.db.vaccines.opt_five.extra,check.db.additional.n];
  probe('P18',()=>{const p=fixture({vaccinePlan:{ids:['hepb2'],dates:{}},vaccines:{hepb2:{date:'2024-03-01',place:'old'}}});p.tapVaccine({currentTarget:{dataset:{id:'hepb2'}}});delete db.vaccines.hepb2;p.saveEdit();return [!!db.vaccines.hepb2,writes]});
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
}
main().catch(err=>{console.error(err.message);process.exitCode=1});
