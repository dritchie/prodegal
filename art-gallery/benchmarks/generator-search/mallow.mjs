// Light from a second keeper reaches the ink through a shape mask.
// Either keep its contours rigid or carry them in the current of the paper.
import {graded} from './sorrel.mjs'
import fs from 'node:fs'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {rng} from '../../dist/engine.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {keeperChips,paint} from './islets.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'
const bases=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const lights=bases.flatMap((nodes,id)=>nodes.flatMap(({form,params},j)=>
 form==='shapes'&&params.profile!=='soft'&&params.coordinateScale?[{id,j,params}]:[]))
const finish=['shapes','advect','mix','threshold','directionField','traceFlow','linearRemap','applyPalette','relief','composite']
const chips=keeperChips().filter(c=>{
 if(c.broad<.43||c.sd<.084||c.nodes.some(n=>n.form.includes('joukowski')&&n.params.direction==='inverse'))return false
 try{audit([...c.nodes,...finish.map(form=>({form,inputs:{}}))])}catch{return false}
 return true
})
const reliefChips=chips.filter(c=>{
 try{audit([...c.nodes,...[...finish,'difference'].map(form=>({form,inputs:{}}))])}catch{return false}
 return true
})
export function mallow(seed,used,carried,depth=null){
 const cut=depth==='cut'
 const r=rng(seed),p={...paint(seed),design:'mallow'}
 const z=p.latents,h=z[0],arc=(.222+.205*z[7])*(z[6]>.5?1:-1)
 const gain=(z[11]<.085?.125:.66+.42*z[2])
 const tint=(v,c,a)=>oklchHex(v,gain*c,h+arc*a)
 p.colors=[.036,.086,.147,.236,.341].map((v,i)=>tint(v+.054*z[3],.044+.016*i,-.19+i*.092))
 p.inkColors=[.225,.412,.62,.786,.93].map((v,i)=>tint(v-.041*z[4],[.075,.11,.158,.133,.086][i],.65+i*.16))
 p.light=false
 p.ground=p.colors[0];p.accent=p.inkColors[3]
 p.lch=p.colors.map(hexLch);p.inkLch=p.inkColors.map(hexLch)
 p.groundLch=hexLch(p.ground);p.accentLch=hexLch(p.accent)
 const available=(depth?reliefChips:chips).filter(c=>!used.has(c.id))
 const src=available[Math.floor(r()*available.length)]
 if(!src)throw Error('Missing paper source')
 const free=lights.filter(l=>!used.has(l.id)&&l.id!==src.id)
 const light=free[Math.floor(r()*free.length)]
 if(!light)throw Error('Missing light source')
 const nodes=src.nodes.slice(),ground=src.port
 function add(form,inputs,params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const turns=(.16+.325*r())/Math.max(src.sd,.11)
 const current=add('directionField',{field:ground},{turns,amount:.61+.45*r()},'velocity')
 const brush=add('traceFlow',{field:ground,flow:current},{seed:seed+91,strokeCount:2980+Math.floor(4750*r()),
    steps:31+Math.floor(60*r()),strokeRadius:.44+.55*r(),strokeOpacity:.37+.35*r(),speedScale:.65+.57*r()},'coverage')
 const window=add('shapes',{},light.params)
 const steps=10+Math.floor(13*r()),stepSize=.65+.53*r()
 const aperture=carried?add('advect',{a:window,flow:current},{steps,stepSize}):window
 const pooled=cut?brush:add('mix',{a:brush,b:aperture},{amount:.43+.29*r()})
 const mask=add('linearRemap',{a:pooled},{inputMin:0,inputMax:1,outputMin:.017,outputMax:.995})
 const threshold={amount:src.mean,sharpness:1.38/src.sd}
 if(depth)Object.assign(p,graded(paint(seed),src.layout,threshold),{design:'burdock'})
 const paper=add('applyPalette',{field:ground},{colors:p.colors},'color')
 // Light the surface according to its distance in value from the moving
 // shape. Each variant reads the carried shape in exactly one place.
 const clay=cut?add('difference',{a:ground,b:aperture}):ground
 const value=add('threshold',{a:clay},threshold)
 // Keep the illumination parameters identical in both versions.
 if(cut)r()
 const ink=add('relief',{field:value},{colors:p.inkColors,light:r()*Math.PI*2,lightElevation:.73+.41*r(),
  ambient:.67+.12*r(),diffuse:.315+.206*r(),slopeStrength:.7+.99*r(),specular:.055+.06*r(),shininess:24},'color')
 const color=add('composite',{background:paper,foreground:ink,mask},{opacity:1,blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[1].normalBoundary='frame'
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:depth?'burdock':'mallow',mode:depth??(carried?'moving':'fixed'),seed,turns,steps,stepSize,shape:light.params.shape,profile:light.params.profile,
  colorDesign:p.design,material:'relief',parents:[src.id,light.id],signals:[{id:src.id,j:src.j},{id:light.id,j:light.j}],
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([key,ref])=>nodes[parseInt(ref)].form+'>'+key+'>'+n.form))}
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 used.add(src.id);used.add(light.id)
 return g
}
export function mallowSet(carried){
 const used=new Set()
 return Array.from({length:64},(_,i)=>mallow(2069800000+373*i,used,carried))
}
