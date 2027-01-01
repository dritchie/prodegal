// Pair disjoint keeper subgraphs. Let either the upper field alone or
// both fields define the opening. Use physical distance from that opening
// to set the register of lines, even when the scalar has very steep edges.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const dir='../../dist/atelier/runs/references/'
const signals=JSON.parse(fs.readFileSync(dir+'signals.json'))
const caps=[]
const reserved=['threshold','distanceTransform','add','mix','linearRemap','directionField','traceFlow','contourBands','hatching']
for(const [i,s] of signals.entries()){
 if(!(s.sd>.052&&s.mean>.055&&s.mean<.92&&s.broad>.12)||s.nodes.some(n=>reserved.includes(n.form)))continue
 const {id,j,layout}=JSON.parse(fs.readFileSync(dir+'scalars-v2/'+i+'.json'))
 if(id!==s.id||j!==s.j||layout.length!==3600)throw Error('Missing original signal')
 caps.push({...s,layout})
}
export function paint(seed){
 const p=samplePalette((seed^0x54bcb9d9)>>>0).palette,z=p.latents
 const light=z[5]>.706,h=z[0],arc=(z[6]>.5?-1:1)*(.256+.167*z[7])
 const c=z[11]<.077?.157:.79+.46*z[2]
 const stop=(l,a,hue)=>oklchHex(light?1.052-l:l,a*c,h+arc*hue)
 const colors=[.097,.186,.286,.38,.502].map((l,i)=>stop(l+z[3]*.037,[.042,.073,.087,.118,.133][i],[-.43,-.16,0,.16,.29][i]))
 const inkColors=[.193,.407,.632,.829,.944].map((l,i)=>stop(l-z[4]*.039,[.076,.142,.175,.138,.07][i],[.47,.83,1,1.14,1.49][i]))
 return {...p,design:'islets',light,colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),
  ground:colors[0],accent:inkColors[3],groundLch:hexLch(colors[0])}
}
function window(values,fraction){
 const sorted=Float32Array.from(values).sort()
 const q=p=>sorted[Math.floor(3600*p)]
 const level=q(1-fraction),span=q(.92)-q(.08)
 if(span<.075||level-q(.05)<.023||q(.95)-level<.023)return
 let area=0,cuts=0
 for(let i=0;i<3600;i++){
  const inside=values[i]>=level
  if(inside)area++
  if(i%60&&inside!==(values[i-1]>=level))cuts++
  if(i>=60&&inside!==(values[i-60]>=level))cuts++
 }
 if(Math.abs(area/3600-fraction)>.042)return
 return {level,span,area:area/3600,cuts}
}
export function combine(a,b){
 const nodes=[]
 function copy(s){
  const base=nodes.length
  const offset=t=>t.replace(/^\d+/,n=>String(+n+base))
  for(const n of s.nodes)nodes.push({...n,inputs:Object.fromEntries(Object.entries(n.inputs).map(([k,x])=>[k,offset(x)]))})
  return offset(s.port)
 }
 const A=copy(a),B=copy(b)
 // Reserve the finishing operation by its canonical key before
 // accepting any donor pair. mix/vector and scalar mix share that key.
 try{audit([...nodes,{form:'mix',inputs:{}}])}catch{return}
 return {nodes,A,B}
}
export const keeperChips=()=>caps.slice()
export function islets(seed,used,linked,integrated=false){
 const r=rng(seed),pick=a=>a[Math.floor(a.length*r())],p=paint(seed)
 const free=caps.filter(s=>!used.has(s.id)&&(!integrated||!s.nodes.some(n=>n.form.includes('/joukowski/')&&n.params.direction==='inverse'))),wide=free.filter(s=>s.broad>.59)
 if(!wide.length)throw Error('No available keeper ground')
 const fraction=.18+.303*r(),strength=.58+.71*r()
 for(let attempt=0;attempt<1200;attempt++){
  const a=pick(free),b=pick(wide)
  if(a.id===b.id||a.nodes.length+b.nodes.length<3)continue
  const graph=combine(a,b)
  if(!graph)continue
  const {nodes,A,B}=graph
  const gain=b.sd*strength/a.sd
  const crossing=b.layout.map((v,i)=>v+gain*(a.layout[i]-a.mean))
  const single=window(b.layout,fraction),both=window(crossing,fraction)
  if(!single||!both)continue
  // Connect simple outlines, keep fragmented fields intact. Alternate
  // the two readings at intermediate perimeter lengths.
  if(integrated)linked=single.cuts<268||(single.cuts<512&&seed%4===0)
  const {level,span,area,cuts}=linked?both:single
  function add(form,inputs,params,port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  // The control uses precisely zero contribution from the lower chip.
  const scale=linked?gain:0
  const relief=integrated&&!linked?null:add('linearRemap',{a:A},{inputMin:a.mean,inputMax:a.mean+1,outputMin:0,outputMax:scale})
  const body=relief===null?B:add('add',{a:B,b:relief},{})
  const mask=add('threshold',{a:body},{amount:level,sharpness:(17+48*r())/span})
  const step=add('distanceTransform',{a:mask},{threshold:.5})
  let detail
  // Use the same pen on both sides. A long perimeter leaves little
  // room for repeated contours. Change to strokes in the small coves.
  const mode=single.cuts<268?'outline':single.cuts<512?'hatch':'brush'
  if(mode==='brush'){
   const flow=add('directionField',{field:step},{amount:.73+.39*r(),turns:1.36+5.2*r()},'velocity')
   detail=add('traceFlow',{field:B,flow},{seed:seed+3,strokeCount:1700+Math.floor(1770*r()),
    steps:39+Math.floor(63*r()),strokeOpacity:.51+.31*r(),strokeRadius:.62+.58*r(),speedScale:.41+.67*r()},'coverage')
  }else if(mode==='hatch'){
   detail=add('hatching',{field:step},{lineFrequency:21+59*r(),lineWidth:.18+.26*r(),lineSharpness:4+8*r(),
    hatchSlope:.45+1.24*r(),baseCoverage:.05+.13*r()},'coverage')
  }else detail=add('contourBands',{field:step},{lineFrequency:27+53*r(),lineWidth:.19+.27*r(),lineSharpness:5+8*r()},'coverage')
  const ink=add('mix',{a:B,b:detail},{amount:.246+.31*r()})
  const background=add('relief',{field:A},{colors:p.colors,light:6.28*r(),lightElevation:.53+.68*r(),
   slopeStrength:1.15+2.17*r(),ambient:.54+.13*r(),diffuse:.51+.23*r(),specular:.053+.129*r(),shininess:12+19*r()},'color')
  const foreground=add('applyPalette',{field:ink},{colors:p.inkColors},'color')
  const color=add('composite',{background,foreground,mask},{blend:'normal',opacity:.99},'color')
  add('art',{color},{seed},'art')
  audit(nodes)
  const g=compile(nodes)
  g.images[0].normalBoundary='frame'
  const parents=[a.id,b.id]
  g.colorPalette=p
  g.lineage={kind:'keeper-forest',experiment:'islets',seed,mode,linked,area,cuts,fraction,single,both,scale,parents,
   signals:[a,b].map(({id,j})=>({id,j})),material:'relief',colorDesign:p.design,forms:nodes.map(n=>n.form),
   edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  parents.forEach(id=>used.add(id))
  return g
 }
 throw Error('No compatible pairing '+seed+' with '+free.length+' remaining')
}
export function isletSet(linked){
 const used=new Set()
 return Array.from({length:64},(_,i)=>islets(1594000000+i*173,used,linked))
}
