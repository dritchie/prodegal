import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {zoneSet} from './pigment-trails.mjs'
const first=checked('reedCross'),second=checked('reedZone',zoneSet())
assert.equal(second.ids.size,256)
let neutral=0,maxLight=0,maxChroma=0
for(const [i,g] of first.results.entries()){
 const q=second.results[i],p=g.colorPalette,r=q.colorPalette
 if(p.latents[11]<.078){
  assert.deepEqual(g,q)
  neutral++
  continue
 }
 assert.deepEqual(p.latents,r.latents)
 assert.deepEqual(q.images[0].colors,r.colors)
 assert.deepEqual(q.images[1].colors,r.inkColors)
 for(const key of ['lch','inkLch'])for(const [j,col] of p[key].entries()){
  maxLight=Math.max(maxLight,Math.abs(col[0]-r[key][j][0]))
  maxChroma=Math.max(maxChroma,r[key][j][1]-col[1])
 }
 q.images[0].colors=p.colors
 q.images[1].colors=p.inkColors
 q.colorPalette=p
 q.lineage.colorDesign=g.lineage.colorDesign
 assert.deepEqual(q,g)
}
console.log('64 matched motion fields, lighting and source graphs',{neutral,maxLight,maxChroma})
assert(maxLight<.008&&maxChroma<.008)
