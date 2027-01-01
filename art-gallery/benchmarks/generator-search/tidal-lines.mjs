// The organization in saved 112, with only one trace and no nested
// reuse of it. Small currents run across a half-turn-symmetric coast.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {area} from './continent.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={julia:[],fluid:[],cells:[],gyroid:[],fracture:[],waves:[],gabor:[]}
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(!Object.hasOwn(pool,n.form))continue
 if(n.form!=='fracture'&&Object.keys(n.inputs).length)continue
 if(n.form==='julia'){
  const fill=area(n.params)
  if(fill>.012&&fill<.254)pool.julia.push({id,j,fill})
 }else pool[n.form].push({id,j})
}
function pigments(seed){
 const p=samplePalette((seed^0x581fb88b)>>>0).palette,z=p.latents
 const h=z[7],arc=(z[2]>.5?1:-1)*(.23+.21*z[6]),strength=z[4]<.105?.15:.73+.49*z[5]
 const colors=[],inkColors=[]
 for(let i=0;i<5;i++){
  colors.push(oklchHex([.082,.165,.228,.346,.49][i]+(z[3]-.5)*.07,strength*[.027,.038,.071,.118,.137][i],h+arc*[-.094,.02,.45,1.15,1.29][i]))
  inkColors.push(oklchHex([.287,.432,.644,.8,.938][i],strength*[.054,.116,.142,.164,.086][i],h+arc*[-.168,.032,.81,1.036,1.19][i]))
 }
 return {...p,design:'tidal',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function tidal(seed,used,steer,scatter=false){
 const r=rng(seed),nodes=[],parents=[],signals=[],p=pigments(seed)
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 function source(kind){
  const list=pool[kind].filter(s=>!used.has(s.id)&&!parents.includes(s.id))
  const s=list[Math.floor(r()*list.length)]
  if(!s)throw Error('Exhausted '+kind+' sources')
  parents.push(s.id);signals.push(s)
  return bank[s.id][s.j].params
 }
 const anchor=source('julia'),wind=source('fluid')
 const target=.064+.197*r()
 const viewScale=Math.max(2.36,Math.min(4.86,3*Math.sqrt(signals[0].fill/target)))
 const mass=add('julia',{},{...anchor,viewScale})
 const glow=add('threshold',{a:add('invert',{a:add('distanceTransform',{a:mass},{threshold:.61})})},{amount:1,sharpness:10+24*r()})
 const type=['waves','gyroid','gabor'][Math.floor(3*r())]
 const guide=add(type,{},source(type))
 const fissure=add('fracture',{driver:guide},{...source('fracture'),channel:'thickness',crackWidth:.002+.012*r(),iterations:100,guideInfluence:.89+.37*r()})
 const cells=add('cells',{},{...source('cells'),siteCount:6+Math.floor(14*r())})
 const micro=add('difference',{a:cells,b:fissure})
 const angle=2*Math.PI*r()
 const mapped=add('transform/hyperbolic/scalar',{a:micro},{view:'disk',angle,zoom:1.53+.64*r(),p:4+Math.floor(4*r()),q:5,boundary:'mirror',cx:0,cy:0})
 const water=add('fluid',{},{...wind,iterations:Math.min(wind.iterations,42)},'velocity')
 const force=.48+1.51*r()
 const flow=steer?add('add/vector',{a:water,b:add('curl',{field:glow},{amount:force},'velocity')}):water
 const stroke=add('traceFlow',{field:mapped,flow},{seed,strokeCount:2400+Math.floor(3900*r()),strokeRadius:.59+.49*r(),steps:46+Math.floor(64*r()),strokeOpacity:.44,speedScale:.74+.5*r()},'value')
 const t=.27+.27*r()
 const material={light:r(),lightElevation:.59+.26*r(),slopeStrength:3.8+5.1*r(),ambient:.49,diffuse:.51,specular:.077+.09*r(),shininess:29}
 let background,foreground,ink
 if(scatter){
  if(steer)throw Error('Use an independent current for the stipple study')
  // Use the flow for the paper. Only flecks of the Julia relief reach
  // the surface, with a soft change of tone surrounding each group.
  const [h,_,s,,,z]=p.latents
  const arc=(s<.5?-1:1)*(.28+.15*z),amount=p.latents[4]<.105?.18:.71+.48*p.latents[5]
  p.colors=[.084,.246,.428,.65,.873].map((l,i)=>oklchHex(l,amount*[.026,.071,.095,.131,.094][i],h+arc*[-.15,-.03,.71,.99,1.12][i]))
  p.inkColors=[.132,.458,.698,.848,.965].map((l,i)=>oklchHex(l,amount*[.04,.11,.128,.19,.068][i],h+arc*[.092,1.13,1.35,1.16,.93][i]))
  Object.assign(p,{lch:p.colors.map(hexLch),inkLch:p.inkColors.map(hexLch),ground:p.colors[0],groundLch:hexLch(p.colors[0])})
  const paper=add('mix',{a:stroke,b:glow},{amount:t})
  background=add('applyPalette',{field:paper},{colors:p.colors},'color')
  foreground=add('relief',{field:mass},{...material,colors:p.inkColors},'color')
  const density=add('linearRemap',{a:mass},{inputMin:.17,inputMax:.97,outputMin:0,outputMax:1})
  ink=add('stipplePattern',{field:density},{seed,dotCount:53500,dotOpacity:.89,radiusMin:.59,radiusRange:.61},'coverage')
 }else{
  ink=add('multiply',{a:stroke,b:add('linearRemap',{a:glow},{inputMin:0,inputMax:1,outputMin:t,outputMax:1})})
  background=add('relief',{field:mass},{...material,colors:p.colors},'color')
  foreground=add('applyPalette',{field:glow},{colors:p.inkColors},'color')
 }
 const color=add('composite',{foreground,background,mask:ink},{opacity:.83+.17*r(),blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 if(steer)g.images[2].mask.a.source.flow.b.flowBoundary='frame'
 g.images[scatter?1:0].normalBoundary='frame'
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'tidal',mode:scatter?'scatter':steer?'coast':'free',seed,parents,signals,type,force,material:'relief',colorDesign:'tidal',
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function tidalSet(steer,scatter=false){
 const used=new Set()
 return Array.from({length:64},(_,i)=>tidal(961000000+i,used,steer,scatter))
}
