import test from 'node:test';
import assert from 'node:assert/strict';
import {createRun,finishRun,compileRun,createPlanner,ABSTRACTIONS} from '../art-gallery/dist/guided-generation.js';
import * as v3 from '../art-gallery/dist/guided-generation-v3.js';
import {exampleFor} from './coverage-test.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
test('appearance families have equal prior mass and conditional mark preferences propagate exactly',()=>{
 const base=createPlanner().distribution({});assert.equal(base.id,'appearance');base.options.forEach(o=>close(o.probability,.2));
 const weighted=createPlanner({weights:{'guide:tangent':3}}).distribution({});
 const graphicZ=1+.15*.3*.6*(Math.exp(3)-1);
 close(weighted.options.find(o=>o.id==='graphic').probability,graphicZ/(4+graphicZ));
});
test('continuous paths omit marks; smooth unoutlined output does not insert terracing or contour accents',()=>{
 for(const appearance of ['gradient','texture','relief','atmosphere']){
  const run=exampleFor('appearance',appearance);assert.equal(run.choices.marks,undefined);assert.equal(run.choices.density,undefined);
  const g=compileRun({...run,choices:{...run.choices,rewrite:'none',field:'terrain',tonality:'smooth',accent:'none',finish:'none'}});
  const body=JSON.stringify(g.layers);assert.ok(!body.includes('terrace'));assert.ok(!body.includes('contourBands'));assert.ok(g.layers.length<=4);
  if(appearance==='relief'&&run.choices.surface==='flat')assert.ok(g.layers.some(l=>l.treatment==='relief'));
 }
});
test('v3 saved graphs and partially completed runs replay with their original probabilities',()=>{
 const old=v3.stepRun(v3.createRun(97,{weights:{'guide:tangent':2}}));
 assert.deepEqual(compileRun(finishRun(old)),v3.compileRun(v3.finishRun(old)));
 assert.deepEqual(createPlanner({weights:old.weights},1,3).distribution(old.choices),v3.createPlanner({weights:old.weights}).distribution(old.choices));
});
