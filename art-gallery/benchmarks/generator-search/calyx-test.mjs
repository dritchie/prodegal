import fs from 'node:fs'
import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {calyxSet} from './calyx.mjs'
import {context,contourCurves} from '../../dist/fields.js'

const a=checked('calyxPush',calyxSet(false)),b=checked('calyxSpin',calyxSet(true))
const ghost=[],forms={}
let curves=0
assert.equal(a.ids.size,256)
assert.deepEqual(a.ids,b.ids)
for(const [i,g] of a.results.entries()){
 if(fs.existsSync('../../dist/atelier/runs/STOP'))process.exit(2)
 const q=b.results[i],l=g.lineage
 const [paper,ink,cut]=g.images,body=cut.mask.a,lace=ink.field.b,ribs=paper.field.b.a
 assert.equal(ink.normalBoundary,'frame')
 assert.equal(ribs.op,'transform')
 assert.equal(ribs.a.op,'cells')
 assert.equal(paper.field.op,'multiply')
 assert.equal(lace.op,'growth')
 assert.equal(lace.flow.op,'gradient')
 assert.equal(lace.flow.flowBoundary,'frame')
 assert.deepEqual(lace.flow.field,ribs)
 assert.deepEqual(lace.driver,paper.field)
 assert.deepEqual(lace.initialContours.a,paper.field)
 assert.deepEqual(lace,cut.mask.b)
 assert.deepEqual(body.a,paper.field)
 assert.equal(ink.field.a.source.op,'hatching')
 assert.deepEqual(ink.field.a.source.field,ribs)
 assert.equal(body.amount,l.level)
 assert.equal(lace.initialContours.isoLevel,l.level)
 const n=contourCurves(lace.initialContours,{...context(900),nativeResolution:true}).length
 assert(n>0)
 curves+=n
 const origin=1/(1+Math.exp(l.level*body.sharpness))
 if(origin>.05)ghost.push([i,Number(origin.toFixed(3))])
 const kind=l.radial?'radial':l.shape
 forms[kind]=(forms[kind]??0)+1
 for(const path of [lace,cut.mask.b])path.flow.op='curl'
 l.mode='spin'
 l.forms=l.forms.map(op=>op==='gradient'?'curl':op)
 l.edges=l.edges.map(s=>s.replace('gradient','curl'))
 assert.deepEqual(g,q)
}
console.log('Verified 64 pairs and 256 donors. Initial curves',curves,forms,'Mask at zero exceeds 5%',ghost)
