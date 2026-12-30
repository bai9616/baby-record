const fs=require('node:fs'), assert=require('node:assert/strict')
const dir=__dirname+'/pages/'
const ids=fs.readdirSync(dir).filter(x=>x.endsWith('.md')).flatMap(x=>Array.from(fs.readFileSync(dir+x,'utf8').matchAll(/^- \*\*([\w-]+)\*\*/gm),m=>m[1]))
const rows=require('./acceptance/results.json')
assert(ids.length>=87)
assert.equal(new Set(ids).size,ids.length)
assert.deepEqual(rows.map(x=>x.id).sort(),ids.sort())
for(const r of rows){
 assert(['待交付','部分实现','待复验','未验证','失败','通过'].includes(r.status),r.id)
 if(r.status==='通过') assert([r.implementation,r.test,r.review].every(x=>typeof x==='string'&&x.trim())&&/^[a-f0-9]{40}$/.test(r.sha)&&r.sha===r.reviewedSha,r.id)
}
const pending=rows.filter(r=>r.status!=='通过')
console.log('总计',ids.length,'未通过或未验',pending.length)
if(process.argv.includes('--strict')&&pending.length)process.exitCode=1
