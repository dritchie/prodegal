// Build a repeat without cutting across the source. Reflect a complete
// field first, then use the matching opposite edges of that image as a
// rotated tile. Compare a brush following the motif or the opening.
import {rng} from '../../dist/engine.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {paint,keeperChips,combine} from './islets.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'
const pool=keeperChips().filter(t=>{
 try{
  const reserved=['symmetry/mirrorXY/scalar','transform/tile/scalar','mix']
  audit([...t.nodes,...reserved.map(form=>({form,inputs:{}}))])
 }catch{return false}
 return true
})
function opening(t,fraction){
 const v=Float32Array.from(t.layout).sort()
 const level=v[Math.floor((1-fraction)*3600)]
 const span=v[3480]-v[120]
 if(level<.034||level>.952||span<.094)return
 let n=0,cuts=0
 for(const [i,x] of t.layout.entries()){
  const inside=x>level
  if(inside)n++
  if(i%60&&inside!==(t.layout[i-1]>level))cuts++
  if(i>=60&&inside!==(t.layout[i-60]>level))cuts++
 }
 if(Math.abs(n/3600-fraction)>.06)return
 return {level,span,cuts,area:n/3600}
}
export function damask(seed,used,tiled){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const p={...paint(seed),design:'damask'}
 const free=pool.filter(t=>!used.has(t.id)),wide=free.filter(t=>t.broad>.52)
 const frac=.261+.324*r()
 const repeat={angle:r()*Math.PI,count:pick([2,2,3,4]),rows:pick([2,2,3,4])}
 for(let step=0;step<3000;step++){
  const a=pick(free),b=pick(step<120?wide:free)
  if(!a||!b||a.id===b.id)continue
  const graph=combine(a,b)
  if(!graph)continue
  const cut=opening(b,step<100?frac:[.29,.43,.55,.36][step%4])
  if(!cut||step<55&&cut.cuts>425)continue
  const scale=Float32Array.from(a.layout).sort(),lo=scale[120],hi=scale[3480],span=hi-lo
  if(span<.083)continue
  const {A,B,nodes}=graph
  const add=(form,inputs,params,port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const relief=add('linearRemap',{a:A},{inputMin:lo-.11*span,inputMax:hi+.11*span,outputMin:.04,outputMax:.91})
  const mirrored=add('symmetry/mirrorXY/scalar',{a:relief},{angle:0})
  const ground=add('transform/tile/scalar',{a:mirrored},repeat)
  const mask=add('threshold',{a:B},{amount:cut.level,sharpness:(18+45*r())/cut.span})
  const flow=add('directionField',{field:tiled?ground:B},{turns:.44+1.02*r(),amount:.58+.29*r()},'velocity')
  const stroke=add('traceFlow',{field:B,flow},{seed:seed+1,strokeCount:1860+Math.floor(2550*r()),steps:33+Math.floor(62*r()),
   strokeRadius:.58+.48*r(),strokeOpacity:.41+.36*r(),speedScale:.59+.42*r()},'coverage')
  const ink=add('mix',{a:B,b:stroke},{amount:.42+.33*r()})
  const background=add('relief',{field:ground},{colors:p.colors,light:6.283*r(),lightElevation:.57+.51*r(),
   ambient:.53+.115*r(),diffuse:.48+.22*r(),slopeStrength:1.09+1.71*r(),specular:.051+.108*r(),shininess:14+21*r()},'color')
  const foreground=add('applyPalette',{field:ink},{colors:p.inkColors},'color')
  const color=add('composite',{background,foreground,mask},{blend:'normal',opacity:1},'color')
  add('art',{color},{seed},'art')
  audit(nodes)
  const g=compile(nodes)
  g.images[0].normalBoundary='frame'
  g.colorPalette=p
  g.lineage={kind:'keeper-forest',experiment:'damask',seed,mode:tiled?'tile':'opening',cut,repeat,parents:[a.id,b.id],
    signals:[a,b].map(({id,j})=>({id,j})),colorDesign:p.design,material:'relief',forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,s])=>nodes[parseInt(s)].form+'>'+k+'>'+n.form))}
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  for(const id of g.lineage.parents)used.add(id)
  return g
 }
 throw Error('No compatible opening for '+seed+', pool '+free.length)
}
export function damaskSet(tiled){
 const used=new Set()
 return Array.from({length:64},(_,i)=>damask(1960000000+157*i,used,tiled))
}
