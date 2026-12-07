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
 async function transact(mode,value){
  const db=await open();return new Promise((resolve,reject)=>{
   const tx=db.transaction('sessions',mode),store=tx.objectStore('sessions');
   const request=mode==='readonly'?store.get('current'):store.put(value,'current');
   tx.oncomplete=()=>resolve(request.result);
   tx.onabort=()=>reject(tx.error??request.error??new Error('Storage transaction was aborted.'));
   tx.onerror=()=>{}; // onabort reports the final transaction failure
  });
 }
 return {load:()=>transact('readonly'),save(value){
  // Capture now; subsequent votes must not mutate a queued save's snapshot.
  const snapshot=structuredClone(value);
  const pending=tail.then(()=>transact('readwrite',snapshot));
  tail=pending.catch(()=>{});return pending;
 }};
}
export async function loadSession(storage,legacy,decode,migrate){
 const saved=await storage.load();
 if(saved!==undefined)return decode(saved);
 for(const key of ['prodegal-v4','prodegal-v3','prodegal-v2']){
  const raw=legacy().getItem(key);if(!raw)continue;
  const state=decode(JSON.parse(raw));
  return key==='prodegal-v4'?state:migrate(state);
 }
 return null;
}
export function storageMessage(error){
 return error?.name==='QuotaExceededError'
  ?'Browser storage is full. Export your library before leaving.'
  :`Could not save your session. Export your library before leaving. ${error?.message??'Browser storage is unavailable.'}`;
}
