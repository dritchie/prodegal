import fs from 'node:fs'
import {rng} from '../../dist/legacy-engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {auditGallery} from './flock-audit.mjs'
import {stippleFit} from './stipple-fit.mjs'
const root='../../dist/atelier/runs/'
export function stippleSet(fit){
 const sources=['best-1670-10/21','best-1680-2/39'].map(k=>JSON.parse(fs.readFileSync(root+k+'.json')))
 return Array.from({length:64},(_,i)=>{
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const g=structuredClone(sources[i>>5]),t=g.images[0]
  if(i%32){
   const seed=1519800000+233*i,r=rng(seed)
   g.colorPalette=samplePalette((seed^0x53a9c271)>>>0).palette
   t.colors=g.colorPalette.colors.slice()
   g.lineage.seed=g.seed=seed
   delete g.lineage.gallery
   const p=(i<32?t.alpha:t.field.a.a.a).source
   p.seed=seed+1
   if(i<32){
    const a=p.field.a
    t.field.seed=seed+2
    t.field.frequency=1+5*r()
    a.seed=seed+3
    a.driver.seed=seed+4
    a.gridSize=9+Math.floor(10*r())
    a.connectionProbability=.45+.53*r()
    p.field.threshold=.22+.27*r()
   }else{
    const b=p.field
    b.seed=seed+2
    b.startX=.24+.52*r()
    b.startY=.24+.52*r()
    b.maxPoints=280+Math.floor(120*r())
    t.field.a.flow.field.seed=seed+3
    t.field.a.flow.field.radius=.23+.43*r()
    t.field.a.flow.field.phase=6.283*r()
   }
   // Same rare readers with substantial point coverage from large marks.
   if(i%32>=16)Object.assign(p,{dotCount:34250,radiusMin:2.14,radiusRange:1.94})
  }
  auditGallery(g);validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  return fit?stippleFit(g):g
 })
}
