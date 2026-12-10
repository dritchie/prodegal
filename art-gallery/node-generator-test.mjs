import test from 'node:test';
import assert from 'node:assert/strict';
import {leaf,makeGenome,mutate,crossover,programNodes,randomContours,randomVector,randomStage,rng} from './dist/genetics.js';
import * as legacy from './dist/genetics-legacy.js';
import {nodePriors,priorsFor,mutateParameters,sampleHybridControls} from './dist/node-sampling.js';
import {validateProgram,makeHybrid,mutateHybrid,ACTIVE_HYBRID_METHODS} from './dist/hybrid-genome.js';
import {generatorSettings} from './dist/generator-settings.js';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
import {isVectorExpression,acceptsVelocity} from './dist/expression-types.js';
import {field,context,geometryModel} from './dist/fields.js';

test('seeded discovery, evolution and hybrid generation remain valid and deterministic',()=>{
 for(let seed=1;seed<=150;seed++){
  const a=makeGenome(rng(seed)),b=makeGenome(rng(seed+1000)),before=JSON.stringify(a);
  assert.deepEqual(a,makeGenome(rng(seed)));
  const h=makeHybrid(a,b,ACTIVE_HYBRID_METHODS[seed%ACTIVE_HYBRID_METHODS.length],rng(seed+2000));
  for(const g of [a,mutate(a,rng(seed+3000)),crossover(a,b,rng(seed+4000)),h,mutateHybrid(h,rng(seed+5000))]){
   assert.doesNotThrow(()=>validateProgram(g),`seed ${seed}`);
   const decoded=decodePrograms(encodePrograms(g));assert.doesNotThrow(()=>validateProgram(decoded));
  }
  assert.equal(JSON.stringify(a),before);
 }
});

test('every sampled source control varies across discoveries, including former constants',()=>{
 for(const op of legacy.SOURCES){
  const samples=Array.from({length:120},(_,i)=>leaf(rng(300+i),op,false));
  for(const key of Object.keys(nodePriors[op]??{})){
   const applicable=samples.filter(n=>key in priorsFor(n));
   if(applicable.length)assert(new Set(applicable.map(n=>JSON.stringify(n[key]))).size>1,`${op}.${key} is frozen`);
  }
 }
});

test('new numeric, enum and boolean controls can evolve without rewriting parents',()=>{
 for(const [op,key]of [['branches','startX'],['branches','maxChildren'],['fracture','branchProbability'],['fbm','basis'],['growth','retainHistory'],['physarum','sensorAngle'],['relief','shininess'],['bloom','threshold']]){
  const original=leaf(rng(1),op,false),values=new Set();
  for(let i=0;i<200;i++){const n=structuredClone(original);mutateParameters(n,rng(i+20),.7);values.add(JSON.stringify(n[key]));}
  assert(values.size>1,`${op}.${key}`);
 }
});

test('the prior table accounts for all expanded generator controls',()=>{
 // Sampling precision/runtime budgets does not add artistic vocabulary. Keep
 // them stable; all other expanded source controls must have explicit priors.
 const qualityOnly={deposition:['gpuResolution'],flame:['samplesPerPixel','burnIn']};
 for(const op of legacy.SOURCES)for(const key of Object.keys(generatorSettings({op})))
  assert(key in (nodePriors[op]??{})||(qualityOnly[op]??[]).includes(key),`${op}.${key} needs a sampling decision`);
});

test('growth discovers both circle and contour initialization; contours produce nonempty geometry',()=>{
 const growth=Array.from({length:120},(_,i)=>leaf(rng(i+100),'growth'));
 const count=growth.filter(n=>n.initialContours).length;assert(count>25&&count<85,`${count}/120`);
 for(let i=0;i<12;i++){
  const n={...leaf(rng(i+200),'growth',false),initialContours:randomContours(rng(i+300)),iterations:2};
  const model=geometryModel(n,context(32));assert(model.segments.length>0,`contour seed ${i}`);
  assert(model.segments.every(s=>[...s.a,...s.b].every(Number.isFinite)));
 }
});

test('typed velocity vocabulary and contour operators are reachable',()=>{
 const vectorOps=new Set(),fieldOps=new Set();let contours=0;
 for(let i=0;i<400;i++){
  const flow=randomVector(rng(i+500));assert(acceptsVelocity(flow));vectorOps.add(flow.op);
  for(const n of programNodes(makeGenome(rng(i)))){fieldOps.add(n.op);if(n.op==='growth'&&n.initialContours)contours++;}
 }
 for(const op of ['fluid','gradient','curl','directionField','vector','mix','add','transform'])assert(vectorOps.has(op),op);
 for(const op of ['isocontour','distanceTransform','linearRemap','normalize','add'])assert(fieldOps.has(op),op);
 assert(contours>0,'contour initialization remains reachable in composed discovery');
});

test('repeated mutations preserve input types and contour connections can be added',()=>{
 let g=makeGenome(rng(11));g.layers[0].field=leaf(rng(12),'growth',false);let sawContour=false;
 for(let i=0;i<180;i++){
  g=mutate(g,rng(i+80));validateProgram(g);
  for(const n of programNodes(g)){if(n.flow)assert(acceptsVelocity(n.flow));if(n.op==='growth'&&n.initialContours)sawContour=true;}
 }
 assert(sawContour);
});

test('structural hybrid controls vary and mutation preserves simulation types',()=>{
 for(const structure of ['growth','branches','tiles','physarum']){
  const values=new Set();for(let i=0;i<30;i++){
   const n={kind:'hybrid',method:'grow',structure,amount:.5,detail:.5,seed:i,stack:[]};
   sampleHybridControls(n,rng(i+100));values.add(JSON.stringify(n.controls.grow.simulation));
   assert(!n.controls.grow.simulation.initialContours);sampleHybridControls(n,rng(i+200),true);
  }assert(values.size>20,structure);
 }
});

test('preserved legacy generator remains callable and keeps its old Branches start',()=>{
 for(let i=0;i<20;i++){const n=legacy.leaf(legacy.rng(i),'branches');assert.equal(n.startX,.5);assert.equal(n.startY,.85);assert(!legacy.leaf(legacy.rng(i),'growth').initialContours);}
 assert.deepEqual(legacy.makeGenome(legacy.rng(123)),legacy.makeGenome(legacy.rng(123)));
});
