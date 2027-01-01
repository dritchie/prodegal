// Fill a keeper's positive or negative space with maximal disjoint disks.
// The disks are construction guides. Each contracts the whole arrangement
// into its own space, with an orientation taken from the local field.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {distanceTransform} from '../../dist/contour-ops.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const layouts=read('layouts')
const blocked=new Set(['artworkChannel','growth','isocontour','flame','distanceTransform','threshold','linearRemap','ridge','invert','mix','traceFlow'])
const grounds=read('signals').filter(s=>s.sd>.055&&s.broad>.68&&s.nodes.length<=5&&s.nodes.every(n=>!blocked.has(n.form)))
function pack(a,r){
 const f=a.layout,low=r()<.5,level=[...f].sort((a,b)=>a-b)[Math.floor(1400+r()*800)]
 const h=distanceTransform(f,60,level)
 if(!low)for(let k=0;k<h.length;k++)h[k]*=-1
 const disks=[],n=4+Math.floor(r()*9)
 for(let j=0;j<n;j++){
  let reach=.031,best
  for(let y=2;y<58;y++)for(let x=2;x<58;x++){
   const k=x+60*y,u=(x+.5)/60,v=(y+.5)/60
   const radius=Math.min(u,1-u,v,1-v,h[k])
   if(radius>reach){
    reach=radius
    best={x:u-.5,y:v-.5,radius,angle:Math.atan2(f[k+120]-f[k-120],f[k+2]-f[k-2])}
   }
  }
  if(!best)break
  disks.push(best)
  for(let k=0;k<h.length;k++)h[k]=Math.min(h[k],Math.hypot((k%60+.5)/60-.5-best.x,(Math.floor(k/60)+.5)/60-.5-best.y)-reach)
 }
 if(disks.length<4||disks[0].radius<.128||disks[0].radius>.32||disks[0].radius<1.65*disks.at(-1).radius)return
 return {disks,level,low}
}
export function pockets(seed,seen,shells){
 const r=rng(seed),pick=xs=>xs[Math.floor(xs.length*r())]
 const pool=layouts.filter(x=>!seen.has(x.id)),bases=grounds.filter(x=>!seen.has(x.id))
 const palette=tideColors(seed),material=pick(['relief','applyPalette','glaze','applyPalette'])
 let last
 for(let attempt=0;attempt<320;attempt++){
  const a=pick(pool),b=pick(bases)
  if(!a||!b||a.id===b.id)continue
  const guide=pack(a,r)
  if(!guide)continue
  const {disks}=guide,spin=2*Math.PI*r(),gain=1.82+r()*.43
  const transforms=disks.map(({x,y,radius,angle})=>({x,y,angle:angle+spin,scale:radius*gain,variation:0}))
  const nodes=structuredClone(b.nodes)
  function add(form,inputs,params={},port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const paper=add('linearRemap',{a:b.port},{inputMin:b.mean-2.5*b.sd,inputMax:b.mean+2.5*b.sd,outputMin:.05,outputMax:.95})
  const points=add('flame',{},{seed,transforms,transformCount:disks.length,samplesPerPixel:5,burnIn:100,viewScale:1})
  const dist=add('distanceTransform',{a:points},{threshold:.006})
  const radius=.017+(.022+.16/disks.length)*r()
  const edge=add('threshold',{a:dist},{amount:radius,sharpness:(3+5*r())/radius})
  const figure=add(shells?'ridge':'invert',{a:edge})
  const field=add('mix',{a:paper,b:figure},{amount:.71+.18*r()})
  const shading=material==='relief'?{light:r(),lightElevation:.6,slopeStrength:2.3,ambient:.52,diffuse:.56,specular:.2,shininess:15}:{}
  const color=add(material,{field},{colors:palette.colors,...shading},'color')
  add('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   const p=g.images[0]
   p.field.b.a.a.a.orbitGrid=900
   if(material==='relief')p.normalBoundary='frame'
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'pockets',seed,material,mode:shells?'shells':'bodies',colorDesign:'tides',guide,radius,
    parents:[a.id,b.id],signals:[a,b].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   validateProgram(g)
   assertDistinctBlends(g)
   for(const id of g.lineage.parents)seen.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No suitable packing')
}
export function pocketBatch(shells){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>pockets(263000000+i,seen,shells))
}

