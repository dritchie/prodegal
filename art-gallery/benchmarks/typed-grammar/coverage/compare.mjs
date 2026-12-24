import {renderPixels} from '../../../dist/engine.js'
import {renderHybrid} from '../../../dist/hybrid-renderer.js'
import fs from 'node:fs'
const tests=fs.readFileSync('coverage/cache/gpu.jsonl','utf8').trim().split('\n').slice(1).map(JSON.parse).filter(r=>r.graph)
for(const r of tests){
 try{
 const g=r.graph,p=(g.version===3?renderHybrid(g,384):renderPixels(g,384))
 if(p.length!==384*384*4)throw Error('Wrong size')
 r.js=true
 if(typeof r.pixels!=='string'){
 let delta=0
 for(let y=0;y<32;y++)for(let x=0;x<32;x++)for(let c=0;c<3;c++)delta+=Math.abs(r.pixels[y][x][c]-p[(y*384+x)*48+c])
 r.mae=delta/3072
 }else r.cuda=r.pixels
 }catch(e){r.js=e.message}
 delete r.graph;delete r.pixels
 console.log(r)
}
fs.writeFileSync('coverage/cache/paired.json',JSON.stringify(tests))
