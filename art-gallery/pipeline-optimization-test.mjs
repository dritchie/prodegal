import test from 'node:test';
import assert from 'node:assert/strict';
import {applyImagePipeline} from './dist/engine.js?v=polymorphic-transform-1';
import {pipelineDemands,geometryNeedsParents} from './dist/pipeline-demand.js?v=polymorphic-transform-1';
import {evaluateArtwork,evaluateArtworkChannel} from './dist/hybrid-renderer.js?v=polymorphic-transform-1';
import {makeHybrid} from './dist/hybrid-genome.js?v=polymorphic-transform-1';
import {rng} from './dist/genetics.js?v=polymorphic-transform-1';
import {prepareSpatial,resampleSpatial} from './dist/spatial-transforms.js?v=polymorphic-transform-1';
const leaf=seed=>({op:'waves',seed,scale:.37,detail:.6,bias:.4});
const source=seed=>({version:2,seed,layers:[{field:leaf(seed),treatment:'contours',palette:seed%5,opacity:1,blend:'normal',frequency:.5,light:.3}],effects:[],lineage:{kind:'discovery',parents:[]}});
const bend={op:'deform',warps:[{type:'bend',amount:.4}]};
test('selective stages preserve color without touching unused bundle channels',()=>{
 const n=24,color=Float32Array.from({length:n*n*3},(_,i)=>(i%53)/53),height=new Float32Array(n*n).fill(.4),b={n,color,height};
 const stages=[bend,{op:'glaze',mask:{op:'channel',parent:'self',channel:'edge'}},{op:'relief'}];
 const expected=applyImagePipeline(b,stages).color;
 Object.defineProperty(b,'u',{enumerable:true,get(){throw new Error('Unused velocity was evaluated');}});
 assert.deepEqual(applyImagePipeline(b,stages,0,null,['color']).color,expected);
 assert.deepEqual([...pipelineDemands(stages)[0]].sort(),['color','height']);
});
test('spatial sampling shares a coordinate plan across independent channels',()=>{
 let calls=0;const n=17,map=(u,v)=>{calls++;return [u+v*v*.2,v];},a=Float32Array.from({length:n*n},(_,i)=>i/(n*n));
 const plan=prepareSpatial(n,{boundary:'mirror'},map),count=calls;
 const x=resampleSpatial(a,n,{boundary:'mirror'},1,map,plan);resampleSpatial(a,n,{boundary:'mirror'},1,map,plan);assert.equal(calls,count);
 assert.deepEqual(x,resampleSpatial(a,n,{boundary:'mirror'},1,map));
});
test('height-only references match complete source and hybrid geometry',()=>{
 for(const nativeResolution of [false,true]){const s=source(3);s.layers[0].pipeline=[{op:'glaze'},bend];s.pipeline=[bend,{op:'relief'}];assert.deepEqual(evaluateArtworkChannel(s,'height',32,{nativeResolution}),evaluateArtwork(s,32,{nativeResolution}).height);}
 for(const method of ['shade','guided','effects','iridescent','multiscale']){const g=makeHybrid(source(3),source(5),method,rng(55)),root=g.graph.nodes[g.graph.root];root.stack=[];root.pipeline=[bend,{op:'glaze'}];assert.deepEqual(evaluateArtworkChannel(g,'height',32),evaluateArtwork(g,32).height,method);}
});
test('height-only references retain parent dependencies and fall back when needed',()=>{
 const stages=[{op:'deform',warps:[{type:'displace',amount:.3,driver:{op:'channel',parent:'a',channel:'density'}}]}];assert.equal(geometryNeedsParents(stages),true);
 const s=source(3);s.pipeline=stages;assert.deepEqual(evaluateArtworkChannel(s,'height',32),evaluateArtwork(s,32).height);
});
