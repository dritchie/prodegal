// Local unranked review. Run from benchmarks/generator-search.
// Use the adopted page's actual plan with a separate sequence of portfolio keys.
// A portfolio is planned as a unit, including its slot and donor restrictions.
import fs from 'node:fs'
import {createInterface} from 'node:readline'
import {forest} from './forest.mjs'
import {portfolio} from './mass-plan.mjs'
import {liveFields} from './live-fields.mjs'
import {fitCast} from './casts.mjs'
import {colorPortfolio} from './color-balance.mjs'
import {descendingWash} from './wash.mjs'
import {fitContours} from './contour-fit.mjs'
import {place} from './quiet-lines.mjs'
import {renderHybrid} from '../../dist/hybrid-renderer.js'
import {renderPixels} from '../../dist/engine.js'
import {png} from '../guided-review/png.mjs'

const read = path => JSON.parse(fs.readFileSync(path))
function batch({revision,plan},key,page) {
  const graphs = portfolio(revision,forest(revision,plan,key),key)
  if (graphs.length !== 64) throw Error('Unexpected portfolio size')
  for (const [index,g] of graphs.entries()) g.lineage.gallery = {revision,page,index,key,plan}
  return graphs
}
// Finalize in the same order as the adopted gallery path in atelier.mjs.
function render(g) {
  const {revision} = g.lineage.gallery
  liveFields(g,revision)
  if (g.lineage?.experiment === 'cast') fitCast(g)
  if (g.lineage?.experiment !== 'counterchange') colorPortfolio(g)
  descendingWash(g)
  fitContours(g)
  if (g.lineage?.experiment === 'quiet-base') g = place(g).g
  const options = {nativeResolution:true}
  const pixels = g.version === 3 ? renderHybrid(g,900,undefined,options) : renderPixels(g,900,undefined,null,options)
  if (pixels.byteLength !== 900*900*4) throw Error('Unexpected pixel count')
  return {g,pixels}
}
if (process.argv[2] === '--verify') {
  const base='../../dist/atelier/runs/'+read('../../dist/atelier/runs/best.json').batches[0]+'/'
  const ref=read(base+'00.json').lineage.gallery
  const graphs=batch(ref,ref.key,ref.page)
  const names=new Set()
  for (const [i,graph] of graphs.entries()) {
    const k=graph.lineage.experiment ?? graph.lineage.kind
    if (names.has(k)) continue
    names.add(k)
    const {g,pixels}=render(graph)
    const path=base+String(i).padStart(2,'0')
    if (JSON.stringify(g)!==JSON.stringify(read(path+'.json')) || !png(900,900,pixels).equals(fs.readFileSync(path+'.png'))) throw Error('Replay mismatch '+path)
    console.log('verified',k,i)
    if (names.size>=5) break
  }
} else {
  for await (const line of createInterface({input:process.stdin})) {
    try {
      const task=JSON.parse(line)
      if (task.plan) {
        fs.writeFileSync(task.dest,JSON.stringify(batch(task,task.key,task.page)))
      } else {
        const {g,pixels}=render(read(task.source)[task.index])
        fs.writeFileSync(task.dest+'.json',JSON.stringify(g))
        fs.writeFileSync(task.dest+'.rgba',pixels)
      }
      console.log('OK')
    } catch(e) {
      console.log('ERROR '+JSON.stringify(e.stack))
    }
  }
}
