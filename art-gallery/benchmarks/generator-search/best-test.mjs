import fs from 'node:fs'
import assert from 'node:assert/strict'
import {fitContours} from './contour-fit.mjs'
import {bestBatch} from './best-generator.mjs'
import {auditGallery} from './flock-audit.mjs'
import {liveFields} from './live-fields.mjs'
import {fitCast} from './casts.mjs'
import {colorPortfolio} from './color-balance.mjs'
import {descendingWash} from './wash.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'

const revision=Number(process.argv[2]),pages=Number(process.argv[3]??3)
const drawings=new Set(),ramps=new Set()
const first=Number(process.argv[4]??0)
assert(Number.isInteger(first)&&first>=0&&Number.isInteger(pages)&&pages>0&&first+pages<=64)
for(let page=first;page<first+pages;page++){
 if(fs.existsSync("../../dist/atelier/runs/STOP"))process.exit(2)
 const batch=bestBatch(revision,page)
 const sources=new Set(),seen=new Set()
 assert.equal(batch.length,64)
 for(const [i,g] of batch.entries()){
  if(fs.existsSync("../../dist/atelier/runs/STOP"))process.exit(2)
  const path='../../dist/atelier/runs/best-'+revision+'-'+page+'/'+String(i).padStart(2,'0')+'.json'
  if(process.env.ATELIER_WAIT_FOR_RENDER==='yes'){
   // Wait for the atomically renamed PNG, which follows the JSON write.
   const until=Date.now()+480000
   while(!fs.existsSync(path.slice(0,-5)+'.png')&&Date.now()<until){
    if(fs.existsSync('../../dist/atelier/runs/STOP'))process.exit(2)
    await new Promise(resolve=>setTimeout(resolve,1000))
   }
  }
  const saved=JSON.parse(fs.readFileSync(path))
  liveFields(g,revision)
  if(g.lineage.experiment==='cast')fitCast(g)
  if(g.lineage.experiment!=='counterchange')colorPortfolio(g)
  if(revision>=1562)descendingWash(g)
  if(revision>=1419)fitContours(g)
  assert.deepEqual(JSON.parse(JSON.stringify(g)),saved)
  assert.equal(saved.lineage.kind,'keeper-forest')
  auditGallery(g)
  assertDistinctBlends(saved)
  const key=g.colorPalette.latents.join()
  assert(!seen.has(key));seen.add(key)
  ramps.add(key)
  const shape=JSON.stringify(saved.graph??saved.images)
  assert(!drawings.has(shape));drawings.add(shape)
  for(const s of g.lineage.signals??[]){
   assert(!sources.has(s.id));sources.add(s.id)
  }
 }
 console.log(revision,page,'checked',batch.length,'draws')
}
console.log(drawings.size,'distinct programs and',ramps.size,'distinct palette draws')
