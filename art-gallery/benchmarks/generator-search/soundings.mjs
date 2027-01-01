// One source sets a group of islands, another turns the tree toward them.
// Make the fine brush follow distance from either the islands or the tree.
import {rng} from '../../dist/engine.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {paint,combine,keeperChips} from './islets.mjs'
import {groups} from './mass-plan.mjs'
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const allowed=keeperChips().filter(t=>t.nodes.every(n=>!['branches','curl','invert','mix/vector','add/vector'].includes(n.form)&&!n.form.includes('/joukowski/')))
const charts=allowed.filter(t=>t.broad>.59)
function describe(t,coverage){
 const s=t.layout.slice().sort((a,b)=>a-b)
 const level=s[Math.floor((1-coverage)*s.length)]
 const span=s[3312]-s[288]
 if(!(level>.025&&level<.97&&span>.13))return
 const {parts,fill}=groups(t.layout,level)
 if(!parts.length||fill<.15||fill>.48||parts[0].size<.036)return
 const lead=parts[0]
 // Find the active point nearest its centroid, which can
 // itself fall outside a bent band or in the hole of a ring.
 let start,dist=Infinity
 for(const [i,v] of t.layout.entries()){
  if(v<=level)continue
  const x=(i%60+.5)/60,y=(Math.floor(i/60)+.5)/60
  const d=(x-lead.x)**2+(y-lead.y)**2
  if(d<dist){start=[x,y];dist=d}
 }
 return {level,span,start,components:parts.length,largest:lead.size,fill,rim:lead.rim}
}
export function soundingChart(seed,used){
 const r=rng(seed),available=charts.filter(s=>!used.has(s.id))
 const target=.185+.254*r()
 for(let j=0;j<400;j++){
  const site=available[Math.floor(r()*available.length)]
  if(!site)break
  const plan=describe(site,target)
  if(plan)return {site,plan}
 }
 throw Error('No connected regions available')
}
export function soundings(seed,used,model,tree){
 const {site:b,plan}=model
 const r=rng(seed),p={...paint(seed),design:'soundings'}
 const pool=allowed.filter(a=>!used.has(a.id)&&a.id!==b.id)
 for(let j=0;j<400;j++){
  const a=pool[Math.floor(r()*pool.length)]
  if(!a||a.nodes.length+b.nodes.length<3)continue
  const graph=combine(a,b)
  if(!graph)continue
  const {A,B,nodes}=graph
  function add(form,inputs,params,port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const {start,level,span,components,largest}=plan
  const count=99+Math.floor(146*r()),length=.013+.016*r()
  const width=clamp(.42*Math.sqrt(largest)/(1+Math.sqrt(count)*.25),.023,.097)
  const turn=.56+1.3*r(),force=.45+1.14*r(),speed=.57+.42*r()
  let boundary=B
  if(tree){
   // Random attractors are accepted near the contour. Values below
   // -0.18 turn the branch operator's minimum acceptance rate off.
   const guide=add('linearRemap',{a:B},{inputMin:level-span*.19,inputMax:level+span*.06,outputMin:-.21,outputMax:1})
   const flow=add('directionField',{field:A},{turns:turn,amount:1},'velocity')
   boundary=add('branches',{driver:guide,flow},{seed,startX:start[0],startY:start[1],
    attractorCount:445+Math.min(480,components*48),iterations:106,stepLength:length,
    maxPoints:count,removalDistance:.032,attractionRadius:components>2?.39:.3,
    baseWidth:.003,thicknessScale:.00091,flowInfluence:force,
    minForkSpacing:.041,maxChildren:3,upwardBias:0,attractorDensity:.5,branchVelocity:[0,0],channel:'density'})
  }
  const d=add('distanceTransform',{a:boundary},{threshold:tree?.35:level})
  const mask=add('invert',{a:add('threshold',{a:d},{amount:tree?width:0,sharpness:(3.1+3*r())/width})},{})
  const tangent=add('curl',{field:d},{amount:speed},'velocity')
  const strokes=add('traceFlow',{field:B,flow:tangent},{seed:seed+1,strokeCount:2180+Math.floor(r()*1800),
   steps:48+Math.floor(50*r()),strokeRadius:.69+.46*r(),strokeOpacity:.46+.29*r(),speedScale:.62+.54*r()},'coverage')
  const ink=add('mix',{a:B,b:strokes},{amount:.38+.26*r()})
  const background=add('relief',{field:A},{colors:p.colors,light:6.28*r(),lightElevation:.62+.42*r(),
   ambient:.56+.18*r(),slopeStrength:.74+2.1*r(),diffuse:.57,specular:.073+.104*r(),shininess:21},'color')
  const foreground=add('applyPalette',{field:ink},{colors:p.inkColors},'color')
  const color=add('composite',{background,foreground,mask},{blend:'normal',opacity:1},'color')
  add('art',{color},{seed},'art')
  audit(nodes)
  const g=compile(nodes)
  g.images[0].normalBoundary='frame'
  g.colorPalette=p
  g.lineage={kind:'keeper-forest',experiment:'soundings',mode:tree?'tree':'shore',seed,plan,width,
   signals:[a,b].map(({id,j})=>({id,j})),parents:[a.id,b.id],material:'relief',colorDesign:p.design,forms:nodes.map(n=>n.form),
   edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  used.add(a.id);used.add(b.id)
  return g
 }
 throw Error('No compatible ground')
}

// Every 64 visits, deal a fresh permutation of unique subjects. Try
// the second row if an earlier construction on this page reserved the
// first choice. A disjoint fallback is still required on crowded pages.
const deck=[...new Map(charts.map(t=>[t.id,t])).values()]
export function coast(key,used){
 const visit=Math.floor(key/2),seat=visit%64,epoch=Math.floor(visit/64)
 const shuffle=rng(1710000000+epoch),pool=deck.slice()
 for(let i=pool.length-1;i>0;i--){
  const j=Math.floor((i+1)*shuffle())
  ;[pool[i],pool[j]]=[pool[j],pool[i]]
 }
 const seed=1705000000+65*key,r=rng(seed^0x27a41872)
 const target=.185+.254*r()
 for(let row=0;row<pool.length+2;row++){
  const idx=row===0?seat:row===1?seat+64:(seat+(row-1))%pool.length
  const site=pool[idx]
  if(!site||used.has(site.id))continue
  for(const coverage of [target,.225,.381,.291]){
   const plan=describe(site,coverage)
   if(!plan)continue
   const g=soundings(seed,used,{site,plan},false)
   g.lineage.deal={epoch,seat,row,coverage}
   return g
  }
 }
 throw Error('No free subject on page '+key)
}
// Experimental deal. The same subject can be offered by either of
// the first two rows only once in 65 visits, even across a wrap.
// When both are reserved or unsuitable, visit the other 128 without
// replacement. Step 32 is coprime to 65.
const rotation=deck.slice()
{
 const shuffle=rng(1738300099)
 for(let i=rotation.length-1;i>0;i--){
  const j=Math.floor((i+1)*shuffle())
  ;[rotation[i],rotation[j]]=[rotation[j],rotation[i]]
 }
}
export function selvedge(key,used){
 if(rotation.length!==130)throw Error('Unexpected source count')
 const visit=Math.floor(key/2),seat=visit%130
 const seed=1705000000+65*key,r=rng(seed^0x27a41872)
 const target=.185+.254*r()
 for(let row=0;row<130;row++){
  const idx=(seat+Math.floor(row/2)*32%65+(row%2)*65)%130
  const site=rotation[idx]
  if(used.has(site.id))continue
  for(const coverage of [target,.225,.381,.291]){
   const plan=describe(site,coverage)
   if(!plan)continue
   const g=soundings(seed,used,{site,plan},false)
   g.lineage.deal={epoch:Math.floor(visit/130),seat,row,coverage,index:idx,cycle:130}
   return g
  }
 }
 throw Error('No free subject in cycle '+key)
}
export function soundingSet(tree){
 const used=new Set(),all=[]
 for(let i=0;i<32;i++){
  const plan=soundingChart(1695000000+131*i,used)
  for(let j=0;j<2;j++)all.push(soundings(1696000000+131*i+53*j,used,plan,tree))
 }
 return all
}
