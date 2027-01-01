// Place new marks in the quieter parts of an already lit, colored surface.
import fs from 'node:fs'
import {compile} from '../typed-grammar/language/compile.mjs'
import {rng,renderPixels} from '../../dist/engine.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const signals=read('signals')
const pool=read('layouts').map(({id,j,layout})=>({...signals.find(s=>s.id===id&&s.j===j),layout}))
function contrast(pixels){
 const sum=new Float64Array(3600),sq=sum.slice()
 for(let i=0;i<810000;i++){
  const k=Math.floor(i/13500)*60+Math.floor(i%900/15)
  const x=(.213*pixels[i*4]+.715*pixels[i*4+1]+.072*pixels[i*4+2])/255
  sum[k]+=x/225;sq[k]+=x*x/225
 }
 return sq.map((v,i)=>Math.sqrt(Math.max(0,v-sum[i]**2)))
}
const node=form=>({form,inputs:{}})
const tail=['threshold','ridge','applyPalette','art','constant','hybrid/multiscale'].map(node)
function independent(info,d){
 if(info.parents.includes(d.id))return false
 try{audit([...info.forms.map(node),...d.nodes,...tail]);return true}catch{return false}
}
export const canPlace=base=>pool.some(d=>independent(base.lineage,d))
export function place(base){
 const info=base.lineage,seed=info.seed,palette=base.colorPalette
 const rand=rng(seed^0x2019)
 const body=renderPixels(base,900,undefined,null,{nativeResolution:true})
 const energy=contrast(body)
 const median=energy.slice().sort()[1800]+.018
 const goal=.07+rand()*.15
 let best,loss=Infinity
 const order=pool.map(d=>[rand(),d]).sort((a,b)=>a[0]-b[0])
 for(const [,d] of order){
  if(!independent(info,d))continue
  const values=Float64Array.from(d.layout).sort()
  for(const quantile of [.16,.33,.5,.67,.84]){
   const level=values[Math.floor(3600*quantile)]
   const width=d.sd*(.09+.21*rand())
   let area=0,collision=0,border=0
   for(let i=0;i<3600;i++){
    if(Math.abs(d.layout[i]-level)>width)continue
    area++
    collision+=energy[i]/(median+energy[i])
    if(i%60<2||i%60>57||i<120||i>=3480)border++
   }
   if(!area)continue
   const cost=Math.abs(area/3600-goal)*4+collision/area+border/area*.35+rand()*.045
   if(cost<loss){loss=cost;best={d,level,width,area:area/3600,overlap:collision/area}}
  }
 }
 if(!best)throw Error('No independent line field')
 const {d,level,width,area,overlap}=best
 const nodes=d.nodes.slice()
 const op=(form,inputs,params,port='field')=>{
  nodes.push({form,inputs,params});return (nodes.length-1)+'.'+port
 }
 const cut=op('threshold',{a:d.port},{amount:level,sharpness:Math.log(3)/width})
 const field=op('ridge',{a:cut},{})
 const colors=rand()<.5?palette.inkColors:[...palette.inkColors].reverse()
 const color=op('applyPalette',{field},{colors},'color')
 op('art',{color},{seed},'art')
 audit([...info.forms.map(node),...nodes,node('constant'),node('hybrid/multiscale')])
 const detail=compile(nodes)
 const {lineage,colorPalette,...material}=base
 const root={kind:'hybrid',method:'multiscale',a:'a',b:'b',amount:.18+rand()*.32,detail:.5,variant:0,seed,stack:[],reverse:false,materialChannel:'height',guideChannel:'height',pipeline:[],mask:{op:'constant',value:1},controls:{multiscale:{blurRadius:.011+rand()*.017,backgroundRadiusRatio:.65}}}
 const g={version:3,fieldFormat:'literal-v1',seed,graph:{root:'root',nodes:{a:{kind:'source',genome:detail},b:{kind:'source',genome:material},root}},colorPalette,
  lineage:{...lineage,experiment:'quiet',parents:[...info.parents,d.id],forms:[...info.forms,...nodes.map(n=>n.form),'constant','hybrid/multiscale'],edges:[...info.edges,...nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form)),'art>a>hybrid/multiscale','art>b>hybrid/multiscale','constant>mask>hybrid/multiscale'],lineField:{id:d.id,j:d.j,level,width,area,overlap}}}
 validateProgram(g);assertDistinctBlends(g)
 return {g,body,detail}
}
