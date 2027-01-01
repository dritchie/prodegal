// A branch skeleton is a place to grow matter, not the visible mark.
// Let the erosion follow the material of that one body. As in the saved
// Hellgate pieces, discontinuous planes coexist with a much slower field.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {field,context} from '../../dist/fields.js'
import {samplePalette,hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'

const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={}
for(const [id,g] of bank.entries())for(const [j,{form,params,inputs}] of g.entries()){
 if(!Object.keys(inputs).length||form==='fracture')(pool[form]??=[]).push({id,j,params,form})
}
function pigment(seed){
 const p=samplePalette((seed^0x293baf27)>>>0).palette,z=p.latents
 const h=z[0],turn=z[1]<.5?-1:1,j=h+turn*(.252+.186*z[2]),pale=z[3]<.28
 const chroma=z[11]<.072?.085:.73+.48*z[6]
 const colors=[],inkColors=[]
 for(let i=0;i<5;i++){
  const t=i/4,w=.138+.056*z[5]+t*(.185+.1*z[7])
  colors.push(oklchHex(pale?1.067-w:w,chroma*(.036+.066*t),h-.078*turn*t))
  // A short, high-value accent falls on just one band of the stone.
  const v=[.34,.56,.87,.64,.395][i]
  inkColors.push(oklchHex(pale?1.02-v:v,chroma*(i===2?.076:.152),j+turn*(i===2?.127*z[9]:.074*t)))
 }
 return {...p,design:'shale',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function shale(seed,used,erode,extend=false,squared=false){
 const r=rng(seed),pick=a=>a[Math.floor(a.length*r())],parents=[],signals=[],nodes=[]
 function donor(type){
  const t=pick(pool[type].filter(t=>!used.has(t.id)&&!parents.includes(t.id)&&(type!=='fbm'||t.params.basis==='perlin')))
  parents.push(t.id);signals.push({id:t.id,j:t.j})
  return {...t.params}
 }
 function add(form,inputs,params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const p=pigment(seed)
 const air=add('fbm',{},{...donor('fbm'),frequency:.86+r()*2.12,octaves:pick([3,4,6]),persistence:.36+.18*r()})
 const axis=r()*Math.PI*2,span=.28+4.68*r(),extent=.095+.115*r()
 const x=.5-.115*Math.cos(axis)+.18*(r()-.5),y=.5-.115*Math.sin(axis)+.18*(r()-.5)
 const w=extent*(.31+r()*.67),h=extent*(.31+r()*.67)
 const path=add('fracture',{driver:air},{...donor('fracture'),seed,channel:'density',
  startMinX:x-w,startMaxX:x+w,startMinY:y-h,startMaxY:y+h,initialAngleMin:axis+2*Math.PI-span/2,initialAngleMax:axis+2*Math.PI+span/2,
  initialCracks:2+Math.floor(6*r()),iterations:24+Math.floor(22*r()),stepLength:.0078+.0047*r(),
  crackWidth:.0029+.002*r(),branchProbability:.027+.073*r(),guideInfluence:.16+1.39*r(),turnRange:.049+.49*r()})
 const reach=add('distanceTransform',{a:path},{threshold:.32})
 const type=pick(['cells','cells','waves','gyroid','ridged']),facet=donor(type)
 if(type==='cells')facet.siteCount=16+Math.floor(34*r())
 if(type==='waves')Object.assign(facet,{planeFrequency:1.8+r()*4.3,radialFrequency:1.5+r()*3.1})
 if(type==='ridged'||type==='gyroid')facet.frequency=1.41+r()*2.48
 const plane=add('terrace',{a:add(type,{},facet)},{levels:4+Math.floor(r()*7)})
 const grain=pick(['deposition','gabor','ridged','gyroid','physarum','waves'].filter(f=>f!==type))
 const tex=add(grain,{},donor(grain))
 const stone=add('difference',{a:plane,b:tex})
 // A sharp V in the distance exposes the skeleton through the paint.
 // Flatten its minimum. Both sockets use one shared distance value.
 const spanScale=squared?.106:1
 const profile=squared?add('multiply',{a:reach,b:reach}):reach
 const strength=(.124+.201*r())*spanScale
 const height=erode?add('add',{a:profile,b:add('linearRemap',{a:stone},{outputMin:0,outputMax:strength})}):reach
 const cut=add('threshold',{a:height},{amount:0,sharpness:(69+216*r())/spanScale})
 const mask=add('invert',{a:cut})
 // Carry the terraces through the quiet ground. Use the same realization
 // of the plane in the erosion and in the air surrounding the figure.
 const distance=extend?add('mix',{a:air,b:plane},{amount:.24+.33*rng(seed^0x99f175)()}):air
 const background=add('applyPalette',{field:distance},{colors:p.colors},'color')
 const foreground=add('relief',{field:stone},{colors:p.inkColors,light:r()*Math.PI*2,slopeStrength:1.34+3.72*r(),
  lightElevation:.73+.59*r(),ambient:.57+.25*r(),diffuse:.29+.21*r(),specular:.071+.195*r(),shininess:14+33*r()},'color')
 const color=add('composite',{foreground,background,mask},{opacity:.78+.2*r(),blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images.find(i=>i.treatment==='relief').normalBoundary='frame'
 // Calibrate the two silhouettes to the same coverage before either is
 // rendered. No image scores or candidate selection enter the comparison.
 const gate=g.images[2].mask.a,share=.076+.132*r()
 const values=field(gate.a,{...context(192),nativeResolution:true}).slice().sort()
 gate.amount=values[Math.floor(values.length*share)]
 if(!Number.isFinite(gate.amount)||gate.amount>.8)throw Error('no body '+seed)
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'shale',mode:squared?'squared':extend?'extended':erode?'eroded':'intact',seed,parents,signals,type,grain,share,material:'relief',colorDesign:'shale',
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function shaleSet(erode,extend=false,squared=false){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return shale(768000000+i,used,erode,extend,squared)
 })
}
