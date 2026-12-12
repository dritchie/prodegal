import test from 'node:test';
import assert from 'node:assert/strict';
import {encodePrograms,decodePrograms,LAYER_FORMAT,isIdentityComposite} from './dist/program-format.js';
import {examples} from '../graph-viewer/examples.js';
import {renderPixels} from './dist/engine.js';
import {renderHybrid,evaluateArtwork} from './dist/hybrid-renderer.js';
import {packState,unpackState} from './dist/exploration.js';
import {loadSession} from './dist/storage.js';
import {id} from './dist/hybrid-genome.js';
import {buildGraph} from '../graph-viewer/graph.js';
const render=(g,options)=>g.version===3?renderHybrid(g,24,()=>{},options):renderPixels(g,24,()=>{},null,options);
test('all examples roundtrip, serialize explicit operations, and retain artwork identities',()=>{
 for(const {program} of examples){const before=JSON.stringify(program),next=encodePrograms(program);
  assert.deepEqual(decodePrograms(next),decodePrograms(program));assert.equal(encodePrograms(next),next);assert.equal(id(next),id(program));assert.equal(JSON.stringify(program),before);
  const visit=g=>{if(g.version===3){for(const n of Object.values(g.graph.nodes))if(n.kind==='source')visit(n.genome);return;}
   assert.equal(g.layerFormat,LAYER_FORMAT);assert(!('composition' in g));
   for(const l of g.layers){assert(l.image.op);if(l.composite)assert.equal(l.composite.op,'composite');if(l.image.op==='composite'){assert.equal(l.image.foreground.op,'applyPalette');assert.equal(l.image.background.op,'applyPalette');assert.deepEqual(l.image.mask,{op:'constant',value:1});assert.equal(l.image.foreground.alpha.channel,'coverage');assert(!('coverage' in l.image.foreground));}else{assert(!('opacity' in l.image));assert(!('blend' in l.image));assert(!('mask' in l.image));}}
  };visit(next);
 }
});
test('legacy and migrated programs render identically, including all mask modes and bundle channels',()=>{
 const selected=examples.filter(e=>['Layered growth & image pipeline','Legacy · Stacked hybrid materials','Legacy · Hybrid of hybrids','Contours','Filaments'].includes(e.name)).map(e=>e.program);
 const template=examples.find(e=>e.name==='Layered growth & image pipeline').program;
 for(const mode of ['island','void','diagonal','clusters'])selected.push({...template,composition:{...template.composition,mode}});
 for(const g of selected){const next=encodePrograms(g);for(const nativeResolution of [false,true])assert.deepEqual(render(next,{nativeResolution}),render(g,{nativeResolution}));
  const a=evaluateArtwork(g,24),b=evaluateArtwork(next,24);for(const key of ['color','height','coverage','density','u','v'])assert.deepEqual(b[key],a[key],key);
 }
});
test('saved sessions migrate atomically after validation, preserve metadata, and back up original recipes',async()=>{
 const g=examples.find(e=>e.name==='Legacy · Stacked hybrid materials').program,key=id(g),state={generation:4,rounds:[[g]],favorites:{[key]:g},votes:{[key]:{g,vote:1}},titles:{[key]:{text:'My Composition'}},collections:{c:{name:'Island'}},favoriteFolders:{[key]:'c'}};
 // Build a genuine pre-migration packed record, including shared DAG sources.
 const old=decodePrograms(packState(state));let backup,stored,writes=0;
 const storage={load:async()=>old,backup:async(value,name)=>{assert.equal(name,'before-unified-dispersion-v1');backup=value;},save:async value=>{assert.equal(backup,old);stored=value;writes++;}};
 const restored=await loadSession(storage,null,unpackState,x=>x);
 assert.deepEqual(restored,unpackState(old));assert.equal(writes,1);assert.deepEqual(unpackState(stored),restored);assert.equal(encodePrograms(stored),stored);
 await loadSession({...storage,load:async()=>stored},null,unpackState,x=>x);assert.equal(writes,1);
 await assert.rejects(loadSession({...storage,backup:async()=>{throw Error('backup blocked')}},null,unpackState,x=>x),/backup blocked/);assert.equal(writes,1);
 await assert.rejects(loadSession(storage,null,()=>{throw Error('invalid')},x=>x),/invalid/);assert.equal(writes,1);
});
test('viewer separates palette and compositing and wires Coverage Mask to each composite',()=>{
 const old=examples.find(e=>e.name==='Layered growth & image pipeline').program,m=buildGraph(encodePrograms(old));
 const composites=m.nodes.filter(n=>n.op==='composite'),mask=m.nodes.find(n=>n.op==='shapes'&&n.params.profile==='soft');assert.equal(composites.length,old.layers.length);assert(mask);assert(!m.nodes.some(n=>n.op==='composition'));
 for(const n of m.nodes.filter(n=>n.op==='applyPalette')){assert(!('opacity' in n.params));assert(!('blend' in n.params));assert(!n.inputs.some(([p])=>['mask','base','coverage'].includes(p)));assert.equal(n.preview.program.layers.length,1);}
 for(const n of composites){assert(m.edges.some(e=>e.target===n.id&&e.port==='base'));assert(m.edges.some(e=>e.target===n.id&&e.port==='mask'));assert(!m.edges.some(e=>e.target===n.id&&e.port==='coverage'));}assert(m.nodes.some(n=>n.op==='multiply'));assert(m.nodes.some(n=>n.op==='constant'&&n.params.value===0));
});
test('unknown explicit formats and invalid operation pairs fail without silent reinterpretation',()=>{
 const g=encodePrograms(examples[0].program);assert.throws(()=>decodePrograms({...g,layerFormat:'future'}),/Unsupported/);
 const bad=structuredClone(g);bad.layers[0].composite={op:'applyPalette'};assert.throws(()=>decodePrograms(bad),/Invalid/);
});
test('v1 explicit layers upgrade to one mask and explicit backgrounds without changing pixels',()=>{
 const g=examples.find(e=>e.name==='Layered growth & image pipeline').program;
 const old={...g,layerFormat:'explicit-compositing-v1',layers:g.layers.map(l=>{const {treatment,mask,opacity,blend,...image}=l;return {image:{op:treatment,...image},composite:{op:'composite',mask,opacity,blend}}}),coverageMask:{op:'coverageMask',...g.composition,mode:'radialFade'}};delete old.composition;
 const next=encodePrograms(old);assert.equal(next.layerFormat,LAYER_FORMAT);assert(!('coverageMask' in next));assert.equal(next.layers[0].composite.background.op,'constant');assert.equal(next.layers[1].composite.background.op,'previousComposite');assert.equal(next.layers[1].composite.mask.op,'multiply');assert.deepEqual(render(next),render(g));assert.deepEqual(encodePrograms(decodePrograms(next)),next);
});
test('all Composite inspectors have exactly the same semantic fields',async()=>{
 const {parameterRows}=await import('../graph-viewer/inspector.js');
 for(const {program} of examples){const m=buildGraph(program);for(const n of m.nodes.filter(n=>n.op==='composite')){
  const rows=parameterRows(n,m,[]);assert.deepEqual(new Set(rows.map(r=>r.label)),new Set(['Foreground','Background','Mask','Opacity','Blend Mode']));
  assert.equal(m.edges.filter(e=>e.target===n.id&&e.port==='base').length,1);assert(!m.edges.some(e=>e.target===n.id&&e.port==='coverage'));
 }}
});

test('opaque first layers omit identity compositing and migrate v2 backgrounds to Constant',()=>{
 for(const {program} of examples){if(program.version!==2)continue;
  const next=encodePrograms(program),model=buildGraph(next);
  assert(!model.nodes.some(n=>n.op==='solidColor'));
  assert.equal(Boolean(next.layers[0].composite),!isIdentityComposite(program.layers[0],0,program));
  assert.deepEqual(render(next),render(program));
 }
 const g=examples.find(e=>e.name==='Warped cells').program;
 const next=encodePrograms(g);assert(!next.layers[0].composite);
 assert(!buildGraph(next).nodes.some(n=>['constant','composite'].includes(n.op)));
 const old={...next,layerFormat:'explicit-compositing-v2',layers:[{...next.layers[0],composite:{op:'composite',background:{op:'solidColor',color:[0,0,0]},mask:{op:'constant',value:1},opacity:1,blend:'normal'}}]};
 assert.deepEqual(encodePrograms(old),next);
});

test('opaque symmetry and local effects omit the initial black canvas in all graph builders',async()=>{
 const builders=[buildGraph,(await import('./dist/graph-editor/graph.js')).buildGraph,(await import('./dist/generator-search/source/graph/graph.js')).buildGraph];
 const base=examples.find(e=>e.name==='Warped cells').program;
 const symmetry={mode:'rotate',count:6,angle:.2,zoom:1,variation:'none'};
 const pipeline=[{op:'relief',field:{op:'channel',parent:'self',channel:'height'},slopeStrength:1,ambient:.7,diffuse:.3,specular:.05}];
 for(const extra of [{symmetry},{pipeline},{symmetry,pipeline}]){
  const layer={...base.layers[0],...extra};
  const g={...base,layers:[layer]},packed=encodePrograms(g);
  assert(!packed.layers[0].composite);
  const explicit=structuredClone(packed);
  explicit.layers[0].composite={op:'composite',background:{op:'constant',value:0},mask:{op:'constant',value:1},opacity:1,blend:'normal'};
  assert.deepEqual(render(packed),render(explicit));
  assert.deepEqual(decodePrograms(packed),decodePrograms(explicit));
  for(const build of builders)for(const program of [g,packed,explicit]){
   const graph=build(program);
   assert(!graph.nodes.some(n=>n.op==='composite'||n.op==='constant'));
   if(extra.symmetry)assert(graph.nodes.some(n=>n.op==='symmetry'));
   if(extra.pipeline)assert(graph.nodes.some(n=>n.op==='relief'));
  }
  for(const patch of [{opacity:.5},{mask:{op:'constant',value:.4}},{blend:'multiply'},{treatment:'applyPalette',alpha:.5}]){
   const other={...g,layers:[{...layer,...patch}]};
   assert(encodePrograms(other).layers[0].composite);
   assert(buildGraph(other).nodes.some(n=>n.op==='composite'));
  }
  assert(encodePrograms({...g,layers:[layer,layer]}).layers[1].composite);
 }
});

import {compileRun,createRun} from './dist/guided-generation.js';
import {compactBlackGround} from './dist/black-ground.js';

test('masked ink uses the black canvas directly and preserves nonblack grounds',()=>{
 const run=createRun(15);
 const make=ground=>({...run,choices:{field:'terrain',marks:'flow',density:'dense',region:'none',
  palette:{colors:['#112233','#456789','#789abc','#abcdef','#ffffff'],ground,accent:'#ffaa55'}}});
 const black=make('#000000'),before=compileRun(black,{keepGround:true}),after=compileRun(black);
 assert.equal(after.layers.length,1);
 assert.deepEqual(encodePrograms(after).layers[0].composite.background,{op:'constant',value:0});
 assert.equal(buildGraph(before).nodes.length,buildGraph(after).nodes.length+1);
 assert.deepEqual(render(before),render(after));
 assert.equal(compileRun(make('#010101')).layers.length,2);
 const [base,paint]=before.layers;
 for(const g of [{...before,layers:[base,{...paint,blend:'multiply'}]},
                 {...before,layers:[base,{...paint,treatment:'contours'}]},
                 {...before,pipeline:[{op:'relief',field:{op:'channel',channel:'height'}}]},
                 {...before,layers:[base]}])assert.equal(compactBlackGround(g),g);
});
