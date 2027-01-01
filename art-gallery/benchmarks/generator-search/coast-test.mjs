import fs from 'node:fs'
import assert from 'node:assert/strict'
import {audit} from './forest.mjs'
import {auditNested} from './nested.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {cabinet} from './cabinet.mjs'
import {shoreSet,currentSet} from './foreshore.mjs'
import {leadSet} from './leading.mjs'
const root='../../dist/atelier/runs/'
const allPalettes=new Set()
function checkLocations(g){
 const points=g.lineage.model.sites
 const mean=k=>points.reduce((s,p)=>s+p[k]/points.length,0)
 const orbit=g.images[2].mask.a
 assert.equal(orbit.op,'flame')
 assert.equal(orbit.orbitGrid,900)
 assert.equal(points.length,orbit.transforms.length)
 const x=mean('x'),y=mean('y')
 for(const [i,t] of orbit.transforms.entries()){
  assert(t.scale>0&&t.scale<1&&t.variation===0)
  const u=t.scale*Math.cos(t.angle),v=t.scale*Math.sin(t.angle)
  assert(Math.abs(t.x+u*x-v*y-points[i].x)<1e-9)
  assert(Math.abs(t.y+v*x+u*y-points[i].y)<1e-9)
 }
}
const sets=[
 ['cabinetPane','cabinetGlass',cabinet,4,7],
 ['shoreAcross','shoreAlong',shoreSet,2,2],
 ['foilAcross','foilAlong',leadSet,5,5],
 ['coastStill','coastFlow',currentSet,2,2]
]
for(const [old,trial,make,na,nb] of sets){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const outputs=[make(false),make(true)],donors=[new Set(),new Set()]
 for(let i=0;i<64;i++){
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const [a,b]=[old,trial].map((folder,j)=>{
   const file=root+folder+'/'+String(i).padStart(2,'0')
   const saved=JSON.parse(fs.readFileSync(file+'.json'))
   assert.deepEqual(JSON.parse(JSON.stringify(outputs[j][i])),saved)
   validateProgram(saved)
   assertDistinctBlends(saved)
   if(saved.version===3){
    assert.equal(folder,'cabinetGlass')
    auditNested(saved.lineage.structure)
   }else audit(saved.lineage.forms.map(form=>({form,inputs:{}})))
   const png=fs.readFileSync(file+'.png')
   assert.equal(png.readUInt32BE(16),900)
   assert.equal(png.readUInt32BE(20),900)
   for(const id of saved.lineage.parents){
    assert(!donors[j].has(id))
    donors[j].add(id)
   }
   return saved
  })
  assert.deepEqual(a.colorPalette,b.colorPalette)
  const key=a.colorPalette.latents.join()
  assert(!allPalettes.has(key))
  allPalettes.add(key)
  if(old==='cabinetPane'){
   assert.equal(a.lineage.mode,'local')
   assert.equal(b.lineage.mode,i%2?'low':'high')
   assert.equal(a.lineage.seed,b.lineage.seed)
   continue
  }
  if(old==='shoreAcross'){
   checkLocations(b)
   for(const t of b.images[2].mask.a.transforms){t.x=-t.x;t.y=-t.y}
  }
  if(old==='coastStill'){
   checkLocations(a);checkLocations(b)
   const mix=b.images[0].field,thread=mix.b.source
   assert.equal(thread.op,'traceFlow')
   assert.deepEqual(thread.field,mix.a)
   assert.deepEqual(thread.flow.a.field,mix.a)
   assert.equal(thread.flow.b.flowBoundary,'frame')
   assert.equal(thread.flow.b.field.op,'distanceTransform')
   assert.deepEqual(thread.flow.b.field.a,b.images[2].mask.a)
   b.images[0].field=mix.a
   delete b.lineage.stream
  }
  if(old==='foilAcross'){
   for(const g of [a,b]){
    const {field}=g.images[1]
    assert.deepEqual(g.images[2].mask,field.a)
    assert.deepEqual(field.a,field.b.source.field)
    assert.deepEqual(field.a.a.a.b,field.b.source.flow.b.field)
    assert.equal(field.b.source.flow.b.flowBoundary,'frame')
   }
   const v=b.images[1].field.b.source.flow.b
   assert.equal(v.op,'curl')
   v.op='gradient'
  }
  for(const g of [a,b])for(const k of ['mode','forms','edges'])delete g.lineage[k]
  assert.deepEqual(a,b)
 }
 assert.deepEqual(donors.map(s=>s.size),[64*na,64*nb])
 console.log(old,trial,'verified 64 native pairs and',64*na,64*nb,'distinct donors')
}
assert.equal(allPalettes.size,256)
console.log('Verified controlled changes, locations, sources and replay')
