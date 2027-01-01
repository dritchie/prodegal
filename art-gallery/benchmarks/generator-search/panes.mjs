// A single labeled fracture provides both the paint and the stencil. The
// other keeper supplies the microgeometry. No transformed copy of either
// input is combined with its original.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const fields=read('signals').filter(s=>s.sd>.07&&s.nodes.length<=6&&!s.nodes.some(n=>['threshold','fracture','artworkChannel','flame','growth','traceFlow','reaction'].includes(n.form)))
const bank=read('forest')
const collect=key=>bank.flatMap((g,id)=>g.flatMap(({form,params},j)=>form===key?[{id,j,params}]:[]))
const cracks=collect('fracture'),lamps=collect('post/relief')
export function chart(node,r){
 const values=field(node,{...context(192),nativeResolution:true})
 const counts=new Map()
 let nonzero=0
 for(const v of values)if(v>.05){
  nonzero++
  counts.set(v,(counts.get(v)??0)+1)
 }
 const areas=[...counts].filter(([,size])=>size>230).sort((a,b)=>b[1]-a[1])
 if(areas.length<4||areas.length>32||areas[0][1]<.125*values.length||areas[0][1]>.64*values.length||nonzero<.52*values.length)return
 const best=[.25,.32,.39,.46,.53,.6,.67,.74].map(level=>{
  let filled=0
  for(const x of values)filled+=Number(x>=level)
  return {level,share:filled/values.length}
 }).filter(t=>t.share>.21&&t.share<.58)
 if(!best.length)return
 return {...best[Math.floor(r()*best.length)],areas:areas.map(([,size])=>size/values.length)}
}
export function panes(seed,used,local){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],free=a=>a.filter(t=>!used.has(t.id))
 const frame=free(cracks),grain=free(fields),heights=grain.filter(t=>t.broad<.82),lighting=free(lamps)
 const palette=tideColors(seed)
 const span=.2+r()*4.9,axis=span/2+r()*(2*Math.PI-span)
 let last
 for(let k=0;k<500;k++){
  const a=pick(frame),b=pick(grain),c=pick(heights),d=pick(lighting)
  if(!a||!b||!c||!d)break
  const parents=[a.id,b.id,c.id,d.id]
  if(new Set(parents).size!==4)continue
  const nodes=[]
  function add(form,inputs,params={},port='field'){
   nodes.push({form,inputs,params})
   return (nodes.length-1)+'.'+port
  }
  function graft(t){
   const off=nodes.length,remap=x=>x.replace(/^\d+/,v=>Number(v)+off)
   for(const n of t.nodes)add(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,v])=>[k,remap(v)])),n.params)
   return remap(t.port)
  }
  const guide=graft(b),detail=graft(c)
  try{audit(nodes)}catch(e){last=e;continue}
  const width=.0025+.005*r(),arc=r()<.54
  const params={...a.params,seed,channel:'region',crackWidth:width,iterations:95+Math.floor(r()*98),
   initialCracks:6+Math.floor(16*r()),maxTips:80+Math.floor(60*r()),stepLength:.011+.012*r(),
   turnRange:arc?.17+.46*r():.02+.07*r(),guideInfluence:arc?.55+1.25*r():.02+.19*r(),
   branchProbability:.025+.051*r(),startMinX:.08,startMaxX:.92,startMinY:.08,startMaxY:.92,
   initialAngleMin:axis-span/2,initialAngleMax:axis+span/2}
  const region=add('fracture',{driver:guide},params)
  const painted=add('applyPalette',{field:region},{colors:palette.colors},'color')
  const base=add('art',{color:painted},{seed},'art')
  const settings={...d.params,amount:.52+.43*r(),slopeStrength:1.75+5*r(),ambient:.38+.24*r(),diffuse:.58+.34*r(),specular:.09+.26*r(),shininess:8+31*r()}
  try{
   // Measure the exact reference grid used by the fracture channel.
   const test=compile(nodes.slice(0,1+parseInt(base)))
   const layout=chart(renderPrograms(test).images[0].field,r)
   if(!layout)continue
   const mask=local?add('threshold',{a:region},{amount:layout.level,sharpness:90}):null
   add('post/relief',local?{base,field:detail,mask}:{base,field:detail},settings,'art')
   audit(nodes)
   const g=compile(nodes)
   g.pipeline[0].normalBoundary='frame'
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'panes',seed,mode:local?'local':'full',parents,layout,material:'applyPalette',colorDesign:'tides',
    signals:[a,b,c,d].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+n.form))}
   for(const id of parents)used.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No irregular partition')
}
export function panesBatch(local){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return panes(401000000+i,used,local)
 })
}
