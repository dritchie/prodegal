import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlanner,stepRun,compileRun,createRun,finishRun,guidedBatch,seededRandom,features} from './dist/gallery-generator.js';
import {aspects,fragmentLibrary,availableParts} from './dist/gallery/fragments.js';
import {completeGallery,reviseCompletedVotes,sessionModel,reviseVote} from './dist/guided-preferences.js';
import {id,validateProgram} from './dist/hybrid-genome.js';
import {packState,unpackState} from './dist/exploration.js';
import {renderHybrid} from './dist/hybrid-renderer.js';
import {assertDistinctBlends} from './dist/guided-blends.js';
import {buildGraph} from './dist/graph-editor/graph.js';

// Fixed board fixtures describe the original single-structure layouts.
const draw=seed=>compileRun({...finishRun(createRun(seed)),hybridize:false});
const [crack,knot,loop,tile,cloud]=[1955961175,250701917,783030306,4259710916,606443883].map(draw);
// This fixture exercises independent palette and material transfers from a single layer.
const texture=compileRun({...finishRun(createRun(1429333653)),hybridize:false,fieldInteractions:false});
const stateFor=(...likes)=>({mixingBoard:likes.map(g=>({g,active:true,enabled:aspects(g).map(a=>a.role)})),votes:Object.fromEntries(likes.map(g=>[id(g),{g,vote:1}])),favorites:{},rounds:[likes],generation:1});
function bind(target,parts){
 const model=sessionModel(stateFor(...Object.values(parts)));
 const run=finishRun(stepRun(createRun(target.seed,model),'fresh'));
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
function forceUnits(target,state){
 const model=sessionModel(state),run=finishRun(stepRun(createRun(target.seed,model),'fresh'));
 run.fragmentOverrides=Object.fromEntries(model.library.map(f=>[f.role,f.key]));
 const g=compileRun(run);
 validateProgram(g);
 assertDistinctBlends(g);
 assert.deepEqual(g.generationTrace.features,features(g.generationTrace.choices));
 assert.deepEqual(compileRun(g.generationTrace).layers,g.layers);
 return g;
}
function linked(g,...groups){
 const state=stateFor(g);
 Object.assign(state.mixingBoard[0],{groups,enabled:groups.flat()});
 return state;
}
test('Shape removes donor transforms, Color and Texture are independent, incompatible groups stay closed',()=>{
 const shape=bind(texture,{geometry:cloud});
 assert.deepEqual(shape.layers[0].field,cloud.layers[0].field.a);
 const colored=bind(tile,{transform:cloud,palette:texture});
 assert.deepEqual(colored.layers[0].field,{...cloud.layers[0].field,a:tile.layers[0].field});
 assert.deepEqual(colored.layers[0].colors,texture.layers[0].colors);
 assert.equal(colored.layers[0].treatment,tile.layers[0].treatment);
 assert.equal(bind(tile,{material:texture}).layers[0].treatment,texture.layers[0].treatment);
 const group=linked(cloud,['geometry','transform','palette']);
 assert.deepEqual(forceUnits(crack,group).layers,crack.layers);
 assert.deepEqual(forceUnits(tile,group).layers[0].field,cloud.layers[0].field);
 assert.deepEqual(bind(crack,{ink:knot}).layers[0].mask.source,
  {...knot.layers[0].mask.source,field:crack.layers[0].mask.source.field});
});
test('two disjoint groups persist and replay after board removal',()=>{
 const state=linked(knot,['geometry','transform'],['ink','palette']);
 const saved=unpackState(JSON.parse(JSON.stringify(packState(state))));
 assert.deepEqual(saved.mixingBoard[0].groups,state.mixingBoard[0].groups);
 const g=forceUnits(loop,saved);
 assert.equal(g.generationTrace.choices.reuse.length,2);
 assert.deepEqual(g.layers[0].mask.source,knot.layers[0].mask.source);
 const child=unpackState(JSON.parse(JSON.stringify(packState({...stateFor(),rounds:[[g]]})))).rounds[0][0];
 assert.deepEqual(compileRun(child.generationTrace).layers,g.layers);
});
test('legacy selections migrate, and image inputs remain replay-only',()=>{
 const state=stateFor(texture);
 state.mixingBoard[0].enabled=['material','image'];
 assert.deepEqual(fragmentLibrary(state).map(f=>f.label),['Texture']);
 const run=finishRun(createRun(tile.seed));
 run.choices.reuse=[{role:'image',source:id(texture),key:'legacy',code:JSON.stringify(texture)}];
 const g=compileRun(run);
 assert.equal(g.version,3);
 const saved=unpackState(JSON.parse(JSON.stringify(packState({...stateFor(),rounds:[[g]]})))).rounds[0][0];
 const replay=compileRun(saved.generationTrace);
 assert.equal(buildGraph(replay).nodes.length,buildGraph(saved).nodes.length);
 assert.deepEqual(renderHybrid(saved,48),renderHybrid(replay,48));
});
test('component evidence survives ungrouping without losing the interaction',()=>{
 const state=linked(cloud,['geometry','transform']);
 state.votes={};
 const combined=forceUnits(tile,state);
 const [unit]=fragmentLibrary(state),keys=unit.components.map(p=>p.key);
 state.votes[id(combined)]={vote:1,g:combined};
 const model=completeGallery(state,[combined,texture]);
 for(const k of keys){
  assert.ok(model.weights[k]>0);
  assert.ok(model.weights[unit.key]>model.weights[k]);
 }
 const single=bind(texture,{geometry:cloud});
 state.mixingBoard[0].groups=[];
 const split=reviseCompletedVotes(state);
 // Both now have the standalone starting preference plus evidence from the group.
 for(const k of keys)assert.ok(split.weights[k]>1.5);
 assert.equal(split.weights[unit.key],undefined);
 state.votes[id(single)]={vote:-1,g:single};
 const revised=completeGallery(state,[single,draw(17)]);
 assert.ok(revised.weights[keys[0]]<revised.weights[keys[1]]);
 state.mixingBoard[0].groups=[['geometry','transform']];
 assert.ok(reviseCompletedVotes(state).weights[unit.key]>0);
});
test('source votes and reuse both affect preferences, bookmarks do not',()=>{
 const state=stateFor(crack);
 state.favorites[id(knot)]=knot;
 const model=completeGallery(state,[crack,knot,loop]);
 const part=model.library.find(f=>f.role==='geometry');
 assert.equal(model.weights[part.key],2.3);
 assert.ok(!model.library.some(f=>f.source===id(knot)));
 const negative=bind(loop,{geometry:crack});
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

test('layered Trace Flow offers shared geometry, nested transforms and independent stroke settings',()=>{
 const source=draw(1039158876),target=draw(1741663029);
 const parts=fragmentLibrary(stateFor(source));
 assert.deepEqual(aspects(source).map(p=>p.role),['geometry','transform','ink','palette']);
 assert.deepEqual(JSON.parse(parts.find(p=>p.role==='transform').components[0].code).map(n=>n.op),['deform']);
 const hybrid=forceUnits(target,linked(source,['geometry','transform','ink']));
 const pen=hybrid.layers[1].mask.source;
 assert.deepEqual(hybrid.layers[0].field,source.layers[0].field);
 assert.deepEqual(pen.flow.field,hybrid.layers[0].field);
 assert.deepEqual(pen.field,target.layers[1].mask.source.field);
 assert.equal(pen.strokeCount,source.layers[1].mask.source.strokeCount);
 assert.equal(pen.flow.op,'curl');
 assert.deepEqual(compileRun(hybrid.generationTrace).layers,hybrid.layers);
 const edited=bind(draw(751954851),{transform:source});

 assert.equal(edited.layers[0].field.op,'warp');
 assert.equal(edited.layers[0].field.a.op,'deform');
 assert.equal(edited.layers[0].field.a.a.op,'physarum');
 assertDistinctBlends(edited);
});

test('shared silhouette and flame substitutions preserve recipient envelopes',()=>{
 const donor=draw(2832457957),outline=bind(draw(2646417830),{geometry:donor});
 assert.deepEqual(outline.layers[1].mask,donor.layers[1].mask);
 assert.deepEqual(outline.layers[0].field.a.a.a,outline.layers[1].mask);
 const flame=draw(4259935540),target=draw(3916580785);
 const result=bind(target,{geometry:flame});
 assert.equal(result.layers[0].field.op,'multiply');
 assert.deepEqual(result.layers[0].field.a,flame.layers[0].field.a);
 assert.deepEqual(result.layers[0].field.b.a.a.a,result.layers[0].field.a);
 assert.deepEqual(result.layers[1],target.layers[1]);
 assert.deepEqual(compileRun(result.generationTrace).layers,result.layers);
});
test('fixed audit set offers non-color choices, respects filters and validates combinations',()=>{
 const batch=guidedBatch(undefined,seededRandom(120),240);
 for(const g of batch)assert.ok(availableParts(g).some(a=>a.role==='geometry'||a.recipes.some(r=>r.kind==='paintField'&&JSON.parse(r.code).slot==='pigment')),g.seed);
 const state=stateFor(...[1039158876,2832457957,4259935540,2324362872,2764272165].map(draw));
 state.mixingBoard[0].enabled=['palette'];
 const library=fragmentLibrary(state);
 assert.ok(!library.some(p=>p.source===id(state.mixingBoard[0].g)&&p.role!=='palette'));
 state.mixingBoard[0].enabled=aspects(state.mixingBoard[0].g).map(a=>a.role);
 const model=sessionModel(state);
 for(const g of guidedBatch(model,seededRandom(120),240)){
  validateProgram(g);
  assertDistinctBlends(g);
 }
});

test('2797032523 offers relief separately and lines can be drawn on new surfaces',()=>{
 const source=draw(2797032523);
 assert.deepEqual(aspects(source).map(a=>a.label),['Shape','Transform','Lines','Color','Texture']);
 const state=linked(source,['ink','palette']);
 state.votes={};
 const base=sessionModel(state);
 const [group]=base.library;
 const keys=[group.key,...group.components.map(c=>c.key)];
 const total=m=>keys.reduce((n,k)=>n+m.weights[k],0);
 assert.equal(total(base),1.5);
 state.votes[id(source)]={g:source,vote:1};
 reviseVote(state,id(source));
 const liked=sessionModel(state);
 assert.equal(total(liked),2.3);
 assert.ok(keys.every(k=>liked.weights[k]>base.weights[k]));
 delete state.votes[id(source)];
 reviseVote(state,id(source));
 assert.equal(total(sessionModel(state)),1.5);
 const variant=forceUnits(tile,state);
 assert.equal(variant.layers.at(-1).mask.source.op,'contourBands');
 assert.deepEqual(variant.layers[0].colors,source.layers[1].colors);
 assert.equal(variant.layers[0].treatment,tile.layers[0].treatment);
 assert.ok(aspects(variant).some(a=>a.label==='Color'));
 const lit=forceUnits(tile,linked(source,['ink','palette','material']));
 assert.equal(lit.layers[0].treatment,'relief');
 assert.equal(lit.layers[0].slopeStrength,source.layers[0].slopeStrength);
 assert.equal(lit.layers.at(-1).treatment,'applyPalette');
 const after=completeGallery(state,[variant,texture]);
 assert.equal(total(after),1.5);
 for(let i=0;i<3;i++)assert.equal(total(completeGallery(state,[variant,draw(100+i)])),1.5);
 state.votes[id(variant)]={g:variant,vote:-1};
 assert.ok(total(reviseCompletedVotes(state))<1.5);
 delete state.votes[id(variant)];
 assert.equal(total(reviseCompletedVotes(state)),1.5);
 assert.equal(total(completeGallery(state,[variant,texture])),total(after));
});

test('Stipple follows the recipient or linked Shape, retaining the density gate',()=>{
 const donor=draw(1234210820);
 const dotted=bind(tile,{material:donor}).layers.at(-1);
 assert.deepEqual(dotted.mask.source,{...donor.layers[1].mask.source,field:{...donor.layers[1].mask.source.field,a:tile.layers[0].field}});
 const grouped=forceUnits(tile,linked(donor,['geometry','palette','material']));
 assert.deepEqual(grouped.layers[1].mask,donor.layers[1].mask);
 assert.deepEqual(grouped.layers[0].colors,donor.layers[0].colors);
 assert.deepEqual(grouped.layers[1].colors,donor.layers[1].colors);
 assert.equal(bind(tile,{geometry:donor}).layers[0].mask,undefined);
});
test('Texture includes both lights, surface detail and the hybrid operation as one choice',()=>{
 const donor=draw(2067666007),state=stateFor(donor);
 Object.assign(state.mixingBoard[0],{enabled:['material'],picks:{material:'obsolete'}});
 const saved=unpackState(JSON.parse(JSON.stringify(packState(state))));
 assert.equal(saved.mixingBoard[0].picks,undefined);
 const library=fragmentLibrary(saved);
 assert.equal(library.length,1);
 assert.equal(library[0].components.length,1);
 const target=draw(2514726589);
 const result=forceUnits(target,saved);
 assert.equal(result.generationTrace.choices.reuse.length,1);
 const root=g=>g.graph.nodes[g.graph.root];
 for(const side of ['a','b']){
  const layer=g=>g.graph.nodes[root(g)[side]].genome.layers[0];
  assert.equal(layer(result).treatment,'relief');
  assert.equal(layer(result).light,layer(donor).light);
  assert.deepEqual(layer(result).colors,layer(target).colors);
 }
 assert.equal(root(result).method,root(donor).method);
 assert.deepEqual(compileRun(result.generationTrace).graph,result.graph);
 assert.deepEqual(forceUnits(tile,saved).layers,tile.layers);
});
test('a compound Transform runs exactly once and includes image symmetry',()=>{
 const donor=draw(4059697750);
 const result=bind(tile,{transform:donor});
 assert.deepEqual(result.layers[0].symmetry,donor.layers[0].symmetry);
 assert.deepEqual(result.layers[0].field,{...donor.layers[0].field,a:tile.layers[0].field});
 const twice=bind(cloud,{transform:tile}).layers[0].field;
 assert.equal(twice.op,'transform');
 assert.equal(twice.a.op,'transform');
 assert.deepEqual(twice.a.a,cloud.layers[0].field);
});
test('lighting on layers and finished images rebinds to local height',()=>{
 for(const seed of [4059697750,287798116]){
  const g=bind(tile,{material:draw(seed)});
  const pipeline=seed===4059697750?g.layers[0].pipeline:g.pipeline;
  assert.equal(pipeline[0].op,'relief');
  assert.deepEqual(pipeline[0].field,{op:'channel',parent:'self',channel:'height'});
  assert.deepEqual(compileRun(g.generationTrace).pipeline,g.pipeline);
 }
});

test('preview height rows align with the image below the internal field resolution',async()=>{
 const {renderPixels}=await import('./dist/engine.js');
 const g=draw(1234210820);
 g.layers=g.layers.slice(1);
 const small={},full={};
 renderPixels(g,96,()=>{},small,{needHeight:true});
 renderPixels(g,192,()=>{},full,{needHeight:true});
 for(let y=0;y<96;y++)for(let x=0;x<96;x++)
  assert.equal(small.height[y*96+x],full.height[y*384+2*x]);
});

test('a chip has one weight and transfers all line settings even when linked',()=>{
 const donor=draw(2797032523),state=linked(donor,['ink','palette']);
 const [group]=fragmentLibrary(state);
 assert.deepEqual(group.components.map(p=>p.role),['ink','palette']);
 const lines=group.components[0];
 assert.equal(lines.recipes.length,3);
 const g=forceUnits(tile,state);
 const frequencies=new Set();
 JSON.stringify(g.layers,(k,v)=>{
  if(v?.op==='contourBands')frequencies.add(v.lineFrequency);
  return v;
 });
 assert.deepEqual(frequencies,new Set(lines.recipes.map(r=>JSON.parse(r.code).lineFrequency)));
 assert.equal(g.generationTrace.features[lines.key],1);
});
test('Color transfers both layer ramps together',()=>{
 const donor=draw(1039158876),target=draw(1741663029);
 const g=bind(target,{palette:donor});
 assert.deepEqual(g.layers.map(l=>l.colors),donor.layers.map(l=>l.colors));
 assert.deepEqual(g.layers.map(l=>l.field),target.layers.map(l=>l.field));
});

test('1935511907 links its flame and background mapping without copying the background',()=>{
 const donor=draw(1935511907),state=linked(donor,['geometry','transform']);
 state.votes={};
 const model=sessionModel(state);
 const saved=unpackState(JSON.parse(JSON.stringify(packState(state))));
 assert.equal(fragmentLibrary(saved)[0].key,model.library[0].key);
 const batch=guidedBatch(model,seededRandom(120),120);
 const matches=batch.filter(g=>g.generationTrace.choices.boardStart==='fresh'&&g.generationTrace.choices.reuse.length);
 assert.ok(matches.length>0);
 for(const g of matches){
  assert.deepEqual(g.layers[0].field.a,donor.layers[0].field.a);
  const original=draw(g.seed);
  assert.deepEqual(g.layers[1].field,{...donor.layers[1].field,a:original.layers[1].field});
  assert.deepEqual(g.layers[1].mask,original.layers[1].mask);
  assert.deepEqual(compileRun(g.generationTrace).layers,g.layers);
  assertDistinctBlends(g);
 }
 const single=draw(2988707700);
 assert.deepEqual(forceUnits(single,state).layers,single.layers);
 const target=draw(3562185636),mapped=bind(target,{transform:donor});
 assert.deepEqual(mapped.layers[0].field,target.layers[0].field);
 assert.deepEqual(mapped.layers[1].field,{...donor.layers[1].field,a:target.layers[1].field});
});

test('embedded lines modulate the intended layer without covering a flame',()=>{
 const donor=draw(3916580785),recipient=draw(1935511907);
 const g=forceUnits(recipient,linked(donor,['geometry','transform','ink','material']));
 assert.equal(g.generationTrace.choices.reuse.length,1);
 assert.equal(g.layers.length,2);
 assert.deepEqual(g.layers[1].field,donor.layers[1].field);
 assert.deepEqual(g.layers[0].field.a,donor.layers[0].field.a);
 const two=bind(tile,{ink:draw(645066497)});
 assert.equal(two.layers.length,1);
 assert.equal(two.layers[0].field.b.source.lineFrequency,14);
 assert.equal(two.layers[0].field.a.b.source.lineFrequency,24);
});
test('a linked outline stays aligned with the distance field and its mask',()=>{
 const donor=draw(2832457957),recipient=draw(2646417830);
 const g=forceUnits(recipient,linked(donor,['geometry','ink']));
 assert.equal(g.generationTrace.choices.reuse.length,1);
 assert.deepEqual(g.layers[1].mask,donor.layers[1].mask);
 assert.deepEqual(g.layers[0].field.a.a.a,g.layers[1].mask);
});
test('layered Stipple follows the second shape and keeps the ground',()=>{
 const donor=draw(1366625262),recipient=draw(3780976120);
 const g=forceUnits(recipient,linked(donor,['geometry','material']));
 assert.equal(g.generationTrace.choices.reuse.length,1);
 assert.deepEqual(g.layers[1].mask,donor.layers[1].mask);
 assert.deepEqual(g.layers[0].colors,recipient.layers[0].colors);
 assert.equal(g.layers.length,2);
});
test('hybrid settings on an embedded artwork stay inside the guide',()=>{
 const donor=draw(747685203),recipient=draw(2764272165);
 const g=bind(recipient,{material:donor});
 assert.equal(g.generationTrace.choices.reuse.length,1);
 function guides(x){
  const all=[];
  JSON.stringify(x.layers,(k,v)=>{if(k==='artwork')all.push(v);return v});
  return all;
 }
 const root=x=>x.graph.nodes[x.graph.root];
 const expected=root(guides(donor)[0]);
 for(const artwork of guides(g)){
  assert.equal(root(artwork).method,expected.method);
  assert.equal(root(artwork).amount,expected.amount);
 }
 assert.deepEqual(compileRun(g.generationTrace).layers,g.layers);
});
test('a saved model missing a newly recognized recipe receives the board prior',()=>{
 const state=linked(draw(154731530),['geometry','ink']);
 state.votes={};
 const [unit]=sessionModel(state).library;
 delete state.guidedLearning.model.weights[unit.key];
 assert.equal(sessionModel(state).weights[unit.key],.75);
});

test('3108915041 separates flame, background and colors, even without saved annotations',()=>{
 const donor=draw(3108915041),target=draw(3671773271);
 assert.deepEqual(donor.layers.map(l=>l.visualRole),['subject','background']);
 assert.deepEqual(aspects(donor).map(p=>p.label),['Shape','Color','Texture']);
 const saved=unpackState(JSON.parse(JSON.stringify(packState(stateFor(donor))))).mixingBoard[0].g;
 assert.equal(saved.layers[1].visualRole,'background');
 const legacy=structuredClone(donor);
 delete legacy.generationTrace;
 for(const l of legacy.layers)delete l.visualRole;
 assert.deepEqual(aspects(legacy),aspects(donor));
 const shape=bind(target,{geometry:legacy});
 assert.deepEqual(shape.layers[0].field.a,donor.layers[0].field.a);
 assert.deepEqual(shape.layers[1],target.layers[1]);
 const background=bind(target,{material:legacy});
 assert.deepEqual(background.layers[0],target.layers[0]);
 assert.deepEqual(background.layers[1].colors,target.layers[1].colors);
 assert.deepEqual(background.layers[1].field,donor.layers[1].field);
 assert.deepEqual(background.layers[1].mask,donor.layers[1].mask);
 assert.deepEqual(compileRun(background.generationTrace).layers,background.layers);
 assert.deepEqual(bind(tile,{material:legacy}).layers,tile.layers);
 const edited=structuredClone(donor);
 edited.layers[1].mask=edited.layers[0].field.a;
 assert.ok(!aspects(edited).some(p=>p.help.includes('Background')));
});
test('background mappings can transfer alone or recover exact linked construction',()=>{
 const target=draw(3108915041);
 for(const seed of [1935511907,2335471690,2808403040,1183274817]){
  const donor=draw(seed),field=donor.layers[1].field;
  const base=bind(target,{material:donor});
  assert.deepEqual(base.layers[1].field,field.a);
  const mapped=bind(target,{transform:donor});
  assert.deepEqual(mapped.layers[1].field.a,target.layers[1].field);
  if(field.op==='warp')assert.deepEqual(mapped.layers[1].field.b,target.layers[1].field);
  const linkedResult=forceUnits(target,linked(donor,['transform','material']));
  assert.deepEqual(linkedResult.layers[1].field,field);
  assert.deepEqual(linkedResult.layers[1].mask,donor.layers[1].mask);
  assert.deepEqual(linkedResult.layers[0],target.layers[0]);
 }
});
test('an independent fill transfers without replacing the silhouette',()=>{
 const source=draw(2832457957),target=draw(2646417830);
 const g=bind(target,{material:source});
 assert.deepEqual(g.layers[0],target.layers[0]);
 assert.deepEqual(g.layers[1].mask,target.layers[1].mask);
 assert.deepEqual(g.layers[1].field,source.layers[1].field);
 const shape=bind(target,{geometry:source});
 assert.deepEqual(shape.layers[1].field,target.layers[1].field);
 assert.deepEqual(shape.layers[1].mask,source.layers[1].mask);
});

test('all chip subsets can start a graph, with feedback and independent replay',()=>{
 const donor=draw(2797032523),roles=aspects(donor).map(a=>a.role);
 for(let mask=1;mask<2**roles.length;mask++){
  const enabled=roles.filter((r,i)=>mask&(1<<i));
  const state=linked(donor,enabled);
  const model=sessionModel(state),[unit]=model.library;
  const planner=createPlanner(model,1),first=planner.distribution({});
  assert.equal(first.id,'boardStart');
  const option=first.options[1];
  assert.ok(option.probability>0);
  const weights={...model.weights,[unit.key]:-5};
  assert.ok(createPlanner({...model,weights},1).distribution({}).options[1].probability<option.probability);
  const g=compileRun(finishRun(stepRun(createRun(513+mask,model),option.id,planner),planner));
  validateProgram(g);
  assertDistinctBlends(g);
  const t=g.generationTrace;
  assert.equal(t.choices.reuse[0].key,unit.key);
  assert.deepEqual(t.choices.reuse[0].parts.map(p=>p.role),enabled);
  for(const p of unit.components)assert.equal(t.features[p.key],1);
  assert.deepEqual(compileRun(JSON.parse(JSON.stringify(t))).layers,g.layers);
  assert.ok(!t.choices.startProgram.includes('generationTrace'));
 }
});

test('two complete groups preserve the sources and can light one with the other',()=>{
 const [a,b]=[3108915041,1935511907].map(draw);
 const state=stateFor(a,b);
 for(const item of state.mixingBoard)item.groups=[item.enabled];
 state.votes={};
 const model=sessionModel(state),planner=createPlanner(model,1);
 const first=planner.distribution({});
 assert.equal(first.options.length,3);
 const chosen=stepRun(createRun(120,model),first.options[1].id,planner);
 const solo=compileRun(finishRun(stepRun(chosen,'fresh',planner),planner));
 assert.deepEqual(solo.layers,a.layers);
 assert.equal(solo.renderSeed,a.seed);
 const paired=compileRun(finishRun(stepRun(chosen,model.library[1].key,planner),planner));
 assert.deepEqual(paired.lineage.parents,[id(a),id(b)]);
 const {nodes,root}=paired.graph;
 assert.equal(nodes[root].method,'shade');
 assert.deepEqual(nodes[nodes[root].b].genome.layers,a.layers);
 assert.deepEqual(nodes[nodes[root].a].genome.layers,b.layers);
 assert.deepEqual(compileRun(paired.generationTrace),paired);
 state.rounds.push([paired]);
 state.mixingBoard=[];
 const saved=unpackState(JSON.parse(JSON.stringify(packState(state)))).rounds.at(-1)[0];
 assert.deepEqual(renderHybrid(compileRun(saved.generationTrace),48),renderHybrid(saved,48));
 const batch=guidedBatch(model,seededRandom(120),60);
 assert.ok(batch.filter(g=>g.lineage.parents.length).length>=15);
 assert.ok(batch.some(g=>!g.lineage.parents.length));
 assert.ok(batch.some(g=>g.lineage.parents.length===2));
});

test('a starting choice can still combine with a different chip and learn from a vote',()=>{
 const state=stateFor(cloud,texture);
 state.mixingBoard[0].enabled=['geometry'];
 state.mixingBoard[1].enabled=['palette'];
 const model=sessionModel(state),planner=createPlanner(model,1);
 const [shape,color]=model.library;
 const run=finishRun(stepRun(createRun(13,model),planner.distribution({}).options[1].id,planner),planner);
 run.fragmentOverrides={palette:color.key};
 const g=compileRun(run);
 assert.deepEqual(g.lineage.parents,[id(cloud),id(texture)]);
 assert.deepEqual(compileRun(g.generationTrace),g);
 state.votes[id(g)]={g,vote:-1};
 assert.ok(completeGallery(state,[g,draw(221)]).weights[shape.key]<model.weights[shape.key]);
});

test('noise-driven pigment is Texture and its self-warp follows the selected field',()=>{
 const donor=draw(1602102990);
 donor.layers=donor.layers.slice(0,1);
 donor.effects=[];
 const layer=donor.layers[0],f=layer.field;
 layer.field={op:'warp',a:f,b:f,amount:.72,displacementScale:.18,offsetX:.13,offsetY:-.09};
 const chips=aspects(donor);
 assert.deepEqual(chips.map(c=>c.label),['Transform','Color','Texture']);
 assert.match(chips.at(-1).help,/Fractal Noise \+ Deposition/);
 const old=linked(donor,['geometry']);
 assert.equal(fragmentLibrary(old)[0].role,'material');
 const plain=forceUnits(tile,old);
 assert.deepEqual(plain.layers[0].field.a.a,f);
 const mapped=forceUnits(tile,linked(donor,['transform']));
 assert.deepEqual(mapped.layers[0].field,{...layer.field,a:tile.layers[0].field,b:tile.layers[0].field});
 const both=forceUnits(tile,linked(donor,['geometry','transform']));
 assert.deepEqual(both.layers[0].field,layer.field);
});
