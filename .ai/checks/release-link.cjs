const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),cp=require('node:child_process')
const root=path.resolve(__dirname,'../..')
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const git=(...args)=>cp.execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim()
const read=(root,rel)=>{const p=path.resolve(root,rel);assert(p.startsWith(path.resolve(root)+path.sep),'路径越界');assert(fs.statSync(p).isFile(),'缺文件 '+rel);return p}
const tree=(dir,prefix='')=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(x=>{
 const rel=prefix+x.name,full=path.join(dir,x.name)
 assert(!x.isSymbolicLink(),'源包含软链接 '+rel)
 return x.isDirectory()?tree(full,rel+'/'):[rel]
})
function verify(){
 const mf=process.env.TINYJAR_RELEASE_LINK,design=process.env.TINYJAR_MUSE_DESIGN,build=process.env.TINYJAR_RELEASE_PACKAGE
 assert(mf&&design&&build,'缺少冻结设计、候选包或同版验收凭证')
 const m=JSON.parse(fs.readFileSync(mf,'utf8')),sha40=/^[a-f0-9]{40}$/
 assert(sha40.test(m.businessSha),'业务SHA无效')
 assert.equal(git('rev-parse','HEAD'),m.businessSha,'当前代码非验收SHA')
 assert.equal(git('status','--porcelain','--untracked-files=no','--','miniprogram','cloudfunctions/tinyFamily','project.config.json'),'','业务工作树有未提交修改')
 const required=['index.html','.ai/handover/frontend-final-20270101-codex-subtest.md','.ai/handover/codex-today-20270102-only.md','.ai/handover/pending-ui-batch-20270102.md','.ai/rules/icons.md','.ai/rules/passed.md','.ai/decisions/decisions.md']
 for(const rel of required)assert.equal(sha(read(design,rel)),m.designFiles?.[rel],'定稿版本不一致 '+rel)
 const src=path.join(root,'miniprogram'),out=path.join(build,'miniprogram')
 const files=tree(src).sort(),pack=tree(out).sort()
 assert.deepEqual(pack.filter(p=>p!=='project.private.config.json'),files.filter(p=>p!=='project.private.config.json'),'候选包文件集合不一致')
 for(const f of files.filter(p=>!['project.private.config.json','utils/accountMode.js'].includes(p)))assert.equal(sha(read(src,f)),sha(read(out,f)),'业务文件未对应 '+f)
 assert.equal(sha(read(out,'utils/accountMode.js')),m.modeSha,'生成配置不一致')
 assert(!fs.readFileSync(read(out,'utils/accountMode.js'),'utf8').includes('tinyjar-offline-fixture'),'不可发布模拟环境')
 assert.equal(sha(read(build,'project.config.json')),sha(read(root,'project.config.json')),'AppID/项目配置不一致')
 const server='cloudfunctions/tinyFamily',srcServer=path.join(root,server),outServer=path.join(build,server)
 const serverFiles=tree(srcServer).filter(f=>!f.startsWith('node_modules/')&&!f.endsWith('.env')).sort()
 assert.deepEqual(tree(outServer).filter(f=>!f.startsWith('node_modules/')&&!f.endsWith('.env')).sort(),serverFiles,'云候选文件集合不一致')
 for(const f of serverFiles.filter(f=>f!=='index.js'))assert.equal(sha(read(srcServer,f)),sha(read(outServer,f)),'云候选业务文件不对应 '+f)
 assert.equal(sha(read(outServer,'index.js')),m.cloudEntrySha,'云端生成入口未绑定')
 const expected=new Set(['journey','record','me','onboarding','calendar','photo','growth','todo','vaccine','detail','backfill','batch','feeding','settings','family','supplement'])
 for(const item of m.screens||[]){
  assert(expected.has(item.page),'未知页面 '+item.page)
  assert(item.sha===m.businessSha&&item.status==='验证通过'&&item.reviewedSha===m.businessSha,'页面未独立通过 '+item.page)
  for(const k of ['muse402','actual402','muse440','actual440'])assert.equal(sha(read(path.dirname(mf),item[k]?.file)),item[k]?.sha,'缺对应双机型截图 '+item.page+' '+k)
  expected.delete(item.page)
 }
 assert.equal(expected.size,0,'缺逐屏对照：'+[...expected].join(', '))
 for(const k of ['regression','realDevice','familySync','permissions','upgrade','cloudCompatibility']){
  const e=m.evidence?.[k]
  assert(e?.sha===m.businessSha&&e.status==='验证通过'&&e.reviewedSha===m.businessSha,'缺同版验收 '+k)
  assert.equal(sha(read(path.dirname(mf),e.file)),e.fileSha,'验收证据未绑定 '+k)
 }
 assert.equal(typeof m.releaseNote,'string')
 assert(/[\u3400-\u9fff]/.test(m.releaseNote)&&!/[a-f0-9]{7,40}/i.test(m.releaseNote),'面向用户的版本说明须中文且不含技术SHA')
 console.log('同一冻结定稿、源码、候选包、逐屏及真机证据绑定一致')
}
module.exports={verify}