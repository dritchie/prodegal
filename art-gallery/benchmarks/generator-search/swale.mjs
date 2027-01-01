// Can a single field control every strand and both ink and paper?
// Compare even paint with a lit, continuously variable ink surface.
import {rng} from '../../dist/engine.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {keeperChips,paint} from './islets.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'
const finish=['constant','threshold','directionField','traceFlow','linearRemap','applyPalette','relief','composite']
const chips=keeperChips().filter(c=>{
 if(c.broad<.49||c.sd<.084||c.nodes.some(n=>n.form.includes('joukowski')&&n.params.direction==='inverse'))return false
 try{audit([...c.nodes,...finish.map(form=>({form,inputs:{}}))])}catch{return false}
 return true
})
export function swale(seed,used,tint){
 const r=rng(seed),p={...paint(seed),design:'swale'}
 const available=chips.filter(c=>!used.has(c.id))
 const src=available[Math.floor(r()*available.length)]
 if(!src)throw Error('No broad field for Swale')
 const nodes=src.nodes.slice(),ground=src.port
 function add(form,inputs,params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const turns=(.16+.325*r())/Math.max(src.sd,.11)
 const current=add('directionField',{field:ground},{turns,amount:.193+.32*r()},'velocity')
 const brush=add('traceFlow',{field:ground,flow:current},{seed:seed+91,strokeCount:2980+Math.floor(4750*r()),
    steps:31+Math.floor(60*r()),strokeRadius:.44+.55*r(),strokeOpacity:.37+.35*r(),speedScale:.65+.57*r()},'coverage')
 const mask=add('linearRemap',{a:brush},{inputMin:0,inputMax:1,outputMin:.046+.073*r(),outputMax:.53+.29*r()})
 const paper=add('applyPalette',{field:ground},{colors:p.colors},'color')
 const value=tint?add('threshold',{a:ground},{amount:src.mean,sharpness:1.38/src.sd}):add('constant',{},{value:.5})
 const ink=add('relief',{field:value},{colors:p.inkColors,light:r()*Math.PI*2,lightElevation:.73+.41*r(),
  ambient:.67+.12*r(),diffuse:.315+.206*r(),slopeStrength:.7+.99*r(),specular:.055+.06*r(),shininess:24},'color')
 const color=add('composite',{background:paper,foreground:ink,mask},{opacity:1,blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[1].normalBoundary='frame'
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'swale',mode:tint?'lit':'flat',seed,turns,
  colorDesign:p.design,material:'relief',parents:[src.id],signals:[{id:src.id,j:src.j}],
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([key,ref])=>nodes[parseInt(ref)].form+'>'+key+'>'+n.form))}
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 used.add(src.id)
 return g
}
export function swaleSet(tint){
 const used=new Set()
 return Array.from({length:64},(_,i)=>swale(2041800000+419*i,used,tint))
}
