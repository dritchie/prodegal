// A flame whose first-generation mass centers lie exactly on one pigment
// contour. Only the translation vectors change sign in the control.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {field,context} from '../../dist/fields.js'
import {extractContours} from '../../dist/curve-growth.js'
import {hexLch,oklchHex,samplePalette} from '../../dist/continuous-palette.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const skip=new Set(['flame','threshold','linearRemap','glaze','applyPalette','artworkChannel','composite','reaction','traceFlow','growth','fluid','deposition','post/soften'])
const chips=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/signals.json')).filter(s=>s.sd>.06&&s.nodes.length<=6&&s.nodes.every(n=>!skip.has(n.form)))
const grounds=chips.filter(s=>s.broad>.73),dust=chips.filter(s=>s.broad<.64)
function pigments(seed){
 const p=samplePalette((seed^0x53a9c271)>>>0).palette,z=p.latents
 const light=z[5]>.75, h=z[0], arc=(z[6]<.5?-1:1)*(.232+.206*z[1])
 const strength=z[11]<.09?.2:.74+.53*z[3]
 const colors=[.106,.175,.267,.347,.493].map((a,i)=>oklchHex((light?1.07-a:a),strength*[.045,.068,.072,.104,.131][i],h+arc*[-.12,0,.28,.87,1.05][i]))
 const inkColors=[.47,.68,.91,.808,.57].map((a,i)=>oklchHex(light?1.09-a:a,strength*[.17,.18,.086,.138,.163][i],h+arc*[1.38,1.23,1.04,.14,-.24][i]))
 return {...p,design:'foreshore',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),light,ground:colors[0],groundLch:hexLch(colors[0])}
}
function along(values,n,r){
 const sorted=values.slice().sort(),at=t=>sorted[Math.floor(t*sorted.length)]
 const level=at(.29+.42*r())
 if(at(.9)-at(.1)<.094||level-at(.09)<.045||at(.91)-level<.045)return
 // Use actual arclength, not the number of grid crossings.
 const lines=extractContours(values,n,level).map(({points,closed})=>{
  if(closed)points.push(points[0])
  const offsets=[0]
  for(let j=1;j<points.length;j++)offsets.push(offsets[j-1]+Math.hypot(points[j][0]-points[j-1][0],points[j][1]-points[j-1][1]))
  return {points,offsets,closed,length:offsets.at(-1)}
 }).filter(x=>x.length>.48).sort((a,b)=>b.length-a.length).slice(0,3)
 if(!lines.length)return
 const {points,offsets,closed,length}=lines[Math.floor(r()*lines.length)]
 function pt(u){
  if(closed)u=(u+length)%length
  u=Math.max(0,Math.min(length,u))
  let j=1
  while(offsets[j]<u&&j<points.length-1)j++
  const f=(u-offsets[j-1])/(offsets[j]-offsets[j-1])
  return points[j-1].map((a,k)=>a+(points[j][k]-a)*f-.5)
 }
 const count=4+Math.floor(r()*5),span=Math.min(length,.61+r()*1.18),start=r()*(closed?length:length-span)
 const sites=[]
 for(let i=0;i<count;i++){
  const s=start+span*(i+.17+.66*r())/count
  const [x,y]=pt(s),[a,b]=pt(s-.031),[c,d]=pt(s+.031)
  if(Math.max(Math.abs(x),Math.abs(y))>.471)continue
  if(sites.some(p=>Math.hypot(p.x-x,p.y-y)<.067))continue
  sites.push({x,y,heading:Math.atan2(d-b,c-a)})
 }
 if(sites.length<4)return
 const extent=Math.max(...sites.flatMap(a=>sites.map(b=>Math.hypot(a.x-b.x,a.y-b.y))))
 if(extent<.375)return
 return {sites,level,bottom:at(.045),top:at(.955)}
}
const currentOps=new Set(['gradient','curl','distanceTransform','directionField','mix','add','traceFlow'])
// Current fields need room for the seven additional operation types.
// Include mid-scale sources as well, keeping distinct donor IDs throughout.
const currentGrounds=chips.filter(s=>s.broad>.59)
export function foreshore(seed,seen,aligned,current){
 const r=rng(seed),pick=pool=>pool[Math.floor(r()*pool.length)]
 const air=(current===undefined?grounds:currentGrounds).filter(s=>!seen.has(s.id)),minerals=dust.filter(s=>!seen.has(s.id)),p=pigments(seed)
 let last
 // The current needs seven more free operation types. Allow more
 // construction attempts as the pool of unused donors shrinks.
 for(let attempt=0;attempt<(current===undefined?250:1800);attempt++){
  const a=pick(air),b=pick(minerals)
  if(a.id===b.id)continue
  if(current!==undefined&&[...a.nodes,...b.nodes].some(n=>currentOps.has(n.form.split('/')[0])))continue
  const nodes=structuredClone(a.nodes)
  const emit=(form,inputs={},params={},port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const offset=nodes.length,ref=x=>x.replace(/^\d+/,d=>Number(d)+offset)
  for(const t of b.nodes)emit(t.form,Object.fromEntries(Object.entries(t.inputs).map(([k,x])=>[k,ref(x)])),t.params)
  try{
   audit(nodes)
   const sketch=compile([...a.nodes,{form:'applyPalette',inputs:{field:a.port},params:{colors:p.colors}},{form:'art',inputs:{color:a.nodes.length+'.color'},params:{seed}}])
   const model=along(field(renderPrograms(sketch).images[0].field,{...context(120),nativeResolution:true}),120,r)
   if(!model)continue
   const {sites,level,bottom,top}=model
   const mean=key=>sites.reduce((s,q)=>s+q[key]/sites.length,0)
   const cx=mean('x'),cy=mean('y'),spin=(r()-.5)*3,dimension=1.37+.54*r()
   const weights=sites.map(()=>.48+1.12*r()),total=weights.reduce((a,b)=>a+b)
   const transforms=sites.map(({x,y,heading},i)=>{
    const scale=Math.min(.609,Math.pow(weights[i]/total,1/dimension)),angle=heading+spin
    const c=scale*Math.cos(angle),s=scale*Math.sin(angle),sign=aligned?1:-1
    return {x:sign*(x-c*cx+s*cy),y:sign*(y-s*cx-c*cy),scale,angle,variation:0}
   })
   const size=Math.min(level-bottom,top-level)*(.71+.45*r())
   const body=emit('linearRemap',{a:a.port},{inputMin:level-size,inputMax:level+size,outputMin:.01,outputMax:.99})
   // A single measured orbit drives the fine mask and, in the current
   // study, supplies the distance field for a new middle scale of strokes.
   let trace,airField=body,stream
   function orbit(){
    return emit('flame',{},{seed,transforms,transformCount:transforms.length,burnIn:80,samplesPerPixel:8,viewScale:1})
   }
   if(current){
    trace=orbit()
    const distance=emit('distanceTransform',{a:trace},{threshold:.103})
    stream=r()<.5?'curl':'gradient'
    const local=emit(stream,{field:distance},{amount:stream==='curl'?.87:-.87},'velocity')
    const drift=emit('directionField',{field:body},{turns:.31+.7*r(),amount:.22+.32*r()},'velocity')
    const flow=emit('add/vector',{a:drift,b:local})
    const thread=emit('traceFlow',{field:body,flow},{seed,strokeCount:1950+Math.floor(3750*r()),steps:36+Math.floor(r()*43),
     speedScale:.36+.65*r(),strokeRadius:.5+.33*r(),strokeOpacity:.28+.27*r()},'coverage')
    airField=emit('mix',{a:body,b:thread},{amount:.21+.19*r()})
   }
   const background=emit('applyPalette',{field:airField},{colors:p.colors},'color')
   const foreground=emit('glaze',{field:ref(b.port)},{baseAbsorption:.16,concentrationScale:1.09,colors:p.inkColors},'color')
   trace??=orbit()
   const mask=emit('threshold',{a:trace},{amount:.168,sharpness:38})
   const color=emit('composite',{background,foreground,mask},{opacity:.95,blend:'normal'},'color')
   emit('art',{color},{seed},'art')
   audit(nodes)
   const g=compile(nodes)
   g.images[2].mask.a.orbitGrid=900
   if(current){
    const lead=g.images[0].field.b.source.flow.b
    lead.flowBoundary='frame'
    lead.field.a.orbitGrid=900
   }
   validateProgram(g);assertDistinctBlends(g)
   g.colorPalette=p
   g.lineage={kind:'keeper-forest',experiment:'foreshore',mode:aligned?'along':'across',seed,model,dimension,spin,material:'glaze',colorDesign:'foreshore',
    parents:[a.id,b.id],signals:[a,b].map(({id,j})=>({id,j})),forms:nodes.map(t=>t.form),
    edges:nodes.flatMap(t=>Object.entries(t.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+t.form))}
   if(current!==undefined)Object.assign(g.lineage,{experiment:'undertow',mode:current?'current':'still',stream})
   seen.add(a.id);seen.add(b.id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No suitable pigment boundary')
}
export function shoreSet(aligned){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>foreshore(1105700000+8*i,seen,aligned))
}
export function currentSet(active){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>foreshore(1120950000+8*i,seen,true,active))
}
