import fs from 'node:fs'
import {guidedBatch,seededRandom} from '../../../dist/gallery-generator.js'
import {renderPixels} from '../../../dist/engine.js'
import {renderHybrid} from '../../../dist/hybrid-renderer.js'
for(let i=Number(process.argv[2]);i<96;i+=4){
 const seed=82000+i
 const g=guidedBatch(undefined,seededRandom(seed),1)[0]
 const rgb=(g.version===3?renderHybrid:renderPixels)(g,192)
 const path=process.env.POOL+'/gallery'+seed
 fs.writeFileSync(path+'.rgb',rgb)
 fs.writeFileSync(path+'.json',JSON.stringify(g))
}
