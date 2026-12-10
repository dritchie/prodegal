import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCompositionStudy} from './benchmarks/generator-review/composition-study.mjs';
import {validateProgram} from './dist/hybrid-genome.js';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
test('composition study retains full-frame and repeated symmetry alongside asymmetric works',()=>{
 const counts={};
 for(let seed=9001;seed<=9024;seed++){
  const e=makeCompositionStudy(seed);assert.deepEqual(e,makeCompositionStudy(seed));validateProgram(e.g);validateProgram(decodePrograms(encodePrograms(e.g)));validateProgram(e.skeleton);
  const steps=e.g.pipeline??[];assert.equal(steps.filter(s=>s.op==='transform').length,e.symmetryPasses);
  if(e.symmetryPasses===2)assert.deepEqual(steps.map(s=>s.op),['transform','deform','transform']);
  assert.deepEqual(e.g.pipeline,e.skeleton.pipeline);
  assert.deepEqual(e.g.layers.map(l=>l.alpha),e.skeleton.layers.map(l=>l.alpha));
  assert(e.g.layers.every(l=>JSON.stringify(l.colors)===JSON.stringify(e.g.colorPalette.colors)));
  counts[e.symmetryPasses]=(counts[e.symmetryPasses]??0)+1;
 }
 assert(counts[0]>0&&counts[1]>0&&counts[2]>0);
});
