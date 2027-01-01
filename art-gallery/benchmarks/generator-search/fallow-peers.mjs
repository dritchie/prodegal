// Reconstruct the three unchanged Fibers drawings on each of 64 paired pages.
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
const part=Number(process.argv[2])
assert([0,1,2].includes(part))
for(let page=part;page<64;page+=3){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const trial=JSON.parse(fs.readFileSync(root+'fallow/key-'+page+'.json'))
 const key=481000+page*2
 assert.equal(trial.key,key)
 const batch=portfolio(1750,forest(1750,plan,key),key)
 const prior=batch[trial.position].lineage
 assert.equal(prior.experiment,'ore')
 const all=batch.flatMap((g,i)=>g.lineage.experiment==='fibers'?[i]:[])
 assert.equal(all.length,3)
 for(const [which,index] of all.entries()){
 const g=batch[index]
 if(fs.existsSync(root+'STOP'))process.exit(2)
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
 const out=root+'fallowPeers'+which+'/'
 fs.mkdirSync(out,{recursive:true})
 const file=out+String(page).padStart(2,'0')
 if(fs.existsSync(file+'.json'))assert.equal(fs.readFileSync(file+'.json','utf8'),JSON.stringify(g))
 else fs.writeFileSync(file+'.json',JSON.stringify(g),{flag:'wx'})
 if(!fs.existsSync(file+'.png')){
  const pixels=g.version===3?renderHybrid(g,900,undefined,{nativeResolution:true}):renderPixels(g,900,undefined,null,{nativeResolution:true})
  fs.writeFileSync(file+'.'+process.pid+'.tmp',png(900,900,pixels),{flag:'wx'})
  fs.renameSync(file+'.'+process.pid+'.tmp',file+'.png')
 }
 const saved=fs.readFileSync(file+'.png')
 for(const off of [16,20])assert.equal(saved.readUInt32BE(off),900)
 console.log('Native v1750 fibers',key,index)
 }
}
