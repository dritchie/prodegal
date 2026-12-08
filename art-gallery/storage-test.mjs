import test from 'node:test';
import assert from 'node:assert/strict';
import {createStorage,loadSession,storageMessage} from './dist/storage.js';
// Model request success separately from transaction completion/abort.
function database(){
 const records=new Map();let fail=false;
 const db={createObjectStore(){},transaction(name,mode){
  const tx={error:null,objectStore(){return {get(key){return run(undefined,key)},put(next,key){return run(next,key)}}}};
  function run(next,key){const request={};setTimeout(()=>{
   request.result=mode==='readonly'?structuredClone(records.get(key)):'current';
   if(fail){fail=false;tx.error=new DOMException('Full','QuotaExceededError');tx.onabort()}
   else {if(mode==='readwrite')records.set(key,structuredClone(next));tx.oncomplete()}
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
test('operation migration is persisted only after decoding and backing up the original',async()=>{
 const old={rounds:[],favorites:{x:{version:2,seed:1,layers:[{field:{op:'waves'},treatment:'pigment'}]}},votes:{}};
 const storage=createStorage(database());await storage.save(old);
 const result=await loadSession(storage,()=>{throw Error('no legacy fallback')},x=>x,x=>x);
 assert.equal(result.favorites.x.layers[0].treatment,'applyPalette');assert.deepEqual(await storage.load(),result);
 let writes=0,backup;
 const recording={load:async()=>old,backup:async x=>{backup=x},save:async x=>{assert.equal(backup,old);writes++;assert.equal(x.favorites.x.layers[0].treatment,'applyPalette')}};
 await loadSession(recording,null,x=>x,x=>x);assert.equal(writes,1);
 await assert.rejects(loadSession({...recording,backup:async()=>{throw Error('backup failed')}},null,x=>x,x=>x),/backup failed/);assert.equal(writes,1);
 await assert.rejects(loadSession(recording,null,()=>{throw Error('invalid')},x=>x),/invalid/);assert.equal(writes,1);
 await loadSession({...recording,load:async()=>result},null,x=>x,x=>x);assert.equal(writes,1);
});
