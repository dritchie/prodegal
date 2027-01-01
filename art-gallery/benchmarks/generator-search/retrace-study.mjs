import fs from 'node:fs'
import {rng} from '../../dist/legacy-engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {retrace} from './retrace.mjs'
import {auditGallery} from './flock-audit.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const root='../../dist/atelier/runs/'
const original=JSON.parse(fs.readFileSync(root+'best-1660-0/18.json'))
export function stemSet(fit){
 return Array.from({length:64},(_,i)=>{
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const g=structuredClone(original)
  if(i){
   const seed=1418300000+i*17,r=rng(seed),paint=g.images[0]
   delete g.lineage.gallery
   const wind=paint.field.a,tile=wind.a,plant=tile.a.a
   g.lineage.seed=g.seed=plant.seed=seed
   g.colorPalette=samplePalette((seed^0x53a9c271)>>>0).palette
   paint.colors=g.colorPalette.colors.slice()
   const glaze=plant.initialContours.artwork.images[0]
   const input=glaze.field.field
   glaze.colors=paint.colors.slice()
   // Keep a family of dark glazes for controls in the second half.
   if(i>=32)glaze.concentrationScale=3.4+2*r()
   input.cellFrequency=3+6*r()
   input.carrierFrequency=2+4*r()
   input.seed=seed+3
   input.orientation=r()*Math.PI
   plant.iterations=48+Math.floor(28*r())
   plant.subdivisionSpacing=.016+.01*r()
   wind.flow.field.seed=seed+1
   tile.symmetry.count=2+Math.floor(4*r())
   tile.symmetry.rows=2+Math.floor(4*r())
  }
  auditGallery(g)
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  return fit?retrace(g):g
 })
}
