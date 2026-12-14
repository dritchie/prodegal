import fs from 'node:fs';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const out=new URL('../../../dist/title-bank/',import.meta.url),read=n=>JSON.parse(fs.readFileSync(new URL(n,out))),bank=read('titles.json'),manifest=read('manifest.json'),vectors=read('bank-vectors.json'),hash=b=>createHash('sha256').update(b).digest('hex');
const packed=fs.readFileSync(new URL(vectors.embeddingFile,out));assert.equal(packed.length,1000*768*4);for(const r of vectors.rows)r.embedding=Array.from({length:768},(_,i)=>packed.readFloatLE((r.embeddingOffset+i)*4));
assert.equal(bank.status,'complete');assert.equal(bank.rows.length,1000);assert.equal(bank.counts.titles,16000);assert.equal(bank.counts.uniqueTitles,16000);assert.equal(manifest.rows.length,1000);assert.equal(vectors.rows.length,1000);
const heldout=JSON.parse(fs.readFileSync(new URL('../../../dist/title-retrieval/fixtures.json',import.meta.url))).filter(r=>r.split==='test');const heldoutHashes=new Set(heldout.map(r=>r.sha256));assert(manifest.rows.every(r=>!heldoutHashes.has(r.imageSha256)));
assert.equal(new Set(bank.rows.map(r=>r.seed)).size,1000);assert.equal(new Set(manifest.rows.map(r=>r.imageSha256)).size,1000);
assert.equal(bank.rows.filter(r=>r.sampling==='unfiltered-default').length,800);assert.equal(bank.rows.filter(r=>r.sampling==='source-appearance-coverage').length,200);
const bySeed=new Map(vectors.rows.map(r=>[r.seed,r]));
for(const r of bank.rows){assert.equal(r.seed,830000+r.number);assert.equal(r.titles.length,16);assert(r.observation.trim().length>10);assert.equal(hash(fs.readFileSync(new URL(r.image,out))),r.imageSha256);assert.equal(hash(fs.readFileSync(new URL(r.program,out))),r.programSha256);const v=bySeed.get(r.seed);assert(v);assert.equal(v.imageSha256,r.imageSha256);assert.equal(v.embedding.length,768);assert(v.embedding.every(Number.isFinite));assert(Math.abs(Math.hypot(...v.embedding)-1)<1e-5);assert(Object.values(v.features).flat().every(Number.isFinite));}
assert.equal(vectors.dtype,'fp16');assert.equal(vectors.device,'webgpu');
console.log('Validated 1000 replayable images, 16000 unique titles, observations, and aligned finite feature/embedding vectors.');
const cpu=read('cpu-bank-vectors.json'),cpuBytes=fs.readFileSync(new URL(cpu.embeddingFile,out));
assert.equal(cpu.dtype,'fp32');assert.equal(cpu.device,'wasm');assert.equal(cpu.modelId,vectors.modelId);assert.equal(cpu.revision,vectors.revision);assert.equal(cpu.rows.length,1000);assert.equal(cpuBytes.length,1000*768*4);
for(let n=0;n<cpu.rows.length;n++){const r=cpu.rows[n];assert.equal(r.seed,vectors.rows[n].seed);assert.equal(r.imageSha256,vectors.rows[n].imageSha256);assert.equal(r.embeddingOffset,n*768);const v=Array.from({length:768},(_,i)=>cpuBytes.readFloatLE((r.embeddingOffset+i)*4));assert(v.every(Number.isFinite));assert(Math.abs(Math.hypot(...v)-1)<1e-5);}
console.log('Validated the separate full-precision CPU index and its source-image alignment.');
