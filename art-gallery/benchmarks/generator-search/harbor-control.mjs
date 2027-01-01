// Reconstruct the earlier banks at the two affected gallery keys.
// This diagnostic control never enters either gallery.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {png} from '../guided-review/png.mjs'
import {renderPixels} from '../../dist/engine.js'
import {forest} from './forest.mjs'
import {portfolio} from './mass-plan.mjs'
import {auditGallery} from './flock-audit.mjs'
import {liveFields} from './live-fields.mjs'
import {colorPortfolio} from './color-balance.mjs'
import {descendingWash} from './wash.mjs'
import {fitContours} from './contour-fit.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
const root='../../dist/atelier/runs/'
const plan={depth:16,splice:.25,rarity:1.36}
for(const [page,index] of [[0,42],[2,15]]){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const key=218560+page
 const g=portfolio(1680,forest(1680,plan,key),key)[index]
 assert.equal(g.lineage.experiment,'tides')
 assert.equal(g.lineage.mode,'banks')
 assert.equal(g.version,2)
 liveFields(g,1680)
 colorPortfolio(g)
 descendingWash(g)
 fitContours(g)
 auditGallery(g)
 assertDistinctBlends(g)
 validateProgram(g)
 validateProgram(renderPrograms(g))
 g.lineage.control={revision:1680,key,index}
 const out=root+'harborPrior/'
 fs.mkdirSync(out,{recursive:true})
 const file=out+String(page).padStart(2,'0')
 if(fs.existsSync(file+'.json'))assert.equal(fs.readFileSync(file+'.json','utf8'),JSON.stringify(g))
 else fs.writeFileSync(file+'.json',JSON.stringify(g),{flag:'wx'})
 if(!fs.existsSync(file+'.png')){
  const pixels=renderPixels(g,900,undefined,null,{nativeResolution:true})
  fs.writeFileSync(file+'.tmp',png(900,900,pixels))
  fs.renameSync(file+'.tmp',file+'.png')
 }
 const saved=fs.readFileSync(file+'.png')
 for(const off of [16,20])assert.equal(saved.readUInt32BE(off),900)
 console.log('Native v1680 diagnostic',key,index)
}
