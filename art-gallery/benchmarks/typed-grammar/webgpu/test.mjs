import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile} from '../../../dist/graph-model/grammar.mjs'
const load=name=>JSON.parse(readFileSync(new URL('../../../dist/graph-model/assets/'+name+'.json',import.meta.url)))
const start=compile(load('model'))
const {tests}=load('tests')
let count=0
for(const {ids,sha} of tests){
  const g=start(),hash=createHash('sha256')
  let previous
  for(const id of ids.slice(1)){
    const allowed=g.next(previous).value
    const mask=new Uint8Array(2048)
    for(const t of allowed)mask[t]=1
    assert(mask[id])
    hash.update(mask)
    previous=id
    count++
  }
  assert.equal(hash.digest('hex'),sha)
}
console.log(tests.length,'sequences,',count,'masks matched')
