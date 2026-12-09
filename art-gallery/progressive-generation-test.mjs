import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseAudited,chooseAuditedAsync} from './dist/hybrid-renderer.js?v=polymorphic-transform-1';
import {makeHybrid} from './dist/hybrid-genome.js?v=polymorphic-transform-1';
import {rng} from './dist/genetics.js?v=polymorphic-transform-1';
import {auditGroups} from './benchmarks/audit-workload.js';
test('each completed audit group streams its unchanged winner before completion',async()=>{
 const group=auditGroups({makeHybrid,rng})[3].group.slice(0,1),groups=[group,group];
 for(const choose of [chooseAudited,chooseAuditedAsync]){
  const events=[],streamed=[];let done=false;
  const result=await choose(groups,()=>events.push('progress'),[],null,(g,index,total)=>{assert.equal(done,false);assert.equal(index,streamed.length);assert.equal(total,2);streamed.push(g);events.push('selection');});
  done=true;assert.deepEqual(streamed,result);assert.deepEqual(events,['selection','progress','selection','progress']);
 }
});
