// Find two unequal islands within a broad keeper silhouette. A single
// continuous height field drives the paint, contour density and lighting.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const avoid=new Set(['threshold','linearRemap','mix','multiply','contourBands','fracture','flame','reaction','traceFlow','growth','artworkChannel','terrace'])
const fields=read('signals').filter(t=>t.sd>.035&&t.nodes.every(n=>!avoid.has(n.form)))
const layouts=read('layouts').flatMap(q=>{
 const s=fields.find(t=>t.id===q.id&&t.j===q.j)
 if(!s)return []
 return [{...s,...q,sorted:Float64Array.from(q.layout).sort()}]
})
const lamps=read('forest').flatMap((g,id)=>g.flatMap(({form,params},j)=>form==='post/relief'?[{id,j,params}]:[]))
function countIslands(mask){
 const areas=[],todo=[]
 for(let i=0;i<3600;i++)if(mask[i]){
  let size=0
  const add=j=>{if(mask[j]){todo.push(j);mask[j]=0}}
  add(i)
  while(todo.length){
   size++
   const j=todo.pop()
   if(j%60)add(j-1)
   if(j%60!==59)add(j+1)
   add(j+60);add(j-60)
  }
  if(size>14)areas.push(size)
 }
 return areas.sort((a,b)=>b-a)
}
function terrain(a,b,r){
 const level=a.sorted[Math.floor(1150+1360*r())],sharpness=(3+6*r())/a.sd
 const lo=b.sorted[120],hi=b.sorted[3480]
 if(hi-lo<.085)return
 const rev=r()<.5,top=.82+.17*r(),floor=.27+.17*r()
 const ramp={inputMin:lo,inputMax:hi,outputMin:rev?top:floor,outputMax:rev?floor:top}
 const heights=new Float64Array(3600),islands=new Uint8Array(3600)
 let open=0,rough=0
 for(let i=0;i<3600;i++){
  const x=(b.layout[i]-lo)/(hi-lo)
  const z=heights[i]=(floor+(top-floor)*(rev?1-x:x))/(1+Math.exp((level-a.layout[i])*sharpness))
  if(z<.08)open++
  if(z>.59)islands[i]=1
  if(i%60)rough+=Math.abs(heights[i-1]-z)
  if(i>=60)rough+=Math.abs(heights[i-60]-z)
 }
 if(open<690||open>2300||rough>580)return
 const areas=countIslands(islands)
 if(areas.length<2||areas.length>13||areas[0]<106||areas[0]>1150||areas[1]*1.38>areas[0]||areas[1]<25)return
 return {areas,open,rough,level,sharpness,ramp}
}
export function strata(seed,used,lit){
 const r=rng(seed),pick=a=>a[Math.floor(a.length*r())]
 const sources=layouts.filter(t=>!used.has(t.id)),light=lamps.filter(t=>!used.has(t.id))
 const palette=tideColors(seed)
 let last
 for(let attempt=0;attempt<800;attempt++){
  const a=pick(sources),b=pick(sources),c=pick(light)
  if(!a||!b||!c)break
  const parents=[a.id,b.id,c.id]
  if(new Set(parents).size<3)continue
  const nodes=[]
  function add(form,inputs,params={},port='field'){
   nodes.push({form,inputs,params})
   return (nodes.length-1)+'.'+port
  }
  function graft(t){
   const off=nodes.length,ref=x=>x.replace(/^\d+/,v=>Number(v)+off)
   for(const n of t.nodes)add(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,v])=>[k,ref(v)])),n.params)
   return ref(t.port)
  }
  const shape=graft(a),relief=graft(b)
  try{audit(nodes)}catch(e){last=e;continue}
  const site=terrain(a,b,r)
  if(!site)continue
  const gate=add('threshold',{a:shape},{amount:site.level,sharpness:site.sharpness})
  const lift=add('linearRemap',{a:relief},site.ramp)
  const ground=add('multiply',{a:gate,b:lift})
  const rings=add('contourBands',{field:ground},{lineWidth:.18+.35*r(),lineSharpness:2.3+4*r(),lineFrequency:2.3+3.6*r()},'coverage')
  const tone=add('mix',{a:ground,b:rings},{amount:.17+.28*r()})
  const color=add('applyPalette',{field:tone},{colors:palette.colors},'color')
  const base=add('art',{color},{seed},'art')
  if(lit)add('post/relief',{base,field:ground,mask:gate},{...c.params,amount:.61+.22*r(),slopeStrength:1.1+r()*2.6,ambient:.38+.15*r(),diffuse:.8,specular:.08+.21*r(),shininess:10+22*r()},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   if(lit)g.pipeline[0].normalBoundary='frame'
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'strata',seed,mode:lit?'lit':'plain',parents,site,material:'applyPalette',colorDesign:'tides',
    signals:[a,b,c].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+n.form))}
   for(const id of parents)used.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No unequal islands')
}
export function strataBatch(lit){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)seen.clear()
  return strata(415000000+i,seen,lit)
 })
}
