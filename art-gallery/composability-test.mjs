import {encodePrograms} from './dist/program-format.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {field,context,getFlow,simulationField} from './dist/fields.js?v=polymorphic-transform-1';
import {WARP_TYPES} from './dist/coordinate-warps.js?v=polymorphic-transform-1';
import {renderPixels,applyImagePipeline} from './dist/engine.js?v=polymorphic-transform-1';
import {evaluateArtwork,evaluateGraph,renderHybrid,renderHybridAsync,maskField,channel,neutralize,auditHybrid,chooseAudited,chooseAuditedAsync} from './dist/hybrid-renderer.js?v=polymorphic-transform-1';
import {makeHybrid,withImageStages,validateProgram} from './dist/hybrid-genome.js?v=polymorphic-transform-1';
import {makeGenome,mutate,programNodes,rng,describe} from './dist/genetics.js?v=polymorphic-transform-1';
import {preferenceFeatures} from './dist/preferences.js?v=polymorphic-transform-1';
import {reaction} from './dist/simulation.js?v=polymorphic-transform-1';
import {packState,unpackState} from './dist/exploration.js?v=polymorphic-transform-1';
import {residentNodeSupported} from './dist/gpu-plan.js?v=polymorphic-transform-1';
const leaf=(seed=1)=>({op:'waves',seed,scale:.37,detail:.6,bias:.4});
const source=seed=>({version:2,seed,layers:[{field:leaf(seed),treatment:'contours',palette:seed%5,opacity:1,blend:'normal',frequency:.5,light:.3}],effects:[],lineage:{kind:'discovery',parents:[]}});
const shape={op:'shapes',shape:'circle',profile:'fill',seed:3,scale:.8,detail:.4,bias:.4};
const warp={type:'bend',amount:.6};
const hybrid=()=>{const g=makeHybrid(source(1),source(2),'mask',rng(18));delete g.graph.nodes[g.graph.root].pipeline;g.graph.nodes[g.graph.root].mask={op:'channel',parent:'a',channel:'height'};return g;};
const finite=a=>assert.ok(a.every(Number.isFinite));
const different=(a,b)=>assert.ok(a.some((v,i)=>Math.abs(v-b[i])>1e-5));

test('every shape map now wraps arbitrary scalar expressions; order and identity are preserved',()=>{
 const a={op:'mix',a:leaf(4),b:leaf(8),amount:.5},original=field(a,context(32));
 for(const type of WARP_TYPES){const w={type,amount:.6,driver:leaf(7),flow:{op:'curl',field:leaf(3),amount:.8}};const node={op:'deform',warps:[w],a};const f=field(node,context(32));finite(f);different(f,original);assert.deepEqual(f,field(JSON.parse(JSON.stringify(node)),context(32)));}
 const run=warps=>field({op:'deform',a,warps},context(32));assert.deepEqual(run([{...warp,amount:0}]),original);different(run([warp,{type:'twist',amount:.4}]),run([{type:'twist',amount:.4},warp]));
});

test('ordered stages apply independently to layers, sources and hybrid results',async()=>{
 const stages=[{op:'glaze',amount:.8},{op:'deform',warps:[warp]},{op:'bloom',amount:.5,angle:.2}];
 const s=source(3),layer=structuredClone(s);layer.layers[0].pipeline=stages;
 different(renderPixels(s,40),renderPixels(layer,40));const whole=withImageStages(s,stages,rng(4));different(renderPixels(s,40),renderPixels(whole,40));assert.equal(s.pipeline,undefined);
 const g=hybrid(),h=withImageStages(g,stages,rng(5));assert.equal(Object.keys(g.graph.nodes).length,Object.keys(h.graph.nodes).length);different(renderHybrid(g,40),renderHybrid(h,40));assert.deepEqual(await renderHybridAsync(h,40),renderHybrid(h,40));assert.ok(auditHybrid(h).a>0);
 for(const n of [64,193]){assert.equal(renderPixels(whole,n,()=>{},null,{nativeResolution:true}).length,n*n*4);assert.equal(renderHybrid(h,n,()=>{},{nativeResolution:true}).length,n*n*4);}
});

test('glazed stipples, iridescent contours and relief-lit ink retain mark coverage',()=>{
 for(const [treatment,op] of [['stipple','glaze'],['contours','iridescent'],['ink','relief']]){const s=source(1);s.layers[0].treatment=treatment;const old={},next={};const a=renderPixels(s,48,()=>{},old);s.layers[0].pipeline=[{op,amount:.9}];const b=renderPixels(s,48,()=>{},next);different(a,b);assert.deepEqual(old.coverage,next.coverage);}
 const b=evaluateArtwork(source(1),32),a=[{op:'glaze'},{op:'iridescent'}];different(applyImagePipeline(b,a).color,applyImagePipeline(b,[...a].reverse()).color);
 assert.deepEqual(applyImagePipeline(b,[{op:'glaze',mask:{op:'constant',value:0}}]).color,b.color);
});

test('shared scalar masks mix transformed shapes, chemistry and bound parent channels',()=>{
 const a=evaluateArtwork(source(1),32),b=evaluateArtwork(source(2),32);
 const expression={op:'field',field:{op:'multiply',amount:.5,a:{op:'transform',symmetry:{mode:'mirrorX'},a:{op:'shapes',shape:'star',profile:'fill',seed:3,scale:.4,detail:.4,bias:.4}},b:{op:'terrace',amount:.4,a:{op:'channel',parent:'a',channel:'height'}}}};
 const f=maskField(expression,a,b);finite(f);different(f,maskField(expression,neutralize(a),b));assert.deepEqual(f,maskField(expression,a,b));
 const chemical={op:'field',field:{op:'reaction',seed:7,scale:.4,detail:.4,bias:.4,seedField:{op:'channel',parent:'a',channel:'height'},feedField:{op:'channel',parent:'b',channel:'height'}}};
 const shaped={...a,height:field(shape,context(32))};const c=maskField(chemical,shaped,b);different(c,maskField(chemical,neutralize(shaped),b));assert.deepEqual(c,maskField(chemical,shaped,b));
});

test('source scalar and vector inputs can read immutable saved hybrid artwork',()=>{
 const g=hybrid(),n=32,node={op:'artworkChannel',artwork:g,channel:'height'},expected=channel(evaluateGraph(g,n),'height');assert.deepEqual(field(node,context(n)),expected);
 const c=context(n);c.simN=n;const v=getFlow({op:'vectorChannel',artwork:g},c),b=evaluateGraph(g,n);assert.deepEqual(v.u,b.u);assert.deepEqual(v.v,b.v);
 const s=source(9);s.layers[0].field={op:'deform',warps:[warp],a:node};const pixels=renderPixels(s,32);assert.deepEqual(pixels,renderPixels(JSON.parse(JSON.stringify(s)),32));assert.match(describe(node),/Saved artwork height/);
});

test('gradient, curl, vector mix and transformed vectors drive advection and filaments',()=>{
 const c=context(32),g=getFlow({op:'gradient',field:leaf(1)},c),v=getFlow({op:'curl',field:leaf(1)},c);for(let i=0;i<g.u.length;i++){assert.ok(Math.abs(g.u[i]*v.u[i]+g.v[i]*v.v[i])<1e-6);}finite(v.u);
 const constant={op:'vector',x:{op:'constant',value:1},y:{op:'constant',value:.5},amount:.5};const f=getFlow(constant,c);assert.ok(f.u.every(x=>x===.5));assert.ok(f.v.every(x=>x===0));
 const mixed=getFlow({op:'vectorMix',amount:.5,a:constant,b:{...constant,amount:-.5}},c);assert.ok(mixed.u.every(x=>x===0));
 finite(getFlow({op:'vectorTransform',a:constant,symmetry:{mode:'mirrorX'}},c).u);
 const advect={op:'advect',amount:.4,a:leaf(2),flow:constant};different(field(advect,context(32)),field(advect.a,context(32)));
 const s=source(3);s.layers[0].treatment='filaments';s.layers[0].flow={op:'curl',field:leaf(5),amount:.8};const a=renderPixels(s,48);s.layers[0].flow={op:'gradient',field:leaf(5),amount:.8};different(a,renderPixels(s,48));
});

test('reaction seed/feed inputs match solver controls and invalidate simulation caches',()=>{
 const c=context(48);c.simN=48;const base={op:'reaction',seed:3,scale:.4,detail:.4,bias:.4},node={...base,seedField:shape,feedField:leaf(6)};
 const expected=reaction(48,node,520,{seed:field(node.seedField,c),feed:field(node.feedField,c)}).field;
 assert.deepEqual(simulationField(node,c).values,expected);
 different(expected,simulationField({...node,seedField:{...shape,shape:'cross'}},c).values);different(expected,simulationField({...node,feedField:leaf(12)},c).values);
 assert.deepEqual(simulationField(base,c).values,reaction(48,base).field);
});

test('new controls survive storage roundtrip and participate in preference features',()=>{
 const g=withImageStages(hybrid(),[{op:'deform',warps:[warp]},{op:'glaze',mask:{op:'channel',parent:'a',channel:'density'}}],rng(99));const s=source(7);s.layers[0].field={op:'reaction',seed:4,scale:.5,detail:.4,bias:.4,seedField:leaf(7),feedField:leaf(8)};s.layers[0].flow={op:'curl',field:leaf(9)};s.layers[0].treatment='filaments';s.layers[0].pipeline=[{op:'relief'}];
 const state={generation:1,rounds:[[g,s]],favorites:{[g.graph.root]:g},votes:{},descriptors:{}};assert.deepEqual(encodePrograms(unpackState(JSON.parse(JSON.stringify(packState(state))))),encodePrograms(state));
 const f=preferenceFeatures(g),sf=preferenceFeatures(s);assert.equal(f['stage:glaze'],1);assert.equal(f['warp:bend'],1);assert.equal(sf['field:curl'],1);assert.equal(sf.emboss,1);assert.equal(sf['field:waves'],1);
});

test('new recipes enter discovery and mutation and are valid across many seeds',()=>{
 const found=new Set();for(let i=0;i<100;i++){const g=mutate(makeGenome(rng(i)),rng(i+500));validateProgram(g);for(const n of programNodes(g)){found.add(n.op);if(n.seedField)found.add('chemical inputs');}for(const l of g.layers)if(l.pipeline?.length)found.add('pipeline');if(g.pipeline?.length)found.add('pipeline');}
 for(const op of ['deform','curl','gradient','chemical inputs','pipeline','artworkChannel'])assert.ok(found.has(op),op);
});

test('composable pipelines and shared masks stay GPU eligible',()=>{
 const g=hybrid(),root=g.graph.nodes[g.graph.root];root.mask={op:'channel',parent:'a',channel:'height'};assert.equal(residentNodeSupported(root,420),true);assert.equal(residentNodeSupported({...root,pipeline:[{op:'glaze'}]},420),true);assert.equal(residentNodeSupported({...root,mask:{op:'mix',a:{op:'field',field:leaf(3)},b:root.mask}},420),true);
});

test('invalid cycles, velocity types, stage types and budgets fail before rendering',()=>{
 const s=source(1);s.pipeline=[{op:'unknown'}];assert.throws(()=>validateProgram(s),/stage/);s.pipeline=Array.from({length:9},()=>({op:'glaze'}));assert.throws(()=>validateProgram(s),/eight/);delete s.pipeline;s.layers[0].flow=leaf();assert.throws(()=>validateProgram(s),/velocity/);delete s.layers[0].flow;s.layers[0].field={op:'artworkChannel',channel:'height',artwork:s};assert.throws(()=>validateProgram(s),/cyclic/);
});

test('unary stages preserve exact exhaustive/pruned audit selection',async()=>{
 const group=[withImageStages(hybrid(),[{op:'relief'},{op:'deform',warps:[warp]}],rng(71)),withImageStages(hybrid(),[{op:'glaze'}],rng(72))];
 const options={earlyReject:false,adaptiveSide:false,orderCandidates:false,pruneFields:false};const full=chooseAudited([group],()=>{},[],null,()=>{},options),pruned=chooseAudited([group]);assert.deepEqual(pruned,full);assert.deepEqual(await chooseAuditedAsync([group]),full);
});


test('unary application preserves the input artwork random marks and grain',()=>{
 const s=source(42);s.layers[0].treatment='stipple';s.effects=[{op:'grain',amount:.6}];const h=withImageStages(s,[{op:'glaze',amount:0}],rng(51));assert.notEqual(h.seed,s.seed);assert.deepEqual(renderPixels(h,48),renderPixels(s,48));assert.deepEqual(renderPixels(withImageStages(h,[{op:'glaze',amount:0}],rng(52)),48),renderPixels(s,48));
});

test('feed-only chemistry retains normal seeding and seed-only chemistry retains normal feed',()=>{
 const c=context(32);c.simN=32;const n={op:'reaction',seed:7,scale:.4,detail:.3,bias:.5};
 for(const spec of [{...n,feedField:leaf(3)},{...n,seedField:shape}])assert.deepEqual(simulationField(spec,c).values,reaction(32,spec,520,{seed:spec.seedField?field(spec.seedField,c):null,feed:spec.feedField?field(spec.feedField,c):null}).field);
});
