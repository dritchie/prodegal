// Gold Stone in the saved library has overlapping scales of organization.
// Use one faceted volume, an independent keeper for exposure and a third
// for grain. Move the contour reader across the grain operation only.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {hexLch,oklchHex,samplePalette} from '../../dist/continuous-palette.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest')
const collect=key=>bank.flatMap((g,id)=>g.flatMap(({form,params},j)=>form===key?[{id,j,params}]:[]))
const blocks=collect('cells'),lights=collect('relief')
const avoid=new Set(['cells','mix','multiply','threshold','linearRemap','contourBands','reaction','artworkChannel','traceFlow','flame','growth'])
const sources=read('signals').filter(s=>s.nodes.length<=4&&s.sd>.05&&s.sd<.38&&s.nodes.every(n=>!avoid.has(n.form)))
const fine=sources.filter(s=>s.broad<.47)
const shapes=read('layouts').flatMap(t=>{
 const q=sources.find(s=>s.id===t.id&&s.j===t.j)
 return q?[{...q,sorted:Float64Array.from(t.layout).sort()}]:[]
})
export const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)
export function mineralColors(seed){
 const p=samplePalette((seed^0x53a9c271)>>>0).palette,z=p.latents
 if(z[11]<.115)return p
 const h=z[0],k=h+(z[6]<.5?-1:1)*(.26+.19*z[1]),pale=z[5]>.82
 const colors=[
  oklchHex(.121+.049*z[3],.022+.017*z[8],h-.03),
  oklchHex(.28+.067*z[8],.072+.046*z[2],h+.028),
  oklchHex(.43+.086*z[2],.09+.072*z[8],k-.035),
  oklchHex(.64+.091*z[4],.109+.05*z[2],k),
  oklchHex(.79+.141*z[9],.044+.035*z[7],k+.059)]
 if(pale)colors.reverse()
 const accent=oklchHex(pale?.275:.84,.068+.033*z[3],z[4]>.6?h:k+.058)
 return {...p,design:'mineral',colors,lch:colors.map(hexLch),accent,accentLch:hexLch(accent),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function ore(seed,used,rough){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],free=a=>a.filter(t=>!used.has(t.id))
 const base=free(blocks),layout=free(shapes),grain=free(fine),lamps=free(lights)
 const palette=mineralColors(seed)
 const sites=6+Math.floor(r()*21),lineFrequency=3.3+5.7*r()
 const cuts={lineFrequency,lineWidth:.084+.092*r(),lineSharpness:12+7*r()}
 const opacity=.16+.31*r()
 const q=Math.floor(920+1180*r()),soft=1.65+4.1*r()
 const symmetry=pick(['none','none','none','none','none','dihedral','mirrorY','mirrorX'])
 const cfg=symmetry==='dihedral'?{angle:Math.PI*r(),count:pick([3,4,6,8])}:{angle:r()*Math.PI}
 const shift=.5/lineFrequency,peak=.78+.22*r(),contrast=.012+.019*r()
 let last
 for(let k=0;k<900;k++){
  const a=pick(base),b=pick(layout),c=pick(grain),d=pick(lamps)
  if(!a||!b||!c||!d)break
  const parents=[a.id,b.id,c.id,d.id]
  if(new Set(parents).size!==4||b.sorted[3300]-b.sorted[300]<.09)continue
  const nodes=[]
  const add=(form,inputs,params={},port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  function graft(t){
   const off=nodes.length,remap=x=>x.replace(/^\d+/,v=>Number(v)+off)
   for(const n of t.nodes)add(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,v])=>[k,remap(v)])),n.params)
   return remap(t.port)
  }
  const face=add('cells',{},{...a.params,seed,siteCount:sites,distanceMode:'boundaries'})
  const gate=add('threshold',{a:graft(b)},{amount:b.sorted[q],sharpness:soft/b.sd})
  const terrain=add('multiply',{a:face,b:gate})
  const volume=symmetry==='none'?terrain:add('transform/'+symmetry+'/scalar',{a:terrain},cfg)
  const clean=add('linearRemap',{a:volume},{inputMin:0,inputMax:1,outputMin:shift,outputMax:peak})
  const amount=Math.min(.155,contrast/c.sd)
  const field=add('mix',{a:clean,b:graft(c)},{amount})
  const mask=add('contourBands',{field:rough?field:clean},cuts,'coverage')
  try{
   audit(nodes)
   const background=add('relief',{field},{...d.params,colors:palette.colors,slopeStrength:4.5+5.5*r(),ambient:.19+.15*r(),diffuse:.60+.26*r(),lightElevation:.45+.20*r(),specular:.095+.19*r(),shininess:12+22*r()},'color')
   const foreground=add('solidColor',{},{color:rgb(palette.accent)},'color')
   const color=add('composite',{foreground,background,mask},{blend:'normal',opacity},'color')
   add('art',{color},{seed},'art')
   audit(nodes)
   const g=compile(nodes)
   g.images[0].normalBoundary='frame'
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'ore',seed,mode:rough?'grain':'plane',parents,symmetry,material:'relief',colorDesign:'mineral',
    signals:[a,b,c,d].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   parents.forEach(id=>used.add(id))
   return g
  }catch(e){last=e}
 }
 throw last??Error('No compatible grain and surface')
}
export function oreBatch(rough){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return ore(595000000+i,used,rough)
 })
}
