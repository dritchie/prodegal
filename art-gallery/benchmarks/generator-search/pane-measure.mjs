// Measure the actual opacity passed to the lighting stage, including
// antialiased boundaries. Retain native plates for comparison with paint.
import fs from 'node:fs'
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {png} from '../guided-review/png.mjs'
const root='../../dist/atelier/runs/',out=root+'panes/plates/'
fs.mkdirSync(out,{recursive:true})
const write=(p,data)=>{fs.writeFileSync(p+'.tmp',data);fs.renameSync(p+'.tmp',p)}
const n=900,rows=[]
for(let i=0;i<64;i++){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const key=String(i).padStart(2,'0'),file=out+key
 if(fs.existsSync(file+'.json')&&fs.existsSync(file+'.png')){
  rows.push(JSON.parse(fs.readFileSync(file+'.json')))
  continue
 }
 const g=JSON.parse(fs.readFileSync(root+'panePart/'+key+'.json'))
 const stage=renderPrograms(g).pipeline[0]
 if(stage.op!=='relief'||stage.mask.a.op!=='fracture')throw Error('Unexpected surface')
 const a=field(stage.mask,{...context(n),nativeResolution:true}),data=new Uint8Array(4*n*n)
 let total=0,middle=0,painted=0
 for(let j=0;j<n*n;j++){
  const x=a[j]
  if(!Number.isFinite(x)||x<0||x>1)throw Error('Invalid opacity')
  total+=x
  middle+=Number(x>.1&&x<.9)
  painted+=Number(x>=.5)
  for(let k=0;k<3;k++)data[4*j+k]=Math.round(255*x)
  data[4*j+3]=255
 }
 write(file+'.png',png(n,n,data))
 const row={key,area:total/a.length,partial:middle/a.length,painted:painted/a.length,design:g.lineage.layout.share}
 write(file+'.json',JSON.stringify(row))
 rows.push(row)
}
if(rows.length!==64)throw Error('Incomplete measurement')
write(out+'index.json',JSON.stringify(rows))
for(const k of ['area','partial','painted','design']){
 const q=rows.map(t=>t[k]).sort((a,b)=>a-b)
 console.log(k,q[0],(q[31]+q[32])/2,q.at(-1))
}
