// Use the actual path simulation to place a sparse branching object.
// Only the distance to this skeleton admits the second keeper's texture.
import fs from 'node:fs'
import {geometry} from '../../dist/structures.js'
import {rng} from '../../dist/engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const sources=read('forest').flatMap((nodes,id)=>nodes.flatMap(({form,params},j)=>form==='fracture'?[{id,j,params}]:[]))
const fields=read('signals').filter(s=>s.sd>.04&&!s.nodes.some(n=>['fracture','distanceTransform','threshold','invert','multiply','linearRemap'].includes(n.form)))
export function extent(params,radius){
 const {segments}=geometry({op:'fracture',...params})
 if(!segments.length)return
 let xmin=1,xmax=0,ymin=1,ymax=0,near=0
 const occupied=new Set(),reach=.005+radius
 const n=40
 for(const {b:[x,y]} of segments){
  xmin=Math.min(x,xmin);xmax=Math.max(x,xmax)
  ymin=Math.min(y,ymin);ymax=Math.max(y,ymax)
  if(Math.min(x,y,1-x,1-y)<reach)near++
  for(let i=Math.max(0,Math.floor((x-reach)*n));i<Math.min(n,(x+reach)*n);i++)
   for(let j=Math.max(0,Math.floor((y-reach)*n));j<Math.min(n,(y+reach)*n);j++)
    if(Math.hypot((i+.5)/n-x,(j+.5)/n-y)<reach)occupied.add(i*n+j)
 }
 return {cover:occupied.size/(n*n),near:near/segments.length,span:Math.max(xmax-xmin,ymax-ymin),segments:segments.length}
}
export function bough(seed,seen,habit,slender=false){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const palette=samplePalette((seed^0x53a9c271)>>>0).palette
 const filt=xs=>xs.filter(x=>!seen.has(x.id))
 const starts=filt(sources),grounds=filt(fields.filter(x=>x.broad>.81)),textures=filt(fields.filter(x=>x.broad<.55))
 const join=pick(['difference','difference','mix']),material=pick(slender?['relief','relief','relief','glaze','applyPalette']:['relief','relief','glaze','applyPalette','iridescent'])
 habit??=pick(['angular','drift','spray'])
 const colors=r()<.36?[...palette.colors].reverse():palette.colors
 const radius=slender?.014+.016*r():.009+.039*r(),sharpness=(2.5+6*r())/radius
 let last
 for(let attempt=0;attempt<850;attempt++){
  const a=pick(grounds),b=pick(textures),s=pick(starts)
  if(!s||!a||!b)break
  const parents=[a.id,b.id,s.id]
  if(new Set(parents).size<3)continue
  const angular=habit==='angular',fan=habit==='spray'
  const angle=r()*Math.PI*2,offset=.16+.24*r(),spread=fan?.035:.05+.1*r()
  const x=.5-offset*Math.cos(angle),y=.5-offset*Math.sin(angle)
  const theta=angle+2*Math.PI+(r()-.5)*1.65,sweep=fan?1.9+r():.12+r()*.5
  const f={...s.params,channel:'density',initialCracks:fan?5:1+Math.floor(r()*3),
   startMinX:Math.max(0,x-spread),startMaxX:Math.min(1,x+spread),startMinY:Math.max(0,y-spread),startMaxY:Math.min(1,y+spread),
   initialAngleMin:theta-sweep/2,initialAngleMax:theta+sweep/2,crackWidth:.0025,
   iterations:52+Math.floor(r()*66),maxTips:8+Math.floor(r()*29),branchProbability:.014+.039*r(),
   turnRange:angular?.006+r()*.025:fan?.08+.26*r():.41+.71*r()}
  if(angular)Object.assign(f,{branchAngleMin:1.51,branchAngleMax:1.62})
  const stats=extent(f,radius)
  if(!stats||stats.span<.41||stats.near>.08||stats.cover<.075||stats.cover>.31)continue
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
  const skeleton=emit('fracture',{},f)
  const dist=emit('distanceTransform',{a:skeleton},{threshold:.37})
  const body=emit('invert',{a:emit('threshold',{a:dist},{amount:radius,sharpness})})
  const texture=emit('linearRemap',{a:graft(b)},{inputMin:b.mean-2*b.sd,inputMax:b.mean+2*b.sd,outputMin:.24+.4*r(),outputMax:1})
  const object=emit('multiply',{a:body,b:texture})
  const field=emit(join,{a:graft(a),b:object},join==='mix'?{amount:.44+.28*r()}:{})
  const params=material==='relief'?{light:r(),slopeStrength:2+r()*4,lightElevation:.42+.35*r(),ambient:.34+.2*r(),diffuse:.72,specular:.10+.18*r(),shininess:8+10*r()}:
   material==='iridescent'?{baseThickness:180,thicknessRange:340,slopeStrength:3}:{}
  const color=emit(material,{field},{colors,...params},'color')
  emit('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   if(['iridescent','relief'].includes(material))g.images[0].normalBoundary='frame'
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'bough',habit,seed,join,material,parents,stats,radius,
    signals:[a,b,s].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   for(const id of parents)seen.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No compatible skeleton')
}
export function boughs(){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)seen.clear()
  return bough(96500000+i,seen)
 })
}
