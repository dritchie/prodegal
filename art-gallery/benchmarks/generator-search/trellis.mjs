// Let neighboring cells agree on crossings. Apply the one taper to
// their distance field before deriving either the light or the marks.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {pigments} from './cambium.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={fbm:[],waves:[],gyroid:[],tiles:[],traceFlow:[],relief:[]}
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(!Object.hasOwn(pool,n.form))continue
 if(['waves','gyroid','fbm'].includes(n.form)&&Object.keys(n.inputs).length)continue
 pool[n.form].push({id,j})
}
export function trellis(seed,used,broken){
 const nodes=[],parents=[],signals=[],r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const p={...pigments(seed),design:'trellis'}
 function donor(kind){
  const s=pick(pool[kind].filter(t=>!used.has(t.id)&&!parents.includes(t.id)))
  if(!s)throw Error('No distinct keeper for '+kind)
  signals.push(s);parents.push(s.id)
  return bank[s.id][s.j].params
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const type=pick(['fbm','waves','gyroid']),air=donor(type),rule=donor('tiles'),trace=donor('traceFlow'),light=donor('relief')
 const sky=add('normalize',{a:add(type,{},{...air,frequency:.78+1.32*r()})})
 const gridSize=pick([3,4,4,5,6,7,8]),radius=(.071+.136*r())/gridSize
 const seams=add('tiles',{driver:sky},{...rule,seed,gridSize,channel:'density',strokeWidth:.0045,
  connectionProbability:.34+.384*r(),guideInfluence:.07+.28*r()})
 const distance=add('distanceTransform',{a:seams},{threshold:.42})
 const envelope=add('deform/taper',{a:distance},{amount:.26+.69*r(),reverse:r()<.5,cx:0,cy:0,angle:r(),boundary:'mirror'})
 const ramps=add('invert',{a:add('threshold',{a:envelope},{amount:radius,sharpness:(3.05+2.37*r())/radius})})
 // Gaps are cut after tracing, so the original marks survive unchanged.
 const band=broken?add('shapes',{},{shape:'band',profile:'soft',seed,x:.35+.3*rng(seed^17)(),y:.35+.3*rng(seed^31)(),
  radius:.107+.173*rng(seed^41)(),angle:Math.PI*rng(seed^71)(),softness:.025+.112*rng(seed^91)(),strength:1}):null
 const mask=broken?add('multiply',{a:ramps,b:band}):ramps
 const current=add('directionField',{field:sky},{turns:.45+1.12*r(),amount:.31+.47*r()},'velocity')
 const steer=pick(['curl','gradient'])
 const along=add(steer,{field:envelope},{amount:(steer==='curl'?1:-1)*(.46+.48*r())},'velocity')
 const flow=add('add/vector',{a:current,b:along})
 const paint=add('traceFlow',{field:ramps,flow},{...trace,seed,strokeCount:1950+Math.floor(3770*r()),steps:34+Math.floor(39*r()),
  strokeRadius:.56+.32*r(),strokeOpacity:.4+.18*r()},'coverage')
 const bark=add('mix',{a:ramps,b:paint},{amount:.43+.29*r()})
 const ground=add('applyPalette',{field:sky},{colors:p.colors},'color')
 const raised=add('relief',{field:bark},{...light,ambient:.49+.12*r(),slopeStrength:1.67+2.73*r(),specular:.068+.086*r(),colors:p.inkColors},'color')
 const color=add('composite',{background:ground,foreground:raised,mask},{opacity:1,blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[1].normalBoundary='frame'
 g.images[1].field.b.source.flow.b.flowBoundary='frame'
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'trellis',mode:broken?'band':'open',seed,parents,signals,type,steer,radius,gridSize,material:'relief',colorDesign:'trellis',
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function trellisSet(broken){
 const used=new Set()
 return Array.from({length:64},(_,i)=>trellis(1019420000+i,used,broken))
}
