// A single transported surface, lit once. Its measured light is also
// a probability field for particles of a second pigment.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {evaluateArtworkChannel} from '../../dist/hybrid-renderer.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={}
for(const [id,g] of bank.entries())for(const [j,t] of g.entries()){
 if(!Object.keys(t.inputs).length)(pool[t.form]??=[]).push({id,j,params:t.params})
}
function colorsFor(seed){
 const p=samplePalette((seed^0x65cc8135)>>>0).palette,z=p.latents
 const h=z[0],turn=z[1]>.5?1:-1,arc=turn*(.147+.29*z[2]),pale=z[4]<.19
 const colors=[],inkColors=[],chroma=z[10]<.077?.05:.65+.55*z[6]
 const L=pale?[.95,.8,.9,.64,.34]:[.126,.295,.196,.443,.64]
 for(let i=0;i<5;i++){
  const t=i/4
  colors.push(oklchHex(L[i]+(z[5]-.5)*.07,chroma*[.054,.123,.073,.18,.153][i],h+arc*[0,.14,.46,.91,1][i]))
  inkColors.push(oklchHex(pale?.31-.15*t:.78+.2*t,chroma*(.14-.063*t),h+arc+turn*(.12*z[8]-.07*t)))
 }
 return {...p,design:'embers',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0]),pale}
}
export function embers(seed,used,directed){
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
 const type=pick(['gyroid','ridged','waves','cells','cells','waves','gyroid','ridged'])
 const shape=donor(type)
 if(type==='cells'){
  shape.siteCount=5+Math.floor(26*r())
  shape.distanceMode=pick(['nearest','boundaries','boundaries'])
 }else if(type==='waves'){
  Object.assign(shape,{radialFrequency:1.47+3.36*r(),planeFrequency:1.87+2.47*r(),modulation:.25+.41*r()})
 }else{
  shape.frequency=1.14+2.85*r()
  if(type==='ridged')Object.assign(shape,{octaves:2,persistence:.24+.21*r()})
 }
 const body=add(type,{},shape)
 const grain=pick(['gabor','physarum','deposition','fbm','reaction','julia'])
 const detail=add(grain,{},donor(grain))
 const relief=add('mix',{a:body,b:detail},{amount:.085+.275*r()})
 const f=donor('fluid')
 const flow=add('fluid',{},{...f,vortexCount:3+Math.floor(r()*7),iterations:Math.min(f.iterations,32)},'velocity')
 // Backtrace once. No branch retains the unmoved fields or a second warp.
 const height=add('deform/flow',{a:relief,flow},{boundary:'mirror',amount:.51+.44*r(),integrationDistance:13+26*r(),integrationSteps:7})
 const background=add('relief',{field:height},{colors:p.colors,light:r(),slopeStrength:5.8+10*r(),
  lightElevation:.405+.238*r(),ambient:p.pale?.68:.26+.17*r(),diffuse:p.pale?.41:.64+.27*r(),
  shininess:23+42*r(),specular:p.pale?.12:.23+.39*r()},'color')
 const foreground=add('applyPalette',{field:height},{colors:p.inkColors},'color')
 const target=.012+.051*r(),sharpness=50+50*r()
 const light=background.replace('.color','.luminance')
 const density=directed?add('threshold',{a:p.pale?add('invert',{a:light}):light},{amount:0,sharpness}):add('constant',{},{value:target})
 const mask=add('stipplePattern',{field:density},{seed,dotCount:Math.floor(4700+7400*r()),dotOpacity:.76+.24*r(),radiusMin:.62+.38*r(),radiusRange:.86+1.18*r()},'coverage')
 const color=add('composite',{foreground,background,mask},{opacity:.8+.2*r(),blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 const lightSource=g.images.find(i=>i.treatment==='relief')
 lightSource.normalBoundary='frame'
 if(directed){
  // The pattern consumes a 192 field even for 900px renders. Match
  // expected dot density on precisely that grid, independent of color.
  const gate=g.images[2].mask.source.field
  const src=p.pale?gate.a.a:gate.a
  const ref=src.artwork.images[0]
  ref.normalBoundary='frame'
  if(JSON.stringify(lightSource)!==JSON.stringify(ref))throw Error('Divergent shading')
  const values=evaluateArtworkChannel(src.artwork,src.channel,192,{nativeResolution:true})
  let lo=-1,hi=2
  for(let i=0;i<18;i++){
   const m=(lo+hi)/2
   let sum=0
   for(const x of values)sum+=1/(1+Math.exp(-sharpness*((p.pale?1-x:x)-m)))
   if(sum>target*values.length)lo=m
   else hi=m
  }
  gate.amount=(lo+hi)/2
 }
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'embers',mode:directed?'lit':'scattered',seed,parents,signals,type,grain,target,material:'relief',colorDesign:'embers',
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function emberSet(directed,worker){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  // The donor stream is identical on all workers. Calibrate the light
  // only for the positions this worker will actually render.
  return embers(870000000+i,used,directed&&(worker===undefined||i%3===+worker))
 })
}
