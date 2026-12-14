import test from 'node:test';
import assert from 'node:assert/strict';
import {compileRun,createRun,finishRun,guidedBatch,seededRandom,features} from './dist/gallery-generator.js';
import {aspects,fragmentLibrary} from './dist/gallery/fragments.js';
import {completeGallery,reviseCompletedVotes,sessionModel} from './dist/guided-preferences.js';
import {id,validateProgram} from './dist/hybrid-genome.js';
import {packState,unpackState} from './dist/exploration.js';
import {renderHybrid} from './dist/hybrid-renderer.js';
import {assertDistinctBlends} from './dist/guided-blends.js';
import {buildGraph} from './dist/graph-editor/graph.js';

const draw=seed=>compileRun(finishRun(createRun(seed)));
const [crack,knot,loop,tile,cloud,texture]=[1955961175,250701917,783030306,4259710916,606443883,1429333653].map(draw);
const stateFor=(...likes)=>({mixingBoard:likes.map(g=>({g,active:true,enabled:aspects(g).map(a=>a.role)})),votes:Object.fromEntries(likes.map(g=>[id(g),{g,vote:1}])),favorites:{},rounds:[likes],generation:1});
function bind(target,parts){
 const model=sessionModel(stateFor(...Object.values(parts)));
 const run=finishRun(createRun(target.seed,model));
 run.fragmentOverrides=Object.fromEntries(model.library.map(f=>[f.role,'fresh']));
 for(const [role,donor] of Object.entries(parts)){
  run.fragmentOverrides[role]=model.library.find(f=>f.role===role&&f.sources.includes(id(donor))).key;
 }
 const g=compileRun(run);
 validateProgram(g);
 assertDistinctBlends(g);
 assert.deepEqual(g.generationTrace.features,features(g.generationTrace.choices));
 return g;
}
test('exact prefixes, masks and colors can come from different board entries',()=>{
 const before=JSON.stringify([crack,knot,loop]);
 const a=bind(loop,{geometry:crack,palette:knot});
 assert.deepEqual(a.layers[0].mask.source.field,crack.layers[0].mask.source.field);
 assert.deepEqual(a.layers[0].colors,knot.layers[0].colors);
 assert.deepEqual(a.lineage.parents,[id(crack),id(knot)]);
 const b=bind(loop,{mask:knot});
 assert.deepEqual(b.layers[0].mask,knot.layers[0].mask);
 assert.deepEqual(b.layers[0].field,loop.layers[0].field);
 assert.equal(JSON.stringify([crack,knot,loop]),before);
});
test('typed templates bind the new input and incompatible ports stay closed',()=>{
 const a=bind(crack,{ink:knot});
 assert.deepEqual(a.layers[0].mask.source,{...knot.layers[0].mask.source,field:crack.layers[0].mask.source.field});
 const b=bind(tile,{transform:cloud,material:texture});
 assert.deepEqual(b.layers[0].field,{...cloud.layers[0].field,a:tile.layers[0].field});
 assert.equal(b.layers[0].treatment,texture.layers[0].treatment);
 assert.deepEqual(bind(crack,{material:texture,image:tile}).layers,crack.layers);
});
test('whole programs can become inputs recursively and replay independently after packing',()=>{
 const g=bind(tile,{image:texture});
 assert.equal(g.version,3);
 const child=bind(cloud,{image:g});
 assert.equal(child.version,3);
 const state={...stateFor(),rounds:[[child]]};
 const saved=unpackState(JSON.parse(JSON.stringify(packState(state)))).rounds[0][0];
 const replay=compileRun(saved.generationTrace);
 assert.equal(buildGraph(replay).nodes.length,buildGraph(saved).nodes.length);
 assert.deepEqual(renderHybrid(saved,48),renderHybrid(replay,48));
});
test('only reuse earns credit, independently of votes on the source and Favorites',()=>{
 const state=stateFor(crack);
 state.favorites[id(knot)]=knot;
 const model=completeGallery(state,[crack,knot,loop]);
 const part=model.library.find(f=>f.role==='mask');
 assert.equal(model.weights[part.key],0);
 assert.ok(!model.library.some(f=>f.source===id(knot)));
 const negative=bind(loop,{mask:crack});
 state.votes[id(negative)]={g:negative,vote:-1};
 const updated=completeGallery(state,[negative,knot]);
 assert.ok(updated.weights[part.key]<model.weights[part.key]);
 state.votes[id(negative)].vote=1;
 assert.ok(reviseCompletedVotes(state).weights[part.key]>0);
 delete state.votes[id(crack)];
 assert.equal(reviseCompletedVotes(state).library.length,model.library.length);
 state.mixingBoard[0].active=false;
 const cleared=reviseCompletedVotes(state);
 assert.equal(cleared.library.length,0);
 assert.equal(cleared.weights[part.key],undefined);
 assert.deepEqual(compileRun(negative.generationTrace).layers,negative.layers);
});
test('direct sampling varies reuse, respects beta zero and bounds duplicate library growth',()=>{
 const copy={...crack,seed:1234};
 assert.equal(fragmentLibrary(stateFor(crack,copy)).filter(f=>f.role==='geometry').length,1);
 const model=sessionModel(stateFor(crack,knot,tile,cloud,texture));
 const b=guidedBatch(model,seededRandom(48),64);
 assert.ok(b.some(x=>x.lineage.parents.length>1));
 assert.ok(b.some(x=>!x.lineage.parents.length));
 for(const a of b){
  validateProgram(a);
  for(const d of a.generationTrace.fragmentSteps)assert.ok(Math.abs(d.options.reduce((n,o)=>n+o.probability,0)-1)<1e-8);
 }
 assert.deepEqual(guidedBatch(model,seededRandom(48),4,{beta:0}),guidedBatch(undefined,seededRandom(48),4,{beta:0}));
});

test('board filters persist independently of collection history and votes',()=>{
 const state=stateFor(crack,knot);
 const [a,b]=state.mixingBoard;
 a.enabled=['geometry'];
 b.active=false;
 state.rounds=[];
 const restored=unpackState(JSON.parse(JSON.stringify(packState(state))));
 assert.deepEqual(fragmentLibrary(restored).map(f=>f.role),['geometry']);
 restored.mixingBoard.shift();
 assert.deepEqual(fragmentLibrary(restored),[]);
 restored.mixingBoard[0].active=true;
 assert.ok(fragmentLibrary(restored).length>1);
 restored.mixingBoard=[];
 assert.deepEqual(fragmentLibrary(restored),[]);
});
