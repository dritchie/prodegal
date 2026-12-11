// Fixed, unfiltered paired seeds. Do not select/reject images using either judge.
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as v4 from '../../dist/guided-generation-v4.js';
import * as v5 from '../../dist/guided-generation-v5.js';
import * as v6 from '../../dist/guided-generation.js';
import {renderPixels} from '../../dist/engine.js';
import {renderHybrid} from '../../dist/hybrid-renderer.js';
import {buildGraph} from '../../../graph-viewer/graph.js';
import {png} from '../guided-review/png.mjs';
const [out='art-gallery/dist/aesthetic-review',countArg='80',sizeArg='512',startArg='23101']=process.argv.slice(2);
const count=Number(countArg),size=Number(sizeArg),start=Number(startArg);
await mkdir(`${out}/images`,{recursive:true});await mkdir(`${out}/programs`,{recursive:true});
const rows=[];
for(let i=0;i<count;i++)for(const [version,api]of [[4,v4],[5,v5],[6,v6]]){
 const seed=start+i,id=`v${version}-${seed}`,run=api.finishRun(api.createRun(seed)),genome=api.compileRun(run);
 const image=`images/${id}.png`,program=`programs/${id}.json`;
 let bytes;try{bytes=await readFile(`${out}/${image}`);}catch{
  const pixels=genome.version===3?renderHybrid(genome,size):renderPixels(genome,size);
  bytes=png(size,size,pixels);await writeFile(`${out}/${image}`,bytes);
 }
 await writeFile(`${out}/${program}`,JSON.stringify({format:'prodegal-program',version:2,title:id,genome}));
 rows.push({id,seed,version,image,program,nodes:buildGraph(genome).nodes.length,choices:run.choices,sha256:createHash('sha256').update(bytes).digest('hex')});
 if(rows.length%12===0)console.log(`${rows.length}/${count*3} rendered`);
}
await writeFile(`${out}/manifest.json`,JSON.stringify({schemaVersion:1,size,count:rows.length,startSeed:start,seedsPerVersion:count,versions:[4,5,6],selection:'Consecutive paired seeds; zero preference weights; no rejection or curation.',rows},null,2));
console.log('Complete',rows.length);
