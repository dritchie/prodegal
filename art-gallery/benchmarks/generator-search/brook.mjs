// Recover a real fluid -> advect connection from another keeper.
// A single advected field supplies the print and the guide that sets
// the resting distance between adjacent points on the growing edge.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {calyx,calyxSet} from './calyx.mjs'
import {hush} from './hush.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const paths=[],soil={fbm:[],ridged:[],waves:[],gyroid:[]}
for(const [id,row] of bank.entries())for(const [j,n] of row.entries()){
 if(n.form==='advect'){
  const src=parseInt(n.inputs.flow)
  if(row[src]?.form==='fluid')paths.push({id,j,src})
 }
 if(soil[n.form]&&!Object.keys(n.inputs).length)soil[n.form].push({id,j})
}

export function wetPaper(reserved){
 return (add,signals,seed)=>{
  const r=rng((seed^0x7aa82da)>>>0),pick=xs=>xs[Math.floor(r()*xs.length)]
  function take(xs){
   const d=pick(xs.filter(p=>!reserved.has(p.id)))
   if(!d)throw Error('Missing distinct fluid or terrain donor')
   reserved.add(d.id);signals.push(d)
   return d
  }
  const flow=take(paths)
  const wind=add('fluid',{},{...bank[flow.id][flow.src].params,iterations:Math.min(43,bank[flow.id][flow.src].params.iterations)},'velocity')
  const form=pick(Object.keys(soil)),s=take(soil[form]),src={...bank[s.id][s.j].params}
  src.frequency=.84+2.04*r()
  if(form==='waves')Object.assign(src,{planeFrequency:1.2+1.7*r(),radialFrequency:1.3+2.5*r()})
  const air=add(form,{},src)
  const motion=bank[flow.id][flow.j].params
  const wash=add('advect',{a:air,flow:wind},{...motion,steps:Math.max(4,Math.min(motion.steps,11)),stepSize:Math.min(.82,motion.stepSize)})
  return add('normalize',{a:wash})
 }
}

export function brookSet(){
 // Reserve all the shell donors up front so sampling a new pair cannot
 // affect a subsequent control, even by changing the eligible donor list.
 const controls=calyxSet(true)
 const reserved=new Set(controls.flatMap(g=>g.lineage.parents)),used=new Set()
 return controls.map(control=>{
  const g=hush(calyx(control.seed,used,true,wetPaper(reserved)))
  g.lineage.experiment='brook'
  return g
 })
}
