import assert from 'node:assert/strict'
import {context,vectorField,velocitySampler,velocityAt} from '../../dist/fields.js'
import {threadBatch} from './threads.mjs'
import {haloBatch} from './halo.mjs'
import {frameThreads} from './thread-frame.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const ctx=context(900),n=ctx.simN
for(const op of ['gradient','curl']){
 const field={op:'shapes',shape:'circle',profile:'soft',x:-.1,y:.5,radius:.4,softness:.4}
 const old={op,field},fresh={op,field,flowBoundary:'frame'}
 const a=vectorField(old,ctx),b=vectorField(fresh,ctx)
 const read=velocitySampler(fresh,ctx)
 const k=op==='gradient'?'u':'v',sign=op==='gradient'?-1:1
 for(const i of [0,n-1]){
  const j=n*n/2+i
  assert(a[k][j]*sign<0)
  assert(b[k][j]*sign>0)
  const u=i?1-1e-6:0
  assert.deepEqual(read(u,.5),velocityAt(fresh,ctx,u,.5))
  assert.equal(read(u,.5)[op==='gradient'?0:1],b[k][j])
 }
 for(let i=1;i<n-1;i++)for(let j=1;j<n-1;j++)
  for(const key of ['u','v'])assert.equal(a[key][i*n+j],b[key][i*n+j])
 assert.deepEqual(vectorField(old,ctx),a)
}
for(const fn of [threadBatch,haloBatch]){
 for(const flag of [true,false]){
  const batch=fn(flag)
  assert.equal(batch.length,64)
  const ids=new Set()
  for(const [j,g] of batch.entries()){
   if(j===32)ids.clear()
   for(const id of g.lineage.parents){assert(!ids.has(id));ids.add(id)}
   audit(g.lineage.forms.map(form=>({form,inputs:{}})))
   assertDistinctBlends(g)
   const f=g.images[2].mask.source
   assert.deepEqual(f.flow.field,f.field)
   const painted=g.images.find(im=>im.kind==='paint').field
   if(fn===haloBatch&&flag)assert.notDeepEqual(f.field,painted)
   else assert.deepEqual(f.field,painted)
   if(fn===threadBatch&&!flag)frameThreads(g)
  }
 }
}
console.log('Validated flow boundary, 256 drawings and donor separation')
