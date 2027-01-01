import assert from 'node:assert/strict'
import fs from 'node:fs'
import {checked} from './air-test.mjs'
import {firstSet} from './firstlines-study.mjs'
import {firstLines} from './firstlines.mjs'
import {liveFields} from './live-fields.mjs'
import {renderPrograms} from '../../dist/program-format.js'
import {contourCurves,context} from '../../dist/fields.js'
const root='../../dist/atelier/runs/'
const prior=checked('firstlinesOld',firstSet(false)).results
const after=checked('firstlinesNew',firstSet(true)).results
const plant=g=>g.images[0].treatment==='applyPalette'?g.images[0].alpha:g.images[0].field.a.a
const curves=g=>contourCurves(plant(renderPrograms(g)).initialContours,{...context(128),nativeResolution:true})
const paths=[],points=[]
for(const [i,a] of prior.entries()){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const b=after[i], file=folder=>fs.readFileSync(root+folder+'/'+String(i).padStart(2,'0')+'.png')
 assert.equal(file('firstlinesOld').equals(file('firstlinesNew')),i>=32)
 assert.equal(firstLines(b),b)
 if(process.argv.includes('live')){
  const earlier=liveFields(structuredClone(a),1740)
  assert.deepEqual(liveFields(structuredClone(a),1741),firstLines(earlier))
  assert.deepEqual(earlier,a)
 }
 if(i>=32){
  assert.deepEqual(a,b)
  continue
 }
 assert.equal(curves(a).length,0)
 const result=curves(b)
 assert.equal(result.length,b.lineage.firstLines.paths)
 assert.equal(result.reduce((s,p)=>s+p.points.length,0),b.lineage.firstLines.points)
 assert(result.length>0&&result.length<=24&&b.lineage.firstLines.points<=384)
 assert.deepEqual(a.colorPalette,b.colorPalette)
 assert.deepEqual(plant(a).initialContours,plant(b).initialContours.a)
 paths.push(result.length)
 points.push(b.lineage.firstLines.points)
 for(const override of [{kind:'learned'},{experiment:'other'},{forms:[...a.lineage.forms,'isocontour']}]){
  const g={...a,lineage:{...a.lineage,...override}}
  assert.equal(firstLines(g),g)
 }
}
console.log('64 pairs, 32 identical controls, 32 initially empty inputs, two archived examples',
 paths.slice(0,2),points.slice(0,2),'ranges',Math.min(...paths),Math.max(...paths),Math.min(...points),Math.max(...points))
