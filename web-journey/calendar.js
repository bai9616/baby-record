// Work in local calendar dates. Compare UTC midnights to avoid daylight-saving offsets.
const INFANT=3, weekNames='一二三四五六日';
const two=n=>String(n).padStart(2,'0');
const dateOf=d=>new Date(d+'T00:00:00Z');
const iso=d=>d.toISOString().slice(0,10);
const shiftDay=(d,n)=>iso(new Date(+dateOf(d)+n*86400000));
const firstOf=(ym,n=0)=>{const dt=dateOf(ym+'-01');dt.setUTCMonth(dt.getUTCMonth()+n);return iso(dt)};
const lastOf=ym=>{const dt=dateOf(ym+'-01');dt.setUTCMonth(dt.getUTCMonth()+1,0);return iso(dt)};
const ageDay=d=>1+(dateOf(d)-dateOf(state.birthday))/86400000;
const shortDate=d=>+d.slice(5,7)+'月'+ +d.slice(8)+'日';
const longDate=d=>d.slice(0,4)+'年'+shortDate(d);
const monthLabel=m=>m.slice(0,4)+'年'+ +m.slice(5)+'月';
const weekIndex=d=>(dateOf(d).getUTCDay()+6)%7;
const plans=()=>state.reminders||[];
const onlyDay=d=>rows(INFANT).filter(x=>x.t.slice(0,10)===d);
let calendarDate=null,calendarMonth=today().slice(0,7);
const glyph=path=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>';
const prev=glyph('<path d="M15 5l-7 7 7 7"/>'),next=glyph('<path d="M9 5l7 7-7 7"/>');
const vaccine=glyph('<path d="m16 3 5 5m-2.5-2.5-4 4M10 6l8 8M11 7l-7 7 6 6 7-7M7 17l-5 5m7-12 2 2m-5 1 2 2"/>');
const plus=glyph('<path d="M5 12h14M12 5v14"/>');
function askBirthday(after){
 const previous=state.birthday;
 const existing=state.entries.find(r=>r.s===2&&r.a==='arrival');
 const suggested=previous||existing?.t.slice(0,10)||'';
 openPanel(previous?'修改出生日期':'宝宝哪天出生的？',`
 <div class="babyIntro">${pic(2)}<p>出生当天是第 1 天。保存后，月历会显示每天是宝宝出生的第几天。</p></div>
 <form id="birthform"><label>出生日期<input name="birth" type="date" min="1900-01-01" max="${today()}" value="${safe(suggested)}" required></label>
 <p class="agePreview" id="ageText" aria-live="polite"></p>
 <button class="button">${previous?'保存日期':'进入成长日历'}</button></form>`);
 const f=$('#birthform'),birth=f.elements.birth;
 function update(){
  const b=birth.value;
  $('#ageText').textContent=!b?'':b>today()?'出生日期不能晚于今天':b<'1900-01-01'?'请检查出生年份':'今天是出生第 '+(1+(dateOf(today())-dateOf(b))/86400000)+' 天';
 }
 birth.oninput=update;update();
 f.onsubmit=e=>{
  e.preventDefault();const b=birth.value;
  if(!b||b>today()||b<'1900-01-01'){update();return}
  if(plans().some(p=>p.date<b)){ $('#ageText').textContent='有预约早于这个生日，请先核对预约日期。';return }
  state.birthday=b;calendarDate=null;calendarMonth=today().slice(0,7);commit();panel.close();after();
 };
}
function showInfant(){
 if(!state.birthday){
  app.innerHTML=stationHeader(3)+'<div class="ticket"><h1>婴儿期</h1>'+pic(3)+'</div><button class="button" data-birthday>填写出生日期</button></section>';
  if(!panel.open)askBirthday(showStation);return
 }
 if(calendarDate){showDay();return}
 const ym=calendarMonth, start=ym+'-01',end=lastOf(ym),now=today(),birth=state.birthday;
 const entries=new Set(rows(3).map(r=>r.t.slice(0,10)));
 const earliest=[birth,...entries].sort()[0];
 const photoDays=new Set(photos.map(p=>p.date));
 const pending=plans().filter(p=>!p.recordId).sort((a,b)=>a.date.localeCompare(b.date));
 const dates=new Set(pending.map(p=>p.date));
 const cal=Array.from({length:+end.slice(8)},(_,n)=>{
  const d=ym+'-'+two(n+1),early=d<birth,active=d===now,has=entries.has(d),shot=dates.has(d);
  const age=early?'':'第'+ageDay(d)+'天';
  const caption=[longDate(d),age,active?'今天':'',has?'有记录':'',shot?'疫苗提醒':'',photoDays.has(d)?'有照片':''].filter(Boolean).join('，');
  return `<button class="cell${active?' now':''}${shot?' planned':''}" data-day="${d}" aria-label="${caption}" ${active?'aria-current="date"':''} ${early&&!has&&!photoDays.has(d)?'disabled':''} ${n===0?'style="grid-column-start:'+(weekIndex(start)+1)+'"':''}>
  <strong>${n+1}</strong><span>${age}</span><i>${photoDays.has(d)?'<b class="dot violet"></b>':''}${has?'<b class="dot log"></b>':''}${shot?'<b class="dot amber"></b>':''}</i></button>`
 }).join('');
 const inMonth=pending.filter(p=>p.date.startsWith(ym)),upcoming=pending.find(p=>p.date>=now&&!inMonth.includes(p));
 const cards=[...inMonth];
 if(ym===now.slice(0,7)){
  if(upcoming)cards.push(upcoming);
  const late=pending.filter(p=>p.date<start);if(late.length)cards.unshift(...late);
 }
 app.innerHTML=stationHeader(3)+`<div class="babyHead"><div><h1>婴儿期</h1>
 <button class="changeBirth" data-birthday aria-label="修改出生日期">${birth.replaceAll('-','.')} 出生 ${icon('note',14)}</button></div>
 <div class="ageBox">今天是出生第 <strong>${ageDay(now)}</strong> 天</div></div>
 ${photoBar()}<div class="monthHead"><button class="step" aria-label="上个月" data-month="-1" ${ym<=earliest.slice(0,7)?'disabled':''}>${prev}</button><h2>${monthLabel(ym)}</h2><button class="step" aria-label="下个月" data-month="1" ${ym==='9999-12'?'disabled':''}>${next}</button>
 <button class="jump" data-today>${ym===now.slice(0,7)?'记今天':'回本月'}</button></div>
 <div class="days">${[...weekNames].map(n=>'<div class="weekday">'+n+'</div>').join('')}${cal}</div>
 <div class="legend"><span><b class="dot log"></b>有记录</span><span><b class="dot amber"></b>疫苗提醒</span><span><b class="dot violet"></b>有照片</span></div>
 <section class="reminders"><div class="row"><h2>${vaccine}疫苗提醒</h2><button class="textBtn" data-plan="">${plus}添加提醒</button></div>
 ${cards.length?cards.map(p=>planRow(p,true)).join(''):'<p class="hint">按接种门诊的预约日期添加，日历上会标出橙点。</p>'}</section></section>`
}
function planRow(p,withDate){
 const status=p.date<today()?'待确认':p.date===today()?'今天':'已预约';
 return `<button class="planRow" data-plan="${p.id}"><span>${withDate?(p.date.slice(0,4)===calendarMonth.slice(0,4)?shortDate(p.date):longDate(p.date))+' · ':''}${safe(p.title)}</span><small>${status}</small>${icon('note',16)}</button>`
}
function showDay(){
 const d=calendarDate,rs=onlyDay(d),future=d>today();
 const pending=plans().filter(p=>p.date===d&&!p.recordId);
 const tiles=['milk','diaper','shot','sleep','measure','note'].map(a=>{
  const [title,sym]=actions[a],[bg,fg]=colors[sym],items=rs.filter(r=>r.a===a);
  let info=items.length?items.length+' 次':'';
  if(a==='milk'&&items.length){
   const ml=items.reduce((n,r)=>n+(r.kind==='亲喂'?0:+r.v),0);
   info=(ml?Number(ml.toFixed(1))+' ml':info)+' · '+items[0].t.slice(11,16);
  }
  if(a==='sleep'&&items.length)info=items.reduce((n,r)=>n+Number(r.v),0)+' 分钟';
  return `<button class="shortcut" data-add="${a}" style="--bg:${bg};--fg:${fg}">${icon(sym,30)}${title}${info?'<small>'+info+'</small>':''}</button>`
 }).join('');
 app.innerHTML=`<section class="surface daily"><div class="row"><button class="textBtn" data-calendar>${icon('calendar',18)}返回月历</button>
 <button class="textBtn" data-plan="">${plus}疫苗提醒</button></div>
 <div class="dayHead"><button class="step" data-skip="-1" aria-label="前一天" ${d<=state.birthday?'disabled':''}>${prev}</button>
 <div><h1>${longDate(d)}</h1><p>周${weekNames[weekIndex(d)]} · ${d===today()?'今天 · ':''}${d>=state.birthday?'出生第 '+ageDay(d)+' 天':'出生前'}</p></div>
 <button class="step" data-skip="1" aria-label="后一天" ${d==='9999-12-31'?'disabled':''}>${next}</button></div>
 ${!future?photoBar(d):''}
 ${pending.length?'<div class="dayPlans"><h3>'+vaccine+' 疫苗提醒</h3>'+pending.map(p=>planRow(p,false)).join('')+'</div>':''}
 ${future?'<div class="future"><p>这一天还没到，可以先记下疫苗预约。</p><button class="button" data-plan="">添加疫苗提醒</button></div>':d<state.birthday?'':'<div class="shortcuts">'+tiles+'</div>'}
 ${future&&!rs.length?'':'<div class="section"><div class="row"><h2>当日记录</h2><span class="hint">共 '+rs.length+' 条</span></div>'+(rs.length?rs.map(r=>record(r)).join(''):'<p class="blank">这一天还没有记录</p>')+'</div>'}</section>`;
}
function goDay(d){calendarDate=d;calendarMonth=d.slice(0,7);showStation();window.scrollTo(0,0)}
function editPlan(id){
 const p=plans().find(x=>x.id===Number(id)),ym=calendarMonth;
 const from=calendarDate||(ym===today().slice(0,7)?today():ym+'-01');
 const start=from<state.birthday?state.birthday:from;
 openPanel(p?'疫苗提醒':'添加疫苗提醒',`<form id="planform">
 <label>疫苗名称<input name="title" maxlength="80" placeholder="填写接种本上的名称和剂次" required value="${safe(p?.title)}"></label>
 <label>预约日期<input type="date" required name="date" min="${state.birthday}" max="9999-12-31" value="${p?.date||start}"></label>
 <p class="hint planHint">仅在日历中提醒。具体日期请按接种门诊的安排填写。</p>
 <p class="error" role="alert"></p>
 <button class="button" type="submit">${p?'保存修改':'保存提醒'}</button>
 ${p&&p.date<=today()?'<button type="button" class="secondary" id="done">登记已接种</button>':''}
 ${p?'<button type="button" class="danger" id="removePlan">删除提醒</button>':''}</form>`);
 const f=$('#planform');
 f.onsubmit=e=>{
  e.preventDefault();
  const title=f.elements.title.value.trim(),date=f.elements.date.value;
  const error=t=>$('.error').textContent=t;
  if(!title)return error('请填写疫苗名称');
  if(date<state.birthday||date.length!==10)return error('请核对预约日期');
  if(plans().some(x=>x!==p&&x.date===date&&x.title===title&&!x.recordId))return error('当天已有相同提醒');
  if(!state.reminders)state.reminders=[];
  if(p)Object.assign(p,{title,date});else state.reminders.push({id:Date.now(),date,title});
  calendarMonth=date.slice(0,7);if(calendarDate&&date!==calendarDate)calendarDate=null;
  commit();panel.close();showStation();toast('已在 '+shortDate(date)+' 标记提醒')
 };
 if($('#done'))$('#done').onclick=()=>{calendarDate=p.date;calendarMonth=p.date.slice(0,7);showStation();edit('shot',null,p)};
 if(p)$('#removePlan').onclick=()=>{
  openPanel('删除疫苗提醒？','<p class="planHint">'+safe(p.title)+' · '+longDate(p.date)+'</p><button class="button" id="keep">保留提醒</button><button class="danger" id="drop">确认删除</button>');
  $('#keep').onclick=()=>editPlan(p.id);
  $('#drop').onclick=()=>{state.reminders=plans().filter(q=>q!==p);commit();panel.close();showStation();toast('提醒已删除')};
 }
}
function vaccineFields(s,a,day,r,plan){
 if(a!=='shot'||s!==INFANT||!state.birthday)return '';
 const list=plans().filter(p=>p.date===day&&!p.recordId);
 return `${!r&&list.length?'<label>关联当天的疫苗提醒<select name="appointment"><option value="">不关联</option>'+list.map(p=>'<option value="'+p.id+'" '+(plan===p?'selected':'')+'>'+safe(p.title)+'</option>').join('')+'</select></label>':''}
 ${r?'':'<details class="follow"><summary>添加下次疫苗提醒（选填）</summary><label>下次疫苗名称<input name="nextTitle" maxlength="80"></label><label>预约日期<input name="nextDate" type="date" min="'+shiftDay(day,1)+'" max="9999-12-31"></label></details>'}`;
}
function linkAppointment(data,entry){
 const {nextTitle='',nextDate='',appointment}=data;
 if(nextTitle.trim()||nextDate){
  if(!nextTitle.trim()||!nextDate||nextDate<=entry.t.slice(0,10)){
   const details=$('.follow');if(details)details.open=true;
   $('#err').textContent='请填好下次疫苗名称和预约日期，或将两项都留空。';return false
  }
  state.reminders??=[];
  if(!plans().some(p=>p.date===nextDate&&p.title===nextTitle.trim()&&!p.recordId)){
   state.reminders.push({id:Date.now(),date:nextDate,title:nextTitle.trim()});
  }
 }
 if(appointment){const plan=plans().find(p=>p.id===Number(appointment));if(plan)plan.recordId=entry.id}
 delete entry.nextTitle;delete entry.nextDate;delete entry.appointment;return true
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el)return;
 const d=el.dataset;
 if(d.birthday!=null)askBirthday(showStation);
 else if(d.month!=null){calendarMonth=firstOf(calendarMonth,+d.month).slice(0,7);showStation()}
 else if(d.today!=null){if(calendarMonth===today().slice(0,7))goDay(today());else{calendarMonth=today().slice(0,7);showStation()}}
 else if(d.day)goDay(d.day);
 else if(d.calendar!=null){calendarDate=null;showStation();window.scrollTo(0,0)}
 else if(d.skip)goDay(shiftDay(calendarDate,+d.skip));
 else if(d.plan!=null)editPlan(d.plan)
});
let renderedOn=today();
function rollover(){
 if(renderedOn!==today()&&!panel.open){
  if(calendarMonth===renderedOn.slice(0,7)&&!calendarDate)calendarMonth=today().slice(0,7);
  renderedOn=today();if($('.babyHead')||$('.daily'))showStation()
 }
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)rollover()});
setInterval(rollover,60000);
window.addEventListener('storage',e=>{
 if(e.key!==key||memory||!e.newValue)return;
 const updated=JSON.parse(e.newValue);
 if(!Array.isArray(updated?.entries))return;
 if(panel.open){panel.close();toast('另一个窗口刚更新了记录，请重新打开表单')}
 state=updated;
 if(calendarDate&&state.birthday>calendarDate)calendarDate=null;
 if(visiting===state.stop)visiting=null;
 if($('.route'))showMap();else render()
});
