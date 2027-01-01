// Branch joints anchor curves. Move their interiors and paint their history.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {geometry} from '../../dist/structures.js'
import {segmentContours} from '../../dist/contour-ops.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={}
for(const [id,g] of bank.entries())for(const [j,t] of g.entries()){
 if(['growth','fracture'].includes(t.form)||!Object.keys(t.inputs).length)(pool[t.form]??=[]).push({id,j,params:t.params})
}
function colorsFor(seed){
 const p=samplePalette((seed^0x184d926)>>>0).palette,z=p.latents
 const h=z[0],turn=z[1]>.5?1:-1,arc=turn*(.157+.25*z[2]),pale=z[4]<.38
 const colors=[],inkColors=[],s=z[10]<.075?.07:.78+.43*z[6]
 for(let i=0;i<5;i++){
  const t=i/4
  const l=pale?.891+.08*z[8]-.21*t:.1+.053*z[8]+.197*t
  colors.push(oklchHex(l,s*(.021+.086*t),h+arc*.41*t))
  inkColors.push(oklchHex((pale?[.44,.33,.145,.47,.66]:[.34,.49,.73,.54,.952])[i],s*[.106,.21,.082,.191,.084][i],h+arc*[.09,.54,1.09,1,.67][i]))
 }
 return {...p,design:'tension',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0]),pale}
}
// Look at the actual vertex graph before growing. Two or more long
// strokes, and enough room for each to swing around its fixed ends.
function scaffold(r,params){
 const angle=r()*Math.PI*2,opening=.23+6*r()
 for(let attempt=0;attempt<120;attempt++){
  const p={...params,seed:Math.floor(2e9*r()),initialCracks:2+Math.floor(5*r()),iterations:38+Math.floor(44*r()),
   stepLength:.009+.004*r(),turnRange:.038+.293*r(),branchProbability:.012+.034*r(),maxTips:18,
   startMinX:.08+.23*r(),startMaxX:.67+.25*r(),startMinY:.09+.19*r(),startMaxY:.7+.2*r(),
   initialAngleMin:angle,initialAngleMax:angle+opening}
  delete p.channel
  const {segments}=geometry({op:'fracture',...p})
  const total=segments.length*p.stepLength
  if(total<1.63||total>4.85)continue
  const lengths=segmentContours(segments).map(c=>(c.points.length-1)*p.stepLength).sort((a,b)=>b-a)
  if(!(lengths[0]>.33&&lengths[1]>.173)||lengths.length>33)continue
  const width=[0,1].map(i=>{
   const pts=segments.map(s=>s.a[i])
   return Math.max(...pts)-Math.min(...pts)
  })
  if(Math.min(...width)>.32&&Math.max(...width)>.61)return {p,total,lengths}
 }
 throw Error('Missing structure')
}
export function tension(seed,used,turning,envelope=false,print=false){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const parents=[],signals=[],nodes=[]
 function donor(form){
  const t=pick(pool[form].filter(t=>!used.has(t.id)&&!parents.includes(t.id)))
  if(!t)throw Error('Exhausted '+form)
  parents.push(t.id);signals.push({id:t.id,j:t.j})
  return {...t.params}
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const p=colorsFor(seed)
 const type=pick(['gyroid','cells','fbm','waves','ridged']),q=donor(type)
 if(type==='cells')q.siteCount=5+Math.floor(15*r())
 else if(type==='waves')Object.assign(q,{planeFrequency:1.3+2*r(),radialFrequency:1.28+2*r()})
 else q.frequency=1.1+2.7*r()
 const guide=add(type,{},q)
 const {p:structure,total,lengths}=scaffold(r,donor('fracture'))
 const start=add('fracture',{},structure)
 const angle=Math.PI*2*r(),turns=.49+1.21*r()
 const spacing=.0093+.011*r()
 const step=3+Math.floor(r()*7)
 const velocity=turning?{flow:add('directionField',{field:guide},{turns,amount:1},'velocity')}:{}
 const lines=add('growth',{initialContours:start,driver:guide,...velocity},{...donor('growth'),seed,iterations:step*(5+Math.floor(10*r()))+1,channel:envelope?'density':'age',
  retainHistory:true,historyInterval:step,subdivisionSpacing:spacing,maxCurvePoints:318,neighborSpacing:spacing*.65,guideInfluence:.002+.011*r(),
  repulsionRadius:.013+.009*r(),repulsionStrength:.074+.136*r(),strokeWidth:.004+.0025*r(),springStrength:.31,
  flowInfluence:.0021+.0036*r(),growthVelocity:[Math.cos(angle),Math.sin(angle)]})
 const grain=pick(['gabor','deposition','physarum','flame','reaction'])
 const detail=add(grain,{},donor(grain))
 const air=add('mix',{a:guide,b:detail},{amount:.28+.48*r()})
 let paper=air
 if(print){
  // Fibres in the paper follow the same vector field that strains
  // the drawing. A single trace supplies the flecks of light.
  const jitter=rng(seed^0x5053e)
  const trace=add('traceFlow',{field:air,flow:velocity.flow},{seed,strokeCount:Math.floor(2750+4910*jitter()),steps:Math.floor(19+31*jitter()),strokeOpacity:.29+.26*jitter(),strokeRadius:.52+.39*jitter(),speedScale:.43+.59*jitter()},'coverage')
  paper=add('add',{a:add('multiply',{a:air,b:air}),b:add('linearRemap',{a:trace},{inputMin:0,inputMax:1,outputMin:0,outputMax:.35+.36*jitter()})})
 }
 const background=add('applyPalette',{field:paper},{colors:p.colors},'color')
 // Give each pixel a smooth clock based on distance from the very
 // fracture consumed by growth. Feed only the line coverage to the mask.
 let dye=lines
 if(envelope){
  const {flowInfluence,iterations}=nodes[parseInt(lines)].params
  const span=Math.min(.22,Math.max(.068,flowInfluence*iterations*.77))
  const distance=add('distanceTransform',{a:start},{threshold:.38})
  dye=add('threshold',{a:distance},{amount:.39*span,sharpness:6.7/span})
 }
 const foreground=add('glaze',{field:dye},{colors:p.inkColors,baseAbsorption:.77+.23*r(),concentrationScale:1.56+1.37*r()},'color')
 const mask=envelope?lines:add('threshold',{a:lines},{amount:.132,sharpness:25})
 const color=add('composite',{foreground,background,mask},{opacity:.91+.09*r(),blend:'normal'},'color')
 const base=add('art',{color},{seed},'art')
 if(print)add('post/soften',{base},{blurRadius:1/900,secondaryRadius:1/900,blendAmount:.84},'art')
 audit(nodes)
 const g=compile(nodes)
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'tension',mode:print?'print':envelope?'distance':turning?'local':'steady',seed,parents,signals,type,grain,total,lengths,
  material:'glaze',colorDesign:'tension',forms:nodes.map(n=>n.form),
  edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function tensionSet(turning,envelope=false,print=false){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return tension(890000000+i,used,turning,envelope,print)
 })
}
