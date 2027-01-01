// Take the pre-stipple density expression, recover its shared typed nodes,
// and use that as the initial condition for a second, different process.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {context,field} from '../../dist/fields.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {forms} from '../typed-grammar/language/spec.mjs'
import {audit} from './forest.mjs'
import {starSet} from './lodestar.mjs'

const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool=[]
for(const [id,row] of bank.entries())for(const [j,n] of row.entries())if(n.form==='growth')pool.push({id,j})

export function silk(g,used){
 const original=g.lineage,seed=original.seed,r=rng(seed^0x1137f)
 const nodes=[],edges=new Map()
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 function importField(expr){
  const key=JSON.stringify(expr)
  if(edges.has(key))return edges.get(key)
  const {op,...params}=expr,inputs={},spec=forms[op]
  for(const k in spec.inputs)if(params[k]){
   inputs[k]=importField(params[k])
   delete params[k]
  }
  const edge=add(op,inputs,params,Object.keys(spec.outputs)[0])
  edges.set(key,edge)
  return edge
 }
 const sky=g.images[0].field,raw=g.images[1].field.b.source.field
 const ground=importField(sky),flow=importField(raw.a.a.flow),density=importField(raw)
 const free=pool.filter(t=>!used.has(t.id))
 const donor=free[Math.floor(r()*free.length)]
 if(!donor)throw Error('Out of growth donors')
 used.add(donor.id)
 const p=g.colorPalette
 // Match the actual field and grid that supply initial contours. Keeping
 // the cut well above the empty floor avoids tracing the whole backdrop.
 const f=field(raw,{...context(128),nativeResolution:true}).sort()
 const q=.902+.068*r(),isoLevel=Math.min(.94,Math.max(.019,f[Math.floor(q*f.length)]))
 const line=add('isocontour',{a:density},{isoLevel,width:.002})
 const spacing=.0074+.0078*r(),step=3+Math.floor(6*r()),stages=5+Math.floor(9*r())
 const distance=.029+.115*r()
 const threads=add('growth',{initialContours:line,flow,driver:ground},{...bank[donor.id][donor.j].params,
  seed:seed+3,iterations:step*stages+1,historyInterval:step,retainHistory:true,maxCurvePoints:427,channel:'age',
  subdivisionSpacing:spacing,neighborSpacing:spacing*.68,repulsionRadius:.011+.008*r(),repulsionStrength:.041+.127*r(),
  springStrength:.21+.1*r(),guideInfluence:.001+.008*r(),flowInfluence:distance/(step*stages),strokeWidth:.0012+.00195*r()})
 const height=add('mix',{a:density,b:threads},{amount:.47+.236*r()})
 const mask=add('add',{a:density,b:threads})
 const back=add('applyPalette',{field:ground},{colors:p.colors},'color')
 const {light,slopeStrength,lightElevation,ambient,diffuse,specular,shininess}=g.images[1]
 const ink=add('relief',{field:height},{colors:p.inkColors,light,slopeStrength,lightElevation,ambient,diffuse,specular,shininess},'color')
 const color=add('composite',{background:back,foreground:ink,mask},{opacity:1,blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const out=compile(nodes)
 out.images[1].normalBoundary='frame'
 assertDistinctBlends(out);validateProgram(out);validateProgram(renderPrograms(out))
 const signals=original.signals.slice()
 signals[3]=donor
 out.colorPalette=p
 out.lineage={...original,experiment:'trail-weave',mode:'growth',q,isoLevel,distance,signals,parents:signals.map(s=>s.id),
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 return out
}

export function silkSet(){
 const source=starSet(true)
 const used=new Set(source.flatMap(g=>g.lineage.parents))
 return source.map(g=>silk(g,used))
}
