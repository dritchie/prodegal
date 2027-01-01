// A keeper field supplies the attractors. Read the actual parent graph
// before deciding how much space to leave around its branches.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {context,geometryModel} from '../../dist/fields.js'
import {distanceTransform} from '../../dist/contour-ops.js'
import {rasterizeGeometry} from '../../dist/structures.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {combine,keeperChips,paint} from './islets.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'
const root='../../dist/atelier/runs/'
const rules=JSON.parse(fs.readFileSync(root+'references/forest.json')).flatMap((nodes,id)=>
 nodes.flatMap(({form,params},j)=>form==='branches'?[{id,j,params}]:[]))
const finish=['branches','distanceTransform','threshold','invert','linearRemap','add','contourBands','mix','applyPalette','relief','composite']
const chips=keeperChips().filter(c=>{
 if(c.nodes.some(n=>n.form.includes('joukowski')&&n.params.direction==='inverse'))return false
 try{audit([...c.nodes,...finish.map(form=>({form,inputs:{}}))])}catch{return false}
 return true
})
function readDriver(a,p){
 const nodes=[...a.nodes,{form:'applyPalette',inputs:{field:a.port},params:{colors:p.colors}}]
 nodes.push({form:'art',inputs:{color:(nodes.length-1)+'.color'},params:{seed:1}})
 return renderPrograms(compile(nodes)).images[0].field
}
export function branching({points,parents,segments}){
 if(!points?.length||points.length<20)return
 const kids=points.map(()=>[]),order=points.map(()=>1),length=points.map(()=>0)
 let forks=0,arms=0,perimeter=0
 for(let i=1;i<points.length;i++){
  kids[parents[i]].push(i)
  const [x,y]=points[i],[u,v]=points[parents[i]]
  length[i]=length[parents[i]]+Math.hypot(u-x,v-y)
  if(Math.min(x,y,1-x,1-y)<.01)perimeter++
 }
 for(let i=points.length-1;i>=0;i--){
  const sub=kids[i].map(k=>order[k]).sort((a,b)=>b-a)
  if(!sub.length)arms++
  if(sub.length>1)forks++
  if(sub.length)order[i]=sub[0]+Number(sub[0]===sub[1])
 }
 const span=[0,1].map(k=>{const x=points.map(p=>p[k]);return Math.max(...x)-Math.min(...x)})
 return {order:order[0],span,forks,arms,longest:Math.max(...length),perimeter,size:segments.length}
}
export function crown(a,rule,p,r,seed){
 const driver=readDriver(a,p),amount=.16+.344*r()
 const x=.04+.92*r(),y=.018+.067*r()
 const starts=[[x,y],[y,x],[1-y,x],[x,1-y],[.14+.72*r(),.17+.66*r()]]
 const [startX,startY]=starts[Math.floor(r()*starts.length)]
 const spread=.038+.106*r()
 const children=r()<.6?2:3
 for(let i=0;i<22;i++){
  const params={...rule,seed:seed+i+1,startX,startY,
   channel:'density',attractorCount:112+Math.floor(311*r()),attractionRadius:.21+.26*r(),
   removalDistance:.031+.04*r(),maxChildren:children,minForkSpacing:spread,
   maxPoints:65+Math.floor(173*r()),iterations:98,stepLength:.013+.017*r(),
   upwardBias:(startY-.5)*.24,branchVelocity:[0,0],flowInfluence:0,
   baseWidth:.0015+.003*r(),thicknessScale:.00085+.0029*r()}
  const tree=geometryModel({op:'branches',...params,driver},{...context(900),nativeResolution:true})
  const stats=branching(tree)
  if(!stats||stats.forks<3||stats.forks>36||stats.longest<.46||
     stats.perimeter>stats.size*.08||Math.min(...stats.span)<.295||
     Math.max(...stats.span)<.58||stats.order<3)continue
  const d=distanceTransform(rasterizeGeometry(tree,192),192).sort()
  const radius=Math.max(.0035,d[Math.floor(amount*d.length)])
  if(radius>.079)continue
  const fraction=d.findIndex(v=>v>radius)/d.length
  if(fraction>.54||fraction<.13)continue
  return {params,stats:{...stats,radius,fraction}}
 }
}
export function watershed(seed,used,gaps){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],p={...paint(seed),design:'watershed'}
 const available=chips.filter(c=>!used.has(c.id)),wide=available.filter(c=>c.broad>.55)
 const pool=rules.filter(c=>!used.has(c.id))
 for(let trial=0;trial<650;trial++){
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const a=pick(wide),b=pick(available),t=pick(pool)
  if(!a||!b||!t||new Set([a.id,b.id,t.id]).size!==3)continue
  const join=combine(a,b)
  if(!join)continue
  const settings=crown(a,t.params,p,r,seed)
  if(!settings)continue
  const {params,stats}=settings,{nodes,A,B}=join
  function add(form,inputs,params={},port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const tree=add('branches',{driver:A},params)
  const edge=add('distanceTransform',{a:tree},{threshold:.5})
  const opening=add('threshold',{a:edge},{amount:stats.radius,sharpness:240+729*r()})
  const mask=gaps?opening:add('invert',{a:opening})
  // The contours are unevenly spaced. The second field changes their
  // phase as well as the height of the colored surface between them.
  const spacing=8+27*r(),offset=.14+1.05*r()
  const drift=add('linearRemap',{a:B},{inputMin:b.mean,inputMax:b.mean+Math.max(b.sd,.115),
    outputMin:0,outputMax:offset/spacing})
  const high=add('add',{a:edge,b:drift})
  const bands=add('contourBands',{field:high},{lineFrequency:spacing,lineWidth:.098+.245*r(),lineSharpness:5+8*r()},'coverage')
  const height=add('mix',{a:B,b:bands},{amount:.13+.34*r()})
  const background=add('applyPalette',{field:A},{colors:p.colors},'color')
  const foreground=add('relief',{field:height},{colors:p.inkColors,light:r()*Math.PI*2,
   lightElevation:.65+.62*r(),ambient:.59+.186*r(),diffuse:.34+.27*r(),
   slopeStrength:1.08+2.08*r(),specular:.085+.085*r(),shininess:18+24*r()},'color')
  const color=add('composite',{background,foreground,mask},{opacity:1,blend:'normal'},'color')
  add('art',{color},{seed},'art')
  audit(nodes)
  const g=compile(nodes)
  g.images[1].normalBoundary='frame'
  g.colorPalette=p
  g.lineage={kind:'keeper-forest',experiment:'watershed',mode:gaps?'channels':'tree',seed,stats,offset,spacing,
   colorDesign:p.design,material:'relief',parents:[a.id,b.id,t.id],signals:[a,b,t].map(({id,j})=>({id,j})),
   forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([key,ref])=>nodes[parseInt(ref)].form+'>'+key+'>'+n.form))}
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  g.lineage.parents.forEach(id=>used.add(id))
  return g
 }
 throw Error('No branching ground for '+seed)
}
export function watershedSet(gaps){
 const used=new Set()
 return Array.from({length:64},(_,i)=>watershed(2015000000+71*i,used,gaps))
}
