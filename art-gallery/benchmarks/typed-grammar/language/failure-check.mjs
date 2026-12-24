import {deflateSync} from 'node:zlib'
import fs from 'node:fs'
import {renderPixels} from '../../../dist/engine.js'
import {renderHybrid} from '../../../dist/hybrid-renderer.js'
const dir='cache/pilot/'

const results=[]
const compare=process.argv.includes('--compare')
if(compare)fs.mkdirSync(dir+'refs',{recursive:true})
for(const line of fs.readFileSync(dir+'result-900.jsonl','utf8').trim().split('\n')){
 const {id,error}=JSON.parse(line)
 if(!error)continue

 const {g,graph}=JSON.parse(fs.readFileSync(dir+'examples/'+id+'.json'))
 const bindings=graph.flatMap(n=>Object.values(n.inputs).filter(k=>k.startsWith('@')))
 let js='pass'
 try{
  const rgb=(g.version===3?renderHybrid:renderPixels)(g,900)
  if(compare)fs.writeFileSync(dir+'refs/'+id+'.z',deflateSync(Buffer.from(rgb).filter((_,i)=>i%4!==3)))
  if(rgb.length!==900*900*4)throw Error('Wrong size')
 }catch(e){js=e.message}
 console.log(id,bindings,js);results.push({id,error,bindings,js})
}
if(!compare)fs.writeFileSync(dir+'failures.json',JSON.stringify(results))
