// Compare a live studio draw with the adopted generator on the live key.
// Independent of the similarly numbered trial and the trial's page keys.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {forest} from './forest.mjs'
import {portfolio} from './mass-plan.mjs'
import {liveFields} from './live-fields.mjs'
import {fitCast} from './casts.mjs'
import {colorPortfolio} from './color-balance.mjs'
import {descendingWash} from './wash.mjs'
import {fitContours} from './contour-fit.mjs'
import {auditGallery} from './flock-audit.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const key=Number(process.argv[2]??1710),root='../../dist/atelier/runs/'
assert(Number.isInteger(key)&&key>=1710&&key<=1730)
const version=key===1730?1730:1700
const dir=root+key+'/'
const stop=()=>{if(fs.existsSync(root+'STOP'))process.exit(2)}
const plan=JSON.parse(fs.readFileSync(dir+'plan.json'))
const graphs=portfolio(version,forest(version,plan,key),key)
assert.equal(graphs.length,64)
assert.equal(graphs.filter(g=>g.lineage.experiment==='damask').length,Number(key===1730))
const limit=Date.now()+480000
for(const [i,g] of graphs.entries()){
 stop()
 const path=dir+String(i).padStart(2,'0')
 while(!fs.existsSync(path+'.png')&&Date.now()<limit){
  stop();await new Promise(resolve=>setTimeout(resolve,2000))
 }
 const saved=JSON.parse(fs.readFileSync(path+'.json'))
 const png=fs.readFileSync(path+'.png')
 for(const k of [16,20])assert.equal(png.readUInt32BE(k),900)
 assert.notEqual(saved.lineage.experiment,'tessera')
 assert.equal(saved.lineage.deal?.cycle,undefined)
 liveFields(g,version)
 if(g.lineage.experiment==='cast')fitCast(g)
 if(g.lineage.experiment!=='counterchange')colorPortfolio(g)
 descendingWash(g);fitContours(g)
 auditGallery(g);assertDistinctBlends(g)
 assert.deepEqual(JSON.parse(JSON.stringify(g)),saved)
}
console.log('Live batch',key,'64 programs match v'+version,'with the saved live plan and key')
