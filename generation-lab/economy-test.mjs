import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../art-gallery/dist/guided-generation.js';
import * as v5 from '../art-gallery/dist/guided-generation-v5.js';
import {constructionCost,ECONOMY_STRENGTH} from '../art-gallery/dist/guided-economy.js';
import {buildGraph} from '../graph-viewer/graph.js';
import {renderPixels} from '../art-gallery/dist/engine.js';
import {completeGallery} from '../art-gallery/dist/guided-preferences.js';
import {id} from '../art-gallery/dist/hybrid-genome.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
test('a plain source is a single field and material; its pixels equal colored noise',()=>{
 const choices={appearance:'texture',field:'terrain',rewrite:'none',deformation:'none',composition:'allover',region:'none',articulation:'calm',symmetry:'none',surface:'flat',tonality:'smooth',accent:'none',finish:'none',detailWeave:'none',imageBlend:'none',selective:'none'};
 const p=g.compileRun({...g.createRun(91),choices});assert.equal(p.layers.length,1);assert.equal(p.layers[0].field.op,'fbm');assert.equal(buildGraph(p).nodes.length,3);
 const equivalent={version:2,seed:p.seed,fieldFormat:'literal-v1',layers:[p.layers[0]],effects:[]};assert.deepEqual(renderPixels(p,64),renderPixels(equivalent,64));
});
test('cost discount is explicit, normalized, independent of symmetry and reversible by preferences',()=>{
 for(const a of g.ABSTRACTIONS)if(a.options.length){close(a.options.reduce((s,o)=>s+o.prior,0),1);for(const o of a.options)assert.ok(o.prior>0);}
 const a=g.ABSTRACTIONS.find(a=>a.id==='rewrite'),none=a.options[0],shade=a.options.find(o=>o.id==='shade');close(shade.prior/none.prior,shade.basePrior/none.basePrior*Math.exp(-ECONOMY_STRENGTH*shade.cost));
 const choices={...v5.finishRun(v5.createRun(42)).choices};delete choices.rewrite;
 const base=g.createPlanner().distribution(choices),preferred=g.createPlanner({weights:{'rewrite:shade':5}}).distribution(choices);
 assert.ok(preferred.options.find(o=>o.id==='shade').probability>base.options.find(o=>o.id==='shade').probability);
 for(const old of v5.ABSTRACTIONS.find(a=>a.id==='symmetry').options){const next=g.ABSTRACTIONS.find(a=>a.id==='symmetry').options.find(o=>o.id===old.id);close(next.prior,old.prior);assert.equal(next.cost,0);}
});
test('v5 continuation, graph and learning evidence stay unchanged',()=>{
 const old=v5.stepRun(v5.createRun(4238579279));assert.deepEqual(g.stepRun(old),v5.stepRun(old));assert.deepEqual(g.compileRun(g.finishRun(old)),v5.compileRun(v5.finishRun(old)));
 const a=v5.compileRun(v5.finishRun(v5.createRun(1))),b=v5.compileRun(v5.finishRun(v5.createRun(2))),state={votes:{[id(a)]:{g:a,vote:1}}};completeGallery(state,[a,b]);
 assert.ok(state.guidedLearning.rounds[0].rows.every(r=>!('economy:construction' in r.features)));
});
test('unfiltered prior constructions are smaller without hiding shared expressions only in the baseline',()=>{
 const sizes=[];for(let seed=14101;seed<14125;seed++)sizes.push([buildGraph(v5.compileRun(v5.finishRun(v5.createRun(seed)))).nodes.length,buildGraph(g.compileRun(g.finishRun(g.createRun(seed)))).nodes.length]);
 const totals=sizes.reduce((a,b)=>a.map((x,i)=>x+b[i]),[0,0]);assert.ok(totals[1]<totals[0]*.6,JSON.stringify(totals));
});
test('local relief reuses the structural field rather than constructing another noise branch',()=>{
 const run=g.finishRun(g.createRun(5)),choices={...run.choices,detailWeave:'none',imageBlend:'none',selective:'detail',surface:'flat',composition:'allover',region:'none',finish:'none'};
 const p=g.compileRun({...run,choices});assert.equal(p.pipeline.length,1);assert.equal(p.pipeline[0].op,'relief');assert.deepEqual(p.pipeline[0].field,p.layers[0].field);
 const terms=g.features(choices);assert.equal(terms['branchScale:middle'],undefined);assert.equal(terms['economy:construction'],Object.entries(choices).reduce((n,[k,v])=>n+constructionCost(k,v),0));
});
