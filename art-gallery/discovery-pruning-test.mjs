import test from 'node:test';
import assert from 'node:assert/strict';
import {pruneDiscovery,imageDifference} from './dist/discovery-pruning.js';
import {renderPixels} from './dist/engine.js';
import {makeGenome,rng} from './dist/genetics.js';
import {validateProgram} from './dist/hybrid-genome.js';
import {encodePrograms,decodePrograms} from './dist/program-format.js';

const constant=value=>({op:'constant',value});
const layer=field=>({field,treatment:'applyPalette',palette:0,opacity:1,blend:'normal'});
const program=layers=>({version:2,fieldFormat:'literal-v1',seed:42,layers,effects:[],lineage:{kind:'discovery'}});

test('a negligible composition drops its entire private upstream branch',async()=>{
 const g=program([layer(constant(.4)),{...layer({op:'mix',amount:.5,a:constant(.1),b:{op:'invert',a:constant(.8)}}),opacity:0}]);
 const original=structuredClone(g),result=await pruneDiscovery(g,{threshold:0,rmsCap:0});
 assert.equal(result.genome.layers.length,1);assert.equal(result.difference,0);
 assert.deepEqual(g,original);assert.deepEqual(renderPixels(g,96),renderPixels(result.genome,96));
});

test('non-composite joins and unary nodes are bypassed, retaining meaningful input',async()=>{
 const g=program([layer({op:'add',a:{op:'invert',a:constant(.6)},b:constant(0)})]);
 const result=await pruneDiscovery(g,{threshold:0,rmsCap:0});
 assert.equal(result.genome.layers[0].field.op,'invert');
 assert.ok(result.removed>0);assert.equal(result.difference,0);
 const identity=await pruneDiscovery(program([layer({op:'linearRemap',a:constant(.4),inputMin:0,inputMax:1,outputMin:0,outputMax:1})]),{threshold:0,rmsCap:0});
 assert.equal(identity.genome.layers[0].field.op,'constant');
});

test('removing a branch stops at shared dependencies and leaves the other path intact',async()=>{
 const shared={op:'invert',a:constant(.2)};
 const g=program([layer(shared),{...layer({op:'add',a:shared,b:constant(.1)}),opacity:0}]);
 const result=await pruneDiscovery(g,{threshold:0,rmsCap:0});
 assert.equal(result.genome.layers.length,1);
 assert.equal(result.genome.layers[0].field.op,'invert');
 assert.equal(result.genome.layers[0].field.a.value,.2);
 assert.equal(g.layers[1].field.a,g.layers[0].field);
 assert.deepEqual(renderPixels(g,96),renderPixels(result.genome,96));
});

test('velocity joins preserve their output type and the surviving shared flow',async()=>{
 const flow={op:'vector',x:constant(.25),y:constant(.75)};
 const g=program([{...layer(constant(.4)),treatment:'filaments',flow:{op:'mix',inputType:'velocity',amount:0,a:flow,b:{op:'vector',x:constant(0),y:constant(0)}}}]);
 // A cheap renderer here isolates traversal/type handling from particle cost.
 const result=await pruneDiscovery(g,{threshold:0,rmsCap:0,render:()=>new Uint8ClampedArray([100,100,100,255])});
 assert.equal(result.genome.layers[0].flow.op,'vector');
 assert.equal(result.genome.layers[0].flow.x.value,.25);
 assert.doesNotThrow(()=>validateProgram(result.genome));
});

test('successive small removals are compared to the original, preventing accumulated drift',async()=>{
 const g=program([layer(constant(.4))]);g.effects=[{op:'grain',amount:.1},{op:'grain',amount:.1}];
 const result=await pruneDiscovery(g,{threshold:.015,rmsCap:.015,render:p=>new Uint8ClampedArray([p.effects.length*5,0,0,255])});
 assert.equal(result.genome.effects.length,1);assert.ok(result.difference<=.015);
});

test('preview verification keeps detail missed by the small audit',async()=>{
 const g=program([layer(constant(.4))]);g.effects=[{op:'grain',amount:.1}];
 const result=await pruneDiscovery(g,{render:(p,n)=>new Uint8ClampedArray([n===420?p.effects.length*100:0,0,0,255])});
 assert.equal(result.genome.effects.length,1);assert.equal(result.removed,0);
});

test('real sampled graphs remain deterministic, valid and serializable after pruning',async()=>{
 for(const seed of [3,7]){
  const g=makeGenome(rng(seed)),before=JSON.stringify(g),first=await pruneDiscovery(g),second=await pruneDiscovery(g);
  assert.deepEqual(first,second);assert.equal(JSON.stringify(g),before);
  assert.ok(first.difference<=.02);assert.doesNotThrow(()=>validateProgram(first.genome));
  const restored=decodePrograms(encodePrograms(first.genome));assert.doesNotThrow(()=>validateProgram(restored));
  assert.deepEqual(renderPixels(first.genome,96),renderPixels(restored,96));
 }
});

test('difference ignores alpha and invalid thresholds fail explicitly',async()=>{
 assert.equal(imageDifference([0,0,0,0],[0,0,0,255]),0);
 await assert.rejects(pruneDiscovery(program([layer(constant(0))]),{threshold:NaN}),/threshold/);
});


test('unrenderable removal proposals retain the last working graph at either audit size',async()=>{
 for(const failureSize of [96,420]){
  const g=program([layer(constant(.4))]);g.effects=[{op:'grain',amount:.1}];
  const result=await pruneDiscovery(g,{render:(p,n)=>{
   if(!p.effects.length&&n===failureSize)throw new Error('Invalid numerical input after bypass');
   return new Uint8ClampedArray([100,100,100,255]);
  }});
  assert.deepEqual(result.genome.effects,g.effects);assert.equal(result.removed,0);assert(result.checks>0);
 }
 await assert.rejects(pruneDiscovery(program([layer(constant(.4))]),{render:()=>{throw new Error('Original failed');}}),/Original failed/);
});
