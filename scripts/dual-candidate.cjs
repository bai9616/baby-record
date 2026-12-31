// Stage a NEW directory only. No network, database writes or deployment.
const fs=require('node:fs'),path=require('node:path')
const src=path.resolve(__dirname,'..')
const out=fs.mkdtempSync(path.resolve(src,'../.tj-dual-rc-'))
for(const file of ['miniprogram','cloudfunctions/tinyFamily','project.config.json']){
  fs.cpSync(path.join(src,file),path.join(out,file),{recursive:true,
    filter:f=>!['node_modules','project.private.config.json','.env','.git'].includes(path.basename(f))})
}
const utils=path.join(out,'miniprogram/utils')
const env=process.argv.includes('--acceptance')?'tinyjar-offline-fixture':fs.readFileSync(path.join(utils,'familySync.js'),'utf8').match(/cloud\.init\(\{env:'([^']+)'/)[1]
fs.writeFileSync(path.join(utils,'accountMode.js'),'module.exports='+JSON.stringify({enabled:true,dual:true,familyOnly:true,env})+'\n')
// Keep the existing dual-protocol default only in the isolated package.
const entry=path.join(out,'cloudfunctions/tinyFamily/index.js')
fs.writeFileSync(entry,"process.env.TINYJAR_FAMILY_MODE ??= 'dual'\n"+fs.readFileSync(entry,'utf8'))
console.log(out)
