// Derive a similarity system from a span of a keeper's level line.
// Each leg is a complete new copy of the path. The unbroken construction
// shares endpoints. A second variant turns the legs about their midpoints.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {extractContours} from '../../dist/curve-growth.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'

const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const layouts=read('layouts')
const papers=read('signals').filter(s=>s.sd>.055&&s.broad>.53&&s.nodes.length<=5&&!s.nodes.some(n=>['flame','linearRemap','mix','relief','applyPalette','glaze','artworkChannel','growth','reaction','isocontour'].includes(n.form)))
const delta=([x,y],[u,v])=>[x-u,y-v],len=p=>Math.hypot(...p)
const rotate=([x,y],a,s=1)=>[s*(x*Math.cos(a)-y*Math.sin(a)),s*(x*Math.sin(a)+y*Math.cos(a))]
function line(s,r,pick){
 const level=[...s.layout].sort((a,b)=>a-b)[Math.floor(540+2520*r())]
 const paths=extractContours(s.layout,60,level).filter(p=>p.points.length>=26)
 if(!paths.length)return
 const {points,closed}=pick(paths),count=3+Math.floor(4*r())
 const steps=Math.floor(points.length*(closed?.35+r()*.34:.62+r()*.37))
 const start=Math.floor(r()*(closed?points.length:points.length-steps))
 const point=t=>points[(start+Math.round(t*steps))%points.length]
 const end=delta(point(1),point(0)),d=len(end)
 if(d<.13)return
 const angle=-Math.atan2(end[1],end[0]),curve=[[0,0]]
 for(let i=1;i<count;i++){
  const t=(i+.64*(r()-.5))/count
  const [x,y]=rotate(delta(point(t),point(0)),angle,1/d)
  curve.push([.7*t+.3*x,y])
 }
 curve.push([1,0])
 const legs=curve.slice(1).map((b,i)=>delta(b,curve[i]))
 if(Math.max(...legs.map(l=>Math.abs(l[1])))<.04||legs.some(([x])=>x<.04))return
 // Set a similarity dimension, without assuming the copies are disjoint.
 const power=1.33+.78*r()
 let lo=0,hi=12
 for(let i=0;i<24;i++){
  const gain=(lo+hi)/2
  if(legs.reduce((a,[x,y])=>a+Math.hypot(x,y*gain)**power,0)>1)hi=gain
  else lo=gain
 }
 for(const p of curve)p[1]*=lo
 const scales=curve.slice(1).map((p,i)=>len(delta(p,curve[i])))
 if(Math.max(...scales)>.758||Math.min(...scales)<.117||lo>11.999)return
 return {level,curve,power}
}
function frame(curve,turns,rotation,span,offset){
 const pts=curve.map(p=>rotate(p,rotation))
 const maps=pts.slice(1).map((q,i)=>{
  const p=pts[i],[u,v]=delta(q,p),scale=Math.hypot(u,v)
  return {scale,angle:Math.atan2(v,u)-rotation+turns[i],x:(q[0]+p[0])/2,y:(q[1]+p[1])/2}
 })
 // Move coordinates so the midpoint of the original chord is the origin.
 for(const t of maps){
  t.x-=pts.at(-1)[0]/2
  t.y-=pts.at(-1)[1]/2
 }
 // Bound the attractor geometrically, without inspecting candidate images.
 // Support of a similarity is support of its source at the inverse angle.
 function upper(a){
  let best=-Infinity
  const radius=Math.max(...maps.map(t=>Math.hypot(t.x,t.y)/(1-t.scale)))
  function visit(value,direction,weight){
   if(value+weight*radius<=best)return
   if(weight*radius<.002){best=Math.max(best,value+weight*radius);return}
   const u=Math.cos(direction),v=Math.sin(direction)
   for(const m of maps)visit(value+weight*(u*m.x+v*m.y),direction-m.angle,weight*m.scale)
  }
  visit(0,a,1)
  return best
 }
 const bounds=[0,1].map(k=>[-upper((k+2)*Math.PI/2),upper(k*Math.PI/2)])
 const size=bounds.map(([min,max])=>max-min)
 const zoom=span/Math.max(...size)
 const shift=bounds.map(([min,max],i)=>-zoom*(min+max)/2+offset[i]*(1-size[i]*zoom))
 return maps.map(({x,y,angle,scale})=>{
  const [u,v]=rotate(shift,angle,scale)
  return {x:zoom*x+shift[0]-u,y:zoom*y+shift[1]-v,angle,scale,variation:0}
 })
}
export function orbit(seed,seen,loose){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const pool=layouts.filter(p=>!seen.has(p.id)),paper=papers.filter(p=>!seen.has(p.id))
 const material=pick(['applyPalette','applyPalette','glaze','relief'])
 const palette=tideColors(seed)
 let last
 for(let attempt=0;attempt<300;attempt++){
  const a=pick(pool),b=pick(paper)
  if(!a||!b||a.id===b.id)continue
  const profile=line(a,r,pick)
  if(!profile)continue
  const {curve,power,level}=profile
  const rotation=r()*2*Math.PI,span=.59+.33*r(),offset=[.66*(r()-.5),.66*(r()-.5)]
  const turns=curve.slice(1).map(()=>pick([-1,1])*(.35+r()*1.76))
  const transforms=frame(curve,turns.map(t=>loose?t:0),rotation,span,offset)
  const nodes=structuredClone(b.nodes)
  function emit(form,inputs,params={},port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const paperTone=emit('linearRemap',{a:b.port},{inputMin:b.mean-2.3*b.sd,inputMax:b.mean+2.3*b.sd,outputMin:.06,outputMax:.96})
  const path=emit('flame',{},{seed,transforms,transformCount:transforms.length,samplesPerPixel:34,burnIn:110,viewScale:1})
  const field=emit('mix',{a:paperTone,b:path},{amount:.73+.18*r()})
  const params=material==='relief'?{light:r(),slopeStrength:1.7+2.1*r(),lightElevation:.53,ambient:.48,diffuse:.60,specular:.2,shininess:14}:{}
  const color=emit(material,{field},{colors:palette.colors,...params},'color')
  emit('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   if(material==='relief')g.images[0].normalBoundary='frame'
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'orbit',mode:loose?'turn':'join',seed,level,curve,power,span,rotation,offset,turns,
    material,colorDesign:'tides',parents:[a.id,b.id],signals:[a,b].map(({id,j})=>({id,j})),
    forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   for(const id of g.lineage.parents)seen.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No suitable contour span')
}
export function orbitBatch(loose){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>orbit(210000000+i,seen,loose))
}
