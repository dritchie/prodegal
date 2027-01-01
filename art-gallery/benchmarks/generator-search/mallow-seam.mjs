// Inspect the actual mask field at native resolution. A straight jump in
// the projected light may come from a trajectory crossing the sampling edge.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {context,field,getFlow} from '../../dist/fields.js'
import {sample} from '../../dist/simulation.js'
import {normalizeGrid} from '../../dist/resolution.js'
import {operationSettings} from '../../dist/operation-settings.js'
const root='../../dist/atelier/runs/'
for(const name of process.argv.slice(2)){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const g=JSON.parse(fs.readFileSync(root+name+'.json'))
 const w=g.lineage.mode==='cut'?g.images[1].field.a.b:g.images[2].mask.a.b
 assert.equal(w.op,'advect')
 const ctx={...context(900),nativeResolution:true}
 const light=field(w,ctx),shape=field(w.a,ctx)
 const flow=getFlow(w.flow,ctx),n=flow.n,cfg=operationSettings(w)
 function from(x,y){
  let xx=x/900*n,yy=y/900*n
  for(let k=0;k<cfg.steps;k++){
   const u=sample(flow.u,n,xx,yy),v=sample(flow.v,n,xx,yy)
   xx-=u*cfg.stepSize;yy-=v*cfg.stepSize
  }
  return [xx/n*900,yy/n*900]
 }
 // The engine normalizes the advected grid, even if the input
 // was itself normalized. Reconstruct before inspecting crossings.
 const raw=new Float32Array(900*900)
 for(let y=0;y<900;y++)for(let x=0;x<900;x++){
  const [a,b]=from(x,y)
  raw[y*900+x]=sample(shape,900,a,b)
 }
 const replay=normalizeGrid(raw,900,192)
 for(const [i,v] of replay.entries())assert(Math.abs(v-light[i])<.001)
 const edges=[]
 for(const vertical of [true,false])for(let x=2;x<899;x++){
  let score=0,example
  for(let y=0;y<900;y++){
   const i=vertical?y*900+x:x*900+y
   const diff=Math.abs(light[i]-light[i-(vertical?1:900)])
   if(diff<.08)continue
   const f=a=>vertical?from(a,y):from(y,a)
   const [a,b]=f(x),[c,d]=f(x-1)
   assert(Number.isFinite(a+b+c+d))
   const across=Math.floor(a/900)!==Math.floor(c/900)||Math.floor(b/900)!==Math.floor(d/900)
   if(across){
    score++
    if(!example||example[1]<diff)example=[y,diff,c,d,a,b]
   }
  }
  if(score)edges.push({vertical,x,score,example:example.map(a=>+a.toFixed(3))})
 }
 edges.sort((a,b)=>b.score-a.score)
 console.log(name,w.a.shape,w.a.profile,JSON.stringify(edges.slice(0,2)))
}
