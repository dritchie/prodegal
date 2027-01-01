// A shared cellular field sets both the thickness and flow of each edge.
// Rotate the local velocity from tangent to normal in the paired study.
// The only field visible after mapping is the mapped one.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {field,context} from '../../dist/fields.js'
import {pigments} from './cambium.mjs'
import {compile} from '../typed-grammar/language/compile.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={}
for(const [id,nodes] of bank.entries())for(const [j,n] of nodes.entries()){
 if(['fbm','waves','gyroid'].includes(n.form)&&Object.keys(n.inputs).length)continue
 ;(pool[n.form]??=[]).push({id,j})
}
export function leading(seed,used,tangent,fit=false){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const p={...pigments(seed),design:'leading'}
 const parents=[],signals=[],nodes=[]
 function borrow(form){
  const s=pick(pool[form].filter(x=>!used.has(x.id)&&!parents.includes(x.id)))
  if(!s)throw Error('No free donor for '+form)
  parents.push(s.id);signals.push(s)
  return bank[s.id][s.j].params
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const type=pick(['waves','fbm','gyroid'])
 const sky=add('normalize',{a:add(type,{},{...borrow(type),frequency:.69+1.7*r()})})
 const count=4+Math.floor(r()*13)
 const boundary=add('cells',{},{...borrow('cells'),seed,distanceMode:'boundaries',siteCount:count})
 const mapping=pick(fit
  ?['kelvin','kelvin','kelvin','mobius','mobius','joukowski','joukowski','logPolar','mirrorX','dihedral']
  :['dihedral','dihedral','joukowski','mobius','kelvin','logPolar','mirrorX','hyperbolic'])
 const form='transform/'+mapping+'/scalar',transform={...borrow(form)}
 if(mapping==='dihedral')transform.count=3+Math.floor(5*r())
 if(mapping==='logPolar')transform.sectors=2+Math.floor(3*r())
 if('boundary' in transform)transform.boundary='mirror'
 const lattice=add(form,{a:boundary},transform)
 // The map sends cells toward regions of very different apparent size.
 // Widen the edges toward one side of a slower continuous keeper field.
 const veil=add('linearRemap',{a:sky},{inputMin:0,inputMax:1,outputMin:.26,outputMax:1})
 const value=add('multiply',{a:veil,b:lattice})
 const width=.027+.071*r()
 const mask=add('invert',{a:add('threshold',{a:value},{amount:width,sharpness:(3.9+2.04*r())/width})})
 const drift=add('directionField',{field:sky},{turns:.32+.87*r(),amount:.12+.23*r()},'velocity')
 const lead=add(tangent?'curl':'gradient',{field:lattice},{amount:.63+.42*r()},'velocity')
 const flow=add('add/vector',{a:drift,b:lead})
 const paint=add('traceFlow',{flow,field:mask},{...borrow('traceFlow'),seed,strokeCount:2100+Math.floor(4620*r()),
  strokeRadius:.51+.39*r(),strokeOpacity:.33+.2*r(),steps:32+Math.floor(46*r()),speedScale:.28+.77*r()},'coverage')
 const body=add('mix',{a:mask,b:paint},{amount:.44+.26*r()})
 const background=add('applyPalette',{field:sky},{colors:p.colors},'color')
 const foreground=add('relief',{field:body},{...borrow('relief'),colors:p.inkColors,ambient:.53+.1*r(),diffuse:.43+.22*r(),
  slopeStrength:1.42+2.91*r(),specular:.052+.105*r(),lightElevation:.8+.45*r()},'color')
 const color=add('composite',{background,foreground,mask},{opacity:.95,blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[1].normalBoundary='frame'
 g.images[1].field.b.source.flow.b.flowBoundary='frame'
 // A narrow interval of a mapped cell field can leave the entire mask
 // empty. Fit the scalar cutoff before either light or tracing is rendered.
 // Update all serialized copies of the same threshold, including readers.
 let coverage
 if(fit){
  const edge=g.images[2].mask.a
  const values=field(edge.a,{...context(192),nativeResolution:true}).slice().sort()
  const lo=values[Math.floor(.155*values.length)],hi=values[Math.floor(.59*values.length)]
  const cutoff=Math.max(lo,Math.min(hi,width))
  if(!Number.isFinite(cutoff)||cutoff<=0)throw Error('Unreachable cell boundary')
  const sharpness=edge.sharpness*width/cutoff
  for(const gate of [edge,g.images[1].field.a.a,g.images[1].field.b.source.field.a]){
   if(gate.op!=='threshold')throw Error('Expected common cell gate')
   gate.amount=cutoff
   gate.sharpness=sharpness
  }
  coverage=values.filter(x=>x<cutoff).length/values.length
 }
 assertDistinctBlends(g);validateProgram(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'leading',mode:tangent?'along':'across',parents,signals,seed,type,mapping,width,count,
  material:'relief',colorDesign:'leading',forms:nodes.map(n=>n.form),
  edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+n.form))}
 if(fit)Object.assign(g.lineage,{coverage,cutoff:g.images[2].mask.a.amount})
 for(const id of parents)used.add(id)
 return g
}
export function leadSet(tangent){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>leading(1110420000+8*i,seen,tangent))
}
