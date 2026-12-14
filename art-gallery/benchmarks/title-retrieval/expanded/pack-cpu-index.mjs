import fs from 'node:fs';import assert from 'node:assert/strict';
const out=new URL('../../../dist/title-bank/',import.meta.url),raw=JSON.parse(fs.readFileSync(process.argv[2])),base=JSON.parse(fs.readFileSync(new URL('bank-vectors.json',out)));
assert.equal(raw.rows.length,1000);assert.equal(raw.queries.length,48);assert.equal(raw.dtype,'fp32');assert.equal(raw.modelId,base.modelId);assert.equal(raw.revision,base.revision);
const packed=Buffer.alloc(1000*768*4),rows=raw.rows.map((r,n)=>{assert.equal(r.seed,base.rows[n].seed);assert.equal(r.imageSha256,base.rows[n].imageSha256);assert.equal(r.embedding.length,768);assert(r.embedding.every(Number.isFinite));assert(Math.abs(Math.hypot(...r.embedding)-1)<1e-6);r.embedding.forEach((x,i)=>packed.writeFloatLE(x,(n*768+i)*4));return {seed:r.seed,imageSha256:r.imageSha256,embeddingOffset:n*768};});
for(const q of raw.queries){assert.equal(q.embedding.length,768);assert(q.embedding.every(Number.isFinite));assert(Math.abs(Math.hypot(...q.embedding)-1)<1e-6);}
fs.writeFileSync(new URL('embeddings-cpu.f32',out),packed);
fs.writeFileSync(new URL('cpu-bank-vectors.json',out),JSON.stringify({version:1,modelId:raw.modelId,revision:raw.revision,dtype:'fp32',device:'wasm',preparedOn:'webgpu',dimension:768,embeddingFile:'embeddings-cpu.f32',rows,note:'Full-precision source index for full-precision CPU queries. GPU-prepared vectors are separately checked against CPU queries.'}));
fs.writeFileSync(new URL('cpu-search-queries.json',out),JSON.stringify({modelId:raw.modelId,revision:raw.revision,dtype:'fp32',rows:raw.queries}));
console.log('Packed 1000 full-precision source vectors and 48 validation queries.');
