import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {auditGallery} from './flock-audit.mjs'
import {firstLines} from './firstlines.mjs'
const root='../../dist/atelier/runs/'
const read=key=>JSON.parse(fs.readFileSync(root+key+'.json'))
export const controls=('best-1700-8/22 best-1700-9/46 1340/03 1342/52 1343/03 1344/25 1346/50 1366/23 1366/62 1367/07 1375/15 1393/47 1397/33 1404/09 1405/50 1409/51 1428/37 1438/58 1444/09 1451/41 1465/56 1466/20 1467/63 1479/24 1503/53 1521/22 1538/10 1543/00 1586/01 1593/58 1609/30 1612/61').split(' ')
export function firstSet(repair){
 return Array.from({length:64},(_,i)=>{
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const g=read(i>=32?controls[i-32]:i%2?'1711/12':'best-1700-4/21')
  if(i>=2&&i<32){
   const seed=1585700000+79*i,r=rng(seed),paint=g.images[0]
   delete g.lineage.gallery
   delete g.lineage.colorDesign
   delete g.lineage.hueSplits
   const growth=i%2?paint.field.a.a:paint.alpha
   const src=growth.initialContours
   growth.seed=g.seed=g.lineage.seed=seed
   growth.iterations=Math.floor(64+102*r())
   growth.subdivisionSpacing=.012+.01*r()
   g.colorPalette=samplePalette((seed^0x53a9c271)>>>0).palette
   paint.colors=g.colorPalette.colors.slice()
   if(i%2){
    const dots=src.a.a.artwork.images[0].field.source
    dots.seed=seed+1
    dots.field.angle=Math.PI*r()
    dots.field.radius=.21+.185*r()
    dots.field.bandFrequency=24+27*r()
    src.amount=.24+.48*r()
    src.cx=.48*r()-.24
    src.cy=.48*r()-.24
    paint.field.a.flow.field.seed=seed+3
   }else{
    const waves=src.source.field
    waves.planeFrequency=1.4+7.1*r()
    waves.radialFrequency=2+6.5*r()
    waves.radialCenterX=.12+.76*r()
    waves.radialCenterY=.12+.76*r()
   }
  }
  auditGallery(g)
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  return repair?firstLines(g):g
 })
}
