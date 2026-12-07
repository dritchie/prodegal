import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chooseAudited,chooseAuditedAsync} from './dist/hybrid-renderer.js?v=terrace-levels-1';
import {makeHybrid} from './dist/hybrid-genome.js?v=terrace-levels-1';
import {rng} from './dist/genetics.js?v=terrace-levels-1';
import {auditGroups} from './benchmarks/audit-workload.js';
test('group preparation preserves every candidate audit and selected root',async()=>{
 const reference=JSON.parse(await readFile(new URL('./benchmarks/audit-reference.json',import.meta.url),'utf8'));
 for(const choose of [chooseAudited,chooseAuditedAsync])for(const [i,{name,group}] of auditGroups({makeHybrid,rng}).entries()){
  const original=JSON.stringify(group),selected=await choose([group]);
  assert.deepEqual(selected.map(g=>({root:g.graph.root,audit:g.audit})),reference[i].selected,name);
  for(const [j,g] of group.entries())assert.deepEqual((await choose([[g]]))[0].audit,reference[i].candidates[j],`${name} candidate ${j}`);
  assert.equal(JSON.stringify(group),original,'auditing must not mutate genomes');
 }
});
