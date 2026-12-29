const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../miniprogram')
const cfg=require(root+'/app.json')
const labels='时光 首页 记录 成长 接种计划 档案与设置 记录编辑 成长时光 交接提醒报告 家庭空间 原家庭空间 历史共享 加密备份 备份 我的'.split(' ')
function walk(dir){
 return fs.readdirSync(dir,{withFileTypes:true}).flatMap(i=>{
  const f=path.join(dir,i.name)
  return i.isDirectory()?walk(f):[path.relative(root,f).replaceAll('\\','/')]
 })
}
const files=walk(root).filter(f=>/\.(wxml|wxss|js|json)$/.test(f))
const source=Object.fromEntries(files.map(f=>[f,fs.readFileSync(path.join(root,f),'utf8')]))
const unique=list=>[...new Set(list)]
const pages=cfg.pages.map((route,index)=>{
 const dir=path.posix.dirname(route)+'/'
 const related=files.filter(f=>f.startsWith(dir)||route.endsWith('/timeline')&&f.startsWith('components/'))
 const raw=related.map(f=>source[f]).join('\n')
 const links=cfg.pages.filter(r=>r!==route&&raw.includes('/'+r))
 const events=unique(Array.from(raw.matchAll(/\b(?:catch|bind):?[\w-]+=["']([\w$]+)["']/g),m=>m[1]))
 const id=route.split('/').pop()
 const shot='muse-screens/'+id+'.jpg'
 return {route,label:labels[index],shot,related,links,events}
})
fs.writeFileSync(path.resolve(__dirname,'../docs/muse-pages.json'),JSON.stringify(pages,null,2)+'\n')
console.log(pages.map(p=>[p.route,p.events.length,p.links.length]))
const images={}
const docs=path.resolve(__dirname,'../docs')
for(const p of pages){
 const file=path.join(docs,p.shot)
 images[p.route]='data:image/jpeg;base64,'+fs.readFileSync(file).toString('base64')
}
const states=JSON.parse(fs.readFileSync(path.join(docs,'muse-screens/states.json'),'utf8'))
for(const [label,id] of Object.entries(states))images[label]='data:image/jpeg;base64,'+fs.readFileSync(path.join(docs,'muse-screens/'+id+'.jpg')).toString('base64')
images['模拟登录后']='data:image/jpeg;base64,'+fs.readFileSync(path.join(docs,'muse-screens/signed.jpg')).toString('base64')
const data=JSON.stringify({pages,images,states,source:Object.fromEntries(Object.entries(source).filter(([k])=>!k.startsWith('utils/')))}).replaceAll('<','\\u003c')
const html=fs.readFileSync(path.join(__dirname,'muse-viewer.html'),'utf8').replace('__DATA__',()=>data)
fs.writeFileSync(path.join(docs,'muse-preview.html'),html)
