// Offer a branch to the reaction as its initial pigment or its food.
// Exchanging the two inputs leaves the drawing surface and brush fixed.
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
const finish=['branches','threshold','reaction','directionField','curl','mix/vector','traceFlow',
 'linearRemap','multiply','applyPalette','relief','composite']
const chips=keeperChips().filter(c=>{
 if(c.nodes.some(n=>n.form.includes('joukowski')&&n.params.direction==='inverse'))return false
 try{audit([...c.nodes,...finish.map(form=>({form,inputs:{}}))])}catch{return false}
 return true
})
export function dendrite(seed,used,feed){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const p={...paint(seed),design:'dendrite'}
 const available=chips.filter(c=>!used.has(c.id)),wide=available.filter(c=>c.broad>.53)
 const pool=trees.filter(t=>!used.has(t.id))
 for(let attempt=0;attempt<670;attempt++){
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const a=pick(wide),b=pick(available),t=pick(pool)
  if(!a||!b||!t||new Set([a.id,b.id,t.id]).size!==3)continue
  const join=combine(a,b)
  if(!join)continue
  const q=Float32Array.from(b.layout).sort(),level=q[Math.floor((.59+.245*r())*q.length)]
  if(level<.02||level>.96||q[3490]-level<.05||level-q[290]<.059)continue
  const result=crown(a,t.params,p,r,seed)
  if(!result)continue
  const {params,stats}=result,{nodes,A,B}=join
  function add(form,inputs,params={},port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  // Read the density itself, keeping the natural taper of every limb.
  const tree=add('branches',{driver:A},params)
  const islands=add('threshold',{a:B},{amount:level,sharpness:12/b.sd})
  const [feedRate,killRate]=pick([[.0367,.063],[.022,.051],[.026,.055],[.042,.061],[.03,.062]])
  const water=add('reaction',{seedField:feed?islands:tree,feedField:feed?tree:islands},{
   seed:seed+80,feedRate,killRate,iterations:126+Math.floor(325*r()),feedInfluence:.014+.017*r(),
   seedBase:.01,seedStrength:.39,seedDepletion:1.52})
  // Tangents follow the moving front. A second velocity carries strokes
  // across flatter areas, so the fine drawing continues through the shadows.
  const current=add('directionField',{field:A},{turns:(.15+.27*r())/Math.max(.121,a.sd),amount:.91},'velocity')
  const tangent=add('curl',{field:water},{amount:.92},'velocity')
  const flow=add('mix/vector',{a:current,b:tangent},{amount:.51+.34*r()})
  const brush=add('traceFlow',{field:water,flow},{seed:seed+215,strokeCount:2840+Math.floor(4260*r()),
    steps:29+Math.floor(65*r()),strokeRadius:.49+.42*r(),strokeOpacity:.37+.37*r(),speedScale:.56+.59*r()},'coverage')
  const texture=add('linearRemap',{a:brush},{inputMin:0,inputMax:1,outputMin:.23+.28*r(),outputMax:1})
  const mask=add('multiply',{a:water,b:texture})
  const paper=add('applyPalette',{field:A},{colors:p.colors},'color')
  const dye=add('relief',{field:water},{colors:p.inkColors,light:r()*Math.PI*2,
    lightElevation:.72+.44*r(),ambient:.62+.174*r(),diffuse:.33+.21*r(),
    slopeStrength:1.12+2.24*r(),specular:.055+.074*r(),shininess:20+19*r()},'color')
  const color=add('composite',{background:paper,foreground:dye,mask},{opacity:1,blend:'normal'},'color')
  add('art',{color},{seed},'art')
  audit(nodes)
  const g=compile(nodes)
  g.images[1].normalBoundary='frame'
  g.colorPalette=p
  g.lineage={kind:'keeper-forest',experiment:'dendrite',mode:feed?'feed':'origin',seed,
    stats,feedRate,killRate,colorDesign:p.design,material:'relief',parents:[a.id,b.id,t.id],
    signals:[a,b,t].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([key,ref])=>nodes[parseInt(ref)].form+'>'+key+'>'+n.form))}
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  g.lineage.parents.forEach(id=>used.add(id))
  return g
 }
 throw Error('Missing dendrite inputs for '+seed)
}
export function dendriteSet(feed){
 const used=new Set()
 return Array.from({length:64},(_,i)=>dendrite(2025000000+481*i,used,feed))
}
