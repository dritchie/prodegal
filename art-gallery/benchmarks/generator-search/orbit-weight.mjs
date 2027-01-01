// Give thin orbits a finite falloff. The footprint is computed serially
// from a single orbit. It never combines the distance and original fields.
import {rng} from '../../dist/engine.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
import {orbit} from './contour-orbit.mjs'
import {resolveOrbit} from './orbit-detail.mjs'
const steps=['distanceTransform','threshold','invert']
export function compatibleOrbit(g){
 return !g.lineage.forms.some(f=>steps.includes(f))
}
export function weight(g){
 if(!compatibleOrbit(g))throw Error('Incompatible distance chain')
 const meta=g.lineage,layer=g.images[0].field
 if(meta.experiment!=='orbit'||layer.b.orbitGrid!==900)throw Error('Expected a resolved contour orbit')
 const r=rng((meta.seed^0x671923aa)>>>0)
 const threshold=.065+.14*r(),radius=(.004+.010*r())*(meta.power<1.58?1.28:1)
 const sharpness=(1.32+.87*r())/radius
 const dist={op:'distanceTransform',a:layer.b,threshold}
 layer.b={op:'invert',a:{op:'threshold',a:dist,amount:radius,sharpness}}
 meta.weight={threshold,radius,sharpness}
 meta.forms.splice(meta.forms.indexOf('flame')+1,0,...steps)
 meta.edges.splice(meta.edges.indexOf('flame>b>mix'),1,'flame>a>distanceTransform','distanceTransform>a>threshold','threshold>a>invert','invert>b>mix')
 audit(meta.forms.map(form=>({form,inputs:{}})))
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export function weightBatch(padded){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>{
  let seed=210000000+i
  for(let attempt=0;attempt<64;attempt++,seed+=64){
   const g=orbit(seed,new Set(seen),Boolean(i%2))
   if(!compatibleOrbit(g))continue
   for(const id of g.lineage.parents)seen.add(id)
   resolveOrbit(g)
   return padded?weight(g):g
  }
  throw Error('No compatible orbit')
 })
}
