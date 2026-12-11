// Only completed preview bundles enter this worker-local LRU. Accounting is
// conservative: shared textures count against each entry's budget.
export const GPU_CACHE_BYTES=48*1024*1024,GPU_CACHE_ENTRIES=6;
export const textureBytes=t=>t.n*t.n*(t.bytes||t.scalar?4:16);
export class GpuBundleCache{
 constructor(gpu,maxBytes=GPU_CACHE_BYTES,maxEntries=GPU_CACHE_ENTRIES){this.gpu=gpu;this.maxBytes=maxBytes;this.maxEntries=maxEntries;this.entries=new Map();this.bytes=0;this.hits=0;this.misses=0;this.evictions=0;}
 get(key){const entry=this.entries.get(key);if(!entry){this.misses++;return;}this.hits++;this.entries.delete(key);this.entries.set(key,entry);return entry.value;}
 drop(key){const entry=this.entries.get(key);if(!entry)return;this.entries.delete(key);this.bytes-=entry.bytes;for(const t of entry.targets)this.gpu.unpin(t);}
 commit(batch){
  const entries=[...batch].map(([key,value,targets])=>({key,value,targets:new Set(targets)}));
  for(const e of entries){e.bytes=[...e.targets].reduce((s,t)=>s+textureBytes(t),0);for(const t of e.targets)if(!this.gpu.targets.has(t))throw new Error('Cannot retain expired GPU texture');}
  const accepted=entries.filter(e=>e.bytes<=this.maxBytes);
  // Pin the entire batch before evicting old entries: new bundles can share
  // channels with old bundles or with another entry in this same batch.
  for(const e of accepted)for(const t of e.targets)this.gpu.pin(t);
  for(const e of accepted){this.drop(e.key);this.entries.set(e.key,e);this.bytes+=e.bytes;}
  while(this.entries.size>this.maxEntries||this.bytes>this.maxBytes){this.drop(this.entries.keys().next().value);this.evictions++;}
 }
 clear(){for(const key of [...this.entries.keys()])this.drop(key);}
 diagnostics(){return {entries:this.entries.size,bytes:this.bytes,maxBytes:this.maxBytes,maxEntries:this.maxEntries,hits:this.hits,misses:this.misses,evictions:this.evictions};}
}
