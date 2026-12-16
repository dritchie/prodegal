import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadIndex} from './dist/title-bank/index-data.js';
import {loadSources} from './dist/title-bank/sources.js';
import {rankEmbedding,rankFeatures} from './dist/title-retrieval/features.js';
import {addVariants,sourceTitles} from './dist/embedding-names.js';

const original=globalThis.fetch;
try{
 globalThis.fetch=async url=>new Response(await readFile(url));
 const sources=await loadSources();
 assert.equal(sources.length,4000);
 assert.ok(sources.every(r=>sourceTitles(r).length===16));
 const additions={};
 addVariants(additions,834000,['An Additional Title']);
 assert.throws(()=>addVariants(additions,834001,['Out of range']));
 for(const cpu of [false,true]){
  const {rows}=await loadIndex(cpu,!cpu);
  assert.deepEqual(rows.map(r=>r.seed),sources.map(r=>r.seed));
  for(const i of [0,999,1000,2000,3999]){
   assert.equal(rankEmbedding(rows[i].embedding,rows)[0].seed,sources[i].seed);
   if(!cpu)assert.equal(rankFeatures(rows[i].features,rows)[0].seed,sources[i].seed);
  }
  const queries=JSON.parse(await readFile(new URL('./dist/title-bank/'+(cpu?'cpu-':'')+'search-queries.json',import.meta.url))).rows;
  const hits=queries.map(q=>rankEmbedding(q.embedding,rows)[0]);
  console.log(cpu?'CPU':'GPU',hits.filter(r=>r.seed>831000).length,'new matches of',hits.length);
  assert.ok(hits.some(r=>r.seed>831000));
 }
}finally{globalThis.fetch=original;}
