import fs from 'node:fs'
import assert from 'node:assert/strict'
import {png} from '../guided-review/png.mjs'
import {renderPixels} from '../../dist/engine.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
import {descendingWash,evenWash} from './wash.mjs'

const root='../../dist/atelier/runs/'
const even=process.argv.includes('--even'), apply=even?evenWash:descendingWash
const folder=even?'washEven/':'washNew/'
const read=p=>JSON.parse(fs.readFileSync(root+p+'.json'))
const stop=()=>{if(fs.existsSync(root+'STOP'))process.exit(2)}
const refs=[]
for(let v=1554;v>=1376&&refs.length<64;v--){
 stop()
 for(let i=0;i<64&&refs.length<64;i++){
  const file=v+'/'+String(i).padStart(2,'0')
  if(descendingWash(read(file)).lineage.descendingWash)refs.push(file)
 }
}
assert.equal(refs.length,64)
for(const [i,file] of refs.entries()){
 stop()
 const g=read(file), t=apply(structuredClone(g))
 const expected=structuredClone(g)
 if(even){
  expected.images[0].baseAbsorption=1.32
  expected.images[0].concentrationScale=.12
  expected.lineage.evenWash=true
 }else{
  expected.images[0].colors.reverse()
  expected.lineage.descendingWash=true
 }
 assert.deepEqual(t,expected)
 assert.deepEqual(apply(structuredClone(t)),t)
 const skip=structuredClone(g)
 skip.lineage.experiment='reserved'
 assert.deepEqual(apply(structuredClone(skip)),skip)
 for(const p of [t,g]){
  validateProgram(p)
  assertDistinctBlends(p)
  audit(p.lineage.forms.map(form=>({form,inputs:{}})))
 }
 const q=String(i).padStart(2,'0')
 for(const ext of ['png','json']){
  const f=root+file+'.'+ext,out=root+'washOld/'+q+'.'+ext
  if(!fs.existsSync(out))fs.linkSync(f,out)
  assert.equal(fs.statSync(f).ino,fs.statSync(out).ino)
 }
 const base=root+folder+q
 if(process.argv.includes('--render')&&!fs.existsSync(base+'.png')){
  const pixels=renderPixels(t,900,undefined,null,{nativeResolution:true})
  fs.writeFileSync(base+'.json',JSON.stringify(t))
  fs.writeFileSync(base+'.tmp',png(900,900,pixels))
  fs.renameSync(base+'.tmp',base+'.png')
  console.log(q,file)
 }
 assert.deepEqual(read(folder+q),t)
 assert(fs.existsSync(base+'.png'))
}
if(process.argv.includes('--render')&&!even){
 fs.writeFileSync(root+'wash/refs.tmp',JSON.stringify(refs))
 fs.renameSync(root+'wash/refs.tmp',root+'wash/refs.json')
}
assert.deepEqual(read('wash/refs'),refs)
console.log('Verified 64 isolated changes on the original graphs',folder)
