// Compare the saved executable against the original root, including seeds.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tokenizer} from '../../data/tokens-v1/tokenizer.mjs';
import {quantCodec} from '../../data/tokens-v1/quantized.mjs';
import {eliminateDeadCode} from './eliminate.mjs';

const read=f=>JSON.parse(readFileSync(f));
const dir='data/tokens-v1/',run=process.argv[2];
const tok=tokenizer(read(dir+'vocab.json')), codec=quantCodec(read(dir+'schema.json'),read(dir+'rules.json'));
const rows=read(run+'/review/checks.json');
const raw=readFileSync(run+'/raw/outputs.jsonl','utf8').trimEnd().split('\n').map(line=>JSON.parse(line));
assert.equal(rows.length,raw.length);
let checked=0,pruned=0;
for(const [i,r] of rows.entries()){
 if(r.stage!=='ready')continue;
 const {ids,temp,index}=raw[i];
 assert.equal(temp,r.temp);
 assert.equal(index,r.index);
 const code=tok.decode(ids),seeds=[];
 for(const [,k] of code.matchAll(/#(\d+)/g)){
  seeds[k]??=createHash('sha256').update(r.id+'-'+k).digest().readUInt32LE()>>>2;
 }
 const saved=readFileSync(run+'/review/'+r.id+'.txt','utf8');
 assert.equal(r.generatedNodes,code.split('\n').length-1);
 assert.equal(r.nodes,saved.split('\n').length-1);
 assert.equal(r.deadNodes,r.generatedNodes-r.nodes);
 const live=eliminateDeadCode(code,seeds);
 assert.equal(live.code,saved);
 assert.deepEqual(eliminateDeadCode(saved,live.seeds),live);
 if(r.deadNodes){
  const expected=codec.decode({code,seeds});
  assert.deepEqual(read(run+'/review/'+r.id+'.json'),JSON.parse(JSON.stringify(expected)));
  pruned++;
 }else assert.equal(code,saved);
 checked++;
}
console.log({checked,pruned});
