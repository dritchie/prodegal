// A growing line sets the reach of a color wash. Compare an independent
// current against one pulled in by that same line. The drawn curves are
// never duplicated or combined with a displaced copy.
import fs from 'node:fs'
import {field,context} from '../../dist/fields.js'
import {extractContours} from '../../dist/curve-growth.js'
import {rng} from '../../dist/engine.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const inputs=form=>bank.flatMap((nodes,id)=>nodes.flatMap((n,j)=>n.form===form?[{id,j,params:n.params}]:[]))
const flows=inputs('fbm').filter(n=>n.params.basis==='perlin')
const growth=inputs('growth')
const proposals=['cells','gyroid','waves','ridged','julia'].map(k=>inputs(k).filter(s=>!Object.keys(bank[s.id][s.j].inputs).length).map(t=>({...t,form:k})))
function shore(seed,used){
 const r=rng(seed^0x261379a),pick=a=>a[Math.floor(r()*a.length)]
 for(let trial=0;trial<140;trial++){
  const t=pick(pick(proposals))
  if(used.has(t.id))continue
  const p={...t.params}
  if(t.form==='cells')p.siteCount=3+Math.floor(5*r())
  if(t.form==='ridged')Object.assign(p,{frequency:.74+1.14*r(),octaves:pick([1,2])})
  if(t.form==='gyroid')p.frequency=.74+1.4*r()
  if(t.form==='waves')Object.assign(p,{frequency:.69+1.04*r(),planeFrequency:.95+1.74*r(),radialFrequency:.67+1.93*r()})
  // Growth actually consumes marching squares on the 128 square grid.
  // Reject line arrangements which already fill the frame before growth.
  const raw={op:t.form,...p}
  const values=field(raw,{...context(128),nativeResolution:true})
  const sorted=values.slice().sort()
  const level=sorted[Math.floor((r()<.5?.068+.15*r():.79+.143*r())*sorted.length)]
  const lengths=extractContours(values,128,level).map(({points,closed})=>{
   let sum=0
   for(let i=0;i<points.length-1+Number(closed);i++){
    const [x,y]=points[i],[u,v]=points[(i+1)%points.length]
    sum+=Math.hypot(x-u,y-v)
   }
   return sum
  }).sort((x,y)=>y-x)
  const total=lengths.reduce((s,v)=>s+v,0)
  if(total<.72||total>3.45||lengths.length>9||lengths[0]<.47||lengths[0]<1.19*(lengths[1]??0))continue
  return {...t,params:p,level,total}
 }
 throw Error('No usable contours for '+seed)
}
function colorsFor(seed){
 const p=samplePalette((seed^0x19a83fe7)>>>0).palette,z=p.latents
 const h=z[0],other=h+(z[6]<.5?-1:1)*(.242+.161*z[1]),bright=z[5]>.755
 const s=z[11]<.116?.04:.65+.59*z[2]
 const colors=[],inkColors=[]
 for(let i=0;i<5;i++){
  const t=i/4
  const base=.145+.083*z[3]+t*(.245+.13*z[4])
  colors.push(oklchHex(bright?1.047-base:base,s*(.08+.059*t),i<=1?h+.02*i:other+.027*(i-3)))
  inkColors.push(oklchHex(bright?.53-.38*t:.57+.398*t,s*(.12-.069*t),other+.04*t))
 }
 return {...p,design:'frond',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function frond(seed,used,lean,terrain=false,reserved=used){
 const r=rng(seed),pick=a=>a[Math.floor(a.length*r())]
 const a=pick(growth.filter(t=>!used.has(t.id))),b=pick(flows.filter(t=>!used.has(t.id)&&t.id!==a.id))
 const p=colorsFor(seed)
 const nodes=[]
 const add=(form,inputs,params={},port='field')=>{
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const base=add('fbm',{},{...b.params,frequency:1.6+3.3*r(),octaves:pick([2,3,4]),lacunarity:1.75+.54*r(),persistence:.27+.21*r()})
 const style=pick(['none','none','mirrorXY','mirrorX','dihedral','dihedral'])
 const map={angle:0}
 if(style==='dihedral')map.count=pick([2,3,4,6])
 const path=style==='none'?base:add('transform/'+style+'/scalar',{a:base},map)
 const type=pick(['circle','band','spots','spots','band'])
 const theta=r()*Math.PI*2,offset=type==='spots'?.26+.12*r():.025+.21*r()
 const c=terrain?shore(seed,new Set([...reserved,a.id,b.id])):null
 const params={seed,shape:type,profile:'soft',angle:Math.PI*r(),x:.5+offset*Math.cos(theta),y:.5+offset*Math.sin(theta),radius:type==='spots'?.046+.078*r():type==='circle'?.133+.161*r():.055+.135*r(),softness:.043}
 const shape=c?add(c.form,{},c.params):add("shapes",{},params)
 const start=add('isocontour',{a:shape},{isoLevel:c?c.level:.5})
 const spacing=.012+.009*r()
 const lines=add('growth',{initialContours:start,driver:path},{...a.params,seed,iterations:Math.floor(21+42*r()),channel:'density',
  retainHistory:true,historyInterval:4+Math.floor(6*r()),subdivisionSpacing:spacing,maxCurvePoints:320,neighborSpacing:spacing*.85,guideInfluence:.004+.015*r(),
  repulsionRadius:.014+.008*r(),repulsionStrength:.047+.102*r(),strokeWidth:.0041+.0043*r(),springStrength:.27,
  flowInfluence:.001+.002*r(),growthVelocity:[r()-.5,r()-.5]})
 const d=add('distanceTransform',{a:lines},{threshold:.26})
 const size=.032+.041*r()
 const vapor=add('invert',{a:add('threshold',{a:d},{amount:size,sharpness:1.7/size})})
 const air=add('mix',{a:path,b:vapor},{amount:.34+.21*r()})
 const flow=add('gradient',{field:lean?air:path},{amount:.57+.33*r()},'velocity')
 const trace=add('traceFlow',{field:path,flow},{seed,strokeCount:Math.floor(1060+2580*r()),steps:Math.floor(58+54*r()),strokeOpacity:.31+.31*r(),strokeRadius:.56+.461*r(),speedScale:.52+.58*r()},'coverage')
 const glow=add('linearRemap',{a:vapor},{inputMin:0,inputMax:1,outputMin:.048+.094*r(),outputMax:1.18})
 const mask=add('multiply',{a:trace,b:glow})
 const background=add('applyPalette',{field:vapor},{colors:p.colors},'color')
 const foreground=add('glaze',{field:air},{colors:p.inkColors,baseAbsorption:.11,concentrationScale:.82},'color')
 const color=add('composite',{foreground,background,mask},{opacity:.92,blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[2].mask.a.source.flow.flowBoundary='frame'
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'frond',seed,mode:lean?'lean':'free',parents:[a.id,b.id],style,type,colorDesign:'frond',
  signals:[a,b].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
  edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 if(c){
  g.lineage.experiment='estuary'
  g.lineage.type=c.form
  g.lineage.parents.push(c.id)
  g.lineage.signals.push({id:c.id,j:c.j})
  reserved.add(c.id)
 }
 g.lineage.parents.forEach(id=>used.add(id))
 return g
}
export function frondSet(lean,terrain=false){
 const used=new Set(),reserved=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0){
   used.clear()
   reserved.clear()
   if(terrain){
    const q=new Set()
    for(let j=i;j<i+16;j++)frond(755000000+j,q,lean)
    for(const id of q)reserved.add(id)
   }
  }
  const g=frond(755000000+i,used,lean,terrain,reserved)
  if(terrain)used.delete(g.lineage.parents[2])
  return g
 })
}
