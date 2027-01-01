// Hold out the 64 separate gallery keys for confirmation. The only
// transformation here is exactly the in-gallery shorterRest operation.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {renderPixels} from '../../dist/engine.js'
import {png} from '../guided-review/png.mjs'
import {shorterRest} from './whorl-spacing.mjs'
const root='../../dist/atelier/runs/'
fs.mkdirSync(root+'spindleShort',{recursive:true})
const keys=new Set()
for(let i=0;i<64;i++){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const flag=JSON.parse(fs.readFileSync(root+'spindle/key-'+i+'.json'))
 assert.equal(flag.unchanged,63)
 keys.add(flag.key)
 const id=String(i).padStart(2,'0')
 const g=JSON.parse(fs.readFileSync(root+'spindleNew/'+id+'.json'))
 const p=root+'spindleShort/'+id
 shorterRest(g)
 if(!fs.existsSync(p+'.png')){
  const pixels=renderPixels(g,900,undefined,null,{nativeResolution:true})
  fs.writeFileSync(p+'.json',JSON.stringify(g))
  fs.writeFileSync(p+'.tmp',png(900,900,pixels))
  fs.renameSync(p+'.tmp',p+'.png')
 }
 assert.deepEqual(g,JSON.parse(fs.readFileSync(p+'.json')))
}
assert.equal(keys.size,64)
console.log('Confirmed 64 fresh keys and 4032 shared raw programs')
