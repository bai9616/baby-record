const assert=require('node:assert/strict')
const {graph}=require('../miniprogram/utils/detailPeriod')
const {chromium}=require('playwright')
const at=+new Date('2027-01-01T23:30:00')
const g=graph([{startTs:at,endTs:at+120*60000}],'sleep',at+15*60000,at+3*86400000)
assert.deepEqual(g.hours.filter(x=>x.value).map(x=>x.value),[60,30,15])
assert.deepEqual(g.bars.map(x=>x.value),[15,90,0,0])
assert.equal(g.bars[1].text,'1小时30分')
const mode=require('../miniprogram/utils/accountMode')
Object.assign(mode,{enabled:true,familyOnly:true})
global.wx={getStorageSync(){},setStorageSync(){},getFileSystemManager(){return {}},env:{}}
const auth=require('../miniprogram/utils/session'),gate=require('../miniprogram/utils/onboarding')
auth.set('a'.repeat(32),'b'.repeat(32))
for(const h of [{role:'pending'},{member:'m',baby:'',role:'owner'},{member:'m',baby:'sample',stopped:true,role:'viewer'}]){
  assert.equal(auth.confirmFamily(h),false)
  assert.equal(gate.needed({records:[],baby:{},stop:-1}),false)
}
auth.confirmFamily({member:'m',role:'viewer',baby:'sample'})
assert.equal(gate.secondary(),false)
let pageDef
global.Page=x=>{pageDef=x}
const store=require('../miniprogram/utils/store')
require('../miniprogram/pages/journey/journey')
const harness=def=>({...def,data:{...def.data},setData(data){Object.assign(this.data,data)}})
const journey=harness(pageDef)
let saved
store.load=()=>({baby:{},records:[],stop:-1})
store.save=db=>saved=db
journey.setupToken=auth.token()
journey.showRecords=()=>{}
wx.showToast=()=>{}
auth.confirmFamily({role:'none'})
for(const stop of [0,1,2]){
  saved=null
  journey.setData({first:true,pending:stop,picked:'2025-01-01',setup:{name:'sample',relation:'sample',mode:''}})
  journey.confirmBirth()
  if(stop<2)assert.equal(saved.stop,stop)
  else assert.equal(saved,null)
}
require('../miniprogram/pages/timeline/timeline')
const timeline=harness(pageDef)
const event=(dataset,value)=>({currentTarget:{dataset},detail:{value}})
async function form(){
  timeline.setData({late:{date:'2025-01-01',time:'00:15',tab:'feed',note:'private'},sharedMode:true,house:{write:true}})
  timeline.ledger={me:{write:true},scope:'fixture',token:auth.token()}
  timeline.backfillGrowth(event({kind:'diary'}))
  assert.equal(timeline.data.late.tab,'diary')
  timeline.lateInput(event({k:'diary'},'sample'))
  const calls=[]
  auth.request=async (cmd,data)=>{calls.push({cmd,data});if(calls.length===1)throw Error('offline')}
  await timeline.saveLate()
  assert.equal(timeline.data.late.diary,'sample')
  await Promise.all([timeline.saveLate(),timeline.saveLate()])
  assert.equal(calls.length,2)
  assert.equal(calls[0].data.opId,calls[1].data.opId)
  assert.equal(calls[1].data.kind,'diary')
  assert.equal(calls[1].data.text,'sample')
  assert.equal(timeline.data.late,null)
  timeline.setData({batch:{rows:[],times:'10:00,11:00',mls:''}})
  timeline.batchInput(event({k:'mls'},'90,120'))
  assert.equal(timeline.data.batch.pairs,'10:00 → 90 ml，11:00 → 120 ml')
  console.log('PASS stages, diary retry, deduplication, batch pairing')
}
async function check(){
  await form()
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  try{
    for(const [width,height] of [[440,956],[402,874]]){
      const page=await browser.newPage({viewport:{width,height}})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      const stamp='2027-01-01T02:03:00+08:00'
      const data={date:'2027-01-01',summary:{sleepMinutes:428,feedMl:670,feedCount:2,waterMl:30,waterCount:1,diaperCount:2,peeCount:2,poopCount:1,sleepCount:1},lastDiaper:{at:stamp,kind:'尿湿'},records:['sleep','feed','water','diaper','diaper','feed'].map(type=>({type,at:stamp}))}
      await page.addInitScript(data=>{window.fetch=async()=>({ok:true,json:async()=>({ok:true,data})})},data)
      await page.goto(require('url').pathToFileURL(require('path').resolve(__dirname,'../preview/muse-ui-final.html')).href)
      await page.locator('#previewReadToken').fill('fixture')
      await page.locator('#previewReadLoad').click()
      const live=page.locator('#livePanel')
      await live.waitFor({timeout:2000}).catch(async e=>{console.log(errors,await page.locator('#previewReadStatus').innerText());throw e})
      const text=await live.innerText()
      for(const label of ['7 小时 8 分','670 ml','30 ml','02:03 · 尿湿','2027-01-01','6 条记录'])assert.ok(text.includes(label),label)
      assert.doesNotMatch(text,/sleep|feed|diaper/)
      assert.equal(await live.locator('input,button').count(),0)
      assert.equal(await page.locator('#screenScroll').evaluate(e=>e.inert),true)
      await live.locator('summary').click()
      assert.equal(await live.locator('details li').count(),6)
      if(process.env.FIX_SHOTS)await page.locator('#phone').screenshot({path:process.env.FIX_SHOTS+'/'+width+'.png'})
      await page.locator('#previewReadClear').click()
      assert.equal(await live.count(),0)
      assert.equal(await page.locator('#screenScroll').evaluate(e=>e.inert),false)
      const click=selector=>page.locator(selector).first().click({timeout:2000})
      await click('.tabbar [data-page="record"]')
      await click('[data-chip="feed"]')
      await click('[data-open-preset]')
      assert.equal(await page.locator('[data-preset-save]').isVisible(),true)
      await page.reload()
      await click('.tabbar [data-page="mine"]')
      await click('[data-goto="growth"]')
      await click('[data-back]')
      assert.equal(await page.locator('.tabbar [data-page="mine"]').getAttribute('aria-pressed'),'true')
      await page.evaluate(()=>{window.fetch=()=>new Promise(resolve=>{window.finish=()=>resolve({ok:true,json:async()=>({ok:true,data:{records:[],summary:{}}})})})})
      await page.locator('#previewReadToken').fill('fixture')
      await page.locator('#previewReadLoad').click()
      await page.locator('#previewReadClear').click()
      await page.evaluate(()=>window.finish())
      assert.equal(await live.count(),0)
      assert.deepEqual(errors,[])
      console.log('PASS',width,height,'read-only mock and clear')
    }
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
