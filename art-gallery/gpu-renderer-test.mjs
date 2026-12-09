import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {configureGpu,gpuDiagnostics} from './dist/gpu.js?v=polymorphic-transform-1';
import {gpuShade,gpuPostprocess} from './dist/gpu-rendering.js?v=polymorphic-transform-1';
import {prepareGpuSimulations} from './dist/gpu-prepare.js?v=polymorphic-transform-1';
import {renderPixels} from './dist/engine.js?v=polymorphic-transform-1';
import {channel,renderHybrid,renderHybridAsync,chooseAudited,chooseAuditedAsync,evaluateGraphAsync} from './dist/hybrid-renderer.js?v=polymorphic-transform-1';
import {makeHybrid} from './dist/hybrid-genome.js?v=polymorphic-transform-1';
import {rng} from './dist/genetics.js?v=polymorphic-transform-1';
const source=seed=>({version:2,seed,layers:[{field:{op:'reaction',seed,scale:.2,detail:.4,bias:.3},mask:null,treatment:'relief',blend:'normal',opacity:1,palette:seed%8,frequency:.3,light:.4}],effects:[],lineage:{kind:'discovery',parents:[]}});
test('no GPU platform leaves the CPU renderer intact',async()=>{
 configureGpu(true);
 assert.equal(gpuShade(new Float32Array(16),4,4,{treatment:'wash'},[],true,false),null);
 assert.equal(gpuPostprocess(new Float32Array(48),4,[]),null);
 const g=source(6001),before=renderPixels(g,32);await prepareGpuSimulations([g]);assert.deepEqual(renderPixels(g,32),before);
 assert.equal(gpuDiagnostics().backend,'cpu');configureGpu(false);
});
test('async hybrid path preserves CPU fallback pixels, stacking, reversal, and shared native parents',async()=>{
 const a=source(6101),b=source(6102),g=makeHybrid(a,b,'coupled',rng(6103),{reverse:true,stack:['relief']}),nested=makeHybrid(g,a,'mask',rng(6104));
 for(const nativeResolution of [false,true])assert.deepEqual(await renderHybridAsync(nested,64,()=>{},{nativeResolution}),renderHybrid(nested,64,()=>{},{nativeResolution}));
 const cycle=structuredClone(g);cycle.graph.nodes[cycle.graph.root].a=cycle.graph.root;await assert.rejects(evaluateGraphAsync(cycle,32),/Cyclic/);
});
test('async candidate scoring preserves ablations, selection, and progress under CPU fallback',async()=>{
 const a=source(6201),b=source(6202),groups=[Array.from({length:3},(_,i)=>makeHybrid(a,b,'coupled',rng(6210+i)))],progress=[];
 const expected=chooseAudited(groups),actual=await chooseAuditedAsync(groups,m=>progress.push(m));assert.deepEqual(actual,expected);assert.equal(progress.length,1);assert.ok(actual[0].audit.a>0&&actual[0].audit.b>0);
});
test('adapter rejection falls back once without breaking rendering',async()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'navigator'),warning=console.warn;let calls=0;
 try{Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{requestAdapter:async()=>{calls++;throw new Error('Adapter denied');}}}});console.warn=()=>{};
  const {computeSimulation,computeDiagnostics}=await import('./dist/gpu-compute.js?unavailable-test');
  for(let i=0;i<2;i++)assert.equal(await computeSimulation('reaction',8,new Float32Array(256),{steps:1}),null);
  assert.equal(calls,1);assert.match(computeDiagnostics().error,/Adapter denied/);
 }finally{if(previous===undefined)delete globalThis.navigator;else Object.defineProperty(globalThis,'navigator',previous);console.warn=warning;}
});

test('layer-pipeline initialization failure retries the full source on CPU',()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'OffscreenCanvas'),warn=console.warn;
 const g={version:2,seed:71,layers:[{field:{op:'waves',seed:71,scale:.3,detail:.5,bias:.4},mask:{op:'cells',seed:42,scale:.3,detail:.2,bias:.5},palette:2,treatment:'relief',opacity:.7,blend:'normal',frequency:.4,light:.2}],effects:[{op:'grain',amount:.3},{op:'vignette',amount:.4}],composition:{mode:'void',x:.5,y:.5,radius:.3,softness:.1,strength:.8}};
 configureGpu(false);const expected=renderPixels(g,193,()=>{},null,{nativeResolution:true});
 try{Object.defineProperty(globalThis,'OffscreenCanvas',{configurable:true,value:class{constructor(){throw new Error('Canvas denied')}}});console.warn=()=>{};configureGpu(true);
  assert.deepEqual(renderPixels(g,193,()=>{},null,{nativeResolution:true}),expected);assert.match(gpuDiagnostics().error,/Canvas denied/);
  assert.deepEqual(renderPixels(g,193,()=>{},null,{nativeResolution:true}),expected);
 }finally{configureGpu(false);console.warn=warn;if(original)Object.defineProperty(globalThis,'OffscreenCanvas',original);else delete globalThis.OffscreenCanvas;}
});


test('distance transforms retain pre-optimization Float32 results',()=>{
 const fixtures=[[17,'empty','2d78cde1fd3762c5812190d0c0dc072579f9f2fbead44144cdd2148cf35aadf3'],[17,'full','6bed6ecd7fb8a2ef5778c39309a072b28fd839f212be56b3537c590866129ce7'],[193,'point','e225c343f7557338bb6857a988a4c6e144597a67f460d50fcf92527fc83ce855'],[420,'bands','b837858ee86e66d93bb203e6642b73bf33df2cf74ef492fb81467044b87ecab8'],[900,'noise','399e2df65273694d8ad54bd07936ab011dcc0e127dc3b5ce462efed64129ad1e']];
 for(const [n,mode,hash] of fixtures){const density=Float32Array.from({length:n*n},(_,i)=>mode==='empty'?0:mode==='full'?1:mode==='point'?(i===Math.floor(n*n/2)?1:0):mode==='bands'?Math.sin(i%n*.02)*Math.cos(Math.floor(i/n)*.02)*.5+.5:Math.sin(i*123.45)*.5+.5),out=channel({n,density},'distance');assert.equal(createHash('sha256').update(new Uint8Array(out.buffer)).digest('hex'),hash,`${n} ${mode}`);}
});

test('packed guided sampling preserves seeded reference trajectories',async()=>{
 const {guidedPositions}=await import('./dist/gpu-guided.js?v=polymorphic-transform-1'),{sample}=await import('./dist/simulation.js?v=polymorphic-transform-1');
 for(const [n,native,variant] of [[37,false,0],[37,true,1],[193,false,1],[193,true,0]]){
  const density=Float32Array.from({length:n*n},(_,i)=>.5+.45*Math.sin(i*.07)),channels=Array.from({length:4},(_,c)=>Float32Array.from(density,(v,i)=>Math.sin(i*.03+c)*.03)),packed=new Float32Array(n*n*4),node={seed:51,variant,amount:.65};for(let i=0;i<n*n;i++)for(let c=0;c<4;c++)packed[i*4+c]=channels[c][i];
  const expected=[],r=rng(node.seed);for(let k=0;k<1200;k++){let x=r()*n,y=r()*n;if(r()>sample(density,n,x,y)*.8+.2)continue;for(let t=0;t<70;t++){const [gx,gy,u,v]=channels.map(a=>sample(a,n,x,y));let vx=(variant%2?-gx:-gy)*28+u*(1-node.amount),vy=(variant%2?-gy:gx)*28+v*(1-node.amount),speed=Math.hypot(vx,vy)||1;vx/=speed;vy/=speed;expected.push(x,y,0,0);x+=vx*n/420*1.3;y+=vy*n/420*1.3;if(x<0||y<0||x>=n||y>=n)break;}}
  assert.deepEqual(guidedPositions(node,n,native,density,packed),new Float32Array(expected));
 }
});

test('GPU bundle cache bounds memory and pins shared textures before eviction',async()=>{
 const {GpuBundleCache}=await import('./dist/gpu-cache.js?v=polymorphic-transform-1');
 const targets=new Set(),pins=new Map(),gpu={targets,pin(t){assert.ok(targets.has(t));pins.set(t,(pins.get(t)??0)+1);},unpin(t){const n=pins.get(t)-1;if(n)pins.set(t,n);else{pins.delete(t);targets.delete(t);}}};
 const a={n:2},b={n:2};targets.add(a);targets.add(b);const cache=new GpuBundleCache(gpu,128,2);
 cache.commit([['a',1,[a]],['b',2,[b]]]);assert.equal(cache.get('a'),1);
 cache.commit([['c',3,[b]]]);assert.equal(cache.get('b'),undefined);assert.equal(cache.get('c'),3);assert.ok(targets.has(b));assert.equal(pins.get(b),1);assert.equal(cache.diagnostics().bytes,128);
 cache.commit([['c',4,[b]]]);assert.equal(cache.get('c'),4);assert.ok(targets.has(b));
 const bad={n:2};assert.throws(()=>cache.commit([['bad',5,[bad]]]),/expired/);assert.equal(cache.get('c'),4);assert.equal(pins.get(b),1);
 const huge={n:100};targets.add(huge);cache.commit([['huge',6,[huge]]]);assert.equal(cache.get('huge'),undefined);assert.equal(cache.diagnostics().entries,2);assert.ok(!pins.has(huge));
 cache.clear();assert.equal(pins.size,0);assert.equal(cache.diagnostics().bytes,0);assert.equal(cache.diagnostics().entries,0);
});

test('mixed graph boundaries protect complete simulation inputs and stacks',async()=>{
 const {mixedGraphBoundaries}=await import('./dist/gpu-plan.js?v=polymorphic-transform-1');
 const source={kind:'source',genome:{effects:[]}},node=(method,a,b,extra={})=>({kind:'hybrid',method,a,b,stack:[],detail:.4,...extra});
 const nodes={a:source,b:source,shade:node('shade','a','b'),sensitive:node('guided','shade','b',{guideChannel:'edge'}),root:node('shade','sensitive','shade')};
 const graph={root:'root',nodes};assert.deepEqual([...mixedGraphBoundaries(graph,420)],['sensitive']);assert.equal(mixedGraphBoundaries(graph,96),null);
 assert.equal(mixedGraphBoundaries({...graph,root:'sensitive'},420),null);
 nodes.outer=node('coupled','sensitive','b',{guideChannel:'height'});nodes.root=node('shade','outer','shade');assert.deepEqual([...mixedGraphBoundaries(graph,420)],['outer']);
 nodes.root=node('shade','sensitive','shade',{stack:['guided'],guideChannel:'height'});assert.equal(mixedGraphBoundaries(graph,420),null);
 nodes.root=node('shade','sensitive','shade');nodes.sensitive={...nodes.sensitive,guideChannel:'height'};assert.equal(mixedGraphBoundaries(graph,420),null);
 nodes.sensitive=node('grow','shade','b',{structure:'physarum'});assert.deepEqual([...mixedGraphBoundaries(graph,420)],['sensitive']);
 nodes.root=node('shade','sensitive','sensitive');assert.deepEqual([...mixedGraphBoundaries(graph,420)],['sensitive']);
});
