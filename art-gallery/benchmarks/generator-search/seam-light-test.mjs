import fs from 'node:fs'
import assert from 'node:assert/strict'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
import {auditNested} from './nested.mjs'
import {seamSet} from './seam-light.mjs'
import {spoolSet} from './spool.mjs'
import {opalSet} from './opal.mjs'
const root='../../dist/atelier/runs/'
const tests=[
 ['seamDark','seamPale',seamSet,4],
 ['spoolAfter','spoolBefore',spoolSet,4],
 ['opalHigh','opalLow',opalSet,7]
]
const palettes=new Set()
const differences=[]
for(const [old,trial,generate,count] of tests){
 const sets=[false,true].map(v=>generate(v)),donors=new Set()
 for(let i=0;i<64;i++){
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const file='/'+String(i).padStart(2,'0')+'.json'
  const [a,b]=[old,trial].map((name,k)=>{
   const g=JSON.parse(fs.readFileSync(root+name+file))
   assert.deepEqual(JSON.parse(JSON.stringify(sets[k][i])),g)
   if(g.version===3)auditNested(g.lineage.structure)
   else audit(g.lineage.forms.map(form=>({form,inputs:{}})))
   assertDistinctBlends(g);validateProgram(g)
   return g
  })
  assert.equal(a.lineage.parents.length,count)
  for(const id of a.lineage.parents){
   assert(!donors.has(id))
   donors.add(id)
  }
  const z=a.colorPalette.latents.join()
  assert(!palettes.has(z));palettes.add(z)
  assert.equal(z,b.colorPalette.latents.join())
  if(old==='seamDark'){
   const [x,y]=[a.colorPalette,b.colorPalette]
   for(const key of ['paperStops','threadStops'])for(let j=0;j<5;j++){
    assert.deepEqual(x[key][j].slice(1),y[key][j].slice(1))
    assert(Math.abs(x[key][j][0]+y[key][j][0]-(key==='paperStops'?1.04:1.092))<1e-7)
   }
   // Quantization can move near-black stops by more than .007 in C.
   // Verify the actual encoded colors, then report that change explicitly.
   for(const [key,colors,stops] of [['lch','colors','paperStops'],['inkLch','inkColors','threadStops']])for(let j=0;j<5;j++){
    for(const p of [x,y]){
     assert.equal(oklchHex(...p[stops][j]),p[colors][j])
     assert.deepEqual(hexLch(p[colors][j]),p[key][j])
    }
    differences.push(Math.abs(x[key][j][1]-y[key][j][1]))
   }
   for(const g of [a,b]){
    delete g.colorPalette;delete g.lineage.mode
    for(const l of g.images)delete l.colors
   }
  }
  if(old==='spoolAfter'){
   assert(!a.lineage.parents.includes(1949))
   const m=b.images[2].mask,k=m.a
   assert.equal(m.symmetry.mode,'kelvin')
   assert.equal(k.source.op,'hatching')
   m.a=k.source.field;k.source.field=m;b.images[2].mask=k
   for(const g of [a,b])for(const key of ['forms','edges','mode'])delete g.lineage[key]
  }
  if(old==='opalHigh'){
   const n=b.graph.nodes
   assert.equal(n.aroot.method,'multiscale')
   assert.equal(n.root.method,'shade')
   assert.equal(n.root.reverse,true)
   const f=n.aa.genome.images[0].field
   assert.equal(f.a.op,'invert')
   f.a=f.a.a
   assert.deepEqual(f.a.a,n.ab.genome.images[0].field)
   assert.deepEqual(f.a.a.driver,n.b.genome.images[0].field)
   for(const g of [a,b])for(const key of ['forms','edges','mode','structure'])delete g.lineage[key]
  }
  assert.deepEqual(a,b)
 }
 console.log(old,trial,donors.size,'unique sources. Verified 64 pairs')
}
assert.equal(differences.length,640)
differences.sort((a,b)=>a-b)
console.log('Median and maximum chroma differences after rounding', (differences[319]+differences[320])/2,differences.at(-1),
 'stops above .007',differences.filter(x=>x>.007).length)
