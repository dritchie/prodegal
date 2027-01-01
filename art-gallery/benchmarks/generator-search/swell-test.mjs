import fs from 'node:fs'
import assert from 'node:assert/strict'
import {png} from '../guided-review/png.mjs'
import {renderPixels} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {audit} from './forest.mjs'
import {twoInks,sideLight} from './swell.mjs'
const root='../../dist/atelier/runs/'
const [,,mode,worker]=process.argv
const pad=i=>String(i).padStart(2,'0')
const rendering=worker!==undefined,read=p=>JSON.parse(fs.readFileSync(p+'.json'))
const inputs=new Set(),parentSets=new Set(),palette=new Set()
const [transform,dest]=({ink:[twoInks,'swellInk'],side:[sideLight,'swellSide']})[mode]
for(let i=0;i<64;i++){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 if(rendering&&i%3!==+worker)continue
 // Alternating controls cover every matched gallery current and a fixed
 // half of the exploratory scatter set. Neither depends on previous votes.
 const source=root+(i%2?'rimNew':'tidalScatter')+'/'+pad(i)
 const old=root+'swellOld/'+pad(i),next=root+dest+'/'+pad(i)
 const original=read(source)
 for(const ext of ['.json','.png']){
  if(rendering&&!fs.existsSync(old+ext))fs.linkSync(source+ext,old+ext)
  assert.equal(fs.statSync(old+ext).ino,fs.statSync(source+ext).ino)
 }
 const g=JSON.parse(JSON.stringify(transform(structuredClone(original))))
 audit(g.lineage.forms.map(form=>({form,inputs:{}})))
 validateProgram(g)
 assertDistinctBlends(g)
 assert.deepEqual(g.lineage.parents,original.lineage.parents)
 assert.deepEqual(g.colorPalette.latents,original.colorPalette.latents)
 if(mode==='ink'){
  assert.deepEqual(g.images.slice(1),original.images.slice(1))
  assert.deepEqual(g.images[0].field,original.images[0].field)
  assert.deepEqual(g.images[0].colors,g.colorPalette.colors)
  assert.deepEqual(g.colorPalette.inkColors,original.colorPalette.inkColors)
  const base=structuredClone(g)
  base.images[0].colors=original.images[0].colors
  base.lineage.colorDesign=original.lineage.colorDesign
  base.colorPalette=original.colorPalette
  assert.deepEqual(base,original)
 }
 if(mode==='side'){
  assert.deepEqual(g.colorPalette,original.colorPalette)
  assert.deepEqual(g.images[1],original.images[1])
  assert.deepEqual(g.images[0].field.a,original.images[0].field.a)
  const lit=g.images[0].field.b.a.a.a
  assert.equal(lit.op,'multiply')
  assert.deepEqual(lit.a,g.images[1].field)
  assert.equal(lit.b.op,'shapes')
  assert.deepEqual(lit,g.images[2].mask.source.field.a)
 }
 inputs.add(g.lineage.seed)
 parentSets.add(g.lineage.parents.join())
 palette.add(g.colorPalette.latents.join())
 if(rendering&&!fs.existsSync(next+'.png')){
  const pixels=renderPixels(g,900,undefined,null,{nativeResolution:true})
  fs.writeFileSync(next+'.json',JSON.stringify(g))
  fs.writeFileSync(next+'.tmp',png(900,900,pixels))
  fs.renameSync(next+'.tmp',next+'.png')
 }
 assert.deepEqual(read(next),g)
}
if(!rendering){
 for(const set of [inputs,parentSets,palette])assert.equal(set.size,64)
 console.log('Verified 64 native pairs with matching seeds, donors and palette inputs',mode)
}
