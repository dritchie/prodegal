import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGenome,rng} from './dist/genetics.js?v=polymorphic-transform-1';
import {makeHybrid,id,validateProgram} from './dist/hybrid-genome.js?v=polymorphic-transform-1';
import {speculativePlan,likedVariations} from './dist/exploration.js?v=polymorphic-transform-1';
const a=makeGenome(rng(34)),b=makeGenome(rng(78)),h=makeHybrid(a,b,'mask',rng(90));
for(const likes of [[a],[a,b],[h],[a,h]])test(`every slot descends from likes ${likes.map(id)}`,()=>{
 const feedback=[...likes.map(g=>({g,vote:1})),{g:makeGenome(rng(91)),vote:-1}];
 for(let seed=1;seed<=20;seed++){
  const plan=speculativePlan(feedback,{},seed,rng(seed));
  assert.equal(plan.groups.length+plan.others.length,12);
  for(const g of [...plan.groups.flat(),...plan.others,...likedVariations(feedback,12,rng(seed+100))]){
   validateProgram(g);assert.ok(g.lineage.parents.some(p=>likes.some(l=>id(l)===p)));assert.notEqual(g.lineage.kind,'discovery');
  }
 }
});
test('no likes still supplies an initial discovery collection',()=>{
 const plan=speculativePlan([{g:a,vote:-1}],{},1,rng(22));assert.equal(plan.groups.length,0);assert.equal(plan.others.length,12);
});
