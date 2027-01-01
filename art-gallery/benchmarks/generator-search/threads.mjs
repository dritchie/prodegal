// Live favorites 124 and 126 use flow coverage to admit paint. A stroke
// mask does not consume the trace's value channel. Feed the same scalar
// into velocity and paint so its geometry actually moves the strokes.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const avoid=new Set(['traceFlow','linearRemap','gradient','curl','artworkChannel','flame','reaction','growth','constant','threshold'])
const fields=read('signals').filter(t=>t.sd>.06&&t.broad>.36&&t.nodes.length<=6&&t.nodes.every(n=>!avoid.has(n.form)&&!n.form.includes('transform/')&&!n.form.includes('symmetry/')))
const paints={}
for(const [id,g] of read('forest').entries())for(const [j,{form,params}] of g.entries())
 if(['relief','glaze','applyPalette','iridescent'].includes(form))(paints[form]??=[]).push({id,j,params})
export function threadColors(seed){
 const p=tideColors(seed),z=p.latents
 const light=z[5]>.76
 const h=hexLch(p.colors[0])[2]
 const ground=z[11]<.12?p.ground:oklchHex(light?.89+.07*z[4]:.135+.128*z[3],light?.029+.036*z[1]:.038+.05*z[7],h)
 return {...p,ground,groundLch:hexLch(ground)}
}
const background=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
export function threads(seed,used,exact){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const palette=threadColors(seed),material=pick(['applyPalette','relief','glaze','applyPalette','iridescent','relief'])
 const motion=r()<.6?'gradient':'curl'
 const symmetry=r()<.79?'dihedral':'rotate'
 const mapping={count:pick([3,4,4,5,6,6,7,8,10,12]),angle:r()*Math.PI}
 const trace={seed,strokeCount:Math.floor(850+r()*3700),steps:Math.floor(47+r()*71),strokeOpacity:.41+.32*r(),strokeRadius:.71+.62*r(),speedScale:.33+.55*r()}
 const amount=.51+.59*r()
 const candidates=fields.filter(t=>!used.has(t.id)),recipes=paints[material].filter(t=>!used.has(t.id))
 let last
 for(let attempt=0;attempt<250;attempt++){
  const a=pick(candidates),b=pick(recipes)
  if(!a||!b)break
  if(a.id===b.id)continue
  const nodes=[...a.nodes]
  const add=(form,inputs,params={},port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const bounds={inputMin:a.mean-1.97*a.sd,inputMax:a.mean+1.97*a.sd,outputMin:.055,outputMax:.945}
  const signal=add('linearRemap',{a:a.port},bounds)
  const field=exact?signal:add('transform/'+symmetry+'/scalar',{a:signal},mapping)
  const flow=add(motion,{field},{amount},'velocity')
  const mask=add('traceFlow',{field,flow},trace,'coverage')
  const paint={...b.params,colors:palette.colors}
  if(material==='relief')Object.assign(paint,{slopeStrength:1.4+3*r(),ambient:.43+.15*r(),diffuse:.68+.17*r(),specular:.11+.13*r()})
  const foreground=add(material,{field},paint,'color')
  const paper=add('solidColor',{},{color:background(palette.ground)},'color')
  const color=add('composite',{foreground,background:paper,mask},{opacity:1,blend:'normal'},'color')
  const base=add('art',{color},{seed},'art')
  if(exact)add('post/transform/'+symmetry,{base},mapping,'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   for(const image of g.images)if(image.treatment==='relief')image.normalBoundary='frame'
   assertDistinctBlends(g)
   g.colorPalette=palette
   const parents=[a.id,b.id]
   g.lineage={kind:'keeper-forest',experiment:'threads',seed,mode:exact?'all':'field',parents,material,motion,symmetry,mapping,colorDesign:'tides',
    signals:[a,b].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   for(const id of parents)used.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No compatible shared field')
}
export function threadBatch(exact){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%32===0)used.clear()
  return threads(510000000+i,used,exact)
 })
}
