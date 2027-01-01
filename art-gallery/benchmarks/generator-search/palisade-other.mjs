// Reconstruct the other, unchanged tiling on each of 64 paired pages.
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
 const trial=JSON.parse(fs.readFileSync(root+'palisade/key-'+page+'.json'))
 const key=463000+page*2
 assert.equal(trial.key,key)
 const batch=portfolio(1700,forest(1700,plan,key),key)
 const tilings=batch.flatMap((g,i)=>g.lineage.experiment==='tiling'?[i]:[])
 assert.equal(tilings.length,2)
 assert.equal(tilings[page%2],trial.position)
 const index=tilings[1-page%2],g=batch[index]
 assert.equal(g.lineage.experiment,'tiling')
 assert.equal(g.lineage.mode,'across')
 assert([2,3].includes(g.version))
 liveFields(g,1700)
 colorPortfolio(g)
 descendingWash(g)
 fitContours(g)
 auditGallery(g)
 assertDistinctBlends(g)
 validateProgram(g)
 validateProgram(renderPrograms(g))
 g.lineage.control={revision:1700,key,index}
 const out=root+'palisadeOther/'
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
 console.log('Native v1700 diagnostic',key,index)
}
