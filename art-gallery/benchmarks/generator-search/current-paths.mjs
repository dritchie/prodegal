// Three keeper roles: outline, moving fluid and surrounding field.
// A fourth keeper supplies the growth law shared by the paths.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {extractContours} from '../../dist/curve-growth.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'

const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const signals=read('signals'),bank=read('forest')
const role=op=>bank.flatMap((nodes,id)=>nodes.flatMap(({form,params},j)=>form===op?[{id,j,params}]:[]))
const currents=role('fluid'),models=role('growth')
const grounds=signals.filter(s=>s.sd>.04&&s.broad>.58&&!s.nodes.some(n=>['growth','isocontour','fluid','linearRemap','mix'].includes(n.form)))
let outlines
function library(){
 if(outlines)return outlines
 outlines=[]
 for(const {id,j,layout} of read('layouts')){
  const s=grounds.find(q=>q.id===id&&q.j===j)
  if(!s||s.broad<.70||s.nodes.some(n=>['flame','deposition','physarum','reaction'].includes(n.form)))continue
  const ordered=Float64Array.from(layout).sort(),levels=[]
  for(const f of [.14,.24,.33,.42,.51,.61,.70,.8,.88]){
   const isoLevel=ordered[Math.floor(f*3600)]
   if(isoLevel<.014||isoLevel>.986)continue
   const paths=extractContours(layout,60,isoLevel).map(({closed,points})=>{
    let length=0
    for(let k=closed?0:1;k<points.length;k++){
     const [u,v]=points[k],[x,y]=points[(k+points.length-1)%points.length]
     length+=Math.hypot(x-u,y-v)
    }
    return {length,closed}
   }).sort((a,b)=>b.length-a.length)
   const total=paths.reduce((sum,p)=>sum+p.length,0)
   if(total<1||total>4.95||paths.length>8||paths[0].length<.51||paths.at(-1).length<.075)continue
   levels.push({isoLevel,paths})
  }
  if(levels.length)outlines.push({...s,levels})
 }
 return outlines
}
export function currentPath(seed,seen,drift=true){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],free=items=>items.filter(s=>!seen.has(s.id))
 const contour=free(library()),wash=free(grounds),model=free(models),velocity=free(currents)
 const material=pick(['applyPalette','relief','applyPalette','relief','relief'])
 const palette=tideColors(seed)
 const iterations=31+Math.floor(23*r()),spacing=.011+.009*r(),speed=.0035+.006*r()
 const historyInterval=1+Math.floor(r()*4),strength=.72+.21*r()
 const params=material==='relief'?{light:r(),lightElevation:.45+.28*r(),slopeStrength:1.15+2.25*r(),ambient:.41+.2*r(),diffuse:.56,specular:.10+.21*r(),shininess:14}:{}
 let last
 for(let attempt=0;attempt<1200;attempt++){
  const a=pick(contour),b=pick(wash),c=pick(model),d=pick(velocity)
  if(!a||!b||!c||!d)break
  const signals=[a,b,c,d].map(({id,j})=>({id,j}))
  if(new Set(signals.map(x=>x.id)).size<4)continue
  const {isoLevel,paths}=pick(a.levels)
  const nodes=[]
  function emit(form,inputs,params={},port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  function graft(p){
   const offset=nodes.length,ref=x=>x.replace(/^\d+/,i=>Number(i)+offset)
   for(const n of p.nodes)emit(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,x])=>[k,ref(x)])),n.params)
   return ref(p.port)
  }
  const initialContours=emit('isocontour',{a:graft(a)},{isoLevel})
  const flow=emit('fluid',{},{...d.params,vortexCount:Math.min(14,d.params.vortexCount)},'velocity')
  const trace=emit('growth',{initialContours,flow},{...c.params,seed,channel:'age',iterations,
   historyInterval,retainHistory:true,subdivisionSpacing:spacing,maxCurvePoints:360,
   neighborSpacing:spacing*(.71+.51*r()),guideInfluence:.002,
   repulsionRadius:.012+.009*r(),repulsionStrength:.043+.067*r(),strokeWidth:.002+.005*r(),
   springStrength:.18+.16*r(),flowInfluence:drift?speed:0})
  const ground=emit('linearRemap',{a:graft(b)},{inputMin:b.mean-2.5*b.sd,inputMax:b.mean+2.5*b.sd,outputMin:.02,outputMax:.98})
  const field=emit('mix',{a:ground,b:trace},{amount:strength})
  const color=emit(material,{field},{...params,colors:palette.colors},'color')
  emit('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   if(material==='relief')g.images[0].normalBoundary='frame'
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'currents',mode:drift?'moving':'still',colorDesign:'tides',material,seed,paths,
    parents:signals.map(s=>s.id),signals,forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   for(const id of g.lineage.parents)seen.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No flow paths available')
}
export function currentBatch(drift){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)seen.clear()
  return currentPath(158000000+i,seen,drift)
 })
}
