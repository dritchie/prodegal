import assert from 'node:assert/strict'
import fs from 'node:fs'
import {nacreSet} from './nacre.mjs'
import {tugSet} from './tug.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
const root='../../dist/atelier/runs/',read=p=>JSON.parse(fs.readFileSync(root+p+'.json'))
const bank=read('references/forest')
function check(g,name,i,used){
 assert(!fs.existsSync(root+'STOP'))
 validateProgram(g)
 assertDistinctBlends(g)
 assert.deepEqual(JSON.parse(JSON.stringify(g)),read(name+'/'+String(i).padStart(2,'0')))
 if(i%16===0)used.clear()
 for(const {id} of g.lineage.signals){assert(!used.has(id));used.add(id)}
 const chain=g.lineage.forms.map(form=>({form,inputs:{}}))
 audit(chain)
 for(const {form} of chain){
  if(form!=='art')assert.throws(()=>audit([...chain,{form,inputs:{}},{form:'artworkChannel',inputs:{}}]),/duplicate producer/)
 }
 // One producer per operation, even when a mask reads a shared graph.
 const paths=new Map()
 function visit(v){
  if(!v||typeof v!=='object')return
  if(v.op&&!['patternChannel','fluidChannel'].includes(v.op)){
   if(paths.has(v.op))assert.deepEqual(v,paths.get(v.op))
   paths.set(v.op,v)
  }
  for(const x of Object.values(v))visit(x)
 }
 visit(g.images)
 const [ground,ink,{mask}]=g.images
 if(name.startsWith('nacre')){
  const {id,j,prev}=g.lineage.signals[0],field=mask.a.a.source.field
  const detail=name==='nacreLoose'?field:field.a
  assert.equal(bank[id][j].inputs.flow,prev+'.velocity')
  assert.equal(detail.op,bank[id][j].form)
  assert.equal(detail.flow.op,'fluidChannel')
  assert.equal(detail.flow.channel,'velocity')
  assert.equal(detail.flow.source.op,'fluid')
  for(const [k,v] of Object.entries(bank[id][prev].params))assert.deepEqual(detail.flow.source[k],v)
  for(const [k,v] of Object.entries(bank[id][j].params)){
   // The compiler omits the unused iso level on parametric curves.
   if(k==='isoLevel'&&detail.op==='growth'&&!detail.initialField){assert(!detail.initialContours);continue}
   assert.deepEqual(detail[k],v)
  }
  const cut=name==='nacreCut'
  const volume=cut?ground.field.a.a:ground.field
  const body=cut?ink.field:ink.field.a
  if(cut)assert.deepEqual(ground.field.b.a,mask.a.a)
  assert.deepEqual(mask.a.b,volume)
  assert.deepEqual(volume.b,body)
  if(field.op==='mix')assert.deepEqual(field.b,body)
  assert.equal(body.a.a.op,'cells')
 }else{
  const {flow,field}=mask.source,cross=['tugCross','tugInk','spineTurn','spineInk'].includes(name)
  const pull=cross?flow.a:flow
  assert.equal(pull.flowBoundary,'frame')
  assert.deepEqual(field,ink.field)
  assert.deepEqual(pull.field,ground.field)
  assert.deepEqual(pull.field,field.a)
  for(const [k,{id,j,prev,channel}] of g.lineage.signals.entries()){
   if(k===0&&name.startsWith('spine')){
    const [a,b,c]=g.lineage.signals[0].anatomyAt
    assert.equal(bank[id][j].form,'julia')
    assert(a>.058&&b>.026&&b<.22&&c<.035)
    continue
   }
   assert.equal(bank[id][j].inputs.field,prev+'.'+channel)
   assert.equal(bank[id][j].form,k?'curl':'gradient')
  }
  if(cross){
   assert.equal(flow.b.flowBoundary,'frame')
   assert.deepEqual(flow.b.field,field.b)
   assert(Math.abs(Math.hypot(pull.amount,flow.b.amount)-.87)<1e-6)
  }
 }
}
function compare(a,b,l,r){
 const used=[new Set(),new Set()],colors=new Set()
 assert.equal(l.length,64)
 assert.equal(r.length,64)
 for(const [i,g] of l.entries()){
  check(g,a,i,used[0]);check(r[i],b,i,used[1])
  if(['tugInk','spineInk'].includes(b)){
   assert.deepEqual(g.colorPalette.latents,r[i].colorPalette.latents)
   assert.deepEqual(g.colorPalette.colors,r[i].colorPalette.colors)
   for(const [k,[l]] of g.colorPalette.inkLch.entries())assert(Math.abs(l-r[i].colorPalette.inkLch[k][0])<.006)
   assert.deepEqual(g.images[2],r[i].images[2])
   assert.deepEqual(g.images[1].field,r[i].images[1].field)
  }else assert.deepEqual(g.colorPalette,r[i].colorPalette)
  assert.deepEqual(g.lineage.signals,r[i].lineage.signals)
  if(b==='nacreCut')assert.deepEqual(g.images[2].mask,r[i].images[2].mask)
  else if(!['tugInk','spineInk'].includes(b))assert.deepEqual(g.images.slice(0,2),r[i].images.slice(0,2))
  colors.add(g.colorPalette.latents.join())
 }
 if(a==='spinePull')assert.equal(new Set(l.flatMap(g=>g.lineage.parents)).size,128)
 assert.equal(colors.size,64)
 console.log('Verified 64 matched programs on both sides, donor provenance, shared geometry and distinct operations',a,b)
}
if(process.argv.length===2||process.argv.includes('nacre'))compare('nacreLoose','nacreSet',nacreSet('loose'),nacreSet('fitted'))
if(process.argv.length===2||process.argv.includes('tug'))compare('tugPull','tugCross',tugSet(false),tugSet(true))

if(process.argv.length===2||process.argv.includes('mineralInk'))compare('tugCross','tugInk',tugSet(true),tugSet(true,true))
if(process.argv.length===2||process.argv.includes('incision'))compare('nacreSet','nacreCut',nacreSet('fitted'),nacreSet('cut'))
if(process.argv.length===2||process.argv.includes('spine'))compare('spinePull','spineTurn',tugSet(false,false,true),tugSet(true,false,true))
if(process.argv.length===2||process.argv.includes('azure'))compare('spineTurn','spineInk',tugSet(true,false,true),tugSet(true,true,true))

