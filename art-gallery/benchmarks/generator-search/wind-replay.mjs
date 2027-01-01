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
import {periodicSource} from './whorl.mjs'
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
// A non-visual filter selects only keys affected by the field rule.
// Use fresh keys reserved for this study, separated by two.
const keys=[]
for(let key=342600;keys.length<64;key+=2){
 if(periodicSource(979000000+key*64))keys.push(key)
}
const plan={depth:16,splice:.25,rarity:1.36}
for(let n=Number(process.argv[2]);n<64;n+=4){
 stop()
 const key=keys[n]
 const flag=root+'windReplay/key-'+n+'.json'
 const suffix='/'+String(n).padStart(2,'0')
 if(fs.existsSync(flag)&&['windOld','windNew'].every(dir=>fs.existsSync(root+dir+suffix+'.png'))){
  assert.equal(JSON.parse(fs.readFileSync(flag)).key,key)
  continue
 }
 const [old,trial]=[1582,1590].map(v=>portfolio(v,forest(v,plan,key),key))
 const j=trial.findIndex(g=>g.lineage.experiment==='whorl')
 assert.equal(trial.length,64)
 assert.equal(old.length,64)
 assert(j>=0&&old[j].lineage.experiment==='whorl')
 const signals=trial.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id))
 assert.equal(new Set(signals).size,signals.length)
 for(let i=0;i<64;i++)if(i!==j)assert.deepEqual(old[i],trial[i])
 assert.deepEqual(old[j].lineage.signals.slice(0,2),trial[j].lineage.signals.slice(0,2))
 assert(['cells','ridged','fbm'].includes(old[j].lineage.type))
 assert.equal(trial[j].lineage.type,periodicSource(trial[j].lineage.seed))
 assert.deepEqual(old[j].colorPalette,trial[j].colorPalette)
 save(old[j],1582,root+'windOld'+suffix)
 save(trial[j],1590,root+'windNew'+suffix)
 fs.writeFileSync(flag+'.tmp',JSON.stringify({key,position:j,unchanged:63}))
 fs.renameSync(flag+'.tmp',flag)
 console.log(n,key,j)
}
