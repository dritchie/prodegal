// CPU-side field contexts only. GPU textures belong to their render transaction.
// Content-addressed bindings prevent stale hits after edits, including same IDs.
export class PreviewContextCache {
 constructor(create,maxBytes=32*1024*1024,maxEntries=8){this.create=create;this.maxBytes=maxBytes;this.maxEntries=maxEntries;this.entries=new Map();this.bytes=0;this.hits=0;this.misses=0;}
 get(size,renderer,binding){const key=JSON.stringify([size,renderer,binding??null]);let ctx=this.entries.get(key);if(ctx){this.entries.delete(key);this.hits++;}else{ctx=this.create(size);this.misses++;}this.entries.set(key,ctx);return ctx;}
 trim(){
  const measure=()=>{const seen=new Set();let bytes=0;const visit=v=>{if(!v||typeof v!=='object'||seen.has(v))return;seen.add(v);if(ArrayBuffer.isView(v)){visit(v.buffer);return;}if(v instanceof ArrayBuffer){bytes+=v.byteLength;return;}if(v instanceof Map){for(const [k,x] of v){bytes+=typeof k==='string'?k.length*2:0;visit(x);}return;}if(Array.isArray(v)){bytes+=v.length*8;for(const x of v)visit(x);return;}bytes+=Object.keys(v).length*16;for(const x of Object.values(v))visit(x);};for(const [key,ctx] of this.entries){bytes+=key.length*2;visit(ctx);}return bytes;};
  this.bytes=measure();while(this.entries.size>this.maxEntries||this.bytes>this.maxBytes){this.entries.delete(this.entries.keys().next().value);this.bytes=measure();}
 }
 clear(){this.entries.clear();this.bytes=0;}
 diagnostics(){return {entries:this.entries.size,bytes:this.bytes,maxBytes:this.maxBytes,hits:this.hits,misses:this.misses};}
}
