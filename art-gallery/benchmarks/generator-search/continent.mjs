// A single advected Julia silhouette regulates a second keeper's texture.
// Its edge may be read as an escape-time discontinuity or a signed distance.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const islands=[],layers=[],flowSources=[]
const floors={waves:[],cells:[]},ledges=[]
export function area({real,imaginary,escapeRadius,iterations}){
 let solid=0
 for(let i=0;i<1600;i++){
  let a=(i%40-20)*.075,b=(Math.floor(i/40)-20)*.075,n=0
  while(n<iterations&&a*a+b*b<escapeRadius**2){
   const x=a*a-b*b+real;b=2*a*b+imaginary;a=x;n++
  }
  solid+=n===iterations
 }
 return solid/1600
}
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(n.form==='terrace')ledges.push({id,j})
 if(!Object.keys(n.inputs).length){
  if(floors[n.form])floors[n.form].push({id,j})
  if(n.form==='julia'){
   const fill=area(n.params)
   if(fill>.051&&fill<.314)islands.push({id,j,fill})
  }
  if(n.form==='fluid')flowSources.push({id,j})
 }
 if(!['terrace','ridge'].includes(n.form))continue
 const prev=parseInt(n.inputs.a),t=g[prev]
 if(!t||Object.keys(t.inputs).length||!['waves','cells','fbm','gyroid','ridged','gabor','deposition'].includes(t.form))continue
 layers.push({id,j,prev})
}
function colors(seed){
 const p=samplePalette((seed^0x55a719c1)>>>0).palette,z=p.latents
 const h=z[4],arc=(z[8]>.5?-1:1)*(.261+.175*z[6]),chroma=z[0]<.115?.23:.71+.47*z[1]
 const pale=z[9]<.175,colors=[],inkColors=[]
 for(let i=0;i<5;i++){
  colors.push(oklchHex((pale?[.93,.792,.613,.41,.25]:[.117,.282,.422,.652,.829])[i]+(z[3]-.5)*.068,
   chroma*[.043,.092,.138,.139,.089][i],h+arc*[.097,-.065,.76,.927,1.17][i]))
  inkColors.push(oklchHex((pale?[.52,.675,.173,.36,.452]:[.281,.176,.741,.904,.62])[i],
   chroma*[.054,.065,.141,.106,.147][i],h+arc*[-.14,.04,1.27,1.32,.756][i]))
 }
 return {...p,design:'continent',pale,colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function continent(seed,used,mode){
 const r=rng(seed),parents=[],signals=[],nodes=[]
 function source(list){
  const pool=list.filter(s=>!used.has(s.id)&&!parents.includes(s.id)),s=pool[Math.floor(r()*pool.length)]
  if(!s)throw Error('No available source')
  parents.push(s.id);signals.push(s)
  return bank[s.id][s.j]
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const detached=mode==='floor'||mode==='carve'
 const p=colors(seed),anchor=source(islands),wind=source(flowSources),chip=source(detached?ledges:layers)
 const {id,prev}=signals[2],base=detached?source(floors[r()<.5?'cells':'waves']):bank[id][prev]
 const target=.078+.261*r()
 const scale=Math.max(2.77,Math.min(4.64,3*Math.sqrt(signals[0].fill/target)))
 const shore=add('julia',{},{...anchor.params,viewScale:scale})
 const flow=add('fluid',{},wind.params,'velocity')
 const shape=add('deform/flow',{a:shore,flow},{amount:.35+.61*r(),integrationDistance:6.8+10*r(),integrationSteps:5,boundary:'mirror'})
 const width=13+32*r()
 const body=mode==='depth'||detached?add('threshold',{a:add('invert',{a:add('distanceTransform',{a:shape},{threshold:.57})})},{amount:1,sharpness:width}):shape
 const floor=add(base.form,{},base.params)
 const ground=mode==='carve'?floor:add(chip.form,{a:floor},chip.params)
 const depth=add('linearRemap',{a:body},{inputMin:0,inputMax:1,outputMin:.116+.193*r(),outputMax:1})
 const height=add('multiply',{a:depth,b:ground})
 const field=add('normalize',{a:mode==='carve'?add('terrace',{a:height},chip.params):height})
 const contours=add('mix',{a:body,b:ground},{amount:.068+.215*r()})
 const lines=add('contourBands',{field:contours},{lineFrequency:3+5*r(),lineWidth:.119+.145*r(),lineSharpness:8+11*r()},'coverage')
 const background=add('relief',{field},{colors:p.colors,light:r(),lightElevation:.54+.34*r(),slopeStrength:4.87+5.57*r(),ambient:.414,diffuse:.725,specular:.19+.16*r(),shininess:19+19*r()},'color')
 const foreground=add('applyPalette',{field:body},{colors:p.inkColors},'color')
 const color=add('composite',{foreground,background,mask:lines},{blend:'normal',opacity:.41+.43*r()},'color')
 const art=add('art',{color},{seed},'art')
 add('post/soften',{base:art},{blurRadius:1.56/900,secondaryRadius:1.2/900,blendAmount:.776},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[0].normalBoundary='frame'
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'continent',mode,seed,parents,signals,type:chip.form,grain:base.form,material:'relief',colorDesign:'continent',
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function continentSet(mode){
 const used=new Set()
 return Array.from({length:64},(_,i)=>continent(948000000+i,used,mode))
}
export function shelfSet(mode){
 // Exclude all three sources from every prior island. Each pedestal,
 // current, step count and texture now has its own independent donor.
 if(!['floor','carve'].includes(mode))throw Error('Unknown terrace position')
 const used=new Set(continentSet('depth').flatMap(g=>g.lineage.parents))
 return Array.from({length:64},(_,i)=>continent(955000000+i,used,mode))
}

