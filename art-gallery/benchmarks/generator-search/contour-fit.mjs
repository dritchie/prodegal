// Estimate ink coverage from a native scalar input, before painting. Reducing
// the number of levels when the field changes rapidly keeps marks legible.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {renderPrograms} from '../../dist/program-format.js'
import {field,context} from '../../dist/fields.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
export function contourInput(g){
 if(g.lineage?.kind!=='keeper-forest'||!g.lineage.current||g.lineage.experiment||g.version!==2||g.images.length!==1)return null
 const f=g.images[0].field
 if(f?.op!=='normalize'||f.a?.channel!=='coverage'||f.a.source?.op!=='contourBands')return null
 return f.a.source
}
export function fitContours(g){
 const node=contourInput(g)
 if(!node)return g
 const c=renderPrograms(g).images[0].field.a.source
 const f=field(c.field,{...context(900),nativeResolution:true})
 const sample=[],r=rng((g.lineage.seed^0x40b8ca2a)>>>0)
 let dx=0,dy=0
 for(let y=3;y<899;y+=6)for(let x=3;x<899;x+=6){
  const i=y*900+x,v=f[i]
  sample.push(v)
  dx+=Math.min(.07,Math.abs(v-f[i+1]))
  dy+=Math.min(.07,Math.abs(v-f[i+900]))
 }
 const change=900*Math.max(dx,dy)/sample.length
 const target=.14+.17*r()
 const levels=9+19*r()
 const center=Math.min(14,Math.max(1.2,levels/Math.max(.1,change)))
 const samples=Float32Array.from(sample)
 const wave=new Float32Array(samples.length)
 let best
 for(const scale of [1,.91,1.09,.77,1.26,.59,1.55]){
  const freq=center*scale
  for(let i=0;i<wave.length;i++)wave[i]=Math.abs(Math.sin(samples[i]*freq*Math.PI))
  const sorted=wave.slice().sort()
  const width=Math.max(.119,Math.min(.69,sorted[Math.floor(wave.length*target)]+.5/c.lineSharpness))
  let amount=0,edges=0
  for(let i=0;i<wave.length;i++){
   const ink=Math.max(0,Math.min(1,(width-wave[i])*c.lineSharpness))
   amount+=ink
   edges+=Math.min(ink,1-ink)
  }
  const proportion=amount/wave.length
  const loss=Math.abs(proportion-target)+.023*Math.abs(Math.log(scale))+.15*edges/wave.length
  if(!best||loss<best.loss)best={freq,width,proportion,loss}
 }
 g.lineage.contourFit={from:[node.lineFrequency,node.lineWidth],change,target,proportion:best.proportion}
 node.lineFrequency=best.freq
 node.lineWidth=best.width
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export function contourStudy(){
 const root='../../dist/atelier/runs/'
 const runs=[...[0,1,2,8].map(p=>'best-1410-'+p),...Array.from({length:37},(_,i)=>1414-i)]
 const list=[]
 for(const run of runs)for(let i=0;i<64;i++){
  const id=run+'/'+String(i).padStart(2,'0')
  const g=JSON.parse(fs.readFileSync(root+id+'.json'))
  if(!contourInput(g))continue
  list.push({id,g})
  if(list.length===64)return list
 }
 throw Error('Insufficient contour inputs')
}
