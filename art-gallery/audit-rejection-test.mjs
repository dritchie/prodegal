import {test} from 'node:test';import assert from 'node:assert/strict';
import {auditMetrics,auditScore,auditScoreUpperBound} from './dist/audit-scoring.js';
import {chooseAudited,chooseAuditedAsync} from './dist/hybrid-renderer.js?v=polymorphic-transform-1';
import {makeHybrid,METHODS} from './dist/hybrid-genome.js?v=polymorphic-transform-1';
import {rng} from './dist/genetics.js?v=polymorphic-transform-1';
import {trainPreferences} from './dist/preferences.js?v=polymorphic-transform-1';
import {auditGroups} from './benchmarks/audit-workload.js';
test('optimistic score bounds every second contribution with original arithmetic',()=>{
 const values=[0,Number.MIN_VALUE,.001,.019999999999999997,.02,.020000000000000004,.08,.25,.5,1,10];const r=rng(93);for(let i=0;i<100;i++)values.push(r());
 for(const penalty of [0,.5,1])for(const preference of [-.04,0,.04])for(const a of values)for(const b of values){const terms={penalty,preference},audit=auditMetrics(a,b),score=auditScore(audit,terms);assert.equal(score,(audit.passed?1:0)+audit.minimum+.015*audit.balanced-.04*penalty+preference);assert.ok(score<=auditScoreUpperBound(a,terms));}
 assert.equal(auditScoreUpperBound(NaN,{penalty:0,preference:0}),Infinity);
});
test('pruning retains winners, exact metrics, preference scoring and streaming order',async()=>{
 const groups=auditGroups({makeHybrid,rng}).map(x=>x.group),model=trainPreferences([{g:groups[0][0],vote:1},{g:groups[1][0],vote:-1}],{}),rejected=[[.4,.2,.3],[.6,.1,.4]];
 for(const choose of [chooseAudited,chooseAuditedAsync])for(const personalized of [false,true]){
  const args=[groups,()=>{},personalized?rejected:[],personalized?model:null],stats={},events=[];
  const expected=await choose(...args,()=>{},{earlyReject:false,adaptiveSide:false,orderCandidates:false,pruneFields:false}),actual=await choose(...args,(g,index)=>events.push({g,index}),{stats});
  assert.deepEqual(actual,expected);assert.deepEqual(events.map(x=>x.g),actual);assert.deepEqual(events.map(x=>x.index),groups.map((_,i)=>i));assert.ok(stats.secondAblationsSkipped>0);assert.equal(stats.candidates,stats.fullAudits+stats.secondAblationsSkipped);
 }
});

test('color-only audit output matches full fields for every operator and stack boundary',async()=>{
 const fixture=auditGroups({makeHybrid,rng})[0].group[0],parents=Object.values(fixture.graph.nodes).filter(n=>n.kind==='source').map(n=>n.genome);
 for(const method of Object.keys(METHODS))for(const stack of [[],['shade','effects'],['effects','guided']]){
  const g=makeHybrid(parents[0],parents[1],method,rng(411),{stack});g.graph.nodes[g.graph.root].symmetry={mode:'mirrorXY'};
  const expected=await chooseAuditedAsync([[g]],()=>{},[],null,()=>{},{pruneFields:false}),actual=await chooseAuditedAsync([[g]]);
  assert.deepEqual(actual,expected,method+' '+stack);
 }
});
