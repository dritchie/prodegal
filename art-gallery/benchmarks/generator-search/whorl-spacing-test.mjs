import assert from 'node:assert/strict'
import fs from 'node:fs'
import {whorlSet} from './whorl.mjs'
import {shorterRest} from './whorl-spacing.mjs'
const root='../../dist/atelier/runs/'
for(const [j,g] of whorlSet(true).entries()){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const read=dir=>JSON.parse(fs.readFileSync(root+dir+'/'+String(j).padStart(2,'0')+'.json'))
 const a=read('whorlLocal'),b=read('whorlShort')
 assert.deepEqual(b,JSON.parse(JSON.stringify(shorterRest(g))))
 const changed=b.images[0].field.b
 assert(changed.neighborSpacing+changed.guideInfluence<=.601*changed.subdivisionSpacing)
 assert(changed.repulsionRadius<changed.subdivisionSpacing)
 for(const key of ['neighborSpacing','repulsionRadius','guideInfluence'])changed[key]=a.images[0].field.b[key]
 b.lineage.mode=a.lineage.mode
 assert.deepEqual(a,b)
}
console.log('64 shorter rest lengths verified. Same starting curves, colors and wind.')
