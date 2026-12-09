// npm run build first. Sequential fresh workers avoid cross-mode field caches.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
if(isMainThread){
 const run=mode=>new Promise((resolve,reject)=>{const worker=new Worker(new URL(import.meta.url),{workerData:mode});worker.on('message',resolve);worker.on('error',reject);worker.on('exit',code=>{if(code)reject(new Error('Worker exited '+code));});});
 const runs=[];for(let trial=0;trial<3;trial++){const order=trial%2?['cached','reference']:['reference','cached'],pair={};for(const mode of order)pair[mode]=await run(mode);assert.deepEqual(pair.cached.hashes,pair.reference.hashes);runs.push(pair);}
 console.log(JSON.stringify({node:process.version,size:420,runs},null,2));
}else{
 const {renderPreview,renderPreviewAsync,previewDiagnostics}=await import('./dist/preview.js'),{decodePrograms}=await import('./dist/engine/program-format.js'),{examples}=await import('./examples.js');
 const expr=decodePrograms(examples[0].program).layers[0].field,nodes=[];const visit=n=>{if(n.a)visit(n.a);if(n.b)visit(n.b);nodes.push(n);};visit(expr);
 const times=[],hashes=[];for(const expr of nodes){const d={type:'field',expr},start=performance.now(),pixels=workerData==='cached'?await renderPreviewAsync(d,420,{renderer:'cpu'}):renderPreview(d,420);times.push(performance.now()-start);hashes.push(createHash('sha256').update(pixels).digest('hex'));}
 parentPort.postMessage({ms:times.reduce((a,b)=>a+b,0),times,hashes,cache:previewDiagnostics().fields});
}
