// Encode complete programs with the existing lossless grammar. Dictionary IDs are shard-local.
import {encode,decode} from '../language/codec.mjs'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
const vocab=new Map(), ids=[], rows=[]
for(const line of gunzipSync(readFileSync(0)).toString().split('\n')){
 if(!line)continue
 const {id,graph}=JSON.parse(line)
 const tokens=encode(graph)
 if(!rows.length||process.argv.includes('--verify'))assert.deepEqual(decode(tokens),graph)
 rows.push([id,ids.length,tokens.length+1])
 for(const token of ['bos',...tokens]){
  if(!vocab.has(token))vocab.set(token,vocab.size)
  ids.push(vocab.get(token))
 }
}
assert(vocab.size<65536)
process.stdout.write(JSON.stringify({rows,vocab:[...vocab.keys()]})+'\n')
process.stdout.write(Buffer.from(Uint16Array.from(ids).buffer))
