// A matched comparison of only the two positions that changed in 1570.
// Reserve gallery seeds 16..47 of 1562 and rebuild both complete batches.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {png} from '../guided-review/png.mjs'
import {renderHybrid} from '../../dist/hybrid-renderer.js'
import {renderPixels} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {forest,audit} from './forest.mjs'
import {portfolio} from './mass-plan.mjs'
import {bestBatch} from './best-generator.mjs'
import {liveFields} from './live-fields.mjs'
import {colorPortfolio} from './color-balance.mjs'
import {descendingWash} from './wash.mjs'
import {fitContours} from './contour-fit.mjs'
const root='../../dist/atelier/runs/'
const stop=()=>{if(fs.existsSync(root+'STOP'))process.exit(2)}
function save(g,v,q){
 stop()
 liveFields(g,v)
 if(g.lineage.experiment!=='counterchange')colorPortfolio(g)
 descendingWash(g)
 fitContours(g)
 audit(g.lineage.forms.map(form=>({form,inputs:{}})))
 assertDistinctBlends(g)
 if(fs.existsSync(q+'.png')){
  assert.equal(JSON.stringify(g),fs.readFileSync(q+'.json','utf8'))
  return
 }
 const pixels=g.version===3?renderHybrid(g,900,undefined,{nativeResolution:true}):renderPixels(g,900,undefined,null,{nativeResolution:true})
 fs.writeFileSync(q+'.json',JSON.stringify(g))
 fs.writeFileSync(q+'.tmp',png(900,900,pixels))
 fs.renameSync(q+'.tmp',q+'.png')
}
for(let n=Number(process.argv[2]);n<32;n+=3){
 stop()
 const flag=root+'rim/key-'+n+'.json'
 if(fs.existsSync(flag)&&['rimOld','rimNew'].every(dir=>[2*n,2*n+1].every(k=>fs.existsSync(root+dir+'/'+String(k).padStart(2,'0')+'.png'))))continue
 const old=bestBatch(1562,n+16)
 const {key,plan}=old[0].lineage.gallery
 for(const g of old)delete g.lineage.gallery
 const next=portfolio(1570,forest(1570,plan,key),key)
 const positions=['continent','tidal'].map(name=>next.findIndex(g=>g.lineage.experiment===name))
 assert(positions.every((i,j)=>i>=0&&old[i].lineage.experiment===['counterchange',key%2?'panes':'bough'][j]))
 assert.equal(next.length,64)
 for(const [i,g] of next.entries())if(!positions.includes(i)){
  assert.deepEqual(g,old[i])
  for(const [base,v] of [[old[i],1562],[g,1570]]){
   liveFields(base,v)
   if(base.lineage.experiment!=='counterchange')colorPortfolio(base)
   descendingWash(base)
   fitContours(base)
  }
  assert.deepEqual(g,old[i])
 }
 for(const [j,i] of positions.entries()){
  const suffix='/'+String(2*n+j).padStart(2,'0')
  save(old[i],1562,root+'rimOld'+suffix)
  save(next[i],1570,root+'rimNew'+suffix)
 }
 fs.writeFileSync(flag+'.tmp',JSON.stringify({key,positions,unchanged:62}))
 fs.renameSync(flag+'.tmp',flag)
 console.log(key,positions)
}
