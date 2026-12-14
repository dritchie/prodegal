import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createRun,finishRun,compileRun,ABSTRACTIONS} from '../../../dist/guided-generation.js';
import {renderPixels} from '../../../dist/engine.js';
import {renderHybrid} from '../../../dist/hybrid-renderer.js';
import {png} from '../../guided-review/png.mjs';
const [startArg='1',countArg='16']=process.argv.slice(2),start=Number(startArg),count=Number(countArg),size=256;
const output=new URL('../../../dist/title-bank/',import.meta.url),root=new URL('./',import.meta.url);
const sources=ABSTRACTIONS.find(a=>a.id==='field').options.map(o=>o.id),appearances=['gradient','texture','relief','atmosphere','graphic'];
const hash=b=>createHash('sha256').update(b).digest('hex');
for(let number=start;number<start+count&&number<=1000;number++){
 const seed=830000+number,meta=new URL(`manifests/${number}.json`,root);
 if(fs.existsSync(meta))continue;
 const t=performance.now();let run=createRun(seed),sampling='unfiltered-default';
 if(number>800){const i=number-801;run.choices={...run.choices,field:sources[i%sources.length],appearance:appearances[Math.floor(i/sources.length)%appearances.length]};sampling='source-appearance-coverage';}
 run=finishRun(run);const g=compileRun(run),pixels=g.version===3?renderHybrid(g,size):renderPixels(g,size),bytes=png(size,size,pixels),program=JSON.stringify(g);
 fs.writeFileSync(new URL(`images/${seed}.png`,output),bytes);fs.writeFileSync(new URL(`programs/${seed}.json`,output),program);
 fs.writeFileSync(meta,JSON.stringify({number,seed,sampling,choices:run.choices,image:`images/${seed}.png`,program:`programs/${seed}.json`,imageSha256:hash(bytes),programSha256:hash(program),renderMs:performance.now()-t}));
 console.log(JSON.stringify({number,seed,ms:Math.round(performance.now()-t)}));
}
