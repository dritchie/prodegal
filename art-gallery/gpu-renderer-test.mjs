import test from 'node:test';
import assert from 'node:assert/strict';
import {configureGpu,gpuDiagnostics} from './dist/gpu.js?v=gpu-4e';
import {gpuShade,gpuPostprocess} from './dist/gpu-rendering.js?v=gpu-4e';
import {prepareGpuSimulations} from './dist/gpu-prepare.js?v=gpu-4e';
import {renderPixels} from './dist/engine.js?v=gpu-4e';
import {renderHybrid,renderHybridAsync,chooseAudited,chooseAuditedAsync,evaluateGraphAsync} from './dist/hybrid-renderer.js?v=gpu-4e';
import {makeHybrid} from './dist/hybrid-genome.js?v=gpu-4e';
import {rng} from './dist/genetics.js?v=gpu-4e';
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
