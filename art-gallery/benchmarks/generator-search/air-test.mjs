import assert from 'node:assert/strict'
import fs from 'node:fs'
import {nightSet} from './prismatic-tide.mjs'
import {auditFlock,auditGallery} from './flock-audit.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {starSet} from './lodestar.mjs'
const root='../../dist/atelier/runs/'
export function checked(name,expected){
 const ramps=new Set(),ids=new Set()
 const results=Array.from({length:64},(_,i)=>{
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const f=root+name+'/'+String(i).padStart(2,'0')
  const g=JSON.parse(fs.readFileSync(f+'.json')),png=fs.readFileSync(f+'.png')
  for(const offset of [16,20])assert.equal(png.readUInt32BE(offset),900)
  if(expected)assert.deepEqual(JSON.parse(JSON.stringify(expected[i])),g)
  const p=g.colorPalette
  assert.equal(p.latents.length,12)
  ramps.add(p.latents.join())
  auditGallery(g)
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  for(const id of g.lineage.parents)ids.add(id)
  return g
 })
 assert.equal(ramps.size,64)
 return {results,ids}
}
function arc(){
 const old=checked('flightNew').results,trial=checked('flightArc',nightSet()).results
 let neutral=0
 for(const [i,g] of trial.entries()){
  const q=old[i],p=g.colorPalette
  auditFlock(q);auditFlock(g)
  if(p.latents[11]<.095){
   neutral++
   assert.deepEqual(q,g)
   continue
  }
  const original=q.colorPalette
  assert.deepEqual(p.latents,original.latents)
  for(const key of ['lch','inkLch'])for(const [j,col] of p[key].entries()){
   // Only the last ink stop on pale paper can land within a few
   // sRGB codes of black, where a single code has a large effect on L.
   const dark=p.light&&key==='inkLch'&&j===4&&col[0]<.07&&original[key][j][0]<.07
   assert(Math.abs(col[0]-original[key][j][0])<(dark?.015:.008))
  }
  for(const k of ['aa','ab','b'])g.graph.nodes[k].genome.images[0].colors=q.graph.nodes[k].genome.images[0].colors
  g.colorPalette=original
  g.lineage.colorDesign=q.lineage.colorDesign
  assert.deepEqual(q,g)
 }
 assert.equal(neutral,10)
 console.log('Verified 64 pairs, 54 color changes and 10 identical neutral controls')
}
function stars(){
 const first=checked('starFree',starSet(false)),second=checked('starBound',starSet(true))
 for(const set of [first,second]){
  assert.equal(set.ids.size,320)
  for(const g of set.results){
   const [back,raised]=g.images
   const {a:{a:body,b:path},b:dots}=raised.field
   assert.deepEqual(g.images[2].mask,body)
   assert.deepEqual(dots.source.field.b,body)
   assert.deepEqual(dots.source.field.a,path)
   assert.equal(dots.source.op,'stipplePattern')
   assert.equal(path.a.op,'physarum')
   assert.deepEqual(path.a.driver,body)
   const tree=body.a.a.a
   assert.equal(tree.op,'branches')
   assert.deepEqual(tree.driver,back.field)
   assert.deepEqual(tree.flow,path.a.flow)
   assert.deepEqual(tree.flow.field,back.field)
   assert.equal(raised.normalBoundary,'frame')
   const bad=structuredClone(g)
   bad.lineage.forms.push('branches')
   assert.throws(()=>auditGallery(bad),/duplicate/)
  }
 }
 for(const [i,g] of first.results.entries()){
  const secondDraw=second.results[i]
  const f=g.images[1].field
  for(const path of [f.a.b,f.b.source.field.a]){
   assert.equal(path.a.guideInfluence,0)
   path.a.guideInfluence=g.lineage.pull
  }
  g.lineage.mode='drawn'
  assert.deepEqual(g,secondDraw)
 }
 console.log('Verified 64 pairs, 320 distinct donors, one change in attraction strength per pair')
}
if(process.argv[2]==='arc')arc()
if(process.argv[2]==='stars')stars()
