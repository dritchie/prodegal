import test from 'node:test';import assert from 'node:assert/strict';
import {grammarCandidates,semanticTemplates,validTitle} from './dist/name-grammar.js?v=polymorphic-transform-1';
import {reviewName} from './dist/name-review.js?v=polymorphic-transform-1';
import {NameService} from './dist/name-service.js?v=polymorphic-transform-1';
import {initTitles,titleFor,titleJobs,acceptTitle,pruneTitles} from './dist/title-state.js?v=polymorphic-transform-1';
import {makeGenome,rng} from './dist/genetics.js?v=polymorphic-transform-1';import {id,makeHybrid} from './dist/hybrid-genome.js?v=polymorphic-transform-1';
import {namingCandidates,namingContext,legacyPoeticName} from './dist/names.js?v=polymorphic-transform-1';
import {packState,unpackState} from './dist/exploration.js?v=polymorphic-transform-1';import {exportLibrary,importLibrary} from './dist/library.js?v=polymorphic-transform-1';import {resetFeedback} from './dist/choices.js?v=polymorphic-transform-1';
const a=makeGenome(rng(4)),b=makeGenome(rng(9));
const state=()=>({rounds:[[a,b]],votes:{},favorites:{[id(a)]:a},generation:1,collections:{folder:{name:'Special'}},favoriteFolders:{[id(a)]:'folder'}});
test('every sampled template uses compatible typed nouns from both parents',()=>{for(let i=0;i<200;i++){
 const g=makeHybrid(makeGenome(rng(i+1000)),b,'shade',rng(i+800)),context=namingContext(g),names=namingCandidates(g);
 assert.equal(names.length,8);for(const c of names){const t=semanticTemplates.find(t=>t.key===c.template);assert.ok(t.a.includes(c.slots[0].category));assert.ok(t.b.includes(c.slots[1].category));assert.ok(context.left.includes(c.slots[0].theme));assert.ok(context.right.includes(c.slots[1].theme));assert.ok(validTitle(c.text),c.text);}
}for(const key of ['cast','etched']){const t=semanticTemplates.find(t=>t.key===key);assert.deepEqual(t.b,['material']);}assert.deepEqual(semanticTemplates.find(t=>t.key==='growing').a,['living']);});
test('ranking selects a candidate; rejection allows only one regeneration, then fallback',async()=>{
 const job={description:'ink',candidates:['Study of Ink','River of Ink'],replacements:['A Memory of Ink'],fallback:'Study of Ink'};let calls=[];
 let result=await reviewName(job,async(d,t)=>{calls.push(t);return t==='River of Ink'?3:5});assert.equal(result.text,'River of Ink');assert.equal(calls.length,2);
 calls=[];result=await reviewName(job,async(d,t)=>{calls.push(t);return t==='A Memory of Ink'?4:8});assert.equal(result.text,'A Memory of Ink');assert.equal(calls.length,3);
 calls=[];result=await reviewName(job,async(d,t)=>{calls.push(t);return Infinity});assert.equal(result.source,'grammar');assert.equal(calls.length,3);
});
test('titles persist in reloads and backups; migration and Start fresh preserve favorites',()=>{
 const s=state();initTitles(s);assert.equal(titleJobs(s,[a]).length,1);assert.ok(acceptTitle(s,id(a),{text:'A Saved Title',source:'qwen'}));assert.equal(titleFor(s,a),'A Saved Title');
 titleFor(s,b);assert.ok(acceptTitle(s,id(b),{text:'A River of Ink',source:'qwen'}));assert.equal(titleFor(unpackState(packState(s)),b),'A River of Ink');
 assert.equal(acceptTitle(s,id(a),{text:'Changed Title',source:'qwen'}),false);
 const fresh={...state(),favorites:{},collections:{},favoriteFolders:{}};initTitles(fresh);const restored=importLibrary(fresh,JSON.stringify(exportLibrary(s))).state;assert.equal(titleFor(restored,a),titleFor(s,a));assert.equal(restored.favoriteFolders[id(a)],'folder');
 const old=exportLibrary(s);delete old.library.titles;assert.equal(importLibrary(fresh,JSON.stringify(old)).added,1);
 resetFeedback(s,[makeGenome(rng(55))]);pruneTitles(s);assert.equal(s.titles[id(b)],undefined);assert.equal(titleFor(s,a),'A Saved Title');
});
test('navigation drops stale results and queued work without blocking new jobs',()=>{
 const results=[],worker={postMessage:job=>worker.sent.push(job),sent:[],terminate(){}};
 const service=new NameService({createWorker:()=>worker,onResult:(...args)=>results.push(args)});
 const job=key=>({key,candidates:['Study of Ink']});service.replace([job('old'),job('skipped')]);service.cancel();service.replace([job('new')]);
 worker.onmessage({data:{job:1,result:{text:'Old Name'}}});assert.equal(results.length,0);assert.deepEqual(worker.sent.filter(j=>!j.action).map(j=>j.key),['old','new']);
 worker.onmessage({data:{job:2,result:{text:'New Name'}}});assert.equal(results[0][0],'new');service.dispose();
});
test('worker failures and timeouts preserve pending titles and release the queue',async()=>{
 let terminated=0;const results=[],worker={postMessage(){},terminate(){terminated++}};
 const service=new NameService({createWorker:()=>worker,onResult:(...args)=>results.push(args),timeout:5});service.replace([{key:'a',candidates:['Study of Ink']},{key:'b',candidates:['Study of Light']}]);
 await new Promise(resolve=>setTimeout(resolve,20));assert.equal(results.length,0);assert.equal(service.queue.length,0);assert.equal(service.unavailable,true);assert.equal(terminated,1);service.dispose();
});

test('artwork priority pauses naming without losing queued jobs or reloading the model',()=>{
 const results=[],worker={sent:[],postMessage(job){this.sent.push(job)},terminate(){}};
 const service=new NameService({createWorker:()=>worker,onResult:(...r)=>results.push(r)});
 service.setPaused(true);service.enqueueAutomatic({key:'a'});service.enqueueAutomatic({key:'b'});assert.equal(worker.sent.length,0);
 service.setPaused(false);assert.equal(service.active.key,'a');service.setPaused(true);assert.deepEqual(worker.sent.at(-1),{action:'pause',paused:true});
 worker.onmessage({data:{job:1,result:{text:'Finished stage'}}});assert.equal(results.length,1);assert.equal(service.active,null);assert.equal(service.queue.length,1);
 service.setPaused(false);assert.equal(service.active.key,'b');assert.equal(service.worker,worker);assert.equal(worker.sent.filter(j=>!j.action).length,2);service.dispose();
});

test('naming timeout is suspended while artwork has GPU priority',async()=>{
 const worker={postMessage(){},terminate(){}};
 const service=new NameService({createWorker:()=>worker,onResult(){},timeout:15});
 service.enqueueAutomatic({key:'a'});service.setPaused(true);await new Promise(r=>setTimeout(r,30));assert.equal(service.unavailable,false);assert.equal(service.active.key,'a');
 service.setPaused(false);await new Promise(r=>setTimeout(r,30));assert.equal(service.unavailable,true);service.dispose();
});

test('inference gate delays the next stage, resumes it, and wakes cancellation',async()=>{
 const {ArtworkPriority}=await import('./dist/artwork-priority.js?v=polymorphic-transform-1');const gate=new ArtworkPriority();let calls=0;
 gate.setPaused(true);const next=gate.wait().then(()=>calls++);await Promise.resolve();assert.equal(calls,0);gate.setPaused(false);await next;assert.equal(calls,1);
 gate.setPaused(true);let cancelled=false;const cancelledStage=gate.wait(()=>{if(cancelled)throw new Error('cancelled')});cancelled=true;gate.wake();await assert.rejects(cancelledStage,/cancelled/);
});
