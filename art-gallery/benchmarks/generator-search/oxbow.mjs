// Grow the paths between junctions, or the outline surrounding the entire
// branching structure. Sweep paper fibres along the same motion as the ink.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {combine,keeperChips,paint} from './islets.mjs'
import {crown} from './watershed.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'
const root='../../dist/atelier/runs/'
const trees=JSON.parse(fs.readFileSync(root+'references/forest.json')).flatMap((nodes,id)=>
 nodes.flatMap(({form,params},j)=>form==='branches'?[{id,j,params}]:[]))
const finish=['branches','isocontour','directionField','growth','traceFlow','linearRemap',
 'mix','applyPalette','glaze','composite','post/soften']
const chips=keeperChips().filter(c=>{
 if(c.nodes.some(n=>n.form.includes('joukowski')&&n.params.direction==='inverse'))return false
 try{audit([...c.nodes,...finish.map(form=>({form,inputs:{}}))])}catch{return false}
 return true
})
export function oxbow(seed,used,loops){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const p={...paint(seed),design:'oxbow'}
 const available=chips.filter(c=>!used.has(c.id)),wide=available.filter(c=>c.broad>.6)
 const pool=trees.filter(t=>!used.has(t.id))
 for(let attempt=0;attempt<640;attempt++){
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const a=pick(wide),b=pick(available),t=pick(pool)
  if(!a||!b||!t||new Set([a.id,b.id,t.id]).size!==3)continue
  const join=combine(a,b)
  if(!join)continue
  const result=crown(a,t.params,p,r,seed)
  if(!result||result.stats.size>162||result.stats.forks>23)continue
  const {params,stats}=result,{nodes,A,B}=join
  function add(form,inputs,params={},port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  // Direct segments end at the forks. In the other treatment only the
  // exterior contour moves, so a loop can leave its origin altogether.
  if(!loops)delete params.channel
  const tree=add('branches',{driver:A},params)
  const start=loops?add('isocontour',{a:tree},{isoLevel:.44,width:.002}):tree
  const flow=add('directionField',{field:A},{turns:(.09+.25*r())/Math.max(.12,a.sd),amount:.93},'velocity')
  const stride=3+Math.floor(6*r()),frames=7+Math.floor(13*r()),spacing=.0105+.007*r()
  const drift=.092+.19*r()
  const swept=add('growth',{initialContours:start,driver:B,flow},{seed:seed+96,iterations:stride*frames+1,
   channel:'density',subdivisionSpacing:spacing,neighborSpacing:.73*spacing,guideInfluence:.0025+.011*r(),
   repulsionRadius:.012+.008*r(),repulsionStrength:.085+.103*r(),springStrength:.303,
   flowInfluence:drift/(stride*frames),retainHistory:true,historyInterval:stride,strokeWidth:.002+.0036*r(),
   maxCurvePoints:432})
  const trace=add('traceFlow',{field:A,flow},{seed:seed+71,strokeCount:2510+Math.floor(3840*r()),
    steps:20+Math.floor(52*r()),strokeRadius:.51+.43*r(),strokeOpacity:.29+.38*r(),speedScale:.63+.54*r()},'coverage')
  const paper=add('mix',{a:A,b:trace},{amount:.26+.30*r()})
  const colorField=add('linearRemap',{a:B},{inputMin:b.mean-1.9*b.sd,inputMax:b.mean+1.9*b.sd,outputMin:.18,outputMax:1.02})
  const base=add('applyPalette',{field:paper},{colors:p.colors},'color')
  const ink=add('glaze',{field:colorField},{colors:p.inkColors,baseAbsorption:.8+.18*r(),concentrationScale:1.62+1.47*r()},'color')
  const color=add('composite',{foreground:ink,background:base,mask:swept},{opacity:.94+.06*r(),blend:'normal'},'color')
  const art=add('art',{color},{seed},'art')
  add('post/soften',{base:art},{blurRadius:1/900,secondaryRadius:1/900,blendAmount:.75},'art')
  audit(nodes)
  const g=compile(nodes)
  g.colorPalette=p
  g.lineage={kind:'keeper-forest',experiment:'oxbow',mode:loops?'outline':'joints',seed,stats,drift,stride,frames,
    colorDesign:p.design,material:'glaze',parents:[a.id,b.id,t.id],
    signals:[a,b,t].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([key,ref])=>nodes[parseInt(ref)].form+'>'+key+'>'+n.form))}
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  g.lineage.parents.forEach(id=>used.add(id))
  return g
 }
 throw Error('Missing oxbow inputs for '+seed)
}
export function oxbowSet(loops){
 const used=new Set()
 return Array.from({length:64},(_,i)=>oxbow(2035200000+179*i,used,loops))
}
