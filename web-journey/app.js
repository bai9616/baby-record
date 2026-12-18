const $=s=>document.querySelector(s), key='tinyjar-journey-1',app=$('#app'),panel=$('#panel'),content=$('#content');
let state={stop:null,entries:[]},memory=false;
try{const d=JSON.parse(localStorage.getItem(key));if(d&&Array.isArray(d.entries))state=d}catch{memory=true}
function commit(){try{localStorage.setItem(key,JSON.stringify(state))}catch{memory=true}}
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const local=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
const today=()=>local().slice(0,10);
const art=[
'<path fill="#c17e48" d="M10 27h29l-4 15H15z"/><path fill="#ffbc7d" d="M8 25h33v6H8z"/><path d="M24 25V14" stroke="#227762" stroke-width="3"/><path fill="#72c495" d="M24 21C12 23 7 16 7 9q17-1 17 12"/><path fill="#148269" d="M24 17Q22 2 42 4Q41 20 24 17"/><path d="M21 36q3 3 6 0" stroke="#743f25" stroke-width="2" fill="none"/>',
'<path fill="#fb926d" d="M24 43Q-3 24 6 11Q14 1 24 12Q35 1 42 11Q51 24 24 43"/><circle cx="24" cy="21" r="9" fill="#ffefd0"/><path d="M19 21q2 2 3 0m4 0q1 2 3 0m-13 7q10-1 12 6" fill="none" stroke="#94482d" stroke-width="2"/>',
'<g stroke="#924c34" stroke-width="1.6" fill="#ffdfaf"><circle cx="8" cy="25" r="4"/><circle cx="40" cy="25" r="4"/><ellipse cx="24" cy="24" rx="16.5" ry="16"/><path fill="none" stroke-width="2.4" d="M24 8q-4-7 3-6q6 3-1 8M15 23q2 3 4 0m10 0q2 3 4 0m-13 5q4 5 8 0"/></g><g fill="#ff9774"><circle cx="14" cy="28" r="2.6"/><circle cx="34" cy="28" r="2.6"/></g>',
'<g transform="rotate(25 24 24)" stroke="#955328" stroke-width="1.8"><path fill="#ffbd76" d="M16 13q0-5 5-6V5a3 3 0 0 1 6 0v2q5 1 5 6Z"/><rect x="13" y="15" width="22" height="29" rx="6" fill="#ffebc6"/><path fill="#9edacc" d="M13 25q6-3 11 0t11 0v13q0 6-6 6H19q-6 0-6-6Z"/><rect x="11" y="12" width="26" height="6" rx="3" fill="#ff9565"/><path d="M29 22h6m-6 6h6m-6 6h6"/></g>',
'<g stroke="#92512f" stroke-width="1.6" stroke-linejoin="round"><rect x="4" y="24" width="19" height="18" rx="3" fill="#ff9f6e"/><rect x="25" y="24" width="19" height="18" rx="3" fill="#8fd9bd"/><path d="M12 21L24 4l12 17z" fill="#ffd365"/><circle cx="13.5" cy="33" r="4" fill="#fff7d9"/><path d="M34 29v8m-4-4h8"/></g>',
'<g stroke="#32564a" stroke-width="1.9"><rect x="18" y="4" width="12" height="10" rx="4" fill="#ffba62"/><rect x="6" y="22" width="36" height="18" rx="4" fill="#fd9760"/><rect x="10" y="10" width="28" height="33" rx="9" fill="#88d4bc"/><rect x="14" y="26" width="20" height="13" rx="4" fill="#ffe6a2"/><path d="M15 31h18m-9-14v5m-3-2h6" stroke-linecap="round"/></g>'
];
const symbols={
history:'<path d="M3 10a9 9 0 1 1 1 7M3 4v6h6m3-3v6l4 2"/>',
map:'<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
close:'<path d="M6 6l12 12M6 18L18 6"/>',
milk:'<g transform="rotate(25 12 12)"><rect x="6" y="8" width="12" height="14" rx="3"/><path d="M6 8V5h3l1-3h4l1 3h3v3m-4 4h4m-4 4h4M9 5h6"/></g>',
moon:'<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11ZM17 2v6m-3-3h6"/>',
diaper:'<path d="M2 6h20l-1 9-6 5H9l-6-5zM3 11q6 1 6 9m12-9q-6 1-6 9M3 9h4m10 0h4"/>',
measure:'<path d="M2 15L15 2l7 7L9 22zM6 11l3 3m1-7l3 3m1-7l3 3"/>',
note:'<path d="M4 6a2 2 0 0 1 2-2h9M4 6v13q0 2 2 2h13q2 0 2-2v-8m-12 5 1-5 9-9 3 3-9 9z"/>',
heart:'<path d="M12 21C-9 7 8-1 12 7 16-1 33 7 12 21Z"/>',
calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18m-13 5h2m4 0h2"/>',
check:'<rect x="5" y="4" width="14" height="18" rx="3"/><path d="M9 3h6v4H9zM9 14l2 2 5-5"/>',
meal:'<path d="M3 12q1 9 9 9t9-9zM12 12l7-9M6 9Q3 7 6 4m4 5Q7 7 10 4"/>',
sun:'<circle cx="12" cy="12" r="5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
star:'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>'
};
const icon=(name,n=21)=>'<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none">'+symbols[name]+'</svg>';
const pic=i=>'<svg viewBox="0 0 48 48" aria-hidden="true">'+art[i]+'</svg>';
const stops=[
['备孕','经期 · 备孕日记',['period','folic','mood','note']],
['孕期','产检 · 胎动',['check','kick','weight','note']],
['出生','诞生当天',['arrival','measure','first','note']],
['婴儿期','0 至 1 岁',['milk','sleep','diaper','measure','shot','note']],
['幼儿期','1 至 3 岁',['food','sleep','measure','note','milk','shot']],
['学龄前','3 至 6 岁',['play','read','measure','note','sleep','shot']]
];
const actions={
period:['经期','calendar',['经期情况','来月经','经期结束']],folic:['叶酸打卡','check',['今日记录','已服用']],mood:['心情','heart',['今天感觉如何','很开心','平静','有点累','有点难过']],note:['成长日记','note','记下这一刻'],
check:['产检','calendar','检查项目与结果'],kick:['胎动','heart','胎动次数','次'],weight:['体重','measure','体重','kg'],arrival:['出生记录','heart','宝宝小名'],measure:['身高体重','measure'],first:['第一次见面','star','想对宝宝说的话'],
milk:['喂奶','milk'],sleep:['睡眠','moon','睡了多久','分钟'],diaper:['尿布','diaper',['尿布情况','小便','大便','都有']],food:['吃饭','meal','吃了什么'],shot:['疫苗体检','check','接种或体检项目'],play:['户外活动','sun','活动时长','分钟'],read:['亲子阅读','note','读了哪本书']
};
const colors={milk:['#fff0e5','#b24b24'],moon:['#eeedfd','#6355b5'],diaper:['#fff5d6','#a06610'],measure:['#e5f6ec','#137657'],heart:['#ffebe4','#ad4327'],calendar:['#e6f4fc','#246890'],note:['#fff0e2','#a85423'],check:['#e5f5f7','#136c77'],meal:['#fff1db','#a54c21'],star:['#fff4cb','#ae5a17'],sun:['#fff2d6','#a75a15']};
const sky='<svg class="sky" viewBox="0 0 360 100" aria-hidden="true"><g fill="#fff"><path d="M2 38q-3-10 10-11q5-21 20-8q10-2 12 10q12 0 10 9z"/><path d="M301 49q0-9 9-10q3-15 15-11q7 1 9 11q12-1 12 10z"/></g><circle cx="336" cy="12" r="13" fill="#ffcb6a"/><path d="M300 51q0-9 9-10q3-15 15-11q7 1 9 11q12-1 12 10z" fill="#fff"/></svg>';
const train='<svg class="train" viewBox="0 0 90 44" aria-hidden="true"><g stroke="#214d49" stroke-width="2.4" stroke-linejoin="round"><path d="M6 34V16Q6 6 15 6h47q9 0 13 7l9 15q3 9-5 9H6Z" fill="#ff9467"/><path d="M9 29h74l1 5H8z" fill="#ffce89" stroke="none"/><path fill="#e1f6f1" d="M60 12h13l7 12H60ZM14 12h14v12H14zM36 12h15v12H36z"/><circle cx="23" cy="37" r="5" fill="#496869"/><circle cx="66" cy="37" r="5" fill="#496869"/></g></svg>';
$('#history').innerHTML=icon('history',18)+'全部记录';
function showMap(){
 albumOpen=false;
 document.body.classList.remove('selected');
 const pos=[[25,15],[75,15],[75,49],[25,49],[25,83],[75,83]];
 const path='M90 75H277Q338 75 338 135V185Q338 245 277 245H83Q22 245 22 305V355Q22 415 83 415H270';
 let rail='<svg class="track" preserveAspectRatio="none" viewBox="0 0 360 500" aria-hidden="true"><path d="'+path+'" fill="none" stroke="#fff" stroke-width="14"/><path d="'+path+'" fill="none" stroke="#229d84" stroke-width="8"/><g stroke="white" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M334 154l4 5 4-5M183 241l-5 4 5 4M26 325l-4 5-4-5M177 411l5 4-5 4"/></g></svg>';
 visiting=null;app.innerHTML='<section class="intro">'+sky+'<h1>成长路线图</h1><p>'+(state.stop==null?'点选现在的阶段，从这一站开始记录':'点选站点，查看或补记这一段时光')+'</p></section><div class="route">'+rail+train+stops.map(([title,sub],i)=>'<button class="station '+(state.stop===i?'on':'')+'" data-stop="'+i+'" style="--x:'+pos[i][0]+'%;--y:'+pos[i][1]+'%"><span class="mark">'+pic(i)+'</span><b>'+title+'</b><small>'+sub+'</small></button>').join('')+'</div>'+(state.stop!=null?'<button class="back" data-stop="'+state.stop+'">返回'+stops[state.stop][0]+'</button>':'');
 const align=()=>{const box=$('.route');if(!box)return;const step=$('.station'),dot=$('.mark');box.style.setProperty('--t','15%');const off=step.getBoundingClientRect().top+step.offsetHeight/2-dot.getBoundingClientRect().top-dot.offsetHeight/2;box.querySelectorAll('.station').forEach(b=>b.style.marginTop=off+'px')};
 requestAnimationFrame(align);window.onresize=align;window.scrollTo(0,0)
}
let visiting=null;
function choose(i){
 if(i===3&&!state.birthday){askBirthday(()=>choose(3));return}
 calendarDate=null;calendarMonth=today().slice(0,7);
 if(state.stop===null){state.stop=i;commit()}
 visiting=i===state.stop?null:i;showStation();window.scrollTo(0,0)
}
function rows(s=null){return state.entries.filter(r=>s===null||s===r.s).sort((a,b)=>b.t.localeCompare(a.t)||b.id-a.id)}
function detail(r){
 if(r.a==='measure')return [r.h?r.h+' cm':'',r.w?r.w+' kg':''].filter(Boolean).join(' · ');
 if(r.a==='milk')return r.kind+' '+r.v+(r.kind==='亲喂'?' 分钟':' ml');
 return r.v+(actions[r.a][3]?' '+actions[r.a][3]:'')
}
function record(r,all=false){
 const [name,sym]=actions[r.a],[bg,fg]=colors[sym];
 return '<button class="record" data-edit="'+r.id+'"><span class="ico" style="background:'+bg+';color:'+fg+'">'+icon(sym)+'</span><span>'+name+' · '+safe(detail(r))+'<small>'+(all?stops[r.s][0]+' · ':'')+(r.t.startsWith(today())?'今天':r.t.slice(0,10))+' '+r.t.slice(11,16)+(r.note?' · '+safe(r.note):'')+'</small></span>'+icon('note',17)+'</button>'
}
function stationHeader(i){
 return '<section class="compact"><div class="row"><b class="routeTitle">成长路线图</b><button class="textBtn" data-map>'+icon('map',18)+'展开路线</button></div><div class="rail">'+stops.map((s,j)=>'<button data-stop="'+j+'" class="'+(i===j?'on':'')+'" aria-pressed="'+(j===i)+'"><i></i>'+s[0]+'</button>').join('')+'</div></section><section class="surface">'+(visiting==null?'':'<div class="temporary"><button class="textBtn" data-stop="'+state.stop+'">回到'+stops[state.stop][0]+'</button><button class="textBtn" data-current>设为当前阶段</button></div>');
}
function showStation(){
 albumOpen=false;
 window.onresize=null;document.body.classList.add('selected');
 const i=visiting??state.stop,[title,sub,list]=stops[i],rs=rows(i),day=rs.filter(r=>r.t.startsWith(today()));
 if(i===3){showInfant();return}
 const chips=list.map(a=>{
 const [name,sym]=actions[a],[bg,fg]=colors[sym],items=day.filter(r=>r.a===a);
 let info='';
 if(items.length){
 info='今天 '+items.length+' 次';
 if(a==='milk'){let ml=items.reduce((t,r)=>t+(r.kind==='亲喂'?0:+r.v),0);info='今天 '+(ml?Number(ml.toFixed(1))+' ml':items.length+' 次')+' · '+items[0].t.slice(11)}
 if(a==='sleep')info='今天 '+items.reduce((t,r)=>t+(+r.v),0)+' 分钟';
 }
 return '<button class="shortcut" style="--bg:'+bg+';--fg:'+fg+'" data-add="'+a+'">'+icon(sym,30)+name+(info?'<small>'+info+'</small>':'')+'</button>'
 }).join('');
 app.innerHTML=stationHeader(i)+'<div class="ticket"><div><small>第 '+(i+1)+' 站 &nbsp;·&nbsp; '+sub+'</small><h1>'+title+'</h1></div>'+pic(i)+'</div>'+photoBar()+'<div class="shortcuts">'+chips+'</div><div class="section"><div class="row"><h2>本站记录</h2><span class="hint">今天 '+day.length+' 条</span></div>'+(rs.length?rs.map(r=>record(r)).join(''):'<p class="blank">点上面的按钮，记下第一条吧</p>')+'</div></section>';
}
function openPanel(title,body){
 content.innerHTML='<div class="row"><h2>'+safe(title)+'</h2><button class="round" aria-label="关闭" id="close">'+icon('close')+'</button></div>'+body;
 $('#close').onclick=()=>panel.close();
 if(!panel.open)panel.showModal();panel.scrollTop=0;
}
function historyList(){
 openPanel('全部记录','<label>查看阶段<select id="scope"><option value="">全部阶段</option>'+stops.map((s,i)=>'<option value="'+i+'">'+s[0]+'</option>').join('')+'</select></label><div id="records"></div>');
 const list=()=>{const rs=rows($('#scope').value===''?null:+$('#scope').value);$('#records').innerHTML=rs.length?rs.map(r=>record(r,true)).join(''):'<p class="blank">这一段旅程还没有记录</p>'};
 $('#scope').onchange=list;list()
}
$('#history').onclick=historyList;
let timer;
function toast(t){clearTimeout(timer);$('#toast').textContent=memory?'当前只能临时保存，关闭后可能丢失':t;$('#toast').className='show';timer=setTimeout(()=>$('#toast').className='',2200)}
function edit(a,r=null,plan=null){
 const s=r?.s??visiting??state.stop,def=actions[a];
 const day=s===3?(r?.t.slice(0,10)||calendarDate||today()):null;
 const initialTime=r?.t||(day?day+local().slice(10):local());
 const number=(label,id='v',unit='',optional=false)=>'<label>'+label+(unit?'（'+unit+'）':'')+'<input type="number" inputmode="decimal" step="any" min="0.01" name="'+id+'" value="'+safe(r?.[id]||'')+'" '+(optional?'':'required')+'></label>';
 const select=(label,list,id='v')=>'<label>'+label+'<select name="'+id+'">'+list.map(x=>'<option '+(r?.[id]===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>';
 let fields='';
 if(a==='milk')fields=select('喂养方式',['奶粉','瓶喂母乳','亲喂'],'kind')+number('<span id="unit">奶量（ml）</span>');
 else if(a==='measure')fields=number('身高','h','cm',true)+number('体重','w','kg',true);
 else if(Array.isArray(def[2]))fields=select(def[2][0],def[2].slice(1));
 else if(def[3])fields=number(def[2],'v',def[3]);
 else fields='<label>'+def[2]+'<textarea name="v" maxlength="300" required>'+safe(r?.v)+'</textarea></label>';
 const timeField=day?'<label>记录时间<input type="time" required name="t" value="'+initialTime.slice(11,16)+'"></label>':'<label>记录时间<input type="datetime-local" required name="t" value="'+safe(initialTime)+'"></label>';
 openPanel((day?shortDate(day):stops[s][0])+' · '+def[0],'<form>'+vaccineFields(s,a,day,r,plan)+fields+timeField+'<label>备注（选填）<input name="note" value="'+safe(r?.note)+'" maxlength="200"></label><p id="err" role="alert" style="color:#ac3f24"></p><button class="button" type="submit">保存记录</button>'+(r?'<button type="button" id="remove" class="danger">删除这条记录</button>':'')+'</form>');
 const f=$('form');
 if(f.elements.appointment){
  const sel=f.elements.appointment;
  sel.onchange=()=>{f.elements.v.value=sel.value?sel.selectedOptions[0].textContent:''};
  if(plan)sel.onchange()
 }
 if(a==='milk'){
 const type=f.elements.kind;
 const unit=()=>{$('#unit').textContent=type.value==='亲喂'?'时长（分钟）':'奶量（ml）'};
 type.onchange=()=>{unit();f.elements.v.value=''};unit()
 }
 if(r)$('#remove').onclick=()=>{
 openPanel('删除这条记录？','<p style="margin-top:14px">'+safe(detail(r))+'</p><button class="button" id="cancel">保留记录</button><button class="danger" id="confirm">确认删除</button>');
 $('#cancel').onclick=()=>edit(a,r);$('#confirm').onclick=()=>{state.entries=state.entries.filter(x=>x.id!==r.id);for(const plan of plans())if(plan.recordId===r.id)delete plan.recordId;commit();panel.close();render();toast('已删除')};
 };
 f.onsubmit=e=>{
 e.preventDefault();
 const data=Object.fromEntries(new FormData(f));if(day)data.t=day+'T'+data.t;if(a==='measure'&&!data.w&&!data.h){$('#err').textContent='身高、体重至少填一项';return}
 if(data.v!==undefined&&!data.v.trim()){$('#err').textContent='请填写记录内容';return}
 if(a==='kick'&&!Number.isInteger(Number(data.v))){$('#err').textContent='请填写整数次数';return}
 const entry={...data,id:r?.id??Date.now(),a,s};
 if(!linkAppointment(data,entry))return;
 if(r)state.entries[state.entries.indexOf(r)]=entry;else state.entries.push(entry);
 commit();panel.close();render();toast('已保存到'+(day?shortDate(day):stops[s][0]))
 }
}
function render(){albumOpen?drawAlbum():state.stop==null?showMap():showStation()}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.current!=null){if(visiting===3&&!state.birthday){askBirthday(()=>showStation());return}state.stop=visiting;visiting=null;commit();showStation();toast('当前阶段已更新')}else if(d.stop!=null)choose(+d.stop);else if(d.map!=null)showMap();else if(d.add)edit(d.add);else if(d.edit){const r=state.entries.find(x=>x.id===+d.edit);if(r)edit(r.a,r)}
});
window.addEventListener('pageshow',e=>{if(e.persisted&&!memory&&localStorage.getItem(key)){state=JSON.parse(localStorage.getItem(key));render()}});
