// Cracks follow a keeper's gradient. A measured distance from the actual
// cracks seeds a single field that expands and splits into luminous islands.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {context,field,geometryModel} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const blocked=['mix','reaction','invert','distanceTransform','artworkChannel','fracture','traceFlow','linearRemap','growth','isocontour','flame','threshold']
const signals=read('signals').filter(s=>s.sd>.045&&s.nodes.length<6&&!s.nodes.some(n=>blocked.includes(n.form)))
const models=read('forest').flatMap((g,id)=>g.flatMap(({form,params},j)=>form==='fracture'?[{id,j,params}]:[]))
export function vein(seed,seen,react){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],available=a=>a.filter(t=>!seen.has(t.id))
 const grounds=available(signals),guides=grounds.filter(s=>s.broad>.68),cracks=available(models)
 const palette=tideColors(seed),material=pick(['applyPalette','relief','glaze','relief','applyPalette'])
 const narrow=r()<.45
 let last
 for(let attempt=0;attempt<320;attempt++){
  const a=pick(guides),b=pick(cracks),c=pick(grounds)
  const parents=[a.id,b.id,c.id]
  if(new Set(parents).size!==3)continue
  const nodes=structuredClone(a.nodes),off=nodes.length
  const emit=(form,inputs,params={},port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const ref=p=>p.replace(/^\d+/,i=>off+Number(i))
  for(const n of c.nodes)emit(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,x])=>[k,ref(x)])),n.params)
  try{audit(nodes)}catch(e){last=e;continue}
  const cx=.29+.42*r(),cy=.29+.42*r(),width=.016+.175*r()
  const angle=2*Math.PI*r(),fan=narrow?.3+.85*r():2*Math.PI
  const params={...b.params,seed,startMinX:cx-width,startMaxX:cx+width,startMinY:cy-width,startMaxY:cy+width,
   initialAngleMin:angle-fan/2,initialAngleMax:angle+fan/2,initialCracks:2+Math.floor(6*r()),
   iterations:38+Math.floor(53*r()),stepLength:.005+.006*r(),branchProbability:.015+r()*.045,
   turnRange:.06+.54*r(),guideInfluence:.9+2.2*r(),channel:'density',crackWidth:.0038}
  const path=emit('fracture',{driver:a.port},params)
  const distance=emit('distanceTransform',{a:path},{threshold:.095})
  const band=emit('threshold',{a:distance},{amount:.012+.023*r(),sharpness:85+190*r()})
  const seedField=emit('invert',{a:band})
  const [feedRate,killRate]=pick([[.022,.051],[.030,.062],[.026,.055],[.042,.061]])
  const time=42+Math.floor(145*r())
  const simulation={seed,seedBase:.003,seedStrength:.57,seedDepletion:1.1,feedRate,killRate,diffusionA:.92,diffusionB:.43,feedVariation:.0002,iterations:time}
  const vein=react?emit('reaction',{seedField},simulation):seedField
  const wash=emit('linearRemap',{a:ref(c.port)},{inputMin:c.mean-2.6*c.sd,inputMax:c.mean+2.6*c.sd,outputMin:.08,outputMax:.92})
  const paint=emit('mix',{a:wash,b:vein},{amount:.62+.27*r()})
  const light=material==='relief'?{light:r(),lightElevation:.66,slopeStrength:1.4+1.5*r(),ambient:.43,diffuse:.61,specular:.17,shininess:15}:{}
  const color=emit(material,{field:paint},{...light,colors:palette.colors},'color')
  emit('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   const f=renderPrograms(g).images[0].field.b
   const raw=react?f.seedField:f
   const ctx={...context(96),nativeResolution:true}
   const segments=geometryModel(raw.a.a.a,ctx).segments
   const len=segments.length*params.stepLength
   if(len<.85||len>9.5)continue
   const radius=segments.reduce((n,s)=>Math.max(n,Math.abs(s.b[0]-.5),Math.abs(s.b[1]-.5)),0)
   if(radius>.466)continue
   const area=field(raw,ctx).reduce((n,x)=>n+Number(x>.5),0)/9216
   if(area<.06||area>.36)continue
   if(material==='relief')g.images[0].normalBoundary='frame'
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'veins',mode:react?'reaction':'distance',seed,parents,material,area,len,radius,colorDesign:'tides',
    signals:[a,b,c].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   parents.forEach(id=>seen.add(id))
   return g
  }catch(e){last=e}
 }
 throw last??Error('No fracture guide')
}
export function veinBatch(react){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)seen.clear()
  return vein(365000000+i,seen,react)
 })
}
