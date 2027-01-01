// Inspect the quantities reaching multiply at native resolution. Show
// sign, not magnitude, so different zero contours can be read together.
import fs from 'node:fs'
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {png} from '../guided-review/png.mjs'
const root='../../dist/atelier/runs/',out=root+'crossings/signs/'
fs.mkdirSync(out,{recursive:true})
const write=(p,data)=>{fs.writeFileSync(p+'.tmp',data);fs.renameSync(p+'.tmp',p)}
const n=900,results=[]
for(let i=0;i<64;i++){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const key=String(i).padStart(2,'0'),file=out+key
 const maps=['first','second','both']
 if(fs.existsSync(file+'.json')&&maps.every(k=>fs.existsSync(file+'-'+k+'.png'))){
  results.push(JSON.parse(fs.readFileSync(file+'.json')))
  continue
 }
 const g=JSON.parse(fs.readFileSync(root+'crossSoft/'+key+'.json'))
 const {site}=g.lineage
 const product=renderPrograms(g).images[0].field.a.a
 if(product.op!=='multiply')throw Error('Missing signed product')
 const ctx={...context(n),nativeResolution:true}
 const a=field(product.a,ctx),b=field(product.b,ctx)
 const channels=new Uint8Array(n*n),shares=[0,0,0,0],local=[0,0,0,0]
 for(let j=0;j<n*n;j++){
  if(!Number.isFinite(a[j]+b[j]))throw Error('Nonfinite input')
  const code=2*Number(a[j]<=0)+Number(b[j]>=0)
  channels[j]=code
  shares[code]++
  if(Math.abs(j%n-15*site.x-7)<=45&&Math.abs(Math.floor(j/n)-15*site.y-7)<=45)local[code]++
 }
 const colors=[[32,42,60],[226,166,87],[170,88,76],[130,193,204]]
 const data=new Uint8Array(n*n*4)
 for(const k of maps){
  for(let j=0;j<n*n;j++){
   const code=channels[j],color=colors[k==='both'?code:k==='first'?(code&2):code&1]
   data[4*j]=color[0];data[4*j+1]=color[1];data[4*j+2]=color[2];data[4*j+3]=255
  }
  write(file+'-'+k+'.png',png(n,n,data))
 }
 const result={key,shares,local,site}
 write(file+'.json',JSON.stringify(result))
 results.push(result)
}
if(results.length!==64)throw Error('Incomplete measurement')
write(out+'index.json',JSON.stringify(results))
console.log('All four regions cover at least 2%',results.filter(t=>Math.min(...t.shares)>=.02*n*n).length)
console.log('All four within 45 pixels on each axis',results.filter(t=>Math.min(...t.local)>0).length)
