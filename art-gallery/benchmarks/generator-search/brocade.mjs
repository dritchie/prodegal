// One physical tile, one unbroken cut. Compare repeating the complete
// picture with moving the identical wallpaper map below the upper motif.
import {rng} from '../../dist/engine.js'
import {spatialMap} from '../../dist/spatial-transforms.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {paint,keeperChips,combine} from './islets.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'
const pool=keeperChips().filter(t=>{
 if(t.nodes.some(n=>n.form.includes('/joukowski/')||n.form==='mix/vector'||n.form.startsWith('artworkChannel')))return false
 try{audit([...t.nodes,{form:'transform/wallpaper/scalar',inputs:{}}])}catch{return false}
 return true
})
// Estimate the part of a chip that the group actually uses. Angles,
// scale and phase affect which sliver gets to occupy the whole picture.
export function sampleCell(mapping){
 const f=spatialMap({mode:'wallpaper',...mapping}),idx=[]
 for(let j=0;j<44;j++)for(let i=0;i<44;i++){
  const [x,y]=f((i+.5)/44-.5,(j+.5)/44-.5)
  const at=q=>Math.max(0,Math.min(59,Math.floor((q+.5)*60)))
  idx.push(at(y)*60+at(x))
 }
 return idx
}
function mark(t,idx,fraction){
 const values=Float32Array.from(t.layout).sort()
 const level=values[Math.floor((1-fraction)*3600)],span=values[3456]-values[144]
 const area=t.layout.filter(v=>v>level).length/3600
 const local=idx.filter(i=>t.layout[i]>level).length/idx.length
 if(span<.119||level<.051||level>.928||Math.abs(area-fraction)>.033||local<.127||local>.72)return
 let perimeter=0
 for(const [i,x] of t.layout.entries()){
  if(i%60&&x>level!==(t.layout[i-1]>level))perimeter++
  if(i>=60&&x>level!==(t.layout[i-60]>level))perimeter++
 }
 return {level,span,area,local,perimeter}
}
export function brocade(seed,used,whole){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const p={...paint(seed),design:'brocade'}
 const mapping={angle:Math.PI*r(),cx:.23*(r()-.5),cy:.23*(r()-.5),zoom:1,boundary:'mirror',
  group:pick(['p4g','p3m1','p6m']),frequency:1.01+2.28*r()**1.7}
 const idx=sampleCell(mapping),fraction=.213+.29*r()
 const free=pool.filter(t=>!used.has(t.id)),wide=free.filter(t=>t.broad>.53)
 for(let attempt=0;attempt<1600;attempt++){
  const a=pick(free),b=pick(wide)
  if(!a||!b||a.id===b.id||a.nodes.length+b.nodes.length<3)continue
  const graph=combine(a,b)
  if(!graph)continue
  const cut=mark(b,idx,fraction)
  if(!cut)continue
  const values=Float32Array.from(idx,i=>a.layout[i]).sort()
  const lo=values[115],hi=values.at(-116),span=hi-lo
  if(span<.073)continue
  const {nodes,A,B}=graph
  const add=(form,inputs,params,port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const body=add('linearRemap',{a:A},{inputMin:lo-.18*span,inputMax:hi+.18*span,outputMin:.047,outputMax:.96})
  const field=whole?body:add('transform/wallpaper/scalar',{a:body},mapping)
  const mask=add('threshold',{a:B},{amount:cut.level,sharpness:(20+73*r())/cut.span})
  const lines=add('contourBands',{field:B},{lineFrequency:(4+11*r())/cut.span,lineWidth:.17+.32*r(),lineSharpness:4+r()*6},'coverage')
  const ink=add('mix',{a:B,b:lines},{amount:.221+.284*r()})
  const background=add('relief',{field},{colors:p.colors,light:6.283*r(),lightElevation:.59+.57*r(),slopeStrength:1+1.87*r(),
   ambient:.55+.17*r(),diffuse:.59+.2*r(),specular:.023+.096*r(),shininess:16+27*r()},'color')
  const foreground=add('applyPalette',{field:ink},{colors:p.inkColors},'color')
  const color=add('composite',{background,foreground,mask},{blend:'normal',opacity:1},'color')
  const base=add('art',{color},{seed},'art')
  if(whole)add('post/transform/wallpaper',{base},mapping,'art')
  audit(nodes)
  const g=compile(nodes)
  g.images[0].normalBoundary='frame'
  g.colorPalette=p
  g.lineage={kind:'keeper-forest',experiment:'brocade',seed,mode:whole?'entire':'ground',mapping,lo,hi,cut,
    parents:[a.id,b.id],signals:[a,b].map(({id,j})=>({id,j})),colorDesign:p.design,material:'relief',
    forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,s])=>nodes[parseInt(s)].form+'>'+k+'>'+n.form))}
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  for(const id of g.lineage.parents)used.add(id)
  return g
 }
 throw Error('No eligible motif for '+seed+', pool '+free.length)
}
export function brocadeSet(whole){
 const used=new Set()
 return Array.from({length:64},(_,i)=>brocade(1880000000+167*i,used,whole))
}
