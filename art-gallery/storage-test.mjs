import test from 'node:test';
import assert from 'node:assert/strict';
import {createStorage,loadSession,storageMessage} from './dist/storage.js';
// Model request success separately from transaction completion/abort.
function database(){
 let value,fail=false;
 const db={createObjectStore(){},transaction(name,mode){
  const tx={error:null,objectStore(){return {get(){return run()},put(next){return run(next)}}}};
  function run(next){const request={};setTimeout(()=>{
   request.result=mode==='readonly'?structuredClone(value):'current';
   if(fail){fail=false;tx.error=new DOMException('Full','QuotaExceededError');tx.onabort()}
   else {if(mode==='readwrite')value=structuredClone(next);tx.oncomplete()}
  },0);return request}return tx;
 }};
 return {open(){const request={result:db};queueMicrotask(()=>request.onsuccess());return request},abortNext(){fail=true}};
}
test('session saves survive reopening and capture each queued snapshot',async()=>{
 const db=database(),storage=createStorage(db),state={favorites:{a:{seed:1}},votes:{a:1},titles:{a:'River'},collections:{one:{name:'One'}}};
 const first=storage.save(state);state.votes.a=-1;
 await first;assert.equal((await createStorage(db).load()).votes.a,1);
 await Promise.all([storage.save({...state,generation:2}),storage.save({...state,generation:3})]);
 assert.deepEqual(await createStorage(db).load(),{...state,generation:3});
});
test('aborted writes reject, retain previous data, and allow retry',async()=>{
 const db=database(),storage=createStorage(db);await storage.save({generation:1});db.abortNext();
 await assert.rejects(storage.save({generation:2}),{name:'QuotaExceededError'});
 assert.deepEqual(await storage.load(),{generation:1});await storage.save({generation:3});assert.equal((await storage.load()).generation,3);
});
test('migration preserves legacy data and prefers IndexedDB after commit',async()=>{
 const db=database(),storage=createStorage(db),old={rounds:[[1]],favorites:{a:1},votes:{a:1}};
 const values=new Map([['prodegal-v4',JSON.stringify(old)]]),legacy=()=>({getItem:key=>values.get(key)});
 assert.deepEqual(await loadSession(storage,legacy,x=>x,x=>x),old);
 await storage.save(old);values.set('prodegal-v4','broken');
 assert.deepEqual(await loadSession(createStorage(db),legacy,x=>x,x=>x),old);
 assert.equal(values.get('prodegal-v4'),'broken');
});
test('older choices migrate, missing data is empty, read errors propagate',async()=>{
 const storage={load:async()=>undefined};
 assert.deepEqual(await loadSession(storage,()=>({getItem:k=>k==='prodegal-v3'?'{}':null}),x=>x,x=>({...x,migrated:true})),{migrated:true});
 assert.equal(await loadSession(storage,()=>({getItem:()=>null}),x=>x,x=>x),null);
 await assert.rejects(loadSession({load:async()=>{throw Error('read failed')}},()=>{throw Error('must not fall back')},x=>x,x=>x),/read failed/);
 await assert.rejects(loadSession(storage,()=>({getItem:()=>'{broken'}),x=>x,x=>x),SyntaxError);
});
test('unavailable storage and quota errors are actionable',async()=>{
 await assert.rejects(createStorage(null).load(),/unavailable/);
 assert.match(storageMessage({name:'QuotaExceededError'}),/full.*Export/);
 assert.match(storageMessage(Error('blocked')),/blocked/);
});
