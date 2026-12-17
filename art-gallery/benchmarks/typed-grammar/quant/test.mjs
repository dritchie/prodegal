import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {codec} from './codec.mjs';
import {setup} from './quant.mjs';
import {validateProgram} from '../../../dist/hybrid-genome.js';
const base=new URL('../../../dist/',import.meta.url);
const load=file=>JSON.parse(readFileSync(new URL(file,base)));
const table=load('type-only-dataset/schema.json');
const original=codec(table);
const structure=code=>code.split('\n').map(l=>[l.split('(')[0],l.match(/@\d+/g)]);
const quantizers=['64','256','1000','adaptive'].map(m=>setup(table,m));
let checked=0;
for(let i=1;i<=300;i++){
 const g=load('type-only/'+i+'.json'),code=original.encode(g);
 const seeds=[...new Set([...code.matchAll(/^\d+=(\w+)\((.*)\)$/gm)].flatMap(([,op,body])=>{
  const {keys,fixed}=table[op],k=keys.filter(key=>!Object.hasOwn(fixed,key)).indexOf('seed');
  return k<0?[]:[Number(body.split(',')[k])];
 }))];
 for(const q of quantizers){
  const r=q.encode(code);
  assert.deepEqual(structure(r.code),structure(code));
  assert.deepEqual(seeds,r.seeds);
  const next=q.decode(r);
  validateProgram(next);
  checked++;
 }
}
for(const [i,k] of [64,256,1000,65536].entries()){
 const q=quantizers[i];
 const line='0=julia(139,-0.51,0.21,51,6.12,3.21)\nreturn @0';
 const r=q.encode(line),p=q.decode(r);
 assert.equal(p.seed,139);
 assert.equal(p.iterations,51);
 assert(Math.abs(p.real+.51)<=.6/(2*(k-1))+Number.EPSILON);
 assert.throws(()=>q.decode({...r,seeds:[]}));
 const f=q.decode({...r,seeds:[733]});
 assert.equal(f.seed,733);
 assert.equal(f.real,p.real);
}
console.log(checked,'decodes passed graph, topology and seed checks');
