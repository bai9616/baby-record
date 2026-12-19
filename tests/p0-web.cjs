const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const { chromium }=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,args:['--no-sandbox']});
 try{
  const start=process.env.TEST_URL||'http://127.0.0.1:4178/web/';const origin=new URL(start).origin;
  const ctx=await browser.newContext({viewport:{width:390,height:844}});const external=[];
  ctx.on('request',r=>{if(!r.url().startsWith(origin+'/')||r.method()!=='GET')external.push(r.url());});
  let p=await ctx.newPage();let notices=[];const listen=()=>p.on('dialog',d=>{notices.push(d.message());return d.accept();});listen();
  await p.goto(start); await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const jsErrors=[];
  p.on('pageerror',error=>jsErrors.push(error.message));
  await p.evaluate(()=>{ db.stage='preg'; db.due='2026-12-29'; render(); });
  await p.getByRole('button',{name:/数胎动/}).click();
  await p.locator('#sheet .kick-btn').click();
  assert.equal(await p.locator('#kickNum').textContent(),'1');
  await p.getByRole('button',{name:'保存这次胎动'}).click();
  assert.equal(await p.evaluate(()=>load().records.find(r=>r.type==='kick').count),1);
  await p.evaluate(()=>{ db.stage='born'; db.baby.birth='2026-12-01'; tab='vaccine'; render(); });
  await p.locator('[onclick^="openVaccine("]').first().click();
  await p.locator('#vPlace').fill('测试地点');
  await p.getByRole('button',{name:'标记已打'}).click();
  assert.ok(await p.evaluate(()=>Object.values(load().vaccines).some(r=>r.place==='测试地点')));
  await p.evaluate(()=>openCustomVaccine(''));
  await p.locator('#cName').fill('合成测试');
  await p.locator('#sheet .save').click();
  assert.ok(await p.evaluate(()=>load().customVaccines.some(r=>r.name==='合成测试')));
  await p.locator('[onclick^="openCheckup("]').first().click();
  await p.locator('#kNote').fill('测试备注');
  await p.getByRole('button',{name:'标记已做'}).click();
  assert.ok(await p.evaluate(()=>Object.values(load().checkupsDone).some(r=>r.note==='测试备注')));
  assert.deepEqual(jsErrors,[]);
  console.log('PASS mobile modal regressions: fetal movement, scheduled/custom vaccine and health check');
  const icons=await p.evaluate(async()=>{
    const manifestURL=document.querySelector('link[rel=manifest]').href;
    const manifest=await (await fetch(manifestURL)).json();
    return [...new Set([...manifest.icons.map(i=>new URL(i.src,manifestURL).href),
      ...Array.from(document.querySelectorAll('link[rel*=icon]'),l=>l.href)])];
  });
  assert.equal(icons.length,5);
  const journey=await ctx.newPage();
  await journey.goto(new URL('journey/',p.url()).href);
  assert.ok(await journey.locator('.logo img').evaluate(img=>img.naturalWidth>0));
  assert.ok(await journey.locator('link[rel=stylesheet]').evaluateAll(links=>links.length>0 && links.every(l=>l.sheet)));
  await journey.close();
  await ctx.setOffline(true);
  for(const url of icons)assert.ok(await p.evaluate(async u=>(await fetch(u,{cache:'no-store'})).ok,url),url);
  await p.evaluate(()=>openSheet('feed'));await p.locator('#fMl').fill('98');await p.locator('#fNote').fill('合成样本');
  await p.evaluate(()=>{submitRecord('feed');submitRecord('feed');});
  const rows=()=>p.evaluate(()=>load().records.filter(x=>x.type==='feed'));
  let [r]=await rows();assert.equal((await rows()).length,1);
  await p.close();p=await ctx.newPage();listen();await p.goto(start);assert.equal((await rows()).length,1);
  await p.evaluate(id=>editFeed(id),r.id);await p.locator('#fMl').fill('105');await p.evaluate(()=>submitRecord('feed'));
  await p.reload();assert.equal((await rows())[0].ml,105);assert.equal((await rows())[0].ts,r.ts);
  await p.evaluate(()=>{tab='settings';render();});await p.locator('#feedPassword').fill('test password 123');
  const download=p.waitForEvent('download');await p.getByRole('button',{name:'导出加密喂养备份'}).click();
  const buffer=await fs.readFile(await (await download).path());assert.ok(!buffer.toString().includes('合成样本'));
  await p.evaluate(id=>delRecord(id),r.id);assert.equal((await rows()).length,0);
  for(const password of ['wrong password 123','test password 123','test password 123']){
    await p.locator('#feedPassword').fill(password);
    const before=notices.length;
    await p.locator('#feedBackupFile').setInputFiles({name:'backup.json',mimeType:'application/json',buffer});
    await p.waitForFunction(()=>!backupBusy);
    assert.ok(notices.length>before);
    assert.equal((await rows()).length,password.startsWith('wrong')?0:1);
  }
  assert.deepEqual(external,[]);
  console.log('PASS Chromium mobile: offline/reopen, double save, edit/delete, encrypted backup/restore, no external requests');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
