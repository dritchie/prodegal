// Bias the footprint after reflection. A single distance field carries
// light across the edge and onto the paper beyond the carved marks.
import {rng} from '../../dist/engine.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {paint,keeperChips,combine} from './islets.mjs'
import {wedge} from './radii.mjs'

const pool=keeperChips().filter(t=>t.nodes.every(n=>
 !['shapes','multiply','fold','mix/vector','add/vector'].includes(n.form)&&!n.form.includes('/joukowski/')))
export function parterre(seed,used,side){
 const r=rng(seed),pick=a=>a[Math.floor(a.length*r())]
 const p={...paint(seed),design:'parterre'}
 const free=pool.filter(t=>!used.has(t.id))
 const order=4+Math.floor(7*r()),theta=6.283185*r()
 const rotation=Math.PI/order+Math.PI*r()
 const radius=.252+.182*r(),softness=.039+.051*r()
 const offset=radius*(.43+.51*r()),shift=side?offset:0
 for(let j=0;j<2400;j++){
  const a=pick(free),b=pick(free)
  if(!a||!b||a.id===b.id||a.nodes.length+b.nodes.length<3)continue
  const graph=combine(a,b)
  if(!graph)continue
  try{audit([...graph.nodes,{form:'symmetry/dihedral/scalar',inputs:{}}])}catch{continue}
  const arc=wedge(b,order)
  if(!arc||arc.level<.025||arc.level>.975||j<75&&arc.gap<.057)continue
  const {A,B,nodes}=graph
  const add=(form,inputs,params,port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const face=add('threshold',{a:B},{amount:arc.level,sharpness:Math.min(44,(3.5+5*r())/(arc.hi-arc.lo))})
  const flow=add('directionField',{field:A},{turns:.58+1.21*r(),amount:.58+.39*r()},'velocity')
  const pen=add('traceFlow',{field:face,flow},{seed,strokeCount:1910+Math.floor(2730*r()),steps:40+Math.floor(60*r()),
   strokeOpacity:.35+.24*r(),strokeRadius:.79+.51*r(),speedScale:.45+.51*r()},'coverage')
  const ink=add('mix',{a:face,b:pen},{amount:.22+.24*r()})
  const repeat=add('symmetry/dihedral/scalar',{a:ink},{count:order,angle:rotation})
  const spot=add('shapes',{},{seed,profile:'soft',shape:'circle',x:.5+shift*Math.cos(theta),y:.5+shift*Math.sin(theta),
    radius,softness,strength:1})
  const height=add('multiply',{a:repeat,b:spot},{})
  const d=add('distanceTransform',{a:height},{threshold:.32+.092*r()})
  // Negative distances lie inside the plate. Keep both the narrow
  // inner rim and the broader cast light in the range of the palette.
  const apron=.096+.24*r()
  const tint=add('linearRemap',{a:d},{inputMin:-.029,inputMax:apron,outputMin:.93,outputMax:0})
  const background=add('applyPalette',{field:tint},{colors:p.colors},'color')
  const foreground=add('relief',{field:height},{colors:p.inkColors,light:2*Math.PI*r(),lightElevation:.59+.46*r(),
   slopeStrength:.93+2.25*r(),ambient:.54+.15*r(),diffuse:.56+.13*r(),specular:.08+.15*r(),shininess:18+21*r()},'color')
  const color=add('composite',{background,foreground,mask:height},{blend:'normal',opacity:1},'color')
  add('art',{color},{seed},'art')
  audit(nodes)
  const g=compile(nodes)
  g.images[1].normalBoundary='frame'
  g.colorPalette=p
  g.lineage={seed,kind:'keeper-forest',experiment:'parterre',mode:side?'side':'axial',order,theta,rotation,radius,offset,arc,apron,
   material:'relief',colorDesign:p.design,parents:[a.id,b.id],signals:[a,b].map(({id,j})=>({id,j})),
   forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,s])=>nodes[parseInt(s)].form+'>'+k+'>'+n.form))}
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  g.lineage.parents.forEach(id=>used.add(id))
  return g
 }
 throw Error('No distinct keeper pair for plate '+seed)
}
export function parterreSet(side){
 const used=new Set()
 return Array.from({length:64},(_,i)=>parterre(1840000000+233*i,used,side))
}
