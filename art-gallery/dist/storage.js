import {encodePrograms} from './program-format.js';
// Transactions commit the complete session atomically. Structured cloning avoids
// localStorage's small string quota and synchronous JSON serialization.
export function createStorage(indexedDB=globalThis.indexedDB){
 let connection,tail=Promise.resolve();
 function open(){
  if(!connection)connection=new Promise((resolve,reject)=>{
   if(!indexedDB){reject(new Error('IndexedDB is unavailable in this browser.'));return}
   let blocked=false;
   const request=indexedDB.open('prodegal',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('sessions');
   request.onerror=()=>reject(request.error);
   request.onblocked=()=>{blocked=true;reject(new Error('Close other ProDeGal tabs and retry.'))};
   request.onsuccess=()=>{const db=request.result;if(blocked){db.close();return}db.onversionchange=()=>{db.close();connection=null};resolve(db)};
  }).catch(error=>{connection=null;throw error});
  return connection;
 }
 async function transact(mode,value,key='current'){
  const db=await open();return new Promise((resolve,reject)=>{
   const tx=db.transaction('sessions',mode),store=tx.objectStore('sessions');
   const request=mode==='readonly'?store.get(key):store.put(value,key);
   tx.oncomplete=()=>resolve(request.result);
   tx.onabort=()=>reject(tx.error??request.error??new Error('Storage transaction was aborted.'));
   tx.onerror=()=>{}; // onabort reports the final transaction failure
  });
 }
 return {load:()=>transact('readonly'),backup:async (value,key='before-operation-rename-v1')=>{
  // Keep the original snapshot, including across retries after an aborted save.
  if(await transact('readonly',undefined,key)===undefined)await transact('readwrite',value,key);
 },save(value){
  // Capture now; subsequent votes must not mutate a queued save's snapshot.
  const snapshot=structuredClone(value);
  const pending=tail.then(()=>transact('readwrite',snapshot));
  tail=pending.catch(()=>{});return pending;
 }};
}
export async function loadSession(storage,legacy,decode,migrate){
 const saved=await storage.load();
 if(saved!==undefined){
  const updated=encodePrograms(saved),state=decode(updated);
  if(updated!==saved){await storage.backup(saved,'before-unified-dispersion-v1');await storage.save(updated);}
  return state;
 }
 for(const key of ['prodegal-v4','prodegal-v3','prodegal-v2']){
  const raw=legacy().getItem(key);if(!raw)continue;
  const saved=JSON.parse(raw),updated=encodePrograms(saved),decoded=decode(updated);
  const state=key==='prodegal-v4'?decoded:migrate(decoded);
  if(updated!==saved){await storage.backup(saved,'before-unified-dispersion-v1');await storage.save(encodePrograms(state));}
  return state;
 }
 return null;
}
export function storageMessage(error){
 return error?.name==='QuotaExceededError'
  ?'Browser storage is full. Export your library before leaving.'
  :`Could not save your session. Export your library before leaving. ${error?.message??'Browser storage is unavailable.'}`;
}
