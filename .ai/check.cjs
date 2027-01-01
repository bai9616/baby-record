const fs=require('fs'),assert=require('node:assert/strict')
const read=p=>fs.readFileSync(__dirname+'/'+p,'utf8')
const rows=require('./acceptance/results.json')
const ids=Array.from(read('pages/registry.md').matchAll(/^- \*\*([\w-]+)\*\*/gm),m=>m[1])
assert.equal(new Set(ids).size,ids.length)
assert.deepEqual(rows.map(x=>x.id).sort(),ids.sort())
const baseline=require('./acceptance/muse-original.json')
assert.equal(baseline.length,107)
for(const r of baseline)assert(ids.includes(r.id),r.id)
for(const r of rows){
 assert(['未开发','部分实现','已实现待验证','验证通过','验证失败','暂时无法验证'].includes(r.status),r.id)
 for(const k of ['id','requirement','html','implementation','steps','test','evidence','issue'])assert(r[k]?.trim(),r.id+' '+k)
 if(r.status==='验证通过'){
 assert(r.review?.trim()&&/^[a-f0-9]{40}$/.test(r.sha)&&r.sha===r.reviewedSha,r.id)
 assert(!r.test.includes('未完成')&&r.proof?.length&&r.proof.every(p=>fs.statSync(__dirname+'/'+p).size>0),r.id)
 }
}
const pending=rows.filter(r=>r.status!=='验证通过')
console.log('总计',ids.length,'未通过或未验',pending.length)
if(process.argv.includes('--strict')){
 if(pending.length)process.exitCode=1
 // The legacy inventory alone is not an approval. Bind the exact design, code and test package.
 try{require('./checks/release-link.cjs').verify()}catch(e){console.error('发布绑定校验失败：'+e.message);process.exitCode=1}
}
