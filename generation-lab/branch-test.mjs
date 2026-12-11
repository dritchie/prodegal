import test from 'node:test';
import assert from 'node:assert/strict';
import * as current from '../art-gallery/dist/guided-generation-v5.js';
import * as previous from '../art-gallery/dist/guided-generation-v4.js';
import {BRANCH_ABSTRACTIONS,BRANCH_TERMS} from '../art-gallery/dist/guided-branch-abstractions-v5.js';
import {renderPixels} from '../art-gallery/dist/engine.js';
import {renderHybrid} from '../art-gallery/dist/hybrid-renderer.js';
import {encodePrograms,decodePrograms} from '../art-gallery/dist/program-format.js';
import {validateProgram} from '../art-gallery/dist/hybrid-genome.js';
import {buildGraph} from '../graph-viewer/graph.js';
const render=(g,n)=>g.version===3?renderHybrid(g,n):renderPixels(g,n);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
test('v4 traces replay with original graph and probabilities',()=>{
 let old=previous.stepRun(previous.createRun(42));
 assert.deepEqual(current.stepRun(old),previous.stepRun(old));
 assert.deepEqual(current.compileRun(current.finishRun(old)),previous.compileRun(previous.finishRun(old)));
 assert.deepEqual(current.createPlanner({},1,4).distribution(old.choices),previous.createPlanner({},1).distribution(old.choices));
});
test('original decisions and symmetry prior remain unchanged at zero weights',()=>{
 assert.deepEqual(current.ABSTRACTIONS.find(a=>a.id==='symmetry'),previous.ABSTRACTIONS.find(a=>a.id==='symmetry'));
 for(let seed=0;seed<30;seed++){
  const old=previous.finishRun(previous.createRun(seed)),next=current.finishRun(current.createRun(seed));
  for(const [k,v] of Object.entries(old.choices))assert.deepEqual(next.choices[k],v);
 }
});
test('new features are absent from old feedback and default to zero',()=>{
 const c=previous.finishRun(previous.createRun(3)).choices,f=current.features(c);
 for(const t of BRANCH_TERMS)assert.equal(f[t.id],undefined);
 const weights=current.createPlanner().weights;for(const t of BRANCH_TERMS)assert.equal(weights[t.id],0);
});
test('smooth middle preference favors intermediate control values with normalized probabilities',()=>{
 const c={...current.finishRun(current.createRun(42)).choices,detailWeave:'etched'};delete c.branchStrength;
 const d=current.createPlanner({weights:{'branchStrength:middle':4}}).distribution(c);
 assert.equal(d.id,'branchStrength');close(d.options.reduce((s,o)=>s+o.probability,0),1);
 assert.ok(d.options[2].probability/d.options[2].prior>d.options[0].probability/d.options[0].prior);
 assert.ok(d.options[2].probability/d.options[2].prior>d.options[4].probability/d.options[4].prior);
 for(const o of d.options){const f=current.features({...c,branchStrength:o.id});close(['low','middle','high'].reduce((sum,k)=>sum+f['branchStrength:'+k],0),1);}
});
test('branch controls render, serialize, and remain bounded using existing graph nodes',()=>{
 const run=current.finishRun(current.createRun(42));
 for(const mode of ['shade','multiscale','none']){
  const choices={...run.choices,detailWeave:'etched',imageBlend:mode,selective:'detail',branchAlignment:'deform'};
  const g=current.compileRun({...run,choices}),saved=decodePrograms(encodePrograms(g));validateProgram(saved);
  const pixels=render(saved,64);assert.equal(pixels.length,64*64*4);assert.ok(new Set(pixels).size>20);
  assert.ok(buildGraph(g).nodes.length>0);assert.deepEqual(saved.generationTrace,g.generationTrace);
  if(mode!=='none'){assert.equal(g.version,3);assert.equal(Object.keys(g.graph.nodes).length,3);assert.ok(Object.values(current.graphNodes(g)).some(n=>n.op==='hybrid:'+mode));}
 }
});
test('disabling all new operations preserves baseline pixels and removes unused control features',()=>{
 const old=previous.finishRun(previous.createRun(42)),choices={...old.choices,detailWeave:'none',imageBlend:'none',selective:'none'};
 const g=current.compileRun({...current.createRun(42),choices});
 assert.deepEqual(render(g,48),render(previous.compileRun(old),48));
 for(const t of BRANCH_TERMS)assert.equal(current.features(choices)[t.id],undefined);
});
test('parameter weights change the probability of enabling the relevant abstraction',()=>{
 const c={...previous.finishRun(previous.createRun(42)).choices};
 const p=current.createPlanner({weights:{'branchStrength:middle':4}}).distribution(c);
 assert.equal(p.id,'detailWeave');assert.ok(p.options[0].probability<p.options[0].prior);
});
