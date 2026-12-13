import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPlanner,createRun,finishRun,compileRun,guidedBatch,features,seededRandom} from './dist/gallery-generator.js';
import * as legacy from './dist/guided-generation.js';
import {completeGallery} from './dist/guided-preferences.js';
import {id,validateProgram} from './dist/hybrid-genome.js';
import {assertDistinctBlends} from './dist/guided-blends.js';
import {recipe} from './dist/gallery-prior.js';

test('direct runtime has no search or scoring imports',()=>{
 const seen=new Set();
 function check(url){
  if(seen.has(url.href))return;
  seen.add(url.href);
  assert.doesNotMatch(url.pathname,/generator-search|sampler-v|predictor/);
  const source=readFileSync(url,'utf8');
  for(const [,path] of source.matchAll(/from\s*['"](\.\.?\/[^'"]+)['"]/g))check(new URL(path,url));
 }
 check(new URL('./dist/gallery-generator.js',import.meta.url));
 assert.ok(seen.size>10);
 for(const key of ['predictor','pool','lambda','temperature','exploration'])assert.ok(!(key in recipe));
});
test('one draw per slot with authored priors, reproducible regardless of weights at beta zero',()=>{
 let n=0;
 const random=seededRandom(812);
 const batch=guidedBatch(undefined,()=>{n++;return random()});
 assert.equal(n,12);
 const guided=guidedBatch({weights:{'appearance:graphic':4,'sourceScale:fine':5}},seededRandom(812),12,{beta:0});
 for(const [i,g] of batch.entries()){
  validateProgram(g);
  assert.deepEqual(g.layers,guided[i].layers);
  const t=g.generationTrace;
  assert.equal(t.grammarVersion,7);
  assert.deepEqual(t.features,features(t.choices));
  for(const step of t.steps)if(!step.continuous){
   for(const o of step.options)assert.ok(Math.abs(o.prior-o.probability)<1e-8);
  }
 }
});
test('feedback trains Wash and new scales, with replay for earlier versions',()=>{
 const batch=[1955961175,783030306,250701917].map(seed=>compileRun(finishRun(createRun(seed))));
 assert.deepEqual(batch.map(g=>g.generationTrace.choices.wash),['cracks','loops','knots']);
 const model=completeGallery({votes:{[id(batch[2])]:{vote:1}}},batch);
 assert.ok(model.weights['wash:knots']>0);
 const changed=compileRun(finishRun(createRun(1955961175,{weights:{'wash:loops':8}})));
 assert.equal(changed.generationTrace.choices.wash,'loops');
 const scale=createPlanner({weights:{'sourceScale:fine':4}});
 const plan=finishRun(createRun(17)).choices;
 const d=scale.distribution({...plan,sourceScale:undefined});
 assert.ok(d.options.find(o=>o.id==='fine').probability>.8);
 const old=legacy.finishRun(legacy.createRun(12));
 assert.deepEqual(compileRun(old),legacy.compileRun(old));
});
test('guard the composition of finishes, including warp copies',()=>{
 const a={op:'fbm',seed:3};
 assert.throws(()=>assertDistinctBlends({op:'mix',a,b:{op:'warp',a:{...a}}}),/warp/);
 const r=seededRandom(2026);
 for(const g of guidedBatch(undefined,r,128)){
  validateProgram(g);
  assertDistinctBlends(g);
 }
});
