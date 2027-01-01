// Retain a complete light or sediment-producing pair of operations from a keeper.
// A surface from other donors both shapes and exposes its internal marks.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const chips=[],leaves={}
for(const [id,g] of bank.entries())for(const [j,t] of g.entries()){
 if(!Object.keys(t.inputs).length)(leaves[t.form]??=[]).push({id,j})
 if(!['gabor','physarum','deposition','branches','growth'].includes(t.form))continue
 if(Object.keys(t.inputs).length!==1||!t.inputs.flow?.endsWith('.velocity'))continue
 const prev=parseInt(t.inputs.flow),f=g[prev]
 if(f?.form==='fluid'&&!Object.keys(f.inputs).length)chips.push({id,j,prev})
}
function colorsFor(seed){
 const p=samplePalette((seed^0x3c78fe23)>>>0).palette,z=p.latents
 const h=z[0],sign=z[1]<.5?-1:1,arc=sign*(.176+.259*z[2]),pale=z[4]<.24
 const colors=[],inkColors=[],chroma=z[10]<.071?.15:.73+.54*z[6]
 const l=pale?[.95,.79,.87,.65,.49]:[.098,.249,.173,.46,.68]
 for(let i=0;i<5;i++){
  colors.push(oklchHex(l[i]+(z[5]-.5)*.068,chroma*[.037,.12,.092,.134,.116][i],h+arc*[0,.04,.29,.78,.92][i]))
  inkColors.push(oklchHex((pale?[.48,.38,.49,.31,.18]:[.39,.63,.54,.79,.95])[i],chroma*[.087,.168,.12,.162,.08][i],h+arc+sign*(i-2)*.038))
 }
 return {...p,design:'nacre',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0]),pale}
}
export function nacre(seed,used,mode){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const parents=[],signals=[],nodes=[]
 const choose=all=>{
  const t=pick(all.filter(v=>!used.has(v.id)&&!parents.includes(v.id)))
  if(!t)throw Error('No compatible fragment')
  parents.push(t.id);signals.push(t)
  return bank[t.id][t.j].params
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const p=colorsFor(seed)
 const mark=choose(chips),{id,j,prev}=signals[0],grain=bank[id][j].form
 const flow=add('fluid',{},{...bank[id][prev].params},'velocity')
 const detail=add(grain,{flow},{...mark})
 const cells=add('cells',{},{...choose(leaves.cells),siteCount:6+Math.floor(32*r()),distanceMode:r()<.8?'boundaries':'nearest'})
 const bend=add('deform/noise',{a:cells},{amount:.145+.48*r(),seed,frequency:.061+.39*r(),octaves:3,persistence:.29+.15*r(),boundary:'mirror'})
 const body=add('transform/mobius/scalar',{a:bend},{cx:(r()-.5)*.19,cy:(r()-.5)*.19,angle:r()*Math.PI*2,zoom:.89+.55*r(),variant:'plane',strength:.08+.34*r(),direction:r()*Math.PI*2,boundary:'mirror'})
 const type=pick(['gyroid','fbm','waves','ridged']),q={...choose(leaves[type]),frequency:1.6+3*r()}
 if(type==='waves')Object.assign(q,{planeFrequency:1.07+1.6*r(),radialFrequency:1.1+1.68*r()})
 if(type==='ridged'||type==='fbm')Object.assign(q,{octaves:3,persistence:.29})
 const air=add(type,{},q)
 const volume=add('multiply',{a:air,b:body})
 const amount=.56+.29*r()
 const field=mode==='loose'?detail:add('mix',{a:detail,b:body},{amount})
 const lines=add('contourBands',{field},{lineFrequency:3.7+7.3*r(),lineWidth:.102+.197*r(),lineSharpness:9+12*r()},'coverage')
 // In the cut variant, use the exact contour plate to incise the
 // surface, including in shadow. Color still depends on cell depth.
 const depth=.61+.21*r(),cut=mode==='cut'
 const dye=cut?body:add('linearRemap',{a:body},{inputMin:0,inputMax:depth,outputMin:0,outputMax:1})
 const stone=cut?add('difference',{a:add('normalize',{a:volume}),b:add('linearRemap',{a:lines},
  {inputMin:0,inputMax:1,outputMin:0,outputMax:.027})}):volume
 const background=add('relief',{field:stone},{colors:p.colors,light:r(),slopeStrength:6.3+10*r(),lightElevation:.416+.27*r(),ambient:p.pale?.65:.31,diffuse:p.pale?.51:.86,shininess:23+33*r(),specular:.19+.26*r()},'color')
 const foreground=add('applyPalette',{field:dye},{colors:p.inkColors},'color')
 const mask=add('threshold',{a:add('add',{a:lines,b:volume})},{amount:1.108+.105*r(),sharpness:15+9*r()})
 const color=add('composite',{foreground,background,mask},{opacity:.83+.16*r(),blend:'normal'},'color')
 const base=add('art',{color},{seed},'art')
 if(cut)add('post/soften',{base},{blurRadius:1.31/900,secondaryRadius:1.05/900,blendAmount:.79},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images.find(x=>x.treatment==='relief').normalBoundary='frame'
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'nacre',mode,seed,parents,signals,type,grain,material:'relief',colorDesign:'nacre',
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function nacreSet(mode){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{if(i%16===0)used.clear();return nacre(903000000+i,used,mode)})
}

