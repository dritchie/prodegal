// Replay every qualifying sole paint from the 25 batches before study 1386.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {renderPixels} from '../../dist/engine.js'
import {png} from '../guided-review/png.mjs'
import {liveFields} from './live-fields.mjs'
const root='../../dist/atelier/runs/',dir=root+'live/opacity/'
fs.mkdirSync(dir,{recursive:true})
const ids=[]
for(let v=1361;v<=1385;v++)for(let i=0;i<64;i++){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const id=v+'/'+String(i).padStart(2,'0')
 const g=JSON.parse(fs.readFileSync(root+id+'.json'))
 const paint=g.images?.[0]
 if(g.lineage?.experiment||g.images?.length!==1||paint.kind!=='paint'||paint.treatment!=='applyPalette'||
    paint.mask||typeof paint.alpha!=='number'||paint.alpha>=.1)continue
 const name=dir+id.replace('/','-')
 ids.push(id)
 if(fs.existsSync(name+'.png'))continue
 const test=liveFields(structuredClone(g),1386)
 assert.equal(test.images[0].alpha,1)
 assert.deepEqual({...test.images[0],alpha:paint.alpha},paint)
 const pixels=renderPixels(test,900,undefined,null,{nativeResolution:true})
 fs.writeFileSync(name+'.json',JSON.stringify(test))
 fs.writeFileSync(name+'.tmp',png(900,900,pixels))
 fs.renameSync(name+'.tmp',name+'.png')
}
assert.deepEqual(ids,['1367/15','1380/49'])
