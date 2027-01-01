// A continuous fold rather than isolated clusters. Multiscale brings
// out its finest edges. A third keeper supplies the direction of light.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {hexLch,oklchHex,samplePalette} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {auditNested} from './nested.mjs'
import {audit} from './forest.mjs'

const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest')
const banned=new Set(['flame','constant','mix','invert','threshold','linearRemap','distanceTransform','glaze','relief','applyPalette',
 'artworkChannel','vectorChannel','reaction','physarum','fluid','fracture','warp','deposition','growth','traceFlow'])
const chips=read('signals').filter(s=>s.sd>.064&&s.nodes.length<6&&s.nodes.every(n=>!banned.has(n.form)))
const air=chips.filter(s=>s.broad>.52)
const lamps=chips.filter(s=>s.broad<.52)
const pool=Object.fromEntries(['hybrid/multiscale','hybrid/shade','glaze','relief'].map(k=>[k,[]]))
for(const [id,b] of bank.entries())for(const [j,n] of b.entries()){
 if(Object.hasOwn(pool,n.form))pool[n.form].push({id,j})
}

// Piecewise similarities on a broken line. Each child takes the two
// endpoints of the entire path to those of one segment. Reversing a
// segment changes the next generation without disconnecting the set.
function spine(r){
 for(let tries=0;tries<350;tries++){
  const n=3+Math.floor(r()*4),steps=Array.from({length:n},()=>.6+r()*.8)
  const total=steps.reduce((s,t)=>s+t,0),paths=[[-.5,0]]
  const style=tries%3===0?0:1+Math.floor(3*r())
  const width=.17+.31*r(),flip=r()<.5?1:-1
  let t=0
  for(let j=1;j<n;j++){
   t+=steps[j-1]/total
   const wave=style===0?Math.sin(Math.PI*t):style===1?Math.sin(2*Math.PI*t):style===2?(j%2?.55:-.55):2*r()-1
   paths.push([t-.5+(r()-.5)*.14,flip*width*(wave+.33*(r()-.5))])
  }
  paths.push([.5,0])
  const length=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])
  const sizes=paths.slice(1).map((p,i)=>length(paths[i],p))
  if(Math.max(...sizes)>.72||Math.min(...sizes)<.125||
     sizes.reduce((v,s)=>v+s**1.19,0)<1||sizes.reduce((v,s)=>v+s**1.86,0)>1)continue
  const polar=r()*Math.PI*2,span=.52+.41*r()
  const c=span*Math.cos(polar),s=span*Math.sin(polar)
  const mx=(r()-.5)*.245,my=(r()-.5)*.245
  const projected=paths.map(([x,y])=>[mx+c*x-s*y,my+s*x+c*y])
  const turns=projected.slice(1).map(()=>r()<.38)
  const transforms=projected.slice(1).map((p,i)=>{
   const [a,b]=turns[i]?[p,projected[i]]:[projected[i],p]
   const scale=sizes[i],angle=Math.atan2(b[1]-a[1],b[0]-a[0])-polar
   const u=scale*Math.cos(angle),v=scale*Math.sin(angle)
   return {scale,angle,variation:0,x:(a[0]+b[0])/2-u*mx+v*my,y:(a[1]+b[1])/2-v*mx-u*my}
  })
  return {transforms,projected,turns,style}
 }
 throw Error('Could not construct a connected orbit')
}

function pigments(seed){
 const p=samplePalette((seed^0x53a9c271)>>>0).palette,z=p.latents
 const h=z[0],arc=(z[6]<.5?-1:1)*(.229+.184*z[1])
 const light=z[5]>.81,strength=z[11]<.095?.16:.73+.52*z[3]
 const colors=[.115,.235,.367,.556,.736].map((l,i)=>oklchHex(light?1.096-l:l,strength*[.038,.077,.102,.126,.114][i],h+arc*[-.07,0,.22,.87,1.1][i]))
 const inkColors=[.082,.29,.614,.793,.981].map((l,i)=>oklchHex(light?1.04-l:l,strength*[.035,.119,.138,.093,.024][i],h+arc*[1.18,1.29,.93,.51,.4][i]))
 return {...p,light,colors,inkColors,design:'glow',lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function plankton(seed,used,lit,checkDecoded=false){
 const r=rng(seed),palette=pigments(seed),model=spine(r),radius=.039+r()*.125
 const pick=pool=>pool[Math.floor(r()*pool.length)]
 let last
 for(let trial=0;trial<120;trial++){
  const nodes=[],signals=[],parents=[]
  function take(candidates){
   const s=pick(candidates.filter(t=>!used.has(t.id)&&!parents.includes(t.id)))
   if(!s)throw Error('No unreserved donor')
   signals.push({id:s.id,j:s.j})
   parents.push(s.id)
   return s
  }
  function params(key){
   const s=take(pool[key])
   return {...bank[s.id][s.j].params}
  }
  function add(form,inputs={},params={},port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  function source(s){
   const offset=nodes.length,ref=x=>x.replace(/^\d+/,d=>Number(d)+offset)
   for(const n of s.nodes)add(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,t])=>[k,ref(t)])),n.params)
   return ref(s.port)
  }
  try{
   const tone=source(take(air)),lamp=source(take(lamps))
   audit(nodes)
   const orbit=add('flame',{driver:lamp},{seed,transformCount:model.transforms.length,transforms:model.transforms,
    guideBase:.36,burnIn:80,samplesPerPixel:8,viewScale:1})
   const fine=add('glaze',{field:orbit},{...params('glaze'),colors:palette.inkColors,baseAbsorption:.98,concentrationScale:.61},'color')
   const line=add('art',{color:fine},{seed},'art')
   const amount=.395+.22*r()
   let base=tone
   if(lit){
    const dist=add('distanceTransform',{a:orbit},{threshold:.094})
    const fade=add('threshold',{a:dist},{amount:radius*.56,sharpness:4.7/radius})
    const halo=add('invert',{a:fade})
    base=add('mix',{a:tone,b:halo},{amount})
   }
   const color=add('applyPalette',{field:base},{colors:palette.colors},'color')
   const paper=add('art',{color},{seed:seed+1},'art')
   const surface=add('relief',{field:lamp},{...params('relief'),colors:palette.colors,ambient:.37,diffuse:.72,slopeStrength:2.1,specular:.16},'color')
   const light=add('art',{color:surface},{seed:seed+2},'art')
   const mask=add('constant',{},{value:1})
   function join(method,a,b,reverse,options){
    const t=params('hybrid/'+method)
    for(const key in t)if(key.includes('.')&&!key.startsWith(method+'.'))delete t[key]
    return add('hybrid/'+method,{a,b,mask},{...t,...options,reverse,stack:[],seed:seed+(reverse?4:3)},'art')
   }
   const litPaper=join('multiscale',line,paper,false,{amount:.32+.425*r(),'multiscale.blurRadius':.004+.014*r(),'multiscale.backgroundRadiusRatio':.67+.57*r()})
   join('shade',litPaper,light,true,{amount:.87,materialChannel:'luminance','shade.ambient':.55+.117*r(),'shade.diffuse':.68+.4*r(),'shade.geometryWeight':.78,'shade.blurRadius':.004})
   auditNested(nodes)
   const g=compile(nodes)
   const parts=g.graph.nodes
   parts.aa.genome.images[0].field.orbitGrid=900
   if(lit)parts.ab.genome.images[0].field.b.a.a.a.orbitGrid=900
   validateProgram(g)
   if(checkDecoded)validateProgram(renderPrograms(g))
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'plankton',mode:lit?'halo':'plain',seed,model,radius,amount,parents,signals,
    structure:nodes.map(({form,inputs})=>({form,inputs})),forms:nodes.map(n=>n.form),material:'multiscale/shade',colorDesign:'glow',
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+n.form))}
   for(const id of parents)used.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('Failed to locate donors')
}
export function planktonSet(lit){
 const seen=new Set()
 const batch=Array.from({length:64},(_,i)=>plankton(1193280000+8*i,seen,lit))
 // One advection signal lost its velocity type on conversion to the
 // renderer. Replace its donors after all reservations, on the same
 // seed and in the same position, keeping every other program intact.
 return batch.map(g=>{
  try{validateProgram(renderPrograms(g));return g}
  catch(e){
   if(!e.message.includes('invalid velocity input'))throw e
   return plankton(g.lineage.seed,seen,lit,true)
  }
 })
}
