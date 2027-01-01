// The sign of one field controls whether an individual hole in the
// lattice opens, closes or meets its neighbors. A single deformation
// may alter the scale and angle before measuring distance to its edge.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {mineralColors} from './ore.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest')
const collect=key=>bank.flatMap((g,id)=>g.flatMap(({form,params},j)=>form===key?[{id,j,params}]:[]))
const motifs=collect('shapes').filter(t=>['diamond','circle','cross','roundedBox','triangle','capsule','ring','hexagon','star','box'].includes(t.params.shape))
const lamps=collect('relief')
const avoid=new Set(['shapes','threshold','linearRemap','distanceTransform','add','artworkChannel','flame','reaction','growth','traceFlow','invert'])
const broad=read('signals').filter(s=>s.sd>.06&&s.broad>.65&&s.nodes.length<=4&&s.nodes.every(n=>!avoid.has(n.form)&&!n.form.includes('/')))
const layouts=read('layouts').flatMap(t=>{
 const q=broad.find(s=>s.id===t.id&&s.j===t.j)
 if(!q)return []
 const z=Float64Array.from(t.layout).sort()
 return z[3300]-z[300]>.15?[{...q,low:z[300],high:z[3300]}]:[]
})
export function lace(seed,used,bend){
 const r=rng(seed),pick=a=>a[Math.floor(a.length*r())],free=a=>a.filter(t=>!used.has(t.id))
 const grounds=free(layouts),ornaments=free(motifs),lighting=free(lamps)
 const palette=mineralColors(seed)
 const repeat=pick(['tile','brick','glide']),count=4+Math.floor(r()*7)
 const lattice={angle:r()*Math.PI,count,rows:Math.max(3,Math.floor(count*(.6+.9*r())))}
 const warp=pick(['bend','twist','taper','pinch','wave'])
 const map={seed,amount:warp==='wave'?.09+.15*r():warp==='twist'?.14+.28*r():.27+.53*r(),frequency:r()*.29,phase:r(),cx:r()*.48-.24,cy:r()*.48-.24,angle:r(),reverse:r()<.5,boundary:'mirror'}
 const pitch=1/Math.sqrt(count*lattice.rows),size=.81+.56*r(),lo=.16+.19*r(),hi=.13+.26*r()
 const sharp=(8+13*r())/pitch
 let last
 for(let i=0;i<400;i++){
  const a=pick(grounds),b=pick(ornaments),c=pick(lighting)
  if(!a||!b||!c)break
  const parents=[a.id,b.id,c.id]
  if(new Set(parents).size!==3)continue
  const nodes=[...a.nodes]
  const add=(form,inputs,params={},port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const dilation=add('linearRemap',{a:a.port},{inputMin:a.low,inputMax:a.high,outputMin:lo*pitch,outputMax:-hi*pitch})
  const motif=add('shapes',{},{seed,profile:'fill',shape:b.params.shape,coordinateScale:size,fillSharpness:21,starIndentation:.52})
  const grid=add('transform/'+repeat+'/scalar',{a:motif},lattice)
  const cells=bend?add('deform/'+warp,{a:grid},map):grid
  const edge=add('distanceTransform',{a:cells},{threshold:.5})
  const combined=add('add',{a:edge,b:dilation})
  const field=add('invert',{a:add('threshold',{a:combined},{sharpness:sharp,amount:0})})
  const color=add('relief',{field},{...c.params,colors:palette.colors,slopeStrength:1.7+2.6*r(),ambient:.25+.19*r(),diffuse:.55+.22*r(),specular:.14+.20*r(),lightElevation:.54+.18*r(),shininess:12+32*r()},'color')
  add('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   g.images[0].normalBoundary='frame'
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'lace',seed,mode:bend?'flow':'still',warp,repeat,parents,material:'relief',colorDesign:'mineral',
    signals:[a,b,c].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   parents.forEach(id=>used.add(id))
   return g
  }catch(e){last=e}
 }
 throw last??Error('No compatible aperture')
}
export function laceBatch(bend){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return lace(646000000+i,used,bend)
 })
}
