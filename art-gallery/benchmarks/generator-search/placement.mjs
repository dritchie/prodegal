// Site each first-generation copy of an iterated system on a contour
// traced from the measured input to a keeper's paint. The matched control
// turns the complete system through a right angle, leaving its ground fixed.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest'),signals=read('signals')
const fields=read('layouts').map(({id,j,layout})=>({...signals.find(s=>s.id===id&&s.j===j),layout}))
 .filter(s=>s.broad>.7&&!s.nodes.some(n=>['linearRemap','threshold','flame','distanceTransform'].includes(n.form)))
const systems=[]
for(const [id,g] of bank.entries())for(const [j,n] of g.entries())
 if(n.form==='flame'&&n.params.transforms?.length>=3)systems.push({id,j,params:n.params})

const W=60,dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)
const center=pts=>({x:pts.reduce((v,p)=>v+p.x,0)/pts.length,y:pts.reduce((v,p)=>v+p.y,0)/pts.length})
function sites(s,count,r){
 const a=s.layout,sorted=Float64Array.from(a).sort()
 const hi=sorted[3492],lo=sorted[108],range=hi-lo
 if(range<.095)return
 const level=sorted[Math.floor((.18+.64*r())*a.length)]
 const points=[]
 for(let y=6;y<W-6;y++)for(let x=6;x<W-6;x++){
  const k=x+y*W,dx=a[k+1]-a[k-1],dy=a[k+W]-a[k-W]
  const slope=Math.hypot(dx,dy)
  if(slope<.035*range||Math.abs(a[k]-level)>.33*slope)continue
  points.push({x:(x+.5)/W-.5,y:(y+.5)/W-.5,angle:Math.atan2(dx,-dy)})
 }
 if(points.length<count*2)return
 const pick=t=>t[Math.floor(r()*t.length)]
 const chosen=[pick(points)]
 const side=r()<.5?1:-1
 while(chosen.length<count){
  // Extend by varying intervals. Avoid a rigid row of identical landmarks.
  const gap=.115+r()*.105
  const eligible=points.filter(p=>{
   const d=Math.min(...chosen.map(q=>dist(p,q)))
   return d>gap&&d<gap+.22
  })
  if(!eligible.length)return
  chosen.push(pick(eligible))
 }
 const mid=center(chosen),extent=Math.max(...chosen.flatMap(p=>chosen.map(q=>dist(p,q))))
 if(Math.hypot(mid.x,mid.y)<.058||extent<.39||extent>.82)return
 return {chosen,mid,level,hi,lo,side}
}
function clusters(layout,model,r){
 const {chosen,mid}=layout,N=chosen.length
 // Align the principal axis of the centers to the local tangent. The
 // translations compensate for rotation about their own centroid.
 const axis=.5*Math.atan2(chosen.reduce((s,p)=>s+2*(p.x-mid.x)*(p.y-mid.y),0),
  chosen.reduce((s,p)=>s+(p.x-mid.x)**2-(p.y-mid.y)**2,0))
 const transforms=chosen.map((p,i)=>{
  const t=model.transforms[i%model.transforms.length]
  const scale=i===0?.46+.21*r():Math.min(.52,(.17+.35*t.scale+r()*.09)*Math.sqrt(4/N))
  const angle=p.angle-axis+.47*Math.sin(t.angle)+(r()<.4?Math.PI:0)
  const x=p.x-scale*(mid.x*Math.cos(angle)-mid.y*Math.sin(angle))
  const y=p.y-scale*(mid.y*Math.cos(angle)+mid.x*Math.sin(angle))
  return {x,y,scale,angle,variation:0}
 })
 // Estimate the support before rendering. This uses coordinates only.
 let x=mid.x,y=mid.y,outside=0
 for(let i=0;i<480;i++){
  const t=transforms[Math.floor(r()*N)],c=Math.cos(t.angle),s=Math.sin(t.angle)
  ;[x,y]=[t.x+t.scale*(x*c-y*s),t.y+t.scale*(x*s+y*c)]
  if(Math.max(Math.abs(x),Math.abs(y))>.486)outside++
 }
 if(outside>7)return
 return transforms
}
export function placement(seed,used,compare=false){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const palette=samplePalette((seed^0x53a9c271)>>>0).palette
 const candidates=fields.filter(s=>!used.has(s.id)),models=systems.filter(s=>!used.has(s.id))
 let last
 for(let k=0;k<900;k++){
  const ground=pick(candidates),model=pick(models)
  if(!ground||!model||ground.id===model.id)continue
  const count=pick([3,3,4,4,5,6]),layout=sites(ground,count,r)
  if(!layout)continue
  const maps=clusters(layout,model.params,r)
  if(!maps)continue
  const {chosen,level,hi,lo,side}=layout
  const method=pick(['relief','relief','applyPalette','glaze','iridescent'])
  const style=pick(['line','line','body','body','halo'])
  const width=.0035+r()*.016
  const sharpness=style==='halo'?35+r()*45:style==='line'?240+430*r():80+165*r()
  const strength=.46+.32*r()
  const invert=r()<.52
  const cross=r()<.29
  const light=r()
  const params=method==='relief'?{light,lightElevation:.58,slopeStrength:2+5*r(),ambient:.45,diffuse:.73,specular:r()*.29,shininess:12}:
   method==='iridescent'?{slopeStrength:3+r()*4,baseThickness:195,thicknessRange:312}:{}
  const colors=r()<.4?[...palette.colors].reverse():palette.colors
  function make(turn){
   const nodes=structuredClone(ground.nodes)
   const op=(form,inputs,params={},out='field')=>{
    nodes.push({form,inputs,params})
    return (nodes.length-1)+'.'+out
   }
   const surface=op('linearRemap',{a:ground.port},{inputMin:lo,inputMax:hi,outputMin:.03,outputMax:.97})
   const transforms=turn?maps.map(t=>({...t,x:-side*t.y,y:side*t.x})):maps
   const f=op('flame',{},{...model.params,seed,transformCount:count,transforms,viewScale:1,samplesPerPixel:4,burnIn:50})
   const d=op('distanceTransform',{a:f},{threshold:.045})
   let marks=op('threshold',{a:d},{amount:width,sharpness})
   if(style==='line')marks=op('ridge',{a:marks})
   if(invert)marks=op('invert',{a:marks})
   const field=cross?op('difference',{a:surface,b:marks}):op('mix',{a:surface,b:marks},{amount:strength})
   const color=op(method,{field},{...params,colors},'color')
   op('art',{color},{seed},'art')
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   g.colorPalette=structuredClone(palette)
   if(['relief','iridescent'].includes(method))g.images[0].normalBoundary='frame'
   g.lineage={kind:'keeper-forest',experiment:'placement',mode:turn?'turned':'aligned',seed,level,sites:chosen,side,style,method,
    parents:[ground.id,model.id],signals:[{id:ground.id,j:ground.j},{id:model.id,j:model.j}],
    forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([p,x])=>nodes[parseInt(x)].form+'>'+p+'>'+n.form))}
   return g
  }
  try{
   const output=compare?[make(false),make(true)]:make(false)
   used.add(model.id);used.add(ground.id)
   return output
  }catch(e){last=e}
 }
 throw last??Error('No compatible placement')
}
export function placements(){
 const used=new Set()
 return Array.from({length:64},(_,i)=>placement(91058000+i,used,true))
}
