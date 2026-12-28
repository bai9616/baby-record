// 疫苗 V3 UI 静态自测：仅检查组件/演示结构与边界，不判定业务/医学/真机通过。
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..', '..', '..');
const comps = ['vu-home','vu-register','vu-aftercare','vu-region-plan','vu-change-preview','vu-detail','vu-state'];
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
for (const c of comps) {
  const dir = path.join(root, 'miniprogram/components/vaccine-ui', c);
  for (const f of ['index.wxml','index.wxss','index.js','index.json']) ok(fs.existsSync(path.join(dir, f)), c + '/' + f + ' exists');
  try { const j = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')); ok(j.component === true, c + ' json component'); }
  catch (e) { ok(false, c + ' json parse: ' + e.message); }
  const js = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
  try { new vm.Script(js); ok(true, c + ' js syntax'); } catch (e) { ok(false, c + ' js syntax: ' + e.message); }
  ok(!/\bwx\.|setStorage|getStorage|request\(|cloud|navigateTo|switchTab/.test(js), c + ' js no wx/storage/request/route');
  ok(/triggerEvent/.test(js) && /properties/.test(js), c + ' js display+events only shape');
  const wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8');
  const opens = (wxml.match(/<view(\s|>)/g) || []).length, closes = (wxml.match(/<\/view>/g) || []).length;
  ok(opens === closes, c + ' wxml view balance ' + opens + '/' + closes);
  ok(!/倒计时|countdown|setInterval/.test(wxml + js), c + ' no countdown');
  const wxss = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8');
  ok(/#FFF8EF/.test(wxss) && /#FF9870/.test(wxss) && /safe-area-inset-bottom/.test(wxss), c + ' R-034 colors + safe area');
}
const demo = fs.readFileSync(path.join(root, 'docs/vaccine-v3-ui/demo.html'), 'utf8');
for (const s of ['虚构','模拟保存','不会写入','月历进入','同次两种','保存成功（模拟）','接种后观察','历史回看','模拟保存失败','仅登记一项',
  '接种后在现场留观至少30分钟，有任何不适立即告诉医护人员。无异常再离开。',
  '呼吸困难、口唇发紫、面部或喉咙突然肿胀、抽搐、突然瘫软或叫不醒',
  '立即去儿科急诊排查肠套叠。不要等到便血',
  '接种当时应在门诊留观至少30分钟。此处是历史记录，不重新计时。',
  '陕西省','上海市','江苏省','新疆生产建设兵团','费用：待核','未选剂型','家庭视图只展示公共资料'])
  ok(demo.includes(s), 'demo contains: ' + s.slice(0, 28));
ok(!/setInterval|倒计时/.test(demo.replace('不启用倒计时','')), 'demo no countdown timer');
for (const f of ['README.md','操作对照.md','用例回填.md','测试记录.md','preview/app.json','preview/pages/demo/demo.json'])
  ok(fs.existsSync(path.join(root, 'docs/vaccine-v3-ui', f)), 'docs ' + f);
console.log(fail ? ('FAILED ' + fail) : 'ALL PASS');
process.exit(fail ? 1 : 0);
