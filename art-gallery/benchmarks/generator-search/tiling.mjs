// Cut an independent keeper field into a plane of diminishing motifs.
// Turn the plane around a measured landmark on the large background form.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const signals=read('signals')
const fields=read('layouts').map(({id,j,layout})=>({...signals.find(x=>x.id===id&&x.j===j),layout}))
 .filter(s=>s.sd>.055&&!s.nodes.some(n=>n.form.startsWith('transform/')||n.form==='linearRemap'))
function landmark(s,r){
 const a=s.layout,sorted=Float64Array.from(a).sort(),lo=sorted[108],hi=sorted[3492]
 if(hi-lo<.09)return
 const points=[]
 for(let y=12;y<48;y++)for(let x=12;x<48;x++){
  const k=y*60+x
  // Estimate a direction over a finite neighborhood, not a single mark.
  const dx=a[k+3]-a[k-3],dy=a[k+180]-a[k-180]
  const radius=Math.hypot(x-29.5,y-29.5)/60
  if(radius<.07||radius>.27||Math.hypot(dx,dy)<(hi-lo)*.23)continue
  if(a[k]<lo+.16*(hi-lo)||a[k]>lo+.84*(hi-lo))continue
  points.push({x:(x+.5)/60-.5,y:(y+.5)/60-.5,angle:Math.atan2(dy,dx),lo,hi})
 }
 return points[Math.floor(r()*points.length)]
}
export function tiling(seed,used,mode='both',lit=false){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const palette=samplePalette((seed^0x53a9c271)>>>0).palette
 const available=fields.filter(s=>!used.has(s.id))
 const grounds=available.filter(s=>s.broad>.78&&(!lit||!s.nodes.some(n=>n.form==='flame')))
 const view=pick(['strip','halfPlane']),zoom=view==='strip'?.27+.34*r():.52+.69*r()
 const p=pick([4,5,6,7]),q=p===4?pick([5,6,7]):pick([4,5,6])
 const phase=r()<.5?Math.PI:0
 const style=pick(['plain','plain','terrace','cut','line','ridge'])
 const join=pick(['difference','difference','mix'])
 const material=lit?'relief':pick(['relief','applyPalette','glaze','relief','iridescent'])
 const colors=r()<.3?[...palette.colors].reverse():palette.colors
 const mix=.43+.32*r()
 const levels=4+Math.floor(r()*9),light=r(),sharpness=18+44*r()
 const params=material==='relief'?{light,lightElevation:.41+.39*r(),slopeStrength:2.5+r()*5,ambient:.34+r()*.22,diffuse:.70,specular:r()*.31,shininess:11+12*r()}:
  material==='iridescent'?{slopeStrength:3+2*r(),baseThickness:190,thicknessRange:352}:{}
 let last
 for(let attempt=0;attempt<1200;attempt++){
  const a=pick(grounds),b=pick(available)
  if(!a||!b||a.id===b.id)continue
  const point=landmark(a,r)
  if(!point)continue
  const motifs=Float64Array.from(b.layout).sort()
  if(motifs[3150]-motifs[450]<.1)continue
  const middle=motifs[1780]
  const floor=.04+r()*.20
  function make(cross){
   const nodes=structuredClone(a.nodes)
   const op=(form,inputs,params={},out='field')=>{
    nodes.push({form,inputs,params})
    return nodes.length-1+'.'+out
   }
   const ground=op('linearRemap',{a:a.port},{inputMin:point.lo,inputMax:point.hi,outputMin:floor,outputMax:1-floor})
   const offset=nodes.length,adjust=x=>x.replace(/^\d+/,i=>Number(i)+offset)
   for(const n of b.nodes)op(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,x])=>[k,adjust(x)])),n.params)
   let motif=adjust(b.port)
   if(style==='terrace')motif=op('terrace',{a:motif},{levels})
   if(style==='cut')motif=op('threshold',{a:motif},{amount:middle,sharpness})
   if(style==='line')motif=op('contourBands',{field:motif},{lineFrequency:2.35,lineSharpness:9,lineWidth:.34},'coverage')
   if(style==='ridge')motif=op('ridge',{a:motif})
   // The y = -0.52 edge of the half-plane or the midline of a strip
   // passes through the same selected point in the two experiments.
   const angle=point.angle+phase+(cross?0:Math.PI/2)
   const d=view==='strip'?0:.52*zoom
   const cx=point.x-d*Math.sin(angle),cy=point.y+d*Math.cos(angle)
   const tiled=op('transform/hyperbolic/scalar',{a:motif},{angle,cx,cy,zoom,view,p,q,boundary:'mirror'})
   const field=op(join,{a:ground,b:tiled},join==='mix'?{amount:mix}:{})
   const color=op(material,{field},{...params,colors},'color')
   op('art',{color},{seed},'art')
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   if(['relief','iridescent'].includes(material))g.images[0].normalBoundary='frame'
   g.colorPalette=structuredClone(palette)
   g.lineage={kind:'keeper-forest',experiment:'tiling',mode:cross?'across':'along',seed,view,point,style,join,material,
    parents:[a.id,b.id],signals:[{id:a.id,j:a.j},{id:b.id,j:b.j}],forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   return g
  }
  try{
   const result=mode==='both'?[make(false),make(true)]:make(mode==='across')
   used.add(a.id);used.add(b.id)
   return result
  }catch(e){last=e}
 }
 throw last??Error('No disjoint fields')
}
export function tilingPairs(){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%32===0)seen.clear()
  return tiling(95000000+i,seen)
 })
}
