import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {sorrelSet} from './sorrel.mjs'
import {checkSwale} from './swale-test.mjs'
import {hexLch} from '../../dist/continuous-palette.js'
export function checkSorrel(g){
 const p=g.colorPalette
 assert.equal(g.lineage.experiment,'sorrel')
 assert.equal(g.lineage.mode,p.design==='sorrel'?'regional':'layers')
 assert.deepEqual(g.images[0].colors,p.colors)
 assert.deepEqual(g.images[1].colors,p.inkColors)
 assert.deepEqual(p.colors.map(hexLch),p.lch)
 assert.deepEqual(p.inkColors.map(hexLch),p.inkLch)
 const s=structuredClone(g)
 s.lineage.experiment='swale'
 s.lineage.mode='lit'
 checkSwale(s)
}
if(process.argv[2]==='sorrel'){
 const [a,b]=[false,true].map(r=>checked(r?'sorrelRegions':'sorrelLayers',sorrelSet(r)))
 assert.equal(a.ids.size,64)
 assert.deepEqual(a.ids,b.ids)
 for(const [i,g] of a.results.entries()){
  const h=b.results[i]
  checkSorrel(g);checkSorrel(h)
  assert.deepEqual(g.lineage.signals,h.lineage.signals)
  assert.deepEqual(h.colorPalette.latents,g.colorPalette.latents)
  const images=structuredClone(h.images)
  for(let j=0;j<2;j++)images[j].colors=g.images[j].colors
  assert.deepEqual(images,g.images)
 }
 console.log('64 disjoint keeper chips, identical fields, brush paths, lighting and latent colors')
}
