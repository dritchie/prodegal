// At a selected crossing of two level lines, a product of their signed
// coordinates has a saddle. Its contours turn in opposite directions
// in adjacent quadrants. Finite differences are for construction only.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {distanceTransform} from '../../dist/contour-ops.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const avoid=new Set(['threshold','mix','multiply','terrace','distanceTransform','linearRemap','artworkChannel','flame','isocontour','growth','traceFlow','reaction'])
const donors=read('signals').filter(s=>s.sd>.04&&s.nodes.length<=6&&s.nodes.every(n=>!avoid.has(n.form)&&!n.form.includes('joukowski')))
const paper=donors.filter(s=>s.broad<.61)
const broad=read('layouts').flatMap(t=>{
 const d=donors.find(s=>s.id===t.id&&s.j===t.j)
 return d?[{...d,...t}]:[]
})
function intersection(a,b,r){
 for(let attempt=0;attempt<24;attempt++){
  const x=6+Math.floor(r()*48),y=6+Math.floor(r()*48),i=y*60+x
  const gradient=({layout:f,sd})=>[(f[i+2]-f[i-2])/sd,(f[i+120]-f[i-120])/sd]
  const [u,v]=gradient(a),[w,z]=gradient(b)
  const da=Math.hypot(u,v),db=Math.hypot(w,z)
  if(Math.min(da,db)<.17||Math.abs(u*z-v*w)<.59*da*db)continue
  const level=a.layout[i],mid=b.layout[i]
  if(level<.014||level>.986)continue
  const counts=[0,0,0,0]
  let cuts=0
  for(let j=0;j<3600;j++){
   const side=k=>a.layout[k]>=level
   counts[2*Number(side(j))+Number(b.layout[j]>=mid)]++
   if(j%60&&side(j)!==side(j-1))cuts++
   if(j>=60&&side(j)!==side(j-60))cuts++
  }
  if(cuts>560||Math.min(...counts)<215||Math.max(...counts)>1960)continue
  const d=distanceTransform(a.layout,60,level)
  const size=Float64Array.from(d,(h,k)=>Math.abs(h*(b.layout[k]-mid)/b.sd)).sort()[2700]
  if(size<.013)continue
  return {x,y,level,mid,cuts,counts,size}
 }
}
export function crossing(seed,used,steps){
 const r=rng(seed),pick=xs=>xs[Math.floor(r()*xs.length)]
 const sources=broad.filter(t=>!used.has(t.id)),grain=paper.filter(t=>!used.has(t.id))
 const palette=tideColors(seed)
 const material=pick(['applyPalette','applyPalette','applyPalette','glaze','relief'])
 const strength=.065+.21*r(),width=1.6+3.9*r(),levels=pick([4,5,6,8,11])
 const light=r()
 let last
 for(let attempt=0;attempt<1200;attempt++){
  const a=pick(sources),b=pick(sources),c=pick(grain)
  if(!a||!b||!c)break
  const parents=[a.id,b.id,c.id]
  if(new Set(parents).size<3)continue
  const nodes=[]
  function emit(form,inputs,params={},port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  function graft(d){
   const start=nodes.length,translate=ref=>ref.replace(/^\d+/,s=>Number(s)+start)
   for(const n of d.nodes)emit(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,v])=>[k,translate(v)])),n.params)
   return translate(d.port)
  }
  const first=graft(a),second=graft(b),surface=graft(c)
  try{audit(nodes)}catch(e){last=e;continue}
  const site=intersection(a,b,r)
  if(!site)continue
  const x=emit('distanceTransform',{a:first},{threshold:site.level})
  const y=emit('linearRemap',{a:second},{inputMin:site.mid,inputMax:site.mid+b.sd,outputMin:0,outputMax:1})
  const product=emit('multiply',{a:x,b:y})
  const smooth=emit('threshold',{a:product},{amount:0,sharpness:width/site.size})
  const relief=steps?emit('terrace',{a:smooth},{levels}):smooth
  const field=emit('mix',{a:relief,b:surface},{amount:strength})
  const params=material==='relief'?{light,lightElevation:.56,slopeStrength:1.7,ambient:.51,diffuse:.53,specular:.12,shininess:15}:{}
  const color=emit(material,{field},{...params,colors:palette.colors},'color')
  emit('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   if(material==='relief')g.images[0].normalBoundary='frame'
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'crossing',mode:steps?'stepped':'flowing',site,parents,material,seed,colorDesign:'tides',
    signals:[a,b,c].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   for(const id of parents)used.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No transverse crossing')
}
export function crossingBatch(steps){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%32===0)used.clear()
  return crossing(278000000+i,used,steps)
 })
}
