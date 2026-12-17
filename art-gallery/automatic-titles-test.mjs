import test from 'node:test';
import assert from 'node:assert/strict';
import {AutomaticTitles} from './dist/automatic-titles.js';

test('startup waits for model readiness and reuses the worker for the first title',async()=>{
 const requests=[],updates=[];
 const worker={postMessage:data=>requests.push(data)};
 let count=0;
 const titles=new AutomaticTitles(()=>{count++;return worker;});
 const ready=titles.init('webgpu',(...args)=>updates.push(args));
 const first=titles.write(['Source'],'webgpu',()=>true,()=>{});
 await Promise.resolve();
 assert.equal(requests[0].action,'init');
 worker.onmessage({data:{job:1,progress:'Loading',value:0.5}});
 await Promise.resolve();
 assert.deepEqual(updates.at(-1),['Loading',0.5]);
 assert.equal(requests.length,1);
 worker.onmessage({data:{job:1,result:true}});
 await ready;
 await Promise.resolve();
 assert.equal(count,1);
 assert.deepEqual(requests[1].sourceTitles,['Source']);
 worker.onmessage({data:{job:2,result:'New'}});
 assert.equal(await first,'New');
});

test('retry after a failed model download creates a fresh worker',async()=>{
 let attempts=0;
 const titles=new AutomaticTitles(()=>({
  terminate(){},
  postMessage({job}){this.onmessage({data:++attempts===1?{job,error:'Failed download'}:{job,result:true}});}
 }));
 await assert.rejects(titles.init('cpu',()=>{}),/Failed download/);
 assert.equal(await titles.init('cpu',()=>{}),true);
});
