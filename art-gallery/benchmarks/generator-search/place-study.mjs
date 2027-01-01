// A matched comparison of only the two positions that changed in 1495.
// Reserve gallery seeds 16..47 of 1486 and rebuild both complete batches.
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
import {fitContours} from './contour-fit.mjs'
const root='../../dist/atelier/runs/'
const stop=()=>{if(fs.existsSync(root+'STOP'))process.exit(2)}
function save(g,v,q){
 stop()
 liveFields(g,v)
 colorPortfolio(g)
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
 const flag=root+'places/key-'+n+'.json'
 if(fs.existsSync(flag)&&['placeOld','placeNew'].every(dir=>[2*n,2*n+1].every(k=>fs.existsSync(root+dir+'/'+String(k).padStart(2,'0')+'.png'))))continue
 const old=bestBatch(1486,n+16)
 const {key,plan}=old[0].lineage.gallery
 old.forEach(g=>delete g.lineage.gallery)
 const next=portfolio(1495,forest(1495,plan,key),key)
 const positions=['openArc','cinder'].map(k=>next.findIndex(g=>g.lineage.experiment===k))
 assert.equal(old[positions[0]].lineage.mode,key%2?'wallpaper':'multiscale')
 assert.equal(old[positions[1]].lineage.mode,'logPolar')
 assert.equal(next.length,64)
 for(const [i,g] of next.entries())if(!positions.includes(i))assert.deepEqual(g,old[i])
 for(const [j,i] of positions.entries()){
  const suffix='/'+String(2*n+j).padStart(2,'0')
  save(old[i],1486,root+'placeOld'+suffix)
  save(next[i],1495,root+'placeNew'+suffix)
 }
 fs.writeFileSync(flag+'.tmp',JSON.stringify({key,positions,unchanged:62}))
 fs.renameSync(flag+'.tmp',flag)
 console.log(key,positions)
}
