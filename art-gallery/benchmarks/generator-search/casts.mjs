// Carve a height field from the signed distance to an irregular silhouette.
// Independent grain changes the surface, while the distance sets its volume.
import {rng} from '../../dist/engine.js'
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'

// cells consumes phase and angle before its site coordinates. Separate
// sites enough to leave breathing space, occasionally allowing a close pair.
function placeSites(r,count){
 let best,score=Infinity
 for(let i=0;i<80;i++){
  const seed=Math.floor(r()*2147483647),s=rng(seed)
  s();s()
  const sites=Array.from({length:count},()=>[s(),s()])
  let cost=r()*.06
  for(const [j,[x,y]] of sites.entries()){
   cost+=2*Math.max(0,.15-Math.min(x,y,1-x,1-y))
   for(const [u,v] of sites.slice(0,j))cost+=Math.max(0,.38-Math.hypot(x-u,y-v))
  }
  if(cost<score){best={seed,sites};score=cost}
 }
 return best
}
export function cast(seed,broad,signals,used,mode){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const palette=samplePalette((seed^0x53a9c271)>>>0).palette
 const carriers=broad.filter(d=>!used.has(d.id)&&d.broad>.79)
 const textures=signals.filter(d=>!used.has(d.id)&&d.sd>.06&&d.broad>.28&&d.broad<.94)
 const count=2+Math.floor(3*r()),sites=placeSites(r,count)
 const fraction=.105+.20*r()
 const material=mode==='rim'&&r()<.6?'iridescent':'relief'
 const glow=mode==='rim'||r()<.21
 let last
 for(let trial=0;trial<1200;trial++){
  const a=pick(carriers),b=pick(textures)
  if(!a||!b||a.id===b.id)continue
  const nodes=[]
  function emit(form,inputs,params={},out='field'){
   nodes.push({form,inputs,params})
   return (nodes.length-1)+'.'+out
  }
  function graft(p){
   const start=nodes.length,ref=x=>x.replace(/^\d+/,i=>Number(i)+start)
   for(const n of p.nodes)emit(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,x])=>[k,ref(x)])),n.params)
   return ref(p.port)
  }
  const sitesField=emit('cells',{},{seed:sites.seed,siteCount:count,distanceMode:'nearest'})
  const contour=emit('mix',{a:sitesField,b:graft(a)},{amount:.22+.29*r()})
  const dist=emit('distanceTransform',{a:contour},{threshold:.25})
  let height=emit('threshold',{a:dist},{amount:.03,sharpness:80})
  if(mode==='rim')height=emit('ridge',{a:height})
  if(mode==='steps'){
   height=emit('contourBands',{field:height},{lineFrequency:2+Math.floor(4*r()),lineWidth:.3+.34*r(),lineSharpness:6},'coverage')
   height=emit('invert',{a:height})
  }
  const floor=.66+.31*r()
  const grain=emit('linearRemap',{a:graft(b)},{inputMin:b.mean-2*b.sd,inputMax:b.mean+2*b.sd,outputMin:floor,outputMax:1})
  const surface=emit('multiply',{a:height,b:grain})
  const colors=mode!=='rim'&&r()<.32?[...palette.colors].reverse():palette.colors
  const params=material==='relief'?{light:r(),slopeStrength:3+r()*7,lightElevation:.33+.44*r(),ambient:.28+.29*r(),diffuse:.68,specular:.12+.31*r(),shininess:8+r()*18}:
   {slopeStrength:4+r()*4,baseThickness:120+r()*100,thicknessRange:300+r()*400}
  let color=emit(material,{field:surface},{...params,colors},'color')
  if(glow)color=emit('stage/bloom',{base:color},{threshold:.63,highlightGain:1.6,blurRadius:.011+.013*r(),secondaryRadius:.02,intensity:.38+.46*r()},'color')
  emit('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'cast',mode,seed,sites:sites.sites,fraction,
    parents:[a.id,b.id],signals:[a,b].map(({id,j})=>({id,j})),
    forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   used.add(a.id);used.add(b.id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No compatible relief fields')
}

function get(node,op){
 if(!node||typeof node!=='object')return
 if(node.op===op)return node
 for(const child of Object.values(node)){
  const match=get(child,op)
  if(match)return match
 }
}
export function fitCast(g){
 const ctx={...context(900),nativeResolution:true}
 const raw=g.images[0].field
 const dist=get(renderPrograms(g).images[0].field,'distanceTransform')
 const values=field(dist.a,ctx).slice().sort()
 // The low side of the division has positive signed distance.
 const level=values[Math.floor(values.length*g.lineage.fraction)]
 get(raw,'distanceTransform').threshold=dist.threshold=Math.max(.001,Math.min(.999,level))
 const d=field(dist,ctx).slice().sort()
 const depth=Math.max(.014,d[Math.floor(d.length*.997)])
 const rim=g.lineage.mode==='rim'
 const amount=depth*(rim?.18:.39),sharpness=(rim?14:8)/depth
 Object.assign(get(raw,'threshold'),{amount,sharpness})
 g.lineage.depth=depth
 validateProgram(g);assertDistinctBlends(g)
 return g
}
