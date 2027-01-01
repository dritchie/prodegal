// Plant a single space-colonization tree in a gap in a measured field.
// The field sets the actual target distribution. The tree is drawn once,
// then painted as a raised body or via level curves in the space around it.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {context,geometryModel} from '../../dist/fields.js'
import {distanceTransform} from '../../dist/contour-ops.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const blocked=new Set(['reaction','traceFlow','growth','isocontour','artworkChannel','threshold','contourBands','linearRemap','distanceTransform','branches','invert','mix','flame'])
const chips=read('signals').filter(s=>s.sd>.05&&s.nodes.length<=5&&s.nodes.every(n=>!blocked.has(n.form)))
const grounds=chips.filter(s=>s.broad>.39&&!s.nodes.some(t=>t.form.includes('joukowski')))
const sites=read('layouts').flatMap(t=>{
 const g=chips.find(s=>s.id===t.id&&s.j===t.j)
 return g&&!g.nodes.some(n=>['deposition','physarum','fluid'].includes(n.form))?[{...g,...t}]:[]
})
const models=read('forest').flatMap((nodes,id)=>nodes.flatMap(({form,params},j)=>form==='branches'?[{id,j,params}]:[]))
function site(source,r){
 const high=r()<.5,z=high?1:-1,values=Float32Array.from(source.layout,v=>z*v)
 const ordered=values.slice().sort(),cut=ordered[Math.floor((.53+r()*.26)*3600)]
 const dist=distanceTransform(values,60,cut),points=[]
 for(let y=6;y<54;y++)for(let x=6;x<54;x++){
  const i=y*60+x,d=dist[i]
  if(d<.07||d>.245)continue
  // Start near the middle of a void, either between two masses or
  // outside a single island. Do not breathe down the same edge twice.
  if(d<Math.min(dist[i-2],dist[i+2])||d<Math.min(dist[i-120],dist[i+120]))continue
  const u=(x+.5)/60,v=(y+.5)/60
  if(Math.hypot(u-.5,v-.5)<.075)continue
  points.push({u,v,d})
 }
 if(!points.length)return
 return {...points[Math.floor(points.length*r())],cut:z*cut,z}
}
function measure(node){
 const {points,parents}=geometryModel(node,{...context(900),nativeResolution:true})
 const children=new Uint16Array(points.length)
 for(let i=1;i<parents.length;i++)children[parents[i]]++
 const forks=children.filter(n=>n>1).length
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
 const span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))
 const edge=points.filter(([x,y])=>Math.min(x,y,1-x,1-y)<.022).length
 return {count:points.length,forks,span,edge}
}
export function basin(seed,used,echoes){
 const r=rng(seed),pick=xs=>xs[Math.floor(r()*xs.length)],free=xs=>xs.filter(x=>!used.has(x.id))
 const shapes=free(sites),washes=free(grounds),trees=free(models)
 const palette=tideColors(seed)
 const material=pick(['relief','relief','applyPalette','glaze','applyPalette'])
 const radius=.01+.029*r(),strength=.67+.23*r(),frequency=pick([2,2,3,4]),light=r()
 const cap=70+Math.floor(r()*185),step=.012+.021*r()
 let last
 for(let k=0;k<500;k++){
  const a=pick(shapes),b=pick(washes),c=pick(trees)
  if(!a||!b||!c)break
  const parents=[a.id,b.id,c.id]
  if(new Set(parents).size!==3)continue
  const nodes=[]
  function emit(form,inputs,params={},port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  function graft(t){
   const start=nodes.length,adjust=x=>x.replace(/^\d+/,n=>Number(n)+start)
   for(const node of t.nodes)emit(node.form,Object.fromEntries(Object.entries(node.inputs).map(([k,x])=>[k,adjust(x)])),node.params)
   return adjust(t.port)
  }
  const density=graft(a),background=graft(b)
  try{audit(nodes)}catch(e){last=e;continue}
  const origin=site(a,r)
  if(!origin)continue
  const driver=emit('linearRemap',{a:density},{inputMin:origin.cut,inputMax:origin.cut+origin.z*a.sd*.78,outputMin:-.18,outputMax:1})
  const tree=emit('branches',{driver},{...c.params,seed,startX:origin.u,startY:origin.v,attractionRadius:origin.d+.18,
   channel:'density',upwardBias:.01,stepLength:step,baseWidth:.0017,thicknessScale:.0013+r()*.003,
   removalDistance:step*1.65,iterations:72,maxPoints:cap,attractorCount:180+Math.floor(r()*350),
   minForkSpacing:step*(1.8+2.7*r()),maxChildren:2})
  const gap=emit('distanceTransform',{a:tree},{threshold:.45})
  const swell=emit('threshold',{a:gap},{amount:radius,sharpness:(echoes?1.18:4.1)/radius})
  const height=echoes?emit('contourBands',{field:swell},{lineFrequency:frequency,lineWidth:.43,lineSharpness:7},'coverage'):swell
  const figure=emit('invert',{a:height})
  const field=emit('mix',{a:background,b:figure},{amount:strength})
  const params=material==='relief'?{light,lightElevation:.64,slopeStrength:1.7,ambient:.51,diffuse:.57,specular:.19,shininess:16}:{}
  const color=emit(material,{field},{...params,colors:palette.colors},'color')
  emit('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   const pre=renderPrograms(g).images[0].field.b.a
   const stats=measure((echoes?pre.source.field:pre).a.a)
   if(stats.span<.47||stats.count<29||stats.edge>stats.count*.07||stats.forks<3)continue
   if(material==='relief')g.images[0].normalBoundary='frame'
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'basin',mode:echoes?'echo':'body',parents,material,seed,colorDesign:'tides',origin,stats,
    signals:[a,b,c].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   for(const id of parents)used.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No active branch geometry')
}
export function basinBatch(echoes){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return basin(287000000+i,used,echoes)
 })
}
