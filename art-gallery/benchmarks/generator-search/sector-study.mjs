import fs from 'node:fs'
import {rng} from '../../dist/legacy-engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {fitSector} from './sector-fit.mjs'
import {auditGallery} from './flock-audit.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'

const start=JSON.parse(fs.readFileSync('../../dist/atelier/runs/1638/12.json'))
// Predeclared stress set. Keep the marginal contour for the first 16,
// approach it from below in the next 16, then vary the source and fold.
export function sectorSet(repair){
 return Array.from({length:64},(_,i)=>{
  const g=structuredClone(start)
  if(i){
   const seed=1318600000+17*i,r=rng(seed),q=g.images[0],t=q.field.a.source,p=t.field
   g.seed=g.lineage.seed=t.seed=seed
   g.colorPalette=samplePalette((seed^0x53a9c271)>>>0).palette
   q.colors=[...g.colorPalette.colors].reverse()
   t.flow.field.seed=seed+1
   t.flow.field.siteCount=4+Math.floor(29*r())
   t.flow.field.distanceMode=r()<.55?'nearest':'boundaries'
   t.flow.amount=.23+.81*r()
   t.strokeCount=920+Math.floor(2610*r())
   t.steps=18+Math.floor(99*r())
   if(i<16)p.a.isoLevel+=.046*r()-.009
   else if(i<32)p.a.isoLevel-=.018+.084*r()
   else{
    p.a.a.seed=seed+2
    p.symmetry.angle=(2*r()-1)*Math.PI
    p.symmetry.count=3+Math.floor(8*r())
    p.a.isoLevel=.16+.62*r()
    p.a.width=.0012+.0017*r()
   }
  }
  auditGallery(g)
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  return repair?fitSector(g):g
 })
}
