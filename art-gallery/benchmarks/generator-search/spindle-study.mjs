// Compare one position at 64 fresh gallery keys. Verify the 63 raw
// programs at each key before applying the same per-drawing calibration.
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
for(let n=Number(process.argv[2]);n<64;n+=4){
 stop()
 const flag=root+'spindle/key-'+n+'.json'
 const suffix='/'+String(n).padStart(2,'0')
 if(fs.existsSync(flag)&&['spindleOld','spindleNew'].every(dir=>fs.existsSync(root+dir+suffix+'.png')))continue
 // Each version supplies 32 otherwise unused keys and the same forest plan.
 const v=n<32?1570:1580,page=16+n%32
 const first=bestBatch(v,page)
 const {key,plan}=first[0].lineage.gallery
 for(const g of first)delete g.lineage.gallery
 const second=v===1570?1580:1570
 const other=portfolio(second,forest(second,plan,key),key)
 const [old,trial]=v===1570?[first,other]:[other,first]
 const j=trial.findIndex(g=>g.lineage.experiment==='whorl')
 assert.equal(trial.length,64)
 assert.equal(old.length,64)
 assert(j>=0&&old[j].lineage.experiment==='fibers')
 const signals=trial.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id))
 assert.equal(new Set(signals).size,signals.length)
 for(let i=0;i<64;i++)if(i!==j)assert.deepEqual(old[i],trial[i])
 save(old[j],1570,root+'spindleOld'+suffix)
 save(trial[j],1580,root+'spindleNew'+suffix)
 fs.writeFileSync(flag+'.tmp',JSON.stringify({key,position:j,unchanged:63}))
 fs.renameSync(flag+'.tmp',flag)
 console.log(n,key,j)
}
