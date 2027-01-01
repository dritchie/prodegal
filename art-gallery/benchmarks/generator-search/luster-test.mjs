import assert from 'node:assert/strict'
import fs from 'node:fs'
import {paleSet,grazingLight} from './murmuration.mjs'
import {auditFlock} from './flock-audit.mjs'
const root='../../dist/atelier/runs/'
const [a,b]=[false,true].map(paleSet)
for(const [i,g] of a.entries()){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 assert(g.colorPalette.light)
 assert.equal(g.lineage.mode,i%2?'fringe':'slope')
 for(const [name,t] of [['quillPale',g],['quillSoft',b[i]]]){
  const p=root+name+'/'+String(i).padStart(2,'0')
  const image=fs.readFileSync(p+'.png')
  for(const off of [16,20])assert.equal(image.readUInt32BE(off),900)
  const saved=JSON.parse(fs.readFileSync(p+'.json'))
  assert.deepEqual(saved,JSON.parse(JSON.stringify(t)))
  auditFlock(saved)
 }
 assert.deepEqual(grazingLight(g),b[i])
 const h=g.graph.nodes.root.controls.shade
 assert(h.ambient+h.diffuse<1.28)
 assert(h.shadingExponent>=.72)
}
assert.equal(new Set(a.flatMap(g=>g.lineage.parents)).size,448)
assert.equal(new Set(a.map(g=>g.colorPalette.latents.join())).size,64)
console.log('Verified 128 pale replays and isolated illumination changes')
