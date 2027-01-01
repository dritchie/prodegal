// Harvest the fluid and brush that were neighbors in a keeper. Add a
// second current derived from particles drifting in this same fluid.
// The angle of that second current is the only difference within pairs.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'

const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pairs=[],pool={},grounds=['cells','fbm','waves','gyroid','ridged']
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(n.form==='traceFlow'){
  const src=parseInt(n.inputs.flow)
  if(g[src]?.form==='fluid')pairs.push({id,j,src})
 }
 if(grounds.includes(n.form)&&Object.keys(n.inputs).length)continue
 ;(pool[n.form]??=[]).push({id,j})
}

function copper(seed){
 const p=samplePalette((seed^0x56c8f61a)>>>0).palette,z=p.latents
 const h=z[0],arc=(z[1]<.5?-1:1)*(.254+.177*z[7]),light=z[5]>.68
 const c=z[11]<.078?.112:.8+.46*z[3]
 function ramp(l,a,t){return l.map((v,i)=>oklchHex(light?1.043-v:v,c*a[i],h+t[i]*arc))}
 const colors=ramp([.085,.173,.285,.415,.54],[.03,.064,.091,.113,.114],[-.11,-.06,.06,.14,.29])
 const inkColors=ramp([.23,.378,.617,.784,.944],[.089,.126,.164,.144,.062],[.26,.83,1,1.157,1.32])
 return {...p,design:'millet',light,colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}

export function millet(seed,used,along){
 const r=rng(seed),pick=xs=>xs[Math.floor(r()*xs.length)],signals=[],nodes=[],p=copper(seed)
 function take(group){
  const d=pick(group.filter(t=>!used.has(t.id)))
  if(!d)throw Error('No free donor')
  used.add(d.id);signals.push(d)
  return d
 }
 function borrow(form){
  const {id,j}=take(pool[form])
  return {...bank[id][j].params}
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const {id,j,src}=take(pairs),water=bank[id][src].params,pen=bank[id][j].params
 const type=pick(grounds),land=borrow(type)
 if(type==='cells')Object.assign(land,{siteCount:5+Math.floor(21*r()),distanceMode:pick(['nearest','boundaries'])})
 else if(type==='waves')Object.assign(land,{planeFrequency:1+3*r(),radialFrequency:.85+2.7*r()})
 else land.frequency=1+2.38*r()
 const cloth=add('normalize',{a:add(type,{},land)})
 const stream=add('fluid',{},{...water,iterations:Math.min(44,water.iterations)},'velocity')
 const threads=add('physarum',{driver:cloth,flow:stream},{...borrow('physarum'),seed,flowInfluence:.097+.27*r(),
  agentCount:435+Math.floor(805*r()),iterations:94+Math.floor(102*r()),guideInfluence:.26+.66*r(),trailRetention:.954+.034*r()})
 const turn=add(along?'curl':'gradient',{field:threads},{amount:.54+.8*r()},'velocity')
 const drift=add('add/vector',{a:stream,b:turn})
 const tone=add('mix',{a:cloth,b:threads},{amount:.19+.51*r()})
 const mark=add('traceFlow',{field:tone,flow:drift},{...pen,seed:seed+1,strokeCount:3200+Math.floor(4920*r()),steps:22+Math.floor(r()*47),
  speedScale:.43+.49*r(),strokeOpacity:.33+.32*r(),strokeRadius:.52+.48*r()},'value')
 const relief=add('relief',{field:tone},{...borrow('relief'),colors:p.colors,ambient:.58,diffuse:.56,slopeStrength:.57+1.91*r(),
  lightElevation:.83+.36*r(),specular:.065+.091*r()},'color')
 const paint=add('applyPalette',{field:mark},{colors:p.inkColors},'color')
 const color=add('composite',{background:relief,foreground:paint,mask:mark.replace('.value','.coverage')},{opacity:.89+.109*r(),blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[0].normalBoundary='frame'
 for(const f of [g.images[1].field,g.images[2].mask])f.source.flow.b.flowBoundary='frame'
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'millet',seed,type,signals,parents:signals.map(s=>s.id),mode:along?'along':'across',
  material:'relief',colorDesign:p.design,forms:nodes.map(n=>n.form),
  edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 return g
}
export function reedSet(along){
 const used=new Set()
 return Array.from({length:64},(_,i)=>millet(1317800000+i*8,used,along))
}
