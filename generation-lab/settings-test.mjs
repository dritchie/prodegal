import test from 'node:test';import assert from 'node:assert/strict';
import {loadGuidedSettings,saveGuidedSettings,GUIDED_SETTINGS_KEY} from '../art-gallery/dist/guided-settings.js';
import {guidedBatch,seededRandom} from '../art-gallery/dist/guided-generation.js';
test('beta defaults, validates, persists, and recovers from invalid storage',()=>{const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};assert.equal(loadGuidedSettings(storage).beta,1);for(const beta of [0,.125,10]){saveGuidedSettings(storage,{beta});assert.equal(loadGuidedSettings(storage).beta,beta);}for(const beta of [-1,11,NaN,'2'])assert.throws(()=>saveGuidedSettings(storage,{beta}));data.set(GUIDED_SETTINGS_KEY,'{"beta":null}');assert.equal(loadGuidedSettings(storage).beta,1);});
test('batch beta applies to every slot and zero beta reproduces the structural prior',()=>{const model={weights:{'field:terrain':4}};const zero=guidedBatch(model,seededRandom(52),12,{beta:0}),high=guidedBatch(model,seededRandom(52),12,{beta:3});for(const g of zero)for(const step of g.generationTrace.steps)for(const o of step.options)assert.ok(Math.abs(o.prior-o.probability)<1e-9);for(const g of high){assert.equal(g.generationTrace.beta,3);assert.equal(g.generationTrace.prior,false);const field=g.generationTrace.steps.find(s=>s.id==='field');assert.ok(field.options.find(o=>o.id==='terrain').probability>.99);}});

import {effectiveModel} from './lab-state.js';
import {guidedBatch as directBatch} from '../art-gallery/dist/gallery-generator.js';
test('saved edits survive learning and can be removed without changing the learned model',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const model={weights:{'wash:knots':-1,'field:cells':2}};
 saveGuidedSettings(storage,{beta:1,overrides:{'wash:knots':0,'field:cells':7}});
 const settings=loadGuidedSettings(storage);
 const edited=effectiveModel(model,settings.overrides);
 assert.equal(edited.weights['wash:knots'],0);
 const [art]=directBatch(edited,seededRandom(41),1,settings);
 assert.equal(art.generationTrace.weights['field:cells'],7);
 assert.equal(model.weights['field:cells'],2);
 for(const v of [9,-9,Infinity,NaN,'1'])assert.throws(()=>saveGuidedSettings(storage,{beta:1,overrides:{'field:cells':v}}));
 saveGuidedSettings(storage,{beta:1,overrides:{}});
 assert.deepEqual(effectiveModel(model,loadGuidedSettings(storage).overrides),model);
});
