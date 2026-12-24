import assert from 'node:assert/strict'
import {draw,numeric} from './distribution.mjs'
import {compile} from './compile.mjs'
import {forms} from './spec.mjs'
import {rng} from '../../../dist/genetics.js'
const r=rng(42)
for(const [d,p] of [
 [{min:-Number.MAX_VALUE,max:Number.MAX_VALUE},{min:0,max:1}],
 [{min:1,max:12,integer:true},{min:1,max:7}],
 [{min:0,max:1},{min:.01,max:.3,log:true}],
 [{min:0,max:1},{min:.3,max:1}],
]){
 for(const rate of [0,.05,.2]){
  let outside=0
  for(let i=0;i<20000;i++){
   const {v,tail}=numeric(r,d,p,rate)
   assert(v>=d.min&&v<=d.max&&(!d.integer||Number.isInteger(v)))
   assert.equal(tail,v<p.min||v>p.max)
   outside+=+tail
  }
  assert(Math.abs(outside/20000-rate)<.012)
 }
}
for(const k of Object.keys(forms)){
 let seed=1000,g
 for(;seed<1020;seed++){
  try{g=draw(seed,k);compile(g.graph);break}
  catch(e){if(!/^(Invalid composition|dependent bounds|budget|Program exceeds|Invalid image graph)/.test(e.message))throw e}
 }
 assert(seed<1020,k)
 assert.deepEqual(draw(seed,k),g)
 assert(g.graph.some(n=>n.form===k))
 for(const n of g.graph)if(forms[n.form].kind==='material'){
  assert.equal(n.params.colors.length,5)
  assert(!('palette' in n.params))
 }
}
console.log('120,000 numeric draws and all targeted forms passed')
