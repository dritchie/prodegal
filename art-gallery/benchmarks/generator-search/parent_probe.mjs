// Replay *every* measured hybrid from 1351, its parents, and its reserved counterpart.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {renderHybrid} from '../../dist/hybrid-renderer.js'
import {renderPixels} from '../../dist/engine.js'
import {png} from '../guided-review/png.mjs'
import {pairs} from './signal-study.mjs'
const root='../../dist/atelier/runs/',dest=root+'routing/parents/'
fs.mkdirSync(dest,{recursive:true})
const study=pairs(311351)
const ids=[]
for(let i=0;i<64;i++){
 const id=String(i).padStart(2,'0')
 const original=fs.readFileSync(root+'1351/'+id+'.json','utf8')
 const g=JSON.parse(original)
 if(g.lineage.experiment!=='routing'||g.version!==3)continue
 const pair=study.find(([p])=>p.lineage.seed===g.lineage.seed)
 const match=pair.findIndex(p=>JSON.stringify(p)===original)
 assert.notEqual(match,-1)
 const {a,b}=g.graph.nodes
 ids.push(id)
 for(const [name,program] of Object.entries({a:a.genome,b:b.genome,reverse:pair[1-match]})){
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const p=dest+id+'-'+name
  if(fs.existsSync(p+'.png'))continue
  const data=program.version===3?renderHybrid(program,900,undefined,{nativeResolution:true}):renderPixels(program,900,undefined,null,{nativeResolution:true})
  assert.equal(data.length,900*900*4)
  fs.writeFileSync(p+'.json',JSON.stringify(program))
  fs.writeFileSync(p+'.tmp',png(900,900,data))
  fs.renameSync(p+'.tmp',p+'.png')
 }
}
assert.equal(ids.length,8)
fs.writeFileSync(dest+'ids.json',JSON.stringify(ids))
