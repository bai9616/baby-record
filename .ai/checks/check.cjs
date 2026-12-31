const fs=require('fs');const s=fs.readFileSync(__dirname+'/../../preview/muse-ui-final.html','utf8').toLowerCase();
const must=['#a44230','混合喂养','打完观察','小便','大便','pinch','待办','疫苗','趋势'];
let fail=0;for(const m of must){const ok=s.includes(m.toLowerCase());console.log(ok?'ok':'FAIL',m);if(!ok)fail++}
const r=JSON.parse(fs.readFileSync(__dirname+'/../acceptance/results.json','utf8'));
console.log('acceptance',r.length, r.reduce((a,x)=>(a[x.status]=(a[x.status]||0)+1,a),{}));
process.exit(fail?1:0)
