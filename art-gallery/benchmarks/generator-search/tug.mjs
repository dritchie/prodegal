// Join two keeper fragments at the level of motion, before a single pen
// draws. One fragment attracts a mark, the other turns it sideways.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))

const forces={gradient:[],curl:[]}
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(!Object.hasOwn(forces,n.form))continue
 const prev=parseInt(n.inputs.field),source=g[prev]
 if(!source||Object.keys(source.inputs).length)continue
 if(!['julia','cells','gyroid','ridged','waves','fbm','fluid','deposition','gabor','physarum','flame','reaction'].includes(source.form))continue
 const channel=n.inputs.field.split('.')[1]
 forces[n.form].push({id,j,prev,channel,form:source.form})
}
function anatomy({real,imaginary,escapeRadius,iterations}){
 // Measure population at two escape times. Long surviving nodes
 // delineate the spine. Reject broad flat plateaus and dust.
 const n=72
 let early=0,late=0,solid=0
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  let a=3*((x+.5)/n-.5),b=3*((y+.5)/n-.5),t=0
  while(t<iterations&&a*a+b*b<escapeRadius*escapeRadius){
   const next=a*a-b*b+real;b=2*a*b+imaginary;a=next;t++
  }
  early+=t>=9;late+=t>=21;solid+=t===iterations
 }
 return [early,late,solid].map(k=>k/(n*n))
}

// None of the pilot study's anchors qualify as new evidence. Hide
// every source of Julia pull that could have been used there.
const pilot=new Set(forces.gradient.filter(s=>s.form==='julia').map(s=>s.id))
const spines=[]
for(const [id,g] of bank.entries())for(const [j,t] of g.entries()){
 if(t.form!=='julia'||Object.keys(t.inputs).length||pilot.has(id))continue
 const anatomyAt=anatomy(t.params)
 const [early,late,solid]=anatomyAt
 if(early>.058&&late>.026&&late<.22&&solid<.035)spines.push({id,j,prev:j,form:'julia',channel:'field',anatomyAt})
}
function dyes(seed,split){
 const p=samplePalette((seed^0xfa42b6)>>>0).palette,z=p.latents
 const turn=z[2]>.5?1:-1,h=z[8],k=h+turn*(.149+.296*z[5]),pale=z[7]<.235
 const strength=z[4]<.09?.09:.51+.57*z[9]
 const colors=[],inkColors=[]
 for(let i=0;i<5;i++){
  colors.push(oklchHex((pale?[.966,.89,.826,.729,.611]:[.097,.18,.158,.263,.361])[i],strength*(.043+.029*i),h+turn*.029*i))
  inkColors.push(oklchHex((pale?[.49,.365,.193,.422,.61]:[.22,.46,.634,.817,.95])[i],strength*[.09,.184,.181,.162,.05][i],k+turn*[-.066,.014,.12,.101,.21][i]))
 }
 if(split){
  // Keep each stop's measured lightness and chroma. Let the lighted
  // field pass through the ground hue before the high lights turn.
  const arc=turn*(.277+.15*z[3])
  for(const [i,color] of inkColors.entries()){
   const [l,c]=hexLch(color)
   inkColors[i]=oklchHex(l,c,h+arc*[-.08,.043,.93,1.07,1.18][i])
  }
 }
 return {...p,design:'tug',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0]),pale}
}
export function tug(seed,used,cross,split=false,fine=false){
 const r=rng(seed),pick=l=>l[Math.floor(l.length*r())],nodes=[],signals=[],parents=[]
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 function fragment(kind){
  const candidates=fine&&kind==='gradient'?spines:forces[kind]
  const s=pick(candidates.filter(m=>!used.has(m.id)&&!parents.includes(m.id)&&!signals.some(t=>t.form===m.form)
   &&(!fine||kind!=='curl'||!['flame','reaction','deposition'].includes(m.form))
   &&(kind!=='gradient'||['cells','gyroid','waves','fbm','ridged','julia','fluid'].includes(m.form))))
  if(!s)throw Error('No independent '+kind)
  const {id,prev,form,channel}=s
  parents.push(id);signals.push(s)
  const q={...bank[id][prev].params}
  if(kind==='gradient'){
   const scale=.43+.64*r()
   if(form==='cells')q.siteCount=5+Math.floor(scale*18)
   if(form==='gyroid')q.frequency=4+scale*6
   if(form==='waves')Object.assign(q,{radialFrequency:scale*2.62,planeFrequency:scale*2.4})
   if(form==='fbm'||form==='ridged')Object.assign(q,{frequency:scale*4.42,octaves:3})
   if(form==='julia')q.viewScale=2.3+.93*scale
  }
  return add(form,{},q,channel)
 }
 const p=dyes(seed,split),a=fragment('gradient'),b=fragment('curl')
 const warp=pick(['bend','taper','twist'])
 const body=add('deform/'+warp,{a},{boundary:'mirror',seed,cx:(r()-.5)*.63,cy:(r()-.5)*.63,angle:r(),amount:.143+.42*r(),reverse:r()<.5})
 const ratio=.512+1.01*r(),norm=cross?Math.hypot(1,ratio):1
 const pull=add('gradient',{field:body},{amount:.87/norm},'velocity')
 const flow=cross?add('add/vector',{a:pull,b:add('curl',{field:b},{amount:.87*ratio/norm},'velocity')}):pull
 const pigment=add('mix',{a:body,b},{amount:.34+.31*r()})
 const ink=add('traceFlow',{field:pigment,flow},{seed,strokeCount:Math.floor(3800+5700*r()),strokeRadius:.59+.77*r(),
  steps:Math.floor(25+62*r()),strokeOpacity:.32+.43*r(),speedScale:.71+.46*r()},'coverage')
 const background=add('applyPalette',{field:body},{colors:p.colors},'color')
 const foreground=add('relief',{field:pigment},{colors:p.inkColors,light:r(),slopeStrength:7.1+10*r(),ambient:p.pale?.44:.276,
  lightElevation:.31+.37*r(),specular:.18+.36*r(),diffuse:.71+.23*r(),shininess:21+26*r()},'color')
 const color=add('composite',{foreground,background,mask:ink},{opacity:.85+.15*r(),blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 const v=g.images[2].mask.source.flow
 for(const f of (cross?[v.a,v.b]:[v]))f.flowBoundary='frame'
 g.images[1].normalBoundary='frame'
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'tug',mode:fine?(split?'chromatic':cross?'spine':'isolate'):split?'split':cross?'cross':'pull',seed,parents,signals,warp,ratio,
  type:signals[0].form,grain:signals[1].form,material:'relief',colorDesign:'tug',forms:nodes.map(n=>n.form),
  edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function tugSet(cross,split=false,fine=false){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{if(!fine&&i%16===0)used.clear();return tug((fine?916000000:909000000)+i,used,cross,split,fine)})
}

