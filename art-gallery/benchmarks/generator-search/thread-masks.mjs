// Instrument only the actual mask consumed by composite. A long trace
// can carry a change at the frame well into the image.
import fs from 'node:fs'
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {png} from '../guided-review/png.mjs'
const root='../../dist/atelier/runs/',out=root+'threadFlow/maps/'
const n=900,results=[]
fs.mkdirSync(out,{recursive:true})
const write=(p,data)=>{fs.writeFileSync(p+'.tmp',data);fs.renameSync(p+'.tmp',p)}
for(let i=0;i<64;i++){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const key=String(i).padStart(2,'0'),file=out+key
 const names=['threadsField','threadsFinite','haloFollow','haloCross']
 if(fs.existsSync(file+'.json')&&fs.existsSync(file+'.png')){
  results.push(JSON.parse(fs.readFileSync(file+'.json')))
  continue
 }
 const masks=names.map(name=>{
  const g=renderPrograms(JSON.parse(fs.readFileSync(root+name+'/'+key+'.json')))
  return field(g.images[2].mask,{...context(n),nativeResolution:true})
 })
 const data=new Uint8Array(n*n*4)
 const coverage=names.map(()=>0),delta=[0,0,0],totals=[0,0,0]
 for(let j=0;j<n*n;j++){
  const x=j%n,y=Math.floor(j/n),edge=Math.min(x,n-1-x,y,n-1-y)
  const group=edge<20?0:edge<100?1:2
  const a=masks[0][j],b=masks[1][j]
  const d=Math.abs(b-a)
  if(d>.1)delta[group]++
  totals[group]++
  for(let m=0;m<4;m++){
   const v=masks[m][j]
   if(!(v>=0&&v<=1))throw Error('Nonfinite mask')
   coverage[m]+=v
  }
  const common=Math.min(a,b),removed=Math.max(0,a-b),added=Math.max(0,b-a)
  data[4*j]=13+69*common+240*removed+27*added
  data[4*j+1]=17+72*common+106*removed+218*added
  data[4*j+2]=27+78*common+45*removed+201*added
  data[4*j+3]=255
 }
 write(file+'.png',png(n,n,data))
 const result={key,delta,totals,coverage:coverage.map(x=>x/(n*n))}
 write(file+'.json',JSON.stringify(result))
 results.push(result)
}
if(results.length!==64)throw Error('Incomplete measurement')
write(out+'index.json',JSON.stringify(results))
for(let i=0;i<4;i++){
 const values=results.map(x=>x.coverage[i]).sort((a,b)=>a-b)
 console.log(i,values[0],(values[31]+values[32])/2,values[63],values.filter(x=>x<.01).length)
}
for(let i=0;i<3;i++){
 const percent=100*results.reduce((s,x)=>s+x.delta[i],0)/results.reduce((s,x)=>s+x.totals[i],0)
 console.log(i,percent,results.slice().sort((a,b)=>b.delta[i]-a.delta[i]).slice(0,10).map(t=>t.key).join(','))
}
