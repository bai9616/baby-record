// All photo processing and storage stay on this device.
let photos=[],photoDB,albumOpen=false,viewOnly=false,albumMonth='',photoLimit=24,dbError=false;
let albumOrigin='map',scrollBeforeAlbum=0;
const photoIcon=glyph('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="M3 17l5-5 4 4 4-5 5 5"/>');
const pinIcon=glyph('<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>');
const camIcon=glyph('<path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>');
const photoAt=d=>photos.filter(p=>p.date===d);
const imageTag=(p,extra='')=>`<button class="thumbPhoto ${extra}" data-photo="${p.id}" aria-label="查看${longDate(p.date)}照片 ${viewOnly?"":safe(p.time)}"><img loading="lazy" alt="" src="${p.url}"></button>`;
const dayAge=d=>state.birthday?(d<state.birthday?'出生前':'出生第 '+ageDay(d)+' 天'):'';
const stamp=d=>longDate(d)+(dayAge(d)?' · '+dayAge(d):'');
function photoBar(d=''){
 const items=d?photoAt(d):photos;
 return `<div class="photoBand"><div class="row">
 <button data-album class="textBtn">${photoIcon}${d?'当天照片':'按天回看'}${items.length?' · '+items.length+' 张':''}</button>
 <button class="importBtn" data-import="${d}">${camIcon}${d?'添加照片':'导入照片'}</button></div>
 ${d&&items.length?'<div class="reel">'+items.map(p=>imageTag(p)).join('')+'</div>':''}</div>`
}
$('#album').innerHTML=photoIcon+'成长相册';
const request=q=>new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
async function getDB(){
 if(!photoDB)photoDB=new Promise((resolve,reject)=>{
  const o=indexedDB.open('tinyjar-photos-v1',1);
  o.onupgradeneeded=()=>{o.result.createObjectStore('photos',{keyPath:'id'});o.result.createObjectStore('images')};
  o.onblocked=()=>reject(Error('blocked'));o.onerror=()=>reject(o.error);
  o.onsuccess=()=>{o.result.onversionchange=()=>{o.result.close();photoDB=null};resolve(o.result)}
 });
 return photoDB
}
async function loadPhotos(){
 const db=await getDB();
 const all=await request(db.transaction('photos').objectStore('photos').getAll());
 const data=all.sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time)).map(p=>({...p,url:URL.createObjectURL(p.thumb)}));
 photos.forEach(p=>URL.revokeObjectURL(p.url));photos=data;dbError=false;
}
async function original(p){
 const db=await getDB();
 const blob=await request(db.transaction('images').objectStore('images').get(p.id));
 if(!blob)throw Error('photo unavailable');return blob;
}
async function persist(batch,remove=false){
 const db=await getDB();
 await new Promise((resolve,reject)=>{
  const tx=db.transaction(['photos','images'],'readwrite');
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('storage failed'));
  const meta=tx.objectStore('photos'),full=tx.objectStore('images');
  try{for(const item of batch){
   const {url,blob,...p}=item;
   if(remove){meta.delete(p.id);full.delete(p.id)}
   else if(blob){meta.add(p);full.add(blob,p.id)}
   else meta.put(p);
  }}catch(e){tx.abort();reject(e)}
 });
 try{await loadPhotos()}catch{dbError=true}
 try{localStorage.setItem('tinyjar-photo-refresh',String(Date.now()))}catch{}
}
function refreshView(){
 if(albumOpen)drawAlbum();
 else if(!$('.route'))render()
}
function photoError(){openPanel('相册暂不可用','<p class="hint introMsg">请检查浏览器是否允许网站存储，以及设备是否有剩余空间。原照片仍在手机相册中。</p>')}
window.addEventListener('storage',async e=>{
 if(e.key==='tinyjar-photo-refresh'&&!panel.open){try{await loadPhotos();refreshView()}catch{dbError=true}}
});
async function decodeImage(blob){
 const url=URL.createObjectURL(blob);
 try{
  const im=new Image();
  await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;im.src=url});
  return im
 }finally{URL.revokeObjectURL(url)}
}
async function jpeg(im,limit,quality){
 const c=document.createElement('canvas'),scale=Math.min(1,limit/Math.max(im.naturalWidth,im.naturalHeight));
 c.width=Math.max(1,Math.round(im.naturalWidth*scale));c.height=Math.max(1,Math.round(im.naturalHeight*scale));
 try{
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);
  return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('JPEG conversion failed')),'image/jpeg',quality))
 }finally{c.width=1;c.height=1}
}
function readStamp(value){
 // Keep the local clock on the camera, even when the phone is now in another timezone.
 const m=String(value||'').match(/^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d):(\d\d)/);
 if(!m)return null;
 const d=m.slice(1,4).join('-');
 if(d<'1900-01-01'||d>today()||isNaN(+dateOf(d))||iso(dateOf(d))!==d||+m[4]>23||+m[5]>59)return null;
 return {date:d,time:m[4]+':'+m[5]}
}
async function prepare(file,fallback,seen){
 if(!file.size||/svg|video/i.test(file.type)||/\.svgz?$/i.test(file.name))throw Error('format');
 const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
 const id=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 if(seen.has(id))return null;
 const exif=await exifr.parse(file,{reviveValues:false,gps:true,exif:true}).catch(()=>null);
 const captured=readStamp(exif?.DateTimeOriginal)||readStamp(exif?.CreateDate);
 const gps=Number.isFinite(exif?.latitude)&&Number.isFinite(exif?.longitude)&&Math.abs(exif.latitude)<=90&&Math.abs(exif.longitude)<=180?
  [exif.latitude.toFixed(5),exif.longitude.toFixed(5)].join(', '):'';
 let im;
 try{im=await decodeImage(file)}catch{
  if(!/hei[cf]/i.test(file.type+' '+file.name))throw Error('format');
  const {heicTo}=await import('./vendor/heic-to.js');
  im=await decodeImage(await heicTo({blob:file,type:'image/jpeg',quality:.93}));
 }
 const blob=await jpeg(im,1920,.86),thumb=await jpeg(im,460,.82);im.src='';
 seen.add(id);
 return {id,blob,thumb,url:URL.createObjectURL(thumb),date:captured?.date||fallback,time:captured?.time||'',gps,auto:!!captured,place:'',caption:'',shared:false}
}
let session=0,draftUrls=[],viewerUrl='',writing=false;
function clearDraft(){
 session++;draftUrls.forEach(u=>URL.revokeObjectURL(u));draftUrls=[];
 if(viewerUrl)URL.revokeObjectURL(viewerUrl);viewerUrl='';
}
panel.addEventListener('close',()=>{if(!panel.open){clearDraft();content.replaceChildren()}});
panel.addEventListener('cancel',e=>{if(writing)e.preventDefault()});
function lock(b){
 writing=b;
 panel.querySelectorAll('button,input,select,textarea').forEach(n=>n.disabled=b)
}
function startImport(day){
 if(dbError){photoError();return}
 const input=document.createElement('input');input.type='file';input.accept='image/*,.heic,.heif';input.multiple=true;
 input.onchange=()=>{if(input.files.length)prepareBatch([...input.files],day||today())};
 input.click()
}
async function prepareBatch(files,fallback){
 clearDraft();const token=session;
 openPanel('导入照片','<p class="hint introMsg" role="status" id="progress">正在读取拍摄信息…</p>');
 const seen=new Set(photos.map(p=>p.id)),items=[];let duplicate=0,failed=0;
 for(const [idx,file] of files.entries()){
  if(token!==session||!panel.open||!$('#progress'))return;
  $('#progress').textContent='在本机整理照片 '+(idx+1)+' / '+files.length;
  try{
   const p=await prepare(file,fallback,seen);
   if(!p){duplicate++;continue}
   if(token!==session||!panel.open){URL.revokeObjectURL(p.url);return}
   items.push(p);draftUrls.push(p.url)
  }catch{failed++}
 }
 if(token!==session||!panel.open)return;
 const result=[duplicate?'跳过 '+duplicate+' 张重复照片':'',failed?failed+' 张无法读取，可尝试导出为 JPEG 后选择':''].filter(Boolean).join('。');
 if(!items.length){openPanel('没有新照片','<p class="hint introMsg">'+result+'</p>');return}
 editor(items,false,result)
}
function editor(items,isEdit=false,result=''){
 const fields=items.map((p,i)=>`<fieldset class="draft">
 <div class="draftTop"><img alt="照片预览" src="${p.url}">
 <div><strong>${isEdit?'拍摄信息':p.auto?'已识别拍摄时间':'请核对日期'}</strong>
 <div class="photoTime"><label>日期<input type="date" name="date" value="${p.date}" min="1900-01-01" max="${today()}" required></label>
 <label>时间<input type="time" name="time" value="${p.time}"></label></div></div></div>
 ${!isEdit&&!p.auto?'<p class="hint">照片没有可用的拍摄时间，已暂填'+shortDate(p.date)+'。</p>':''}
 <label>地点（选填）<input name="place" maxlength="100" placeholder="例如，外婆家" value="${safe(p.place)}"></label>
 ${p.gps?`<label class="tick"><input name="coordinates" type="checkbox" ${isEdit?'checked':''}>保留拍摄坐标（仅自己可见）</label><small class="coords">${safe(p.gps)}</small>`:''}
 <label>照片故事（选填）<input name="caption" value="${safe(p.caption)}" placeholder="这一天发生了什么？" maxlength="300"></label>
 <label class="tick"><input name="family" type="checkbox" ${p.shared?'checked':''}>在家人相册展示照片和故事</label>
 ${!isEdit&&items.length>1?'<button type="button" class="skipPhoto">移除此张</button>':''}
 </fieldset>`).join('');
 openPanel(isEdit?'编辑照片':'确认照片日期',`<form id="importForm">
 <p class="hint introMsg">${isEdit?'调整日期后，照片会移动到对应那一天。':'按拍摄日期归档，保存到本机浏览器。原图请保留在手机相册。'}${result?' '+result:''}</p>
 ${!isEdit&&items.length>1?'<label class="tick batch"><input type="checkbox" id="allFamily">全部加入家人相册</label>':''}
 ${fields}<div class="saveFoot"><p class="error" role="alert"></p><button class="button" id="savePhoto">${isEdit?'保存修改':'导入 '+items.length+' 张照片'}</button></div>
 ${isEdit?'<button class="danger" type="button" id="deletePhoto">删除这张照片</button>':''}</form>`);
 const form=$('#importForm'),groups=[...form.querySelectorAll('fieldset')];
 if($('#allFamily'))$('#allFamily').onchange=e=>groups.forEach(g=>g.elements.family.checked=e.target.checked);
 groups.forEach(g=>{
  g.elements.family.onchange=()=>{if($('#allFamily'))$('#allFamily').checked=groups.every(x=>x.hidden||x.elements.family.checked)};
  const b=g.querySelector('.skipPhoto');
  if(b)b.onclick=()=>{g.hidden=true;g.disabled=true;const n=groups.filter(x=>!x.hidden).length;if(!n){panel.close();return}$('#savePhoto').textContent='导入 '+n+' 张照片'}
 });
 if(isEdit)$('#deletePhoto').onclick=()=>confirmDelete(items[0]);
 form.onsubmit=async e=>{
  e.preventDefault();if(writing)return;
  const batch=[];
  groups.forEach((g,i)=>{
   if(g.hidden)return;
   const f=g.elements,p=items[i];
   batch.push({...p,date:f.date.value,time:f.time.value,place:f.place.value.trim(),caption:f.caption.value.trim(),shared:f.family.checked,gps:f.coordinates?.checked?p.gps:''})
  });
  lock(true);
  try{
   await persist(batch);
   lock(false);panel.close();
   const dates=batch.map(p=>p.date).sort();
   if(albumOpen){albumMonth='';photoLimit=24;drawAlbum();window.scrollTo(0,0)}
   else if(!isEdit&&(!calendarDate||dates.some(d=>d!==calendarDate))){enterAlbum()}
   else refreshView();
   toast(isEdit?'照片已更新':'已归入 '+new Set(dates).size+' 天，共 '+batch.length+' 张')
  }catch(err){
   lock(false);$('.error').textContent=err.name==='ConstraintError'?'照片已在另一窗口导入，请刷新查看。':'保存失败。请检查浏览器存储空间，或减少本次照片数量。'
  }
 }
}
function confirmDelete(p){
 openPanel('从小陶罐删除？','<p class="hint introMsg">仅删除本机小陶罐中的这一张照片和故事，手机相册中的原图不受影响。</p><button class="button" id="keepPic">保留照片</button><button class="danger" id="dropPic">确认删除</button>');
 $('#keepPic').onclick=()=>editor([p],true);
 $('#dropPic').onclick=async()=>{lock(true);try{await persist([p],true);panel.close();refreshView();toast('已从小陶罐删除')}catch{photoError()}finally{lock(false)}}
}
function enterAlbum(){
 if(!albumOpen){albumOrigin=$('.route')?'map':'station';scrollBeforeAlbum=window.scrollY}
 albumOpen=true;viewOnly=false;albumMonth='';photoLimit=24;drawAlbum();window.scrollTo(0,0)
}
function leaveAlbum(){
 albumOpen=false;viewOnly=false;$('#history').hidden=false;
 if(albumOrigin==='map'||state.stop===null)showMap();else showStation();
 window.scrollTo(0,scrollBeforeAlbum)
}
function visiblePhotos(){return photos.filter(p=>(!viewOnly||p.shared)&&p.date.startsWith(albumMonth))}
function photoCell(p){
 const info=viewOnly?'':(p.time+(p.time&&p.place?' · ':'')+p.place);
 return `<figure>${imageTag(p)}${info?'<small class="where">'+safe(info)+'</small>':''}${p.caption?'<figcaption>'+safe(p.caption)+'</figcaption>':''}</figure>`
}
function dayCard(d,day){
 const {pics,entries}=day;
 const logCount=entries.length;
 const summary=entries.reduce((a,r)=>{const n=actions[r.a]?.[0];if(n)a[n]=(a[n]||0)+1;return a},{});
 const text=Object.entries(summary).map(([k,n])=>k+' '+n).join(' · ');
 const status=dayAge(d);
 return `<section class="stopCard"><div class="pinDot"></div>
 <div class="row"><h2>${shortDate(d)}<small>周${weekNames[weekIndex(d)]}</small></h2>${status?'<span class="ageTag">'+status+'</span>':''}</div>
 ${pics.length?'<div class="memoryGrid count'+Math.min(4,pics.length)+'">'+pics.map(photoCell).join('')+'</div>':''}
 ${!viewOnly&&logCount?'<details class="logSummary"><summary>'+safe(text)+'</summary>'+entries.map(r=>record(r)).join('')+'</details>':''}
 ${!viewOnly?'<div class="row bottomLine"><button class="textBtn" data-import="'+d+'">'+camIcon+'加照片</button>'+(state.birthday&&d>=state.birthday&&d<=today()&&(ageDay(d)<=366||entries.some(r=>r.s===3))?'<button class="textBtn" data-fromalbum="'+d+'">当天登记</button>':'')+'</div>':''}</section>`
}
function drawAlbum(){
 document.body.classList.add('selected');window.onresize=null;$('#history').hidden=viewOnly;
 const all=photos.filter(p=>!viewOnly||p.shared);
 const days=new Map();
 function day(d){if(!days.has(d))days.set(d,{pics:[],entries:[]});return days.get(d)}
 all.forEach(p=>day(p.date).pics.push(p));
 if(!viewOnly)rows().forEach(r=>day(r.t.slice(0,10)).entries.push(r));
 const dates=[...days.keys()].sort().reverse();
 const months=[...new Set(dates.map(d=>d.slice(0,7)))];
 if(!months.includes(albumMonth))albumMonth='';
 const picked=dates.filter(d=>d.startsWith(albumMonth));
 const chosen=visiblePhotos();
 let last='',cards='';
 for(const d of picked.slice(0,photoLimit)){
  const m=d.slice(0,7);
  if(m!==last)cards+='<h3 class="monthFlag">'+monthLabel(m)+'</h3>';
  cards+=dayCard(d,days.get(d));last=m
 }
 const empty=`<div class="emptyAlbum">${pic(0)}<h2>${viewOnly?'还没有分享给家人的照片':'第一张照片，从哪天开始？'}</h2>
 <p class="hint">${viewOnly?'回到记录者视角，点开照片，编辑并勾选「在家人相册展示照片和故事」。':'从相册一次选多张，有拍摄时间的照片会自动归到对应日期。'}</p></div>`;
 app.innerHTML=`<section class="surface albumPage">
 <div class="row"><button class="textBtn" id="backAlbum">${prev}返回</button>
 <div class="choices"><button data-mode="edit" aria-pressed="${!viewOnly}">记录者</button><button data-mode="read" aria-pressed="${viewOnly}">家人预览</button></div></div>
 <div class="journeyTitle"><div><h1>${viewOnly?'家人相册':'成长相册'}</h1>
 <p>${picked.length} 天 · ${chosen.length} 张照片</p></div>
 ${viewOnly?'<button class="importBtn" id="exportAlbum" '+(chosen.length?'':'disabled')+'>导出相册</button>':'<button class="importBtn" data-import="">'+plus+'导入照片</button>'}</div>
 <p class="hint">${viewOnly?'只展示已勾选的照片、故事与日期。地点和日常登记不会导出。':'按拍摄日期排列。照片保存在本机浏览器，请保留相册原图。'}</p>
 ${dbError?'<p class="error">无法读取相册，请检查本机浏览器存储权限。</p>':''}
 ${months.length?'<select aria-label="选择回看月份" id="photoMonth"><option value="">全部月份</option>'+months.map(m=>'<option value="'+m+'" '+(albumMonth===m?'selected':'')+'>'+monthLabel(m)+'</option>').join('')+'</select>':''}
 ${cards?'<div class="photoRail">'+cards+'</div>':empty}
 ${picked.length>photoLimit?'<button id="older" class="secondary">看更早的日子</button>':''}
 </section>`;
 $('#backAlbum').onclick=leaveAlbum;
 if($('#photoMonth'))$('#photoMonth').onchange=e=>{albumMonth=e.target.value;photoLimit=24;drawAlbum()};
 if($('#older'))$('#older').onclick=()=>{photoLimit+=24;drawAlbum()};
 if($('#exportAlbum'))$('#exportAlbum').onclick=()=>requestExport(chosen)
}
async function showPhoto(p){
 if(!p||viewOnly&&!p.shared)return;
 if(viewerUrl)URL.revokeObjectURL(viewerUrl);viewerUrl='';
 const pics=albumOpen?visiblePhotos():photoAt(p.date),idx=pics.indexOf(p);
 openPanel(shortDate(p.date)+' · '+(idx+1)+' / '+pics.length,`<div class="lightbox"><img id="fullPhoto" src="${p.url}" alt="成长照片">
 <p class="hint">${stamp(p.date)}${!viewOnly&&p.time?' · '+safe(p.time):''}</p>
 ${p.caption?'<p class="story">'+safe(p.caption)+'</p>':''}
 ${!viewOnly&&(p.place||p.gps)?'<p class="location">'+pinIcon+safe([p.place,p.gps].filter(Boolean).join(' · '))+'</p>':''}
 ${!viewOnly?'<div class="row"><span class="hint">'+(p.shared?'家人相册可见':'仅自己可见')+'</span><button id="editPic" class="textBtn">'+icon('note',16)+'编辑照片</button></div>':''}
 ${pics.length>1?'<div class="row"><button class="soft" id="prior" '+(idx===0?'disabled':'')+'>上一张</button><button class="soft" id="after" '+(idx===pics.length-1?'disabled':'')+'>下一张</button></div>':''}</div>`);
 if($('#editPic'))$('#editPic').onclick=()=>editor([p],true);
 if($('#prior')){$('#prior').onclick=()=>showPhoto(pics[idx-1]);$('#after').onclick=()=>showPhoto(pics[idx+1])}
 const img=$('#fullPhoto');
 try{const blob=await original(p);if(img.isConnected){viewerUrl=URL.createObjectURL(blob);img.src=viewerUrl}}catch{if(img.isConnected)img.after('当前仅可查看缩略图')}
}
const dataURI=blob=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(blob)});
async function familyFile(list){
 const parts=[`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><title>小陶罐 · 成长相册</title>
 <style>body{background:#f3f8f2;max-width:630px;margin:auto;padding:22px;color:#173f3b;font-family:system-ui,sans-serif}h1{font-size:26px}h2{font-size:18px;margin:30px 0 8px;color:#147962}figure{padding:10px;background:white;border-radius:18px;margin:12px 0;break-inside:avoid}img{width:100%;display:block;border-radius:12px}figcaption{padding:12px 7px 4px;overflow-wrap:anywhere;line-height:1.6}small{color:#987251}</style><h1>小陶罐 · 成长相册</h1><small>装下小时光，慢慢长大。</small>`];
 let d='';
 for(const p of list){
  if(!p.shared)continue;
  if(p.date!==d){d=p.date;parts.push('<h2>'+safe(stamp(d))+'</h2>')}
  const src=await dataURI(await original(p));
  parts.push('<figure><img alt="成长照片" src="'+src+'">'+(p.caption?'<figcaption>'+safe(p.caption)+'</figcaption>':'')+'</figure>');
 }
 parts.push('</html>');
 return new Blob(parts,{type:'text/html;charset=utf-8'})
}
function requestExport(list){
 openPanel('导出家人相册',`<p class="introMsg">${albumMonth?monthLabel(albumMonth):'全部月份'} · 共 ${list.length} 张</p>
 <p class="hint introMsg">生成离线网页，内含照片、故事、日期和出生天数，不含地点字段和照护记录。请检查照片画面和文字。发出的副本可以转发，无法远程收回。</p>
 <button class="button" id="makeAlbum">生成只读文件</button><p role="status" id="downloadStatus" class="hint"></p>`);
 $('#makeAlbum').onclick=async()=>{
  lock(true);$('#makeAlbum').textContent='正在生成…';
  try{
   const file=await familyFile(list);const a=document.createElement('a');
   const u=URL.createObjectURL(file);a.href=u;a.download='小陶罐-家人相册-'+(albumMonth||today())+'.html';
   a.className='button albumDownload';a.textContent='保存相册文件（'+(file.size/1048576).toFixed(1)+' MB）';
   draftUrls.push(u);$('#makeAlbum').replaceWith(a);$('#downloadStatus').textContent='保存到文件后，可自行发送给家人，用浏览器打开。'
  }catch{$('#downloadStatus').textContent='导出失败，请选择单个月份再试。';$('#makeAlbum').textContent='重试'}
  finally{lock(false)}
 }
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el||el.disabled)return;const d=el.dataset;
 if(d.album!==undefined){if(!albumOpen)enterAlbum();else leaveAlbum()}
 else if(d.import!==undefined)startImport(d.import);
 else if(d.mode){viewOnly=d.mode==='read';photoLimit=24;drawAlbum()}
 else if(d.photo)showPhoto(photos.find(p=>p.id===d.photo));
 else if(d.fromalbum){choose(3);goDay(d.fromalbum)}
});
render();
loadPhotos().then(()=>{if(photos.length)refreshView()}).catch(()=>{dbError=true});
