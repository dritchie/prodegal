// One keeper sets the large light-dark boundary. A second independently
// steers the direction of individual marks. Compare a continuous grain
// crossing the boundary with marks that fade on the dark side.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const chips=read('signals').filter(s=>s.broad>.68&&s.sd>.045&&s.nodes.length<=6&&!s.nodes.some(n=>['isocontour','growth','artworkChannel','gabor','threshold','multiply','linearRemap','mix','traceFlow','reaction'].includes(n.form)))
const broad=read('layouts').flatMap(({id,j,layout})=>{
 const s=chips.find(p=>p.id===id&&p.j===j)
 return s?[{...s,layout}]:[]
})
const settings=read('forest').flatMap((nodes,id)=>nodes.flatMap(({form,params},j)=>form==='gabor'?[{id,j,params}]:[]))
export function fibers(seed,seen,local,requireFold=false){
 const r=rng(seed),pick=xs=>xs[Math.floor(r()*xs.length)],free=xs=>xs.filter(x=>!seen.has(x.id))
 const pool=free(broad),steering=free(chips.filter(c=>c.broad>.875)),fibers=free(settings)
 const material=pick(['applyPalette','relief','relief','applyPalette','glaze'])
 const palette=tideColors(seed)
 let last
 for(let attempt=0;attempt<1300;attempt++){
  const a=pick(pool),b=pick(steering),c=pick(fibers)
  if(!a||!b||!c)break
  const parents=[a.id,b.id,c.id]
  if(new Set(parents).size<3)continue
  // Reserve a transform for the reflection across an inverse map.
  // A second unrelated transform must not enter through the other chip.
  if(requireFold){
   const src=[...a.nodes,...b.nodes]
   if(src.some(n=>n.form.includes('/joukowski/')&&n.params.direction==='inverse')&&src.some(n=>n.form.startsWith('transform/')))continue
  }
  const sorted=Float64Array.from(a.layout).sort()
  const level=sorted[Math.floor(sorted.length*(.36+.4*r()))]
  let area=0,cuts=0
  for(let i=0;i<3600;i++){
   const high=a.layout[i]>level
   if(high)area++
   if(i%60&&high!==(a.layout[i-1]>level))cuts++
   if(i>59&&high!==(a.layout[i-60]>level))cuts++
  }
  if(area<790||area>2480||cuts>666||level<=.01||level>=.99)continue
  const nodes=[]
  function add(form,inputs,params,port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  function graft(s){
   const off=nodes.length,ref=x=>x.replace(/^\d+/,j=>off+Number(j))
   for(const node of s.nodes)add(node.form,Object.fromEntries(Object.entries(node.inputs).map(([k,v])=>[k,ref(v)])),node.params)
   return ref(s.port)
  }
  const guide=add('linearRemap',{a:graft(b)},{inputMin:b.mean-2.5*b.sd,inputMax:b.mean+2.5*b.sd,outputMin:0,outputMax:1})
  const strokes=add('gabor',{driver:guide},{...c.params,seed,cellFrequency:12+18*r(),carrierFrequency:11+12*r(),guideInfluence:1.1+4.8*r(),flowInfluence:0})
  const base=add('threshold',{a:graft(a)},{amount:level,sharpness:(2.1+9*r())/a.sd})
  const body=add(local?'multiply':'mix',{a:base,b:strokes},local?{}:{amount:.56})
  const params=material==='relief'?{light:r(),lightElevation:.6,slopeStrength:1.3+2*r(),ambient:.55,diffuse:.53,specular:.18,shininess:14}:{}
  const color=add(material,{field:body},{...params,colors:palette.colors},'color')
  add('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   if(material==='relief')g.images[0].normalBoundary='frame'
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'fibers',material,seed,mode:local?'local':'across',colorDesign:'tides',parents,area:area/3600,cuts,
    signals:[a,b,c].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   for(const id of parents)seen.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No compatible fibers')
}
export function fiberBatch(local){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%32===0)seen.clear()
  return fibers(238000000+i,seen,local)
 })
}
