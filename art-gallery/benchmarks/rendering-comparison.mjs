// Usage: node benchmarks/rendering-comparison.mjs [absolute app directory]
// Each scenario runs in a fresh process. Compare two checkouts sequentially.
import {spawnSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]??fileURLToPath(new URL('..',import.meta.url)));
const scenario=process.argv[3];
if(!scenario){
 const results=[];
 for(const scenario of ['cold-64','cold-420','audit','native']){
  const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),root,scenario],{encoding:'utf8'});
  if(child.status!==0)throw new Error(child.stderr||child.stdout);
  results.push(JSON.parse(child.stdout));
 }
 console.log(JSON.stringify({node:process.version,root,results},null,2));
}else{
 const {makeGenome,rng}=await import(pathToFileURL(root+'/dist/genetics.js'));
 const {makeHybrid}=await import(pathToFileURL(root+'/dist/hybrid-genome.js'));
 const {renderHybrid,chooseAudited}=await import(pathToFileURL(root+'/dist/hybrid-renderer.js'));
 const a=makeGenome(rng(34)),b=makeGenome(rng(78)),g=makeHybrid(a,b,'mask',rng(999));
 const start=performance.now();let output;
 if(scenario==='audit')output=chooseAudited(['mask','advect','coupled','grow'].map((method,i)=>Array.from({length:3},(_,j)=>makeHybrid(a,b,method,rng(200+i*3+j)))));
 else output=renderHybrid(g,scenario==='native'?256:Number(scenario.split('-')[1]),()=>{},{nativeResolution:scenario==='native'});
 const ms=Math.round(performance.now()-start);
 const sha256=createHash('sha256').update(output instanceof Uint8ClampedArray?output:JSON.stringify(output)).digest('hex');
 console.log(JSON.stringify({scenario,ms,sha256}));
}
