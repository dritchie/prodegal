import test from 'node:test';
import assert from 'node:assert/strict';
import {varyLinework,LINEWORK_KEYS} from './benchmarks/generator-review/linework-variation.mjs';
import {makeGenome,rng} from './dist/genetics.js';
import {validateProgram} from './dist/hybrid-genome.js';
function strip(v){if(!v||typeof v!=='object')return v;if(Array.isArray(v))return v.map(strip);return Object.fromEntries(Object.entries(v).filter(([k])=>!LINEWORK_KEYS.includes(k)).map(([k,v])=>[k,strip(v)]));}
test('linework experiment changes only mark controls and preserves parents',()=>{
 let changed=0;
 for(let seed=8001;seed<=8096;seed++){
  const g=makeGenome(rng(seed)),before=structuredClone(g),a=varyLinework(g);
  assert.deepEqual(g,before);assert.deepEqual(a,varyLinework(g));assert.deepEqual(strip(a.genome),strip(g));validateProgram(a.genome);
  changed+=a.changes.length>0;
  assert.deepEqual(a.genome.colorPalette,g.colorPalette);
 }
 assert(changed>60);
});
test('fewer flow strokes become broader without changing their trajectories',()=>{
 const g={layers:[{field:{op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed:1,field:{op:'constant',value:.5},flow:{op:'vector',x:{op:'constant',value:.2},y:{op:'constant',value:.3}},strokeCount:500,strokeRadius:.65,strokeOpacity:.65,steps:50,speedScale:.8}}}]};
 const a=varyLinework(g).genome.layers[0].field.source,b=g.layers[0].field.source;
 assert(a.strokeCount<b.strokeCount);assert(a.strokeRadius>b.strokeRadius);assert.equal(a.steps,b.steps);assert.equal(a.speedScale,b.speedScale);assert.deepEqual(a.flow,b.flow);
});
