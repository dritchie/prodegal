import test from 'node:test';import assert from 'node:assert/strict';
import {DEFAULT_TITLE_PROMPTS,loadTitlePrompts,saveTitlePrompts,TITLE_SETTINGS_KEY,loadAutoTitles} from './dist/title-settings.js?v=polymorphic-transform-1';
import {generateTitle,parseTitles,chooseTitle,validTitle} from './dist/title-pipeline.js?v=polymorphic-transform-1';
import {initTitles,titleFor,titleJobs,acceptTitle,resetUnsavedTitles} from './dist/title-state.js?v=polymorphic-transform-1';
import {makeGenome,rng} from './dist/genetics.js?v=polymorphic-transform-1';import {id} from './dist/hybrid-genome.js?v=polymorphic-transform-1';
import {NameService} from './dist/name-service.js?v=polymorphic-transform-1';
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}};
test('custom prompts survive reload; empty/corrupt storage falls back without changing defaults',()=>{
 const s=storage(),p={...DEFAULT_TITLE_PROMPTS,associations:'Imagine spare, unexpected scenes.'};assert.deepEqual(loadTitlePrompts(s),DEFAULT_TITLE_PROMPTS);
 saveTitlePrompts(s,p);assert.deepEqual(loadTitlePrompts(s),p);assert.notEqual(DEFAULT_TITLE_PROMPTS.associations,p.associations);
 assert.throws(()=>saveTitlePrompts(s,{...p,titles:' '}));assert.deepEqual(loadTitlePrompts(s),p);
 assert.throws(()=>saveTitlePrompts({setItem(){throw new Error('Quota exceeded')}},p));
 s.setItem(TITLE_SETTINGS_KEY,'{broken');assert.deepEqual(loadTitlePrompts(s),DEFAULT_TITLE_PROMPTS);
});
test('three separate stages use pixels only for description and pass the correct intermediate artifacts',async()=>{
 const calls=[],responses=['A pale crescent in black grain.','A door waits in a forgotten room.\nA promise cannot close.\nA letter loses its ending.','Forgotten Room\nUnclosed Promise\nFinal Comma'];
 const result=await generateTitle({image:'data:image/png;base64,abc',prompts:{observation:'CUSTOM LOOK',associations:'CUSTOM ASSOCIATE',titles:'CUSTOM WRITE'},recent:['Forgotten Room']},async(prompt,opts)=>{calls.push({prompt,opts});return responses[calls.length-1]});
 assert.equal(calls.length,3);assert.equal(calls[0].prompt,'CUSTOM LOOK');assert.ok(calls[0].opts.image);assert.equal(calls[1].opts.image,undefined);assert.match(calls[1].prompt,/CUSTOM ASSOCIATE\n\nImage description: A pale crescent/);assert.match(calls[2].prompt,/CUSTOM WRITE\n\nCreative associations:/);assert.ok(!calls[2].prompt.includes('pale crescent'));assert.equal(result.source,'qwen');assert.equal(result.text,'Unclosed Promise');
});
test('one bounded format repair and cancellation between stages',async()=>{
 let calls=0;await assert.rejects(()=>generateTitle({image:'image',prompts:DEFAULT_TITLE_PROMPTS},async()=>{calls++;return calls<=2?'brief':'Here is a detailed explanation of several different titles that might fit this artwork.'}));assert.equal(calls,4);
 calls=0;await assert.rejects(()=>generateTitle({image:'image',prompts:DEFAULT_TITLE_PROMPTS},async()=>{calls++;return 'description'},()=>{},()=>{if(calls)throw new Error('cancelled')}),/cancelled/);assert.equal(calls,1);
});
test('title parser handles natural punctuation, numbered lists, and model wrappers; rejects prose',()=>{
 assert.deepEqual(parseTitles('1. Final Comma\n2. Six Waiting Shadows\n3. “Don’t Look Back”'),['Final Comma','Six Waiting Shadows','Don’t Look Back']);
 assert.deepEqual(parseTitles('**TITLE:** Final Comma\nTITLE: Zero / One'),['Final Comma','Zero / One']);
 assert.deepEqual(parseTitles('<think>unfinished'),[]);assert.deepEqual(parseTitles('Here are some titles for your lovely image.'),[]);
 assert.ok(validTitle('Échos — Part II'));assert.equal(validTitle('<script>'),false);assert.equal(chooseTitle(['Last Light','Final Comma'],['Last Light']),'Final Comma');
});
test('migration preserves existing names; new pending favorites receive their first title',()=>{
 const a=makeGenome(rng(1)),b=makeGenome(rng(2)),s={favorites:{[id(a)]:a},rounds:[[a,b]],votes:{},titles:{[id(a)]:{text:'Saved Name',source:'grammar',version:2},[id(b)]:{text:'Old Draft',source:'grammar',version:2}}};
 initTitles(s);assert.equal(titleFor(s,a),'Saved Name');assert.equal(titleJobs(s,[a,b]).length,0);
 resetUnsavedTitles(s,[a,b]);assert.equal(s.titles[id(a)].text,'Saved Name');s.favorites[id(b)]=b;initTitles(s);
 assert.ok(acceptTitle(s,id(b),{text:'Final Comma',source:'qwen'}));assert.equal(s.titles[id(b)].source,'saved');assert.equal(acceptTitle(s,id(b),{text:'Changed',source:'qwen'}),false);
});
test('settings cancellation cannot apply stale output and retry clears unavailable state',()=>{
 const events=[],worker={postMessage(){},terminate(){}};const service=new NameService({createWorker:()=>worker,onResult:(...x)=>events.push(x)});
 service.replace([{key:'a',prompts:{titles:'old'}}]);service.cancel();service.replace([{key:'a',prompts:{titles:'new'}}]);worker.onmessage({data:{job:1,result:{text:'Old'}}});assert.equal(events.length,0);
 worker.onmessage({data:{job:2,result:{text:'New'}}});assert.equal(events[0][1].text,'New');service.fail('offline');service.retry();assert.equal(service.unavailable,false);service.dispose();
});

test('automatic naming preference persists without being reset by prompt edits',()=>{const s=storage();assert.equal(loadAutoTitles(s),true);saveTitlePrompts(s,DEFAULT_TITLE_PROMPTS,false);assert.equal(loadAutoTitles(s),false);saveTitlePrompts(s,DEFAULT_TITLE_PROMPTS);assert.equal(loadAutoTitles(s),false);saveTitlePrompts(s,DEFAULT_TITLE_PROMPTS,true);assert.equal(loadAutoTitles(s),true)});
test('explicit regeneration replaces a favorite and preserves its new brief in backups',async()=>{
 const {exportLibrary,importLibrary}=await import('./dist/library.js?v=polymorphic-transform-1');const g=makeGenome(rng(42)),key=id(g),s={generation:1,rounds:[[g]],votes:{},favorites:{[key]:g},collections:{},favoriteFolders:{},titles:{[key]:{text:'Original',source:'saved',version:3}}};
 const brief={observation:'A fractured ring.',associations:'An unfinished promise.',candidates:['Open Promise'],prompts:{...DEFAULT_TITLE_PROMPTS}},record={text:'Open Promise',source:'qwen',brief};
 assert.equal(acceptTitle(s,key,record),false);assert.equal(acceptTitle(s,key,record,true),true);assert.equal(s.titles[key].source,'saved');assert.deepEqual(s.titles[key].brief,brief);
 const restored=importLibrary({...s,favorites:{},titles:{}},JSON.stringify(exportLibrary(s))).state;assert.deepEqual(restored.titles[key].brief,brief);
});
test('manual replacement ignores an active stale result and reuses the same worker',()=>{let created=0;const results=[],w={postMessage(){},terminate(){}};const n=new NameService({createWorker:()=>{created++;return w},onResult:(k,r)=>results.push(r.text)});n.replace([{key:'a'}]);n.enqueue({key:'a'});w.onmessage({data:{job:1,result:{text:'Old'}}});w.onmessage({data:{job:2,result:{text:'New'}}});assert.deepEqual(results,['New']);assert.equal(created,1);n.dispose()});

test('four naming modes migrate the boolean setting and persist independently of prompt edits',async()=>{
 const {loadNamingMode}=await import('./dist/title-settings.js?v=polymorphic-transform-1');const s=storage();
 assert.equal(loadNamingMode(s),'all');s.setItem(TITLE_SETTINGS_KEY,JSON.stringify({autoGenerate:false}));assert.equal(loadNamingMode(s),'none');
 s.setItem(TITLE_SETTINGS_KEY,JSON.stringify({autoGenerate:true}));assert.equal(loadNamingMode(s),'all');
 for(const mode of ['all','liked','favorite','none']){saveTitlePrompts(s,DEFAULT_TITLE_PROMPTS,mode);assert.equal(loadNamingMode(s),mode);saveTitlePrompts(s,DEFAULT_TITLE_PROMPTS);assert.equal(loadNamingMode(s),mode)}
 assert.throws(()=>saveTitlePrompts(s,DEFAULT_TITLE_PROMPTS,'invalid'));
});
test('Like and Favorite modes select independently and never rename on a second signal',async()=>{
 const {automaticTitleJobs}=await import('./dist/title-state.js?v=polymorphic-transform-1');const a=makeGenome(rng(81)),b=makeGenome(rng(82)),c=makeGenome(rng(83)),items=[a,b,c];
 const s={titles:{},favorites:{[id(b)]:b},votes:{[id(a)]:{g:a,vote:1},[id(c)]:{g:c,vote:-1}}};items.forEach(g=>titleFor(s,g));
 assert.equal(automaticTitleJobs(s,items,'none').length,0);assert.equal(automaticTitleJobs(s,items,'all').length,3);assert.deepEqual(automaticTitleJobs(s,items,'liked').map(j=>j.key),[id(a)]);
 assert.deepEqual(automaticTitleJobs(s,items,'favorite').map(j=>j.key),[id(b)]);
 acceptTitle(s,id(a),{text:'Already Named',source:'qwen'});s.favorites[id(a)]=a;assert.deepEqual(automaticTitleJobs(s,items,'liked').map(j=>j.key),[]);assert.deepEqual(automaticTitleJobs(s,items,'favorite').map(j=>j.key),[id(b)]);
});
test('automatic requests deduplicate pending and active artwork without cancelling its generation',()=>{
 const sent=[],w={postMessage:m=>sent.push(m),terminate(){}};const n=new NameService({createWorker:()=>w,onResult(){}});
 n.enqueueAutomatic({key:'a'});n.enqueueAutomatic({key:'a'});n.enqueueAutomatic({key:'b'});n.enqueueAutomatic({key:'b'});assert.equal(sent.length,1);assert.equal(n.queue.length,1);
 w.onmessage({data:{job:1,result:{text:'A'}}});assert.equal(sent.length,2);n.dispose();
});

test('naming progress targets the active artwork and stale progress stays cleared after navigation',()=>{
 const events=[],worker={postMessage(){},terminate(){}};const n=new NameService({createWorker:()=>worker,onResult(){},onStatus:(message,key)=>events.push({message,key})});
 n.replace([{key:'a'},{key:'b'}]);assert.deepEqual(events.at(-1),{message:'Naming artwork…',key:'a'});
 worker.onmessage({data:{job:1,progress:'Describing the artwork…'}});assert.equal(events.at(-1).key,'a');
 worker.onmessage({data:{job:1,result:{text:'A'}}});assert.equal(events.at(-1).key,'b');
 n.cancel();const count=events.length;worker.onmessage({data:{job:2,progress:'Stale'}});assert.equal(events.length,count);assert.equal(events.at(-1).message,'');n.dispose();
 n.retry();n.enqueueAutomatic({key:'c'});n.fail('GPU error');assert.equal(events.at(-1).key,'c');assert.match(events.at(-1).message,/GPU error/);n.dispose();
});

test('manual variants use the complete retrieved title pool without image input',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
 const app=await readFile(new URL('./dist/app.js',import.meta.url),'utf8');
 const handler=app.slice(app.indexOf('async function regenerateTitle('),app.indexOf('\nfunction showNamingBrief('));
 const queued=[],messages=[],manualTitles=new Set(),g={key:'ready-artwork'},source={seed:830001,image:'images/830001.png',titles:['The Source Remains']};
 const sandbox={id:g=>g.key,toast:m=>messages.push(m),manualTitles,titleProposals:new Map(),state:{titleAdditions:{}},encoder:{sources:new Map([[830001,source]])},ensureArtworkTitle:async()=>({sourceSeed:830001,text:'Existing Name'}),sourceTitles:s=>s.titles,URL,location:{href:'http://localhost:5173/'},names:{unavailable:false,enqueue:job=>queued.push(job)}};
 runInNewContext(handler,sandbox);
 await sandbox.regenerateTitle(g,null);assert.equal(queued.length,0);
 await sandbox.regenerateTitle(g,{});assert.equal(queued.length,1);assert.equal(queued[0].image,undefined);assert.equal(queued[0].sourceTitles[0],'The Source Remains');
 await sandbox.regenerateTitle(g,{});assert.equal(queued.length,1);
});
