import assert from 'node:assert/strict'
import {whorl} from './whorl.mjs'
import {shorterRest} from './whorl-spacing.mjs'

// Draw both sources before updating exclusions, so map and growth are
// sampled from the same list. Consume the same random variate for type.
export function winds(){
 const used=new Set()
 const pairs=Array.from({length:64},(_,i)=>{
  const types=[['cells','fbm','ridged'][i%3],['gyroid','waves'][i%2]]
  let pair
  for(let seed=997320000+i;;seed+=64){
   pair=types.map(type=>shorterRest(whorl(seed,new Set(used),true,type)))
   if(pair[0].lineage.parents[2]!==pair[1].lineage.parents[2])break
  }
  const [a,b]=pair
  assert.deepEqual(a.lineage.signals.slice(0,2),b.lineage.signals.slice(0,2))
  assert.deepEqual(a.colorPalette,b.colorPalette)
  function withoutField(g){
   const x=structuredClone(g)
   delete x.lineage
   const f=x.images[0].field
   const ground=f.a
   assert.equal(ground.op,'normalize')
   assert.equal(ground.a.op,g.lineage.type)
   for(const key of [f.b.driver,f.b.flow.field])assert.deepEqual(key,ground)
   for(const key of [ground,f.b.driver,f.b.flow.field])delete key.a
   return x
  }
  assert.deepEqual(withoutField(a),withoutField(b))
  for(const draw of pair)draw.lineage.parents.forEach(id=>used.add(id))
  assert.equal(used.size,4*(i+1))
  return pair
 })
 return pairs
}
