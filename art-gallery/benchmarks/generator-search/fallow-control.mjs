// Reconstruct the earlier ore plane on the affected page.
// This diagnostic control never enters either gallery.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {png} from '../guided-review/png.mjs'
import {renderHybrid} from '../../dist/hybrid-renderer.js'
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
for(const page of [0,2]){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const key=223040+page
 const index=portfolio(1760,forest(1760,plan,key),key).findIndex(g=>g.lineage.experiment==='sorrel')
 assert(index>=0)
 const g=portfolio(1750,forest(1750,plan,key),key)[index]
 assert.equal(g.lineage.experiment,'ore')
 assert.equal(g.lineage.mode,'plane')
 assert([2,3].includes(g.version))
 liveFields(g,1750)
 colorPortfolio(g)
 descendingWash(g)
 fitContours(g)
 auditGallery(g)
 assertDistinctBlends(g)
 validateProgram(g)
 validateProgram(renderPrograms(g))
 g.lineage.control={revision:1750,key,index}
 const out=root+'fallowPrior/'
 fs.mkdirSync(out,{recursive:true})
 const file=out+String(page).padStart(2,'0')
 if(fs.existsSync(file+'.json'))assert.equal(fs.readFileSync(file+'.json','utf8'),JSON.stringify(g))
 else fs.writeFileSync(file+'.json',JSON.stringify(g),{flag:'wx'})
 if(!fs.existsSync(file+'.png')){
  const pixels=g.version===3?renderHybrid(g,900,undefined,{nativeResolution:true}):renderPixels(g,900,undefined,null,{nativeResolution:true})
  fs.writeFileSync(file+'.tmp',png(900,900,pixels),{flag:'wx'})
  fs.renameSync(file+'.tmp',file+'.png')
 }
 const saved=fs.readFileSync(file+'.png')
 for(const off of [16,20])assert.equal(saved.readUInt32BE(off),900)
 console.log('Native v1750 diagnostic',key,index)
}
