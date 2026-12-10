import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {inspectGrowthInput,repairGrowthInputs,growthInputLimits} from './dist/growth-input-policy.js';
import {makeGenome,mutate,crossover,bound,randomContours,rng} from './dist/genetics.js';
import {decodePrograms} from './dist/program-format.js';import {validateProgram} from './dist/hybrid-genome.js';
const saved=JSON.parse(readFileSync(new URL('./fixtures/slow-growth-1364757582.json',import.meta.url))).genome;
function growths(value,out=[]){if(!value||typeof value!=='object')return out;if(value.op==='growth')out.push(value);for(const [k,v]of Object.entries(value))if(k!=='artwork')growths(v,out);return out;}
test('rejects the supplied dense noise input and accepts its heart contour without changing either',()=>{
 const before=JSON.stringify(saved),nodes=growths(saved),dense=nodes.find(n=>n.flow),heart=nodes.find(n=>!n.flow);
 const result=inspectGrowthInput(dense);assert.equal(result.accepted,false);assert(result.contours>growthInputLimits.contours);assert(result.coverage>.9);assert(inspectGrowthInput(heart).accepted);
 assert.equal(JSON.stringify(saved),before);assert.doesNotThrow(()=>validateProgram(saved));
});
test('bounds preserve suitable deep contour inputs instead of replacing them with noise',()=>{
 const g=decodePrograms(structuredClone(saved)),heart=growths(g).find(n=>!n.flow),input=JSON.stringify(heart.initialContours);
 g.layers[0].field={op:'normalize',a:{op:'normalize',a:{op:'normalize',a:heart}}};bound(g);
 assert.equal(JSON.stringify(heart.initialContours),input);assert(inspectGrowthInput(heart).accepted);
 for(const n of growths(g))assert(inspectGrowthInput(n).accepted);
});
test('discovery, mutation and crossover enforce the measured budget without editing parents',()=>{
 for(let i=0;i<80;i++){
  const a=makeGenome(rng(i+1)),b=makeGenome(rng(i+800)),before=JSON.stringify(a);
  for(const g of [a,mutate(a,rng(i+1000)),crossover(a,b,rng(i+2000))])for(const n of growths(g))assert(inspectGrowthInput(n).accepted,JSON.stringify(n));
  assert.equal(JSON.stringify(a),before);
 }
 const parent=decodePrograms(structuredClone(saved)),before=JSON.stringify(parent);
 for(const n of growths(mutate(parent,rng(456))))assert(inspectGrowthInput(n).accepted);
 assert.equal(JSON.stringify(parent),before);
});
test('candidate variety includes networks, flow traces, growth and complex scalar contours',()=>{
 const ops=new Set(),isoInputs=new Set();for(let i=0;i<240;i++){const c=randomContours(rng(i+300));ops.add(c.op);if(c.op==='isocontour')isoInputs.add(c.a.op);assert(inspectGrowthInput({op:'growth',initialContours:c}).accepted);}
 for(const op of ['branches','fracture','tiles','growth','traceFlow','isocontour'])assert(ops.has(op),op);
 assert(isoInputs.has('fbm'));assert(isoInputs.has('waves'));
});
test('empty and costly inputs fail before growth; bounded retry falls back to a valid loop',()=>{
 const n={op:'growth',initialContours:{op:'constant',value:0}};assert.equal(inspectGrowthInput(n).accepted,false);
 const costly={op:'growth',initialContours:{op:'growth',iterations:1000,retainHistory:true}};assert.equal(inspectGrowthInput(costly).reason,'evaluation budget');
 let attempts=0;repairGrowthInputs(n,()=>{attempts++;return {op:'constant',value:0}},rng(1));assert.equal(attempts,3);assert(inspectGrowthInput(n).accepted);
});
test('explicit contours take precedence over the legacy field, matching the renderer',()=>{
 const heart=growths(saved).find(n=>!n.flow);
 assert.deepEqual(inspectGrowthInput({...heart,initialField:{op:'constant',value:0}}),inspectGrowthInput(heart));
 const denseIso={op:'growth',initialContours:{op:'isocontour',a:{op:'fbm',seed:13,frequency:40,octaves:4,basis:'value',lacunarity:2,persistence:.5},isoLevel:.5,width:.002}};
 assert.equal(inspectGrowthInput(denseIso).accepted,false);
});
