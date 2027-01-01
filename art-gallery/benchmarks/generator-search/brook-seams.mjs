// Backtrack the same fluid path as advect. Count jumps on the final
// 900px picture only where neighboring paths straddle a wrap boundary.
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {getFlow,context} from '../../dist/fields.js'
import {sample} from '../../dist/simulation.js'
import {renderPrograms} from '../../dist/program-format.js'
const root='../../dist/atelier/runs/'
const ids=Array.from({length:64},(_,i)=>String(i).padStart(2,'0'))
const scores=[]
for(const id of ids){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const base=root+'riverStone/'+id
 const rgb=execFileSync(process.env.PYTHON,['-c',
  'import sys\nfrom PIL import Image\nsys.stdout.buffer.write(Image.open(sys.argv[1]).convert("RGB").tobytes())',base+'.png'],{maxBuffer:3e6})
 const a=renderPrograms(JSON.parse(fs.readFileSync(base+'.json'))).images[0].field.a
 const f=getFlow(a.flow,{...context(900),nativeResolution:true})
 const n=300,edges=new Int32Array(n*n)
 let high=0
 function compare(i,j,offset){
  if(edges[i]===edges[j])return
  const t=3*offset,u=t-(i===j+1?9:8100)
  const d=Math.max(Math.abs(rgb[t]-rgb[u]),Math.abs(rgb[t+1]-rgb[u+1]),Math.abs(rgb[t+2]-rgb[u+2]))
  if(d>=26)high++
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x,p=3*y*900+3*x
  let xx=x/n*f.n,yy=y/n*f.n
  for(let k=0;k<a.steps;k++){
   const u=sample(f.u,f.n,xx,yy),v=sample(f.v,f.n,xx,yy)
   xx-=u*a.stepSize;yy-=v*a.stepSize
  }
  edges[i]=Math.floor(xx/f.n)+65536*Math.floor(yy/f.n)
  if(x)compare(i,i-1,p)
  if(y)compare(i,i-n,p)
 }
 scores.push([id,high])
}
console.log('3-pixel wrap crossings with a jump of 26 codes',JSON.stringify(scores))
console.log([16,32,64,128].map(min=>[min,scores.filter(([id,count])=>count>=min).length]))
