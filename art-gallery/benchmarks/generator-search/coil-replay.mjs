// Compare one position at 64 fresh gallery keys. Verify the 63 raw
// programs at each key before applying the same per-drawing calibration.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {png} from '../guided-review/png.mjs'
import {renderHybrid} from '../../dist/hybrid-renderer.js'
import {renderPixels} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {forest} from './forest.mjs'
import {auditGallery} from './flock-audit.mjs'
import {portfolio} from './mass-plan.mjs'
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
 auditGallery(g)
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
// Sample only keys on which the proposal intervenes. Do not select on the
// appearance of either side. Untouched pages are verified separately.
const study=process.argv[3]??'coil'
const test={
 fallow:{base:1750,v:1760,start:481000,affected:k=>k%2===0,prior:'ore',priorMode:'plane',next:'sorrel',mode:'regional'},
 riverbed:{base:1740,v:1750,start:475001,affected:k=>k%2===1,prior:k=>k%4===3?'bough':'routing',priorMode:k=>k%4===1?'shade':undefined,next:'oxbow',mode:'outline'},
 cutlight:{base:1730,v:1740,start:469001,affected:k=>k%2===1,prior:'facets',priorMode:'light',next:'penumbra',mode:'opening'},
 palisade:{base:1700,v:1730,start:463000,affected:k=>k%2===0,prior:'tiling',priorMode:'across',next:'damask',mode:'opening'},
 selvedge:{base:1700,v:1720,start:457001,affected:k=>k%2===1,prior:'soundings',priorMode:'shore',next:'soundings',mode:'shore'},
 tessera:{base:1700,v:1710,start:451000,affected:k=>k%2===0,prior:'routing',priorMode:'dihedral',next:'tessera',mode:k=>k%4===0?'axial':'paint'},
 newCoast:{base:1690,v:1700,start:445001,affected:k=>k%2===1,prior:'orbit',priorMode:'turn',next:'soundings',mode:'shore'},
 harbor:{base:1680,v:1690,start:439000,affected:k=>k%2===0,prior:'tides',priorMode:'banks',next:'islets',mode:(k,g)=>g.lineage.single.cuts<268?'outline':g.lineage.single.cuts<512?'hatch':'brush'},
 flint:{base:1670,v:1680,start:433001,affected:k=>k%2===1,prior:'facets',priorMode:'body',next:'flint',mode:(k,g)=>g.lineage.area>.5?'slide':'turn'},
 casement:{base:1640,v:1670,start:427000,affected:k=>k%2===0,prior:'routing',priorMode:'shade',next:'casement',mode:k=>['boundary','cells','reaction'][(k/2)%3]},
 coil:{v:1600,start:385000,affected:k=>k%3!==0,prior:'shale',next:'spool',mode:'before'},
 strand:{v:1610,start:391001,affected:k=>k%4===1,prior:'bough',next:'leading',mode:'along'},
 delta:{base:1610,v:1620,start:397000,affected:k=>k%2===0,prior:'routing',priorMode:'hyperbolic',next:'undertow',mode:'current'},
 flight:{base:1620,v:1630,start:403000,affected:k=>k%2===0,prior:'shale',next:'flock',mode:'fringe'},
 sedge:{base:1640,v:1660,start:421000,affected:k=>k%2===0,prior:'currents',priorMode:'finer',next:'millet',mode:'across'},
 marsh:{base:1640,v:1650,start:415001,affected:k=>k%2===1,prior:'facets',priorMode:'body',next:'millet',mode:'across'},
 silk:{base:1620,v:1640,start:409000,affected:k=>k%2===0,prior:'shale',next:'trail-weave',mode:'growth'}
}[study]
assert(test,'Unknown one-position experiment')
const keys=[]
for(let key=test.start;keys.length<64;key+=2)if(test.affected(key))keys.push(key)
const plan={depth:16,splice:.25,rarity:1.36}
for(let n=Number(process.argv[2]);n<64;n+=3){
 stop()
 const key=keys[n],flag=root+study+'/key-'+n+'.json',suffix='/'+String(n).padStart(2,'0')
 if(fs.existsSync(flag)&&[study+'Old',study+'New'].every(dir=>fs.existsSync(root+dir+suffix+'.png'))){
  assert.equal(JSON.parse(fs.readFileSync(flag)).key,key)
  continue
 }
 const base=test.base??1591
 const [old,trial]=[base,test.v].map(v=>portfolio(v,forest(v,plan,key),key))
 const j=trial.findIndex(g=>g.lineage.experiment===test.next)
 assert.equal(trial.length,64)
 assert.equal(old.length,64)
 assert(j>=0&&old[j].lineage.experiment===(typeof test.prior==='function'?test.prior(key):test.prior))
 const priorMode=typeof test.priorMode==='function'?test.priorMode(key):test.priorMode
 if(priorMode)assert.equal(old[j].lineage.mode,priorMode)
 const signals=trial.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id))
 assert.equal(new Set(signals).size,signals.length)
 for(let i=0;i<64;i++)if(i!==j)assert.deepEqual(old[i],trial[i])
 assert.equal(trial[j].lineage.mode,typeof test.mode==='function'?test.mode(key,trial[j]):test.mode)
 save(old[j],base,root+study+'Old'+suffix)
 save(trial[j],test.v,root+study+'New'+suffix)
 fs.writeFileSync(flag+'.tmp',JSON.stringify({key,position:j,unchanged:63}))
 fs.renameSync(flag+'.tmp',flag)
 console.log(n,key,j)
}
