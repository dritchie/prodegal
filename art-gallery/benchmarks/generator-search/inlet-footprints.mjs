// Measure overlap where the two branches meet at the native output size.
import fs from 'node:fs'
import {renderPrograms} from '../../dist/program-format.js'
import {context,field} from '../../dist/fields.js'
import {png} from '../guided-review/png.mjs'
const root='../../dist/atelier/runs/',dest=root+'inlets/footprints/'
fs.mkdirSync(dest,{recursive:true})
function save(path,bytes){
 fs.writeFileSync(path+'.tmp',bytes)
 fs.renameSync(path+'.tmp',path)
}
const rows=[],n=900
for(let i=0;i<64;i++){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const key=String(i).padStart(2,'0'),base=dest+key
 if(fs.existsSync(base+'.json')&&['Other','Fit'].every(k=>fs.existsSync(base+k+'.png'))){
  rows.push(JSON.parse(fs.readFileSync(base+'.json')))
  continue
 }
 const ctx={...context(n),nativeResolution:true}
 const row={key}
 for(const name of ['Other','Fit']){
  const g=JSON.parse(fs.readFileSync(root+'inlet'+name+'/'+key+'.json'))
  const f=renderPrograms(g).images[0].field
  if(f.op!=='difference'||f.a.a.op!=='threshold'||f.b.a.op!=='julia')throw Error('Footprint input changed')
  const a=field(f.a.a,ctx),b=field(f.b,ctx)
  const pixels=new Uint8Array(n*n*4),counts=[0,0,0,0]
  const colors=[[32,42,60],[221,148,68],[64,165,188],[254,248,206]]
  for(let j=0;j<n*n;j++){
   if(!Number.isFinite(a[j]+b[j]))throw Error('Nonfinite')
   const c=Number(a[j]>=.5)+2*Number(b[j]>.22)
   counts[c]++
   for(let k=0;k<3;k++)pixels[4*j+k]=colors[c][k]
   pixels[4*j+3]=255
  }
  const size=counts[2]+counts[3]
  if(!size)throw Error('Lost object '+key)
  row[name]={counts,size,overlap:counts[3]/size}
  save(base+name+'.png',png(n,n,pixels))
 }
 save(base+'.json',JSON.stringify(row))
 rows.push(row)
}
save(dest+'index.json',JSON.stringify(rows))
for(const name of ['Other','Fit']){
 const sorted=rows.map(r=>r[name].overlap).sort((a,b)=>a-b)
 console.log(name,sorted[31],sorted[32],sorted.filter(v=>v>.01&&v<.25).length)
}
