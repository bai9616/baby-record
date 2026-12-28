'use strict';
// 独立的资料和接口约定测试。不得把下面的参考结果冒充小程序自测。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pack,unpack}=require('./pack.cjs');
const read=(f)=>fs.readFileSync(path.resolve(__dirname,f),'utf8');
const d=JSON.parse(read('../小陶罐-分省疫苗内容库.json'));
const m=read('../小陶罐-分省疫苗开发与验收清单.md');
const book=read('../小陶罐-分省疫苗手册.html').replaceAll('&amp;','&');
const vec=JSON.parse(read('cases.json')),fixture=JSON.parse(read('fixture-ledger.json'));
const schema=JSON.parse(read('vaccine-ledger.schema.json')),base=JSON.parse(read('baseline-106.json'));
const products={...d.products,...Object.fromEntries(d.optional.map(x=>[x.id,x]))};
const unique=a=>[...new Set(a)];
const ref=(s)=>{assert(Array.isArray(s)&&s.length>0); for(const k of s)assert(d.sources[k],k)};
function assets(){
  assert.equal(d.version,'CN-20261228-dev.3');
  assert(m.includes(d.version)&&book.includes(d.version));
  assert.equal(d.autoApply,false);assert.equal(d.release.autoApply,false);
  assert.equal(d.release.familyUpload,false);assert.equal(d.release.autoCredit,false);
  assert.deepEqual(d.release.approvedAutomaticRules,[]);
  assert.equal(Object.keys(d.sources).length,85);
  for(const [id,s] of Object.entries(d.sources)){
    assert(s.url.startsWith('https://')&&s.title&&m.includes(s.url)&&book.includes(s.url),id);
  }
  const ids=Array.from(book.matchAll(/\sid="([^"]+)"/g),x=>x[1]);
  assert.equal(ids.length,unique(ids).length);
  for (const a of book.matchAll(/\shref="#([^"]+)"/g))assert(ids.includes(a[1]),a[1]);
  assert.equal(d.provinces.length,31);
  assert.equal(unique(d.provinces.map(p=>p.code)).length,31);
  assert.equal(d.provinces.flatMap(p=>p.doses).length,916);
  assert.equal(d.national.length,30);
  const counts={};
  for(const r of d.provinces){
    assert.match(r.code,/^[0-9]{6}$/); assert.equal(r.autoApply,false);
    assert.equal(r.autoDetermineFee,false);ref(r.sourceIds);
    assert.deepEqual(Object.keys(r.evidenceScopes).sort(),[...r.sourceIds].sort());
    for(const field of ['name','check','local'])assert(m.includes(r[field])&&book.includes(r[field]),r.name+field);
    assert(book.includes('id="p'+r.code+'"'));
    counts[r.status]=(counts[r.status]||0)+1;
    for(const n of r.schoolNotices){assert.equal(n.automatic,false);ref(n.sourceIds)}
    for(const n of r.programRules)ref(n.sourceIds);
  }
  assert.deepEqual(counts,{'地方程序':6,'专项提示':7,'乙脑扩围':3,'国家参考':15});
  for(const r of [...d.provinces,{code:'CN',doses:d.national}]){
    const ds=r.doses,keys=ds.map(x=>x.id),city=r.code.slice(0,2);
    assert.equal(unique(keys).length,ds.length);assert.equal(unique(ds.map(x=>x.slot)).length,ds.length);
    for(const x of ds){
      ref(x.sourceIds);assert(products[x.product]);assert.equal(x.reviewOnly,true);
      for (const g of x.gateRefs)assert(d.referenceGates[g],g);
      if(x.afterActual)assert(keys.includes(x.afterActual.id));
      if(x.ageMonths===null)assert.equal(x.timing,'actual_window');
      if(['54','63','65'].includes(city)&&['JEL','JEI'].includes(x.product))assert(x.gateRefs.includes('JE_EXPAND'));
      if(city==='32'&&['IPV','VAR'].includes(x.product))assert(x.gateRefs.includes('JS_'+x.product));
      if(city==='33'&&x.product==='IPV')assert(x.gateRefs.includes('ZJ_IPV'));
    }
    const mm=p=>ds.filter(x=>x.product===p).map(x=>x.ageMonths);
    assert.deepEqual(mm('DTaP'),[2,4,6,18,72]);
    assert.deepEqual(mm('IPV'),['31','32','33'].includes(city)?[2,3,4,18]:[2,3]);
    assert.deepEqual(mm('OPV'),['31','32','33'].includes(city)?[]:[4,48]);
    assert.equal(keys.includes('MMR-3'),['11','12','31'].includes(city));
    assert.equal(keys.includes('VAR-2'),['12','31','32'].includes(city));
    assert.equal(keys.includes('MAC-2'),city!=='11');
    for(const [g,n] of [['JE',6],['HA',3]]){
      const choices=ds.filter(x=>x.choice===g); assert(!choices.length||choices.length===n);
    }
  }
  for(const x of Object.values(d.referenceGates))if(x.sources)ref(x.sources);
  for(const x of [...d.intervalHints,...d.manualOnly,...d.safetyChecks,...Object.values(d.productExamples)])ref(x.sourceIds);
  for(const x of Object.values(d.productExamples))assert.equal(x.autoApply,false);
  assert.equal(Object.keys(products).length,35);assert.equal(Object.keys(d.aftercare.cards).length,22);
  assert.deepEqual(Object.keys(products).sort(),Object.keys(d.aftercare.byProduct).sort());
  for(const [key,p] of Object.entries(products)){
    ref(p.sourceIds); assert(products[p.canonicalProduct]); assert(p.overlapTags.length>0);
    assert.equal(d.aftercare.byProduct[key],p.aftercareId);assert(d.aftercare.cards[p.aftercareId]);
    if(p.id){
      assert.equal(p.autoApply,false); assert(m.includes(p.reference)&&book.includes(p.reference));
      for(const g of p.gateRefs)assert(d.referenceGates[g]);
    }
  }
  for(const [k,v] of Object.entries(d.aftercare.cards)){
    ref(v.sourceIds);
    for(const str of [v.possible,v.action,v.watch,v.urgent].filter(Boolean))assert(m.includes(str)&&book.includes(str),k+' '+str);
  }
  ref(d.aftercare.common.sourceIds);
  assert(d.aftercare.common.emergency.includes('120')&&d.aftercare.cards.opt_rota.urgent.includes('肠套叠'));
  assert.equal(Object.keys(d.legacyMap).length,38);assert.equal(Object.keys(d.optionalByLegacyId).length,16);
  for(const v of Object.values(d.legacyMap)){
    assert.equal(v.confirmed,false);if(v.productHint)assert(products[v.productHint]);
    if(v.templateHint)assert(d.national.some(x=>x.id===v.templateHint));
  }
  for(const k of ['je1','je2','hepa1','opt_flu'])assert.equal(d.legacyMap[k].productHint,null);
  assert.deepEqual([...m.matchAll(/^\|(\d{2})\|/gm)].map(x=>Number(x[1])),Array.from({length:56},(_,i)=>i+1));
  assert.equal(Object.keys(base).filter(k=>/^P\d{2}$/.test(k)).length,18);
  assert.equal(schema.properties.format.const,fixture.format);
  for(const name of schema.required)assert(Object.hasOwn(fixture,name),name);
  assert.equal(fixture.contentVersion,d.version);assert.equal(fixture.events.length,2);
  assert.equal(unique(fixture.events.map(e=>e.visitId)).length,1);assert.equal(fixture.links.length,2);
  const used=[],actual=[];
  for(const x of fixture.links){
    assert(fixture.plans.some(p=>p.id===x.planId));
    assert(fixture.events.some(e=>e.id===x.eventId&&e.status==='active'));
    assert(x.confirmedBy==='clinic_checked'||!x.credits.length);used.push(...x.credits);actual.push(x.eventId);
  }
  assert.equal(unique(used).length,3);assert.equal(unique(actual).length,2);
  const packed=JSON.stringify(pack(d));assert.deepEqual(unpack(JSON.parse(packed)),d);
  console.log('资料一致性、样例关联、31 份省表、35 个产品、22 类观察卡、85 项来源引用通过。');
  console.log('压缩前后逐字段还原一致。去重包 '+Buffer.byteLength(packed)+' 字节，含 '+JSON.parse(packed).rows.length+' 个独立行对象。');
}
function date(str){const v=new Date(str+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(str)&&Number.isFinite(+v)&&v.toISOString().slice(0,10)===str?v:null}
function days(s,n){const dt=date(s);dt.setUTCDate(dt.getUTCDate()+n);return dt.toISOString().slice(0,10)}
function months(s,n){const dt=date(s),y=dt.getUTCFullYear(),m=dt.getUTCMonth()+n;return new Date(Date.UTC(y,m,Math.min(dt.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()))).toISOString().slice(0,10)}
function reference(op,x){
  switch(op){
    case 'plusMonths':return months(x.day,x.months);
    case 'plusWeeks':return days(x.day,x.weeks*7);
    case 'canRecordDate':return !!date(x.candidate)&&x.candidate>=x.birth&&x.candidate<=x.today;
    case 'countNational06':return d.national.filter(v=>v.product!=='HPV2'&&(!v.choice||[x.je,x.ha].includes(v.product))).length;
    case 'tableMonth':return d.provinces.find(v=>v.code===x.code).doses.find(v=>v.id===x.id)?.ageMonths??null;
    case 'intervalWindow':{
      const rule=d.national.find(v=>v.id===x.target).afterActual;
      if(!rule||!x.priorActual||rule.unit==='minMonths')return null;
      const plus=rule.unit==='days'?days:months;
      return [plus(x.priorActual,rule.start),plus(x.priorActual,rule.end)];
    }
    case 'reminder':{
      const due=x.appointmentDate||x.manualDate;
      if(!due||x.state!=='confirmed'||x.linked)return 'none';
      if(due<x.today)return 'review';
      return d.calendarPolicy.homeLeadDays.some(n=>days(x.today,n)===due)?'todo':'none';
    }
    case 'overlap':return products[x.a].overlapTags.filter(k=>products[x.b].overlapTags.includes(k)).sort();
    case 'checkLiveSpacing':return products[x.a].injectedLive===true&&products[x.b].injectedLive===true&&products[x.a].canonicalProduct!==products[x.b].canonicalProduct&&x.days>0&&x.days<d.safetyChecks.find(v=>v.code==='OTHER_LIVE_INJECTIONS').minDays;
    case 'legacyProductHint':return d.legacyMap[x.key]?.productHint??null;
    case 'cardGroups':return unique(x.confirmedProducts.map(k=>d.aftercare.byProduct[k]||'commonOnly'));
    case 'showSiteCard':return x.entry==='site'&&x.actualIsToday&&x.result==='saved';
    default:throw Error(op);
  }
}
async function main(){
  assets();
  assert.equal(vec.length,72);assert.equal(unique(vec.map(x=>x.id)).length,vec.length);
  for(const v of vec)assert.deepEqual(reference(v.op,v.input),v.expected,v.id+' '+v.op);
  console.log('参考计算与 '+vec.length+' 组向量相符。');
  if(process.argv.length===2){console.log('未接入新业务实现。本次未对新版小程序作通过判定。');return}
  if(process.argv.length!==4||process.argv[2]!=='--adapter')throw Error('参数为 --adapter <本地适配器.cjs>');
  const run=require(path.resolve(process.argv[3]));
  let failed=0;
  for(const v of vec){
    try{assert.deepEqual(await run(v.op,structuredClone(v.input)),v.expected)}
    catch(e){failed++;console.error(v.id,v.op,e.message)}
  }
  console.log('业务适配器通过 '+(vec.length-failed)+'/'+vec.length);
  if(failed)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1});

