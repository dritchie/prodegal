import {png} from './png.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {renderPixels} from '../../dist/engine.js';
import {renderHybrid} from '../../dist/hybrid-renderer.js';
const [out,start='1001',count='24',size='240',module='../../dist/guided-generation.js']=process.argv.slice(2),n=Number(size);
const {createRun,finishRun,compileRun}=await import(module.startsWith('/')?pathToFileURL(module):module);
await mkdir(out,{recursive:true});const rows=[],sheet=new Uint8Array(6*n*Math.ceil(Number(count)/6)*n*4);
for(let i=0;i<Number(count);i++){const seed=Number(start)+i,run=finishRun(createRun(seed)),g=compileRun(run),t=performance.now(),pixels=g.version===3?renderHybrid(g,n):renderPixels(g,n),rgb=Buffer.alloc(n*n*3);for(let j=0;j<n*n;j++)for(let k=0;k<3;k++)rgb[j*3+k]=pixels[j*4+k];await writeFile(`${out}/${seed}.ppm`,Buffer.concat([Buffer.from(`P6\n${n} ${n}\n255\n`),rgb]));await writeFile(`${out}/${seed}.png`,png(n,n,pixels));for(let y=0;y<n;y++)sheet.set(pixels.subarray(y*n*4,(y+1)*n*4),((Math.floor(i/6)*n+y)*6*n+i%6*n)*4);rows.push({seed,choices:run.choices,ms:performance.now()-t});await writeFile(`${out}/${seed}.json`,JSON.stringify(g));}
await writeFile(`${out}/manifest.json`,JSON.stringify(rows,null,2));console.log(`${rows.length} unfiltered samples rendered to ${resolve(out)}`);

await writeFile(`${out}/sheet.png`,png(6*n,Math.ceil(Number(count)/6)*n,sheet));
