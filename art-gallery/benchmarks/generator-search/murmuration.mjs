// Gabor packets have independent locations and phases. A broad keeper
// field controls which ones emerge, their local orientation and the wash.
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

const banned=new Set(['flame','constant','mix','multiply','normalize','threshold','linearRemap','gabor',
 'artworkChannel','vectorChannel','reaction','physarum','fluid','fracture','warp','deposition','growth','traceFlow','advect'])
const clean=read('signals').filter(s=>s.sd>.05&&s.nodes.length<=5&&s.nodes.every(n=>!banned.has(n.form)&&!n.form.startsWith('deform/')))
const lamps=clean.filter(s=>s.broad<.81)
// Reserve ridge for the pressure path. Avoid competing grids and angular
// discontinuities in the fine illumination branch.
const surfaces=clean.filter(s=>s.nodes.every(n=>!['ridge','terrace'].includes(n.form)&&! /\/(wallpaper|logPolar)\//.test(n.form)))
const source=['gyroid','waves','fbm','cells']
const pool=Object.fromEntries([...source,'gabor','hybrid/multiscale','hybrid/shade','glaze','relief'].map(k=>[k,[]]))
for(const [id,b] of bank.entries())for(const [j,n] of b.entries()){
 if(Object.hasOwn(pool,n.form)&&(!source.includes(n.form)||Object.keys(n.inputs).length===0))pool[n.form].push({id,j})
}
function pigments(seed){
 const p=samplePalette((seed^0x53a9c271)>>>0).palette,z=p.latents
 const h=z[0],arc=(z[6]<.5?-1:1)*(.229+.184*z[1])
 const light=z[5]>.81,strength=z[11]<.095?.16:.73+.52*z[3]
 const colors=[.115,.235,.367,.556,.736].map((l,i)=>oklchHex(light?1.096-l:l,strength*[.038,.077,.102,.126,.114][i],h+arc*[-.07,0,.22,.87,1.1][i]))
 const inkColors=[.082,.29,.614,.793,.981].map((l,i)=>oklchHex(light?1.04-l:l,strength*[.035,.119,.138,.093,.024][i],h+arc*[1.18,1.29,.93,.51,.4][i]))
 return {...p,light,colors,inkColors,design:'plumes',lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}

const flightSurfaces=surfaces.filter(s=>s.nodes.every(n=>n.form!=='branches'&&!/\/(joukowski|glide)\//.test(n.form)))
export function plumes(seed,used,steer,reach=null,flight=false){
 if(reach!==null&&!['slope','fringe'].includes(reach))throw Error('Unknown pressure path')
 const r=rng(seed),palette=pigments(seed)
 const pick=pool=>pool[Math.floor(r()*pool.length)]
 const base=pick(source),strength=3.55+5.38*r(),size=r()
 const interval=reach?2.15*Math.pow(5,size):2.96+6.8*size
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

   const driver=params(base)
   if(base==='cells')Object.assign(driver,{siteCount:4+Math.floor(r()*17),distanceMode:r()<.5?'boundaries':'nearest'})
   else Object.assign(driver,{frequency:base==='fbm'?1+1.33*r():.62+1.6*r(),...(base==='fbm'?{octaves:2}:{})})
   const wash=add('normalize',{a:add(base,{},driver)})
   const lamp=source(take(flight?flightSurfaces:reach?surfaces:lamps))
   audit(nodes)
   // Let a large individual packet carry several brush marks. Keep
   // small packets sparse so that a dense area has breathing room.
   const packet=params('gabor')
   const carrierFrequency=reach?3.6+(1-size)*4.6+6*r():7+12*r()
   const packets=add('gabor',{driver:wash},{...packet,cellFrequency:interval,
    guideInfluence:steer?strength:0,carrierFrequency,orientation:r()*Math.PI*2,envelopeFalloff:2.54+r()*3.85})
   const ink=add('linearRemap',{a:packets},{inputMin:.355,inputMax:.666,outputMin:0,outputMax:1})
   const middle=reach==='fringe'
   const pressure=add('threshold',{a:middle?add('ridge',{a:wash}):wash},
    {amount:(middle?.535:.3)+r()*.25,sharpness:6+r()*9})
   const marks=add('multiply',{a:ink,b:pressure})
   const fine=add('glaze',{field:marks},{...params('glaze'),colors:palette.inkColors,baseAbsorption:.92,concentrationScale:.74},'color')
   const line=add('art',{color:fine},{seed},'art')
   const color=add('applyPalette',{field:wash},{colors:palette.colors},'color')
   const paper=add('art',{color},{seed:seed+1},'art')
   const surface=add('relief',{field:lamp},{...params('relief'),colors:palette.colors,ambient:.37,diffuse:.72,slopeStrength:2.1,specular:.16},'color')
   const light=add('art',{color:surface},{seed:seed+2},'art')
   const mask=add('constant',{},{value:1})
   function join(method,a,b,reverse,options){
    const t=params('hybrid/'+method)
    for(const key in t)if(key.includes('.')&&!key.startsWith(method+'.'))delete t[key]
    return add('hybrid/'+method,{a,b,mask},{...t,...options,reverse,stack:[],seed:seed+(reverse?4:3)},'art')
   }
   const litPaper=join('multiscale',line,paper,false,{amount:.32+.425*r(),'multiscale.blurRadius':.011+.024*r(),'multiscale.backgroundRadiusRatio':.67+.57*r()})
   join('shade',litPaper,light,true,{amount:.87,materialChannel:'luminance','shade.ambient':.55+.117*r(),'shade.diffuse':.68+.4*r(),'shade.geometryWeight':.78,'shade.blurRadius':.004})
   auditNested(nodes)
   const g=compile(nodes)
   const parts=g.graph.nodes

   parts.aa.genome.images[0].field.a.a.guideBoundary='clamp'
   parts.b.genome.images[0].normalBoundary='frame'
   if(reach){
    function frame(n){
     if(!n||typeof n!=='object')return
     if(n.symmetry?.mode.startsWith('mirror')&&n.symmetry.angle)n.symmetry.scalarBoundary='mirror'
     for(const v of Object.values(n))frame(v)
    }
    frame(parts.b.genome)
   }
   validateProgram(g)
   validateProgram(renderPrograms(g))
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:reach?'flock':'plumes',mode:reach??(steer?'guided':'level'),seed,base,strength,interval,parents,signals,
    structure:nodes.map(({form,inputs})=>({form,inputs})),forms:nodes.map(n=>n.form),material:'multiscale/shade',colorDesign:'plumes',
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+n.form))}
   for(const id of parents)used.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('Failed to locate donors')
}

export function plumeSet(steer){
 const used=new Set()
 return Array.from({length:64},(_,i)=>plumes(1227410000+i*8,used,steer))
}
export function flockSet(reach){
 const used=new Set()
 return Array.from({length:64},(_,i)=>plumes(1235730000+i*8,used,true,reach))
}

// On light paper, very small shading exponents turn nearly the entire
// surface white. Limit the gain without changing either pigment ramp.
export function grazingLight(g){
 if(g.lineage.experiment!=='flock')throw Error('Expected a flock')
 if(!g.colorPalette.light)return g
 const shade=g.graph.nodes.root.controls.shade
 shade.ambient*=.84
 shade.diffuse*=.66
 shade.shadingExponent=Math.max(.72,shade.shadingExponent)
 g.lineage.grazingLight=true
 validateProgram(g)
 validateProgram(renderPrograms(g))
 return g
}
export function paleSet(adjust){
 const used=new Set(),out=[]
 for(let seed=1235730000;out.length<64;seed+=8){
  if(!pigments(seed).light)continue
  const g=plumes(seed,used,true,out.length%2?'fringe':'slope')
  out.push(adjust?grazingLight(g):g)
 }
 return out
}
