import test from 'node:test';
import assert from 'node:assert/strict';
import {compileRun,createRun,finishRun,guidedBatch,seededRandom,features} from './dist/gallery-generator.js';
import {combineStructures,eligible} from './dist/gallery/hybridize.js';
import {validateProgram} from './dist/hybrid-genome.js';
import {evaluateArtwork} from './dist/hybrid-renderer.js';
import {assertDistinctBlends} from './dist/guided-blends.js';
import {buildGraph} from './dist/graph-editor/graph.js';

const modes={carry:'advect',carve:'difference',modulate:'multiply'};
test('empty-board samples reach all junctions before material and replay',()=>{
 const seen=new Set();
 for(const g of guidedBatch(undefined,seededRandom(41),500)){
  const t=g.generationTrace,k=t.choices.hybridize;
  if(!k)continue;
  assert.deepEqual(t.features,features(t.choices));
  assert.deepEqual(compileRun(t).layers,g.layers);
  if(k==='none')continue;
  seen.add(k);
  assert.equal(t.interaction,undefined);
  assert.equal(t.hybridize.selected,k);
  assert.equal(t.hybridize.forced,false);
  assert.deepEqual(g.lineage.parents,[]);
  assertDistinctBlends(g);
  validateProgram(g);
  assert.ok(buildGraph(g).nodes.some(n=>n.op===modes[k]));
 }
 assert.deepEqual([...seen].sort(),Object.keys(modes).sort());
});
test('reject disguised variants and combinations with existing branch passes',()=>{
 const a={op:'cells',seed:1};
 for(const mode of Object.keys(modes)){
  for(const b of [{...a,seed:2},{op:'warp',a},{op:'fluidChannel',source:a},
    {op:'patternChannel',source:{op:'traceFlow',field:a}},{op:'waves',mask:{op:'invert',a}}]){
   assert.throws(()=>combineStructures(a,b,mode),/distinct/);
  }
 }
 for(const pass of [{selective:'detail'},{detailWeave:'etched'},{imageBlend:'multiscale'},{rewrite:'image'}])
  assert.equal(eligible({field:'cells',...pass}),false);
});
test('same two fields can interact three ways and old traces skip the decision',()=>{
 const run=finishRun(createRun(1903576844));
 const old=compileRun({...run,hybridize:false});
 assert.equal(old.generationTrace.hybridize,undefined);
 assert.deepEqual(compileRun(old.generationTrace).layers,old.layers);
 const versions=Object.keys(modes).map(k=>{
  const g=compileRun({...run,weights:{['hybridize:'+k]:15}});
  assert.equal(g.generationTrace.choices.hybridize,k);
  const field=g.layers[0].field;
  const rgb=evaluateArtwork(g,96).color;
  assert.ok(rgb.every(Number.isFinite));
  return {a:field.a,b:k==='carry'?field.flow.field:k==='carve'?field.b:field.b.a,rgb};
 });
 for(const [i,v] of versions.entries()){
  assert.deepEqual(v.a,versions[0].a);
  assert.deepEqual(v.b,versions[0].b);
  assert.ok(v.rgb.some((x,j)=>Math.abs(x-versions[(i+1)%3].rgb[j])>.03));
 }
});

import {availableParts,aspects,fragmentLibrary} from './dist/gallery/fragments.js';
import {createPlanner,stepRun} from './dist/gallery-generator.js';
function donor(seed,mode){
 const run=finishRun(createRun(seed));
 const g=compileRun(mode?{...run,choices:{...run.choices,hybridize:mode}}:run);
 delete g.generationTrace;
 return g;
}
function start(g,enabled,field){
 const library=fragmentLibrary({mixingBoard:[{g,enabled,active:true,groups:[enabled]}]});
 const model={weights:{},library},planner=createPlanner(model,1);
 const id=planner.distribution({}).options[1].id;
 let run=stepRun(createRun(902,model),id,planner);
 if(field)run=stepRun(run,field,planner);
 const result=compileRun(finishRun(run,planner));
 assert.deepEqual(compileRun(result.generationTrace).layers,result.layers);
 validateProgram(result);
 return result.layers[0].field;
}
test('Color cannot detach a local inversion and Transform carries the entire flow',()=>{
 const g=donor(2321441243);
 assert.equal(start(g,['palette'],'waves').op,'waves');
 assert.deepEqual(start(g,['geometry']),g.layers[0].field);
 const flow=donor(2321441243,'carry');
 const moved=start(flow,['transform'],'waves');
 assert.deepEqual(moved.flow,flow.layers[0].field.flow);
 assert.equal(moved.a.op,'waves');
 assert.equal(start(flow,['geometry']).op,'gyroid');
 const deformed=donor(887972553);
 assert.ok(!aspects(deformed).some(a=>a.role==='transform'));
 assert.deepEqual(start(deformed,['geometry']),deformed.layers[0].field);
});
test('broad regions stay with Shape, fine texture moves intact or links back exactly',()=>{
 const broad=donor(1903576844),fine=donor(2664237830);
 const rings=donor(542567372);
 assert.deepEqual(start(rings,['geometry','transform']),rings.layers[0].field);
 assert.equal(start(rings,['material'],'cells').op,'cells');
 assert.deepEqual(start(broad,['geometry']),broad.layers[0].field);
 assert.equal(start(broad,['material'],'waves').op,'waves');
 const original=fine.layers[0].field;
 const transferred=start(fine,['material'],'cells');
 assert.equal(transferred.op,'multiply');
 assert.deepEqual(transferred.b,original.b);
 assert.equal(transferred.a.op,'cells');
 assert.throws(()=>start(fine,['material'],'ridged'),/not eligible/);
 assert.deepEqual(start(fine,['geometry']),original.a.a);
 assert.deepEqual(start(fine,['geometry','transform']),original.a);
 assert.deepEqual(start(fine,['geometry','transform','material']),original);
 assert.deepEqual(availableParts(fine),availableParts(JSON.parse(JSON.stringify(fine))));
});
