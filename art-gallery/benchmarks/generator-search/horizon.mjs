// A terrain and a cut ornament share a single hyperbolic chart. Moving
// the chart before the join lets terrain and illumination vary per copy.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const maps=[],cuts=[],grounds=[]
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(n.form.split('/').includes('hyperbolic')){
  const {p,q}=n.params
  if(p>=3&&q>=3&&1/p+1/q<.5)maps.push({id,j})
 }
 if(!['threshold','linearRemap'].includes(n.form))continue
 const prev=parseInt(n.inputs.a),leaf=g[prev]
 if(!leaf||Object.keys(leaf.inputs).length||!['gyroid','waves','cells','fbm','ridged','fluid','gabor','shapes'].includes(leaf.form))continue
 const channel=n.inputs.a.split('.')[1]
 if(!['field','speed','dye','vorticity','density'].includes(channel))continue
 const list=n.form==='threshold'?cuts:grounds
 list.push({id,j,prev,channel,kind:leaf.form})
}
function pigments(seed){
 const p=samplePalette((seed^0x40f58829)>>>0).palette,z=p.latents
 const cool=z[1],arc=(z[2]<.5?-1:1)*(.226+.207*z[4])
 const pale=z[8]<.33,soft=z[3]<.115?.19:.73+z[9]*.51
 const colors=Array.from({length:5},(_,j)=>{
  const i=pale?4-j:j
  const l=[.136,.301,.494,.731,.92][i]+.077*(z[0]-.5)
  return oklchHex(l,soft*[.048,.116,.106,.144,.066][i],cool+arc*[-.127,0,.184,.92,1.15][i])
 })
 return {...p,design:'horizon',pale,colors,lch:colors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
function camera({p,q,angle},r){
 // The projection is valid for chart y > -.52. Express the position of
 // that line as a signed distance, independently of camera rotation.
 const a=angle+(r()-.5)*.68,co=Math.cos(a),si=Math.sin(a)
 const zoom=.81+.77*r(),pan=(r()-.5)*.62
 const span=.5*(Math.abs(co)+Math.abs(si))
 const offset=.52*zoom-span+(r()<.48?.04+.32*r():-.008-.147*r())
 return {p,q,view:'halfPlane',boundary:'mirror',angle:a,zoom,cx:co*pan-si*offset,cy:si*pan+co*offset}
}
export function horizon(seed,used,mode){
 if(!['whole','surface'].includes(mode))throw Error('Unknown chart placement')
 const r=rng(seed),signals=[],parents=[],nodes=[]
 function source(list,exclude){
  const pool=list.filter(x=>!used.has(x.id)&&!parents.includes(x.id)&&(!exclude||x.kind!==exclude))
  const s=pool[Math.floor(r()*pool.length)]
  if(!s)throw Error('No fresh source')
  signals.push(s);parents.push(s.id)
  return bank[s.id][s.j]
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const p=pigments(seed),map=source(maps),cut=source(cuts),fill=source(grounds,signals[1].kind)
 const chart=camera(map.params,r)
 function start({id,prev,kind,channel}){
  return add(kind,{},bank[id][prev].params,channel)
 }
 const {amount,sharpness}=cut.params
 const motif=add('threshold',{a:start(signals[1])},{amount:.5+.74*(amount-.5),sharpness:13+sharpness*.69})
 const ornament=mode==='surface'?add('transform/hyperbolic/scalar',{a:motif},chart):motif
 const edge=.095+.202*r()
 const terrain=add('linearRemap',{a:start(signals[2])},{...fill.params,outputMin:edge,outputMax:1-edge})
 const field=add('difference',{a:terrain,b:ornament})
 const color=add('relief',{field},{colors:p.colors,light:r(),lightElevation:.42+.35*r(),slopeStrength:2.41+4.7*r(),ambient:.395+.109*r(),diffuse:.65,specular:.055+.207*r(),shininess:14+21*r()},'color')
 const base=add('art',{color},{seed},'art')
 const artwork=mode==='whole'?add('post/transform/hyperbolic',{base},chart,'art'):base
 add('post/soften',{base:artwork},{blurRadius:1.03/900,secondaryRadius:1.4/900,blendAmount:.62},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[0].normalBoundary='frame'
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'horizon',mode,seed,parents,signals,type:signals[1].kind,grain:signals[2].kind,material:'relief',colorDesign:'horizon',
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function horizonSet(mode){
 // Hold back the sources of 1559/13, washNew/03 and washEven/51.
 const used=new Set([253,183,2422,794,2154])
 return Array.from({length:64},(_,i)=>horizon(958000000+i,used,mode))
}
