// A matched comparison of only the two positions that changed in 1520.
// Reserve gallery seeds 16..47 of 1507 and rebuild both complete batches.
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
 const flag=root+'fault/key-'+n+'.json'
 if(fs.existsSync(flag)&&['faultOld','faultNew'].every(dir=>[2*n,2*n+1].every(k=>fs.existsSync(root+dir+'/'+String(k).padStart(2,'0')+'.png'))))continue
 // Use 1507's reserved keys with the current reflected boundary.
 const {key,plan}=bestBatch(1507,n+16)[0].lineage.gallery
 const old=portfolio(1513,forest(1513,plan,key),key)
 const next=portfolio(1520,forest(1520,plan,key),key)
 const positions=['dihedral','hyperbolic'].map(mode=>old.findIndex((g,i)=>g.lineage.mode===mode&&next[i].lineage.experiment==='shale'))
 assert(positions.every(i=>i>=0))
 assert.equal(next.length,64)
 for(const [i,g] of next.entries())if(!positions.includes(i))assert.deepEqual(g,old[i])
 for(const [j,i] of positions.entries()){
  const suffix='/'+String(2*n+j).padStart(2,'0')
  save(old[i],1513,root+'faultOld'+suffix)
  save(next[i],1520,root+'faultNew'+suffix)
 }
 fs.writeFileSync(flag+'.tmp',JSON.stringify({key,positions,unchanged:62}))
 fs.renameSync(flag+'.tmp',flag)
 console.log(key,positions)
}
