// RedGold Continent starts with an advected silhouette and stepped
// ridges. Compare carrying the depth through the motion with measuring
// it anew on the moving shoreline. Each program has just one trajectory.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {mineralColors} from './ore.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest')
const collect=key=>bank.flatMap((g,id)=>g.flatMap(({form,params},j)=>form===key?[{id,j,params}]:[]))
const waters=collect('fluid'),lights=collect('relief'),stone=collect('ridged')
const avoid=new Set(['fluid','advect','invert','distanceTransform','ridged','threshold','terrace','linearRemap','multiply','growth','artworkChannel','reaction','flame','traceFlow'])
const sources=read('signals').filter(s=>s.sd>.036&&s.nodes.length<=5&&s.nodes.every(n=>!avoid.has(n.form)))
const layouts=read('layouts').flatMap(t=>{
 const q=sources.find(s=>s.id===t.id&&s.j===t.j)
 return q?[{...q,layout:t.layout,sorted:Float64Array.from(t.layout).sort()}]:[]
})
function placement(a,r){
 // Work from archived block means of native fields. Prefer several
 // unequal islands with quiet water. Never select between painted draws.
 const pick=Math.floor((.55+.29*r())*3600),level=a.sorted[pick]
 const cells=Uint8Array.from(a.layout,x=>x>=level),areas=[]
 let margin=0,total=0
 for(let i=0;i<3600;i++){
  if(!cells[i])continue
  cells[i]=0
  const todo=[i]
  function add(j){if(cells[j]){cells[j]=0;todo.push(j)}}
  for(const j of todo){
   total++
   if(j%60===0||j%60===59||j<60||j>=3540)margin++
   if(j%60)add(j-1)
   if(j%60!==59)add(j+1)
   add(j-60);add(j+60)
  }
  if(todo.length>16)areas.push(todo.length)
 }
 areas.sort((a,b)=>b-a)
 if(total<490||total>1630||margin>114||areas.length<2||areas.length>10||areas[0]<190||areas[0]<1.28*areas[1]||areas[1]<48)return
 if(areas[0]+areas[1]<total*.38)return
 return {level,margin,total,areas}
}
export function shoal(seed,used,after,resolve=false){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],free=a=>a.filter(t=>!used.has(t.id))
 const fields=free(layouts),currents=free(waters),textures=free(stone),lighting=free(lights)
 const palette=mineralColors(seed)
 const movement={steps:6+Math.floor(10*r()),stepSize:.58+1.18*r()}
 const levels=5+Math.floor(15*r())
 const border={amount:-.005+.018*r(),sharpness:38+88*r()}
 const floor=.26+.25*r(),frequency=4.4+11*r()
 let last
 for(let trial=0;trial<900;trial++){
  const a=pick(fields)
  if(!a)break
  const site=placement(a,r)
  if(!site)continue
  const b=pick(currents),c=pick(textures),d=pick(lighting)
  const parents=[a.id,b.id,c.id,d.id]
  if(new Set(parents).size!==4)continue
  const nodes=[...a.nodes]
  const add=(form,inputs,params={},port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const flow=add('fluid',{},b.params,'velocity')
  const move=a=>add('advect',{a,flow},movement)
  const depth=a=>add('distanceTransform',{a},{threshold:site.level})
  // Advect normalizes its result. Preserve the historical broken control
  // for diagnosis only. Resolve signed distances before moving the profile.
  const profile=a=>add('threshold',{a},border)
  const shore=after?profile(depth(move(a.port))):resolve?move(profile(depth(a.port))):profile(move(depth(a.port)))
  const height=add('invert',{a:shore})
  const grain=add('ridged',{},{...c.params,frequency,octaves:5,persistence:.56,lacunarity:2.07})
  const plates=add('terrace',{a:grain},{levels})
  const strata=add('linearRemap',{a:plates},{inputMin:0,inputMax:1,outputMin:floor,outputMax:1.06})
  const field=add('multiply',{a:height,b:strata})
  const color=add('relief',{field},{...d.params,colors:palette.colors,slopeStrength:3.4+4.8*r(),ambient:.29+.17*r(),diffuse:.64+.16*r(),specular:.16+.22*r(),shininess:10+20*r(),lightElevation:.59+.12*r()},'color')
  add('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   g.images[0].normalBoundary='frame'
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'shoal',seed,mode:after?'rebuild':resolve?'profile':'carry',site,parents,material:'relief',colorDesign:'mineral',
    signals:[a,b,c,d].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   parents.forEach(id=>used.add(id))
   return g
  }catch(e){last=e}
 }
 throw last??Error('No separated islands among '+fields.length+' fields')
}
export function shoalBatch(after,resolve=false){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return shoal(617000000+i,used,after,resolve)
 })
}
