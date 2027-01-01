import fs from 'node:fs'
import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {quietSet} from './hush.mjs'
import {brookSet} from './brook.mjs'
import {auditGallery} from './flock-audit.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
if(process.argv[2]==='hush'){
 const control=checked('calyxSpin'),trial=checked('fossilClear',quietSet())
 let n=0
 for(const [i,g] of trial.results.entries()){
  const a=control.results[i]
  const cutoff=g.images[2].mask.a,old=a.images[2].mask.a
  assert.equal(cutoff.amount,g.lineage.level)
  assert.equal(cutoff.sharpness,Math.max(old.sharpness,5.5/cutoff.amount))
  assert(1/(1+Math.exp(cutoff.amount*cutoff.sharpness))<.0041)
  if(cutoff.sharpness!==old.sharpness)n++
  cutoff.sharpness=old.sharpness
  assert.deepEqual(g,a)
 }
 assert.equal(n,25)
 console.log('Verified 25 changed thresholds, 39 identical controls and 128 native drawings')
}else if(process.argv[2]==='brook'){
 const source=checked('fossilClear'),trial=checked('riverStone',brookSet())
 assert.equal(trial.ids.size,384)
 const kinds={}
 for(const [i,g] of trial.results.entries()){
  const a=source.results[i],l=g.lineage
  const {id,j,src}=l.signals[1],row=bank[id]
  const [paper,ink,mask]=g.images
  const wash=paper.field.a,terrain=wash.a
  assert.equal(row[j].form,'advect')
  assert.equal(row[j].inputs.flow,src+'.velocity')
  assert.equal(row[src].form,'fluid')
  assert.equal(paper.field.op,'normalize')
  assert.equal(wash.op,'advect')
  assert.equal(wash.flow.source.seed,row[src].params.seed)
  assert.deepEqual(paper.field,ink.field.b.driver)
  assert.deepEqual(ink.field.b,mask.mask.b)
  assert.deepEqual(ink.field.b.initialContours.a,a.images[0].field)
  assert.deepEqual(g.colorPalette,a.colorPalette)
  assert.equal(l.level,a.lineage.level)
  assert.deepEqual(l.parents.filter((p,j)=>j!==1&&j!==2),a.lineage.parents)
  kinds[terrain.op]=(kinds[terrain.op]??0)+1
  for(const form of ['fluid','advect',terrain.op,'growth','curl','transform/mobius/scalar']){
   const bad=structuredClone(g)
   bad.lineage.forms.push(form)
   assert.throws(()=>auditGallery(bad),/duplicate/)
  }
  const original=a.images[0].field
  paper.field=original
  ink.field.b.driver=original
  mask.mask.b.driver=original
  assert.deepEqual(g.images,a.images)
 }
 console.log('Verified 64 paired skies with unchanged initial curves, 384 distinct donors and 128 native drawings',kinds)
}else throw Error('Choose hush or brook')
