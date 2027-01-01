// A small silhouette is registered against a larger, separate keeper field.
// Use the footprint of the actual Julia set for fitting. Neither the measured
// masks nor transformed copies of the painted fields enter the final graph.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {context,field} from '../../dist/fields.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'

const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const reserved=['threshold','julia','multiply','difference','growth','isocontour','reaction','flame','artworkChannel','traceFlow']
const donors=read('signals').filter(s=>s.sd>.052&&s.nodes.length<7&&s.nodes.every(n=>!reserved.includes(n.form)&&!n.form.startsWith('transform/')))
const large=read('layouts').flatMap(t=>{
 const a=donors.find(s=>s.id===t.id&&s.j===t.j)
 return a?[{...a,...t}]:[]
})
const small=donors.filter(s=>s.broad<.73&&s.mean>.26&&s.mean<.76)
const ornaments=read('forest').flatMap((g,id)=>g.flatMap(({form,params},j)=>form==='julia'?[{id,j,params}]:[]))
const shapes=new Map()
function footprint(source){
 if(shapes.has(source))return shapes.get(source)
 const n=84,span=4.2,data=field({op:'julia',...source.params,viewScale:span},context(n))
 let radius=0
 const points=[]
 for(let k=0;k<n*n;k++)if(data[k]>.22){
  const x=span*(k%n/n-.5),y=span*(Math.floor(k/n)/n-.5)
  radius=Math.max(radius,Math.hypot(x,y))
  points.push([x,y])
 }
 const good=radius<1.98&&radius>.9&&points.length>118&&points.length<1420
 const outline=good?{radius,count:points.length,points:Array.from({length:72},(_,i)=>points[Math.floor(i*points.length/72)])}:null
 shapes.set(source,outline)
 return outline
}
function place(a,shape,r){
 const f=a.layout,level=Float64Array.from(f).sort()[Math.floor(1470+r()*1110)]
 if(!(level>.02&&level<.98))return
 let cuts=0,area=0
 const inside=Uint8Array.from(f,x=>x>=level?1:0)
 for(let k=0;k<3600;k++){
  area+=inside[k]
  if(k%60)cuts+=inside[k]^inside[k-1]
  if(k>=60)cuts+=inside[k]^inside[k-60]
 }
 if(cuts<55||cuts>470||area<820||area>2180)return
 const radius=.123+.155*r(),scale=radius/shape.radius
 let best,score=-Infinity
 const at=(u,v)=>inside[Math.floor(v*60)*60+Math.floor(u*60)]
 for(let t=0;t<400;t++){
  const u=.02+radius+(.96-2*radius)*r(),v=.02+radius+(.96-2*radius)*r()
  if(at(u,v)||Math.hypot(u-.5,v-.5)<.095)continue
  const angle=r()*Math.PI,co=Math.cos(angle)*scale,si=Math.sin(angle)*scale
  let hits=0,around=0,close=0
  for(const [x,y] of shape.points){
   const dx=co*x-si*y,dy=si*x+co*y
   hits+=at(u+dx,v+dy)
   if(!at(u+dx,v+dy)&&at(u+1.27*dx,v+1.27*dy))close++
  }
  if(hits<2||hits>17)continue
  for(let i=0;i<24;i++){
   const theta=i*Math.PI/12
   around+=at(u+radius*Math.cos(theta),v+radius*Math.sin(theta))
  }
  const value=close-1.1*Math.abs(hits-7)-.32*Math.abs(around-10)+r()*1.5
  if(value>score){
   best={cx:u-.5,cy:v-.5,angle,radius,scale,level,hits,around,close,cuts}
   score=value
  }
 }
 return best
}
export function inlet(seed,seen,fitted){
 const r=rng(seed),pick=a=>a[Math.floor(a.length*r())],free=a=>a.filter(s=>!seen.has(s.id))
 const bases=free(large),marks=free(small),objects=free(ornaments)
 const palette=tideColors(seed),material=pick(['glaze','applyPalette','applyPalette','applyPalette','relief'])
 let last
 for(let attempt=0;attempt<1300;attempt++){
  const a=pick(bases),b=pick(marks),c=pick(objects)
  if(!a||!b||!c)break
  const parents=[a.id,b.id,c.id]
  if(new Set(parents).size!==3)continue
  const nodes=structuredClone(a.nodes)
  const add=(form,inputs,params={},out='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+out
  }
  const offset=nodes.length,remap=p=>p.replace(/^\d+/,i=>Number(i)+offset)
  for(const n of b.nodes)add(n.form,Object.fromEntries(Object.entries(n.inputs).map(([key,p])=>[key,remap(p)])),n.params)
  try{audit(nodes)}catch(e){last=e;continue}
  const shape=footprint(c)
  if(!shape)continue
  const site=place(a,shape,r)
  if(!site)continue
  const {cx,cy,angle,scale,level}=site
  const base=add('threshold',{a:a.port},{amount:level,sharpness:(2.8+14*r())/a.sd})
  const grain=add('multiply',{a:base,b:remap(b.port)})
  // Use a window larger than the frame diagonal from the new center,
  // so the mirror boundary cannot introduce a second copy of the object.
  const zoom=1.39
  const island=add('julia',{},{...c.params,viewScale:zoom/scale})
  const object=add('transform/mobius/scalar',{a:island},{cx:fitted?cx:-cx,cy:fitted?cy:-cy,angle,zoom,variant:'plane',strength:0,direction:0,boundary:'mirror'})
  const form=add('difference',{a:grain,b:object})
  const shade=material==='relief'?{light:r(),lightElevation:.66,slopeStrength:1.7,ambient:.55,diffuse:.51,specular:.14,shininess:13}:{}
  const color=add(material,{field:form},{...shade,colors:palette.colors},'color')
  add('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   if(material==='relief')g.images[0].normalBoundary='frame'
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'inlet',seed,mode:fitted?'fit':'opposite',site,material,parents,colorDesign:'tides',
    signals:[a,b,c].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,p])=>nodes[parseInt(p)].form+'>'+k+'>'+n.form))}
   parents.forEach(id=>seen.add(id))
   return g
  }catch(e){last=e}
 }
 throw last??Error('No keeper inlet')
}
export function inletBatch(fitted){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%32===0)seen.clear()
  return inlet(345000000+i,seen,fitted)
 })
}
