// Cells determine the grooves as well as the flow of a growing edge.
// The formal on-axis ring and the scattered version share one construction.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {field,context} from '../../dist/fields.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {pigments} from './cambium.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={cells:[],growth:[],relief:[],hatching:[]}
for(const [id,row] of bank.entries())for(const [j,n] of row.entries()){
 if(Object.hasOwn(pool,n.form))pool[n.form].push({id,j})
}

export function calyx(seed,used,turn,ground){
 const r=rng(seed),pick=xs=>xs[Math.floor(r()*xs.length)]
 const nodes=[],signals=[]
 function add(form,inputs={},params={},out='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+out
 }
 function borrow(form){
  const s=pick(pool[form].filter(t=>!used.has(t.id)))
  if(!s)throw Error('No available '+form)
  signals.push(s);used.add(s.id)
  return {...bank[s.id][s.j].params}
 }
 const p={...pigments(seed),design:'calyx'}
 const radial=r()<.5,shape=radial?'circle':pick(['circle','spots','band','spots'])
 const cells=add('cells',{},{...borrow('cells'),siteCount:6+Math.floor(27*r()),distanceMode:pick(['nearest','boundaries'])})
 const ribs=radial?add('transform/dihedral/scalar',{a:cells},{angle:Math.PI*(2*r()-1),count:3+Math.floor(7*r())}):
  add('transform/mobius/scalar',{a:cells},{angle:0,cx:0,cy:0,zoom:1.09+.25*r(),boundary:'mirror',variant:'plane',strength:.27+.49*r(),direction:r()*2*Math.PI})
 const reach=radial?.158+.184*r():.079+.148*r()
 const shell=add('shapes',{},{seed,profile:'soft',shape,x:radial?.5:.18+.46*r(),y:radial?.5:.21+.57*r(),
  angle:Math.PI*r(),radius:reach,softness:.022+.042*r(),strength:1,invert:false})
 const collar=add('ridge',{a:shell})
 const basis=add('linearRemap',{a:ribs},{inputMin:0,inputMax:1,outputMin:.23+.22*r(),outputMax:1})
 const bed=add('multiply',{a:collar,b:basis})
 const edge=add('isocontour',{a:bed},{isoLevel:.5,width:.002})
 const flow=add(turn?'curl':'gradient',{field:ribs},{amount:1},'velocity')
 const step=3+Math.floor(5*r()),stages=5+Math.floor(9*r()),distance=.031+.102*r()
 const spacing=.006+.005*r()
 const paperField=ground?ground(add,signals,seed):bed
 const lace=add('growth',{initialContours:edge,driver:paperField,flow},{...borrow('growth'),seed:seed+1,iterations:1+step*stages,
  historyInterval:step,retainHistory:true,channel:'age',subdivisionSpacing:spacing,neighborSpacing:.69*spacing,
  repulsionRadius:.009+.01*r(),repulsionStrength:.058+.134*r(),springStrength:.22+.08*r(),guideInfluence:.003+.008*r(),
  flowInfluence:distance/(step*stages),strokeWidth:.0012+.0015*r(),maxCurvePoints:475})
 const hatch=add('hatching',{field:ribs},{...borrow('hatching'),hatchSlope:radial?0:(r()-.5)*3.5,
  lineFrequency:1.7+4.5*r(),lineSharpness:2.18+4.25*r(),lineWidth:.24+.27*r(),baseCoverage:.16+.26*r()},'coverage')
 const lines=add('mix',{a:hatch,b:lace},{amount:.53+.2*r()})
 const body=add('threshold',{a:bed},{amount:.5,sharpness:16+26*r()})
 const mask=add('add',{a:body,b:lace})
 const back=add('applyPalette',{field:paperField},{colors:p.colors},'color')
 const raised=add('relief',{field:lines},{...borrow('relief'),colors:p.inkColors,ambient:.54+.12*r(),diffuse:.52+.22*r(),
  lightElevation:.67+.54*r(),slopeStrength:.61+1.55*r(),specular:.07+.16*r()},'color')
 const color=add('composite',{background:back,foreground:raised,mask},{opacity:.976,blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 const [paper,ink,cut]=g.images
 // Use the same level for the body and the initial growth contour.
 // Measure only the scalar input seen by marching squares.
 const q=.76+.152*r(),values=field(renderPrograms(g).images[2].mask.a.a,{...context(128),nativeResolution:true}).slice().sort()
 const level=values[Math.floor(q*values.length)]
 if(!(level>0&&level<values.at(-1)))throw Error('No usable collar')
 ink.normalBoundary='frame'
 for(const path of [ink.field.b,cut.mask.b]){
  path.initialContours.isoLevel=level
  path.flow.flowBoundary='frame'
 }
 cut.mask.a.amount=level
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'calyx',seed,shape,radial,q,level,distance,mode:turn?'spin':'push',
  signals,parents:signals.map(t=>t.id),colorDesign:p.design,material:'relief',forms:nodes.map(t=>t.form),
  edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 return g
}
export function calyxSet(turn){
 const used=new Set()
 return Array.from({length:64},(_,i)=>calyx(1371000000+i*7,used,turn))
}
