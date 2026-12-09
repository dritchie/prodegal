import test from 'node:test';import assert from 'node:assert/strict';
import {renderPixels} from './dist/engine.js?v=polymorphic-transform-1';import {renderHybrid,evaluateGraph} from './dist/hybrid-renderer.js?v=polymorphic-transform-1';import {makeHybrid,METHODS} from './dist/hybrid-genome.js?v=polymorphic-transform-1';import {rng} from './dist/genetics.js?v=polymorphic-transform-1';import {field,context} from './dist/fields.js?v=polymorphic-transform-1';
const source=seed=>({version:2,seed,layers:[{field:{op:'shapes',shape:'star',profile:'bands',seed,scale:.9,detail:.6,bias:.3,warps:[{type:'wave',amount:.25,frequency:.7}]},mask:null,treatment:'contours',blend:'normal',opacity:1,palette:2,frequency:.8,light:.3}],effects:[],lineage:{kind:'discovery',parents:[]}});
test('native source fields match output resolution and simulations stay at 96',()=>{
 const g=source(1);g.layers[0].field={op:'mix',amount:.3,a:g.layers[0].field,b:{op:'reaction',seed:9,scale:.2,detail:.4,bias:.3}};
 const ch={};renderPixels(g,320,()=>{},ch,{nativeResolution:true});assert.equal(ch.context.n,320);assert.equal(ch.context.simN,96);assert.equal(ch.height.length,320*320);assert.equal(ch.context.cache.size,0);
 const simulation=[...ch.context.simCache.values()][0];assert.equal(simulation.field.length,96*96);
 const ctx=context(192);field(g.layers[0].field,ctx);assert.deepEqual(simulation.field,[...ctx.simCache.values()][0].field);
});
test('hybrid preview parents use display-resolution fields without contaminating caches',()=>{
 const a=source(11),b=source(12),g=makeHybrid(a,b,'mask',rng(3)),root=g.graph.nodes[g.graph.root],parent={...g,graph:{...g.graph,root:root.a}},n=256;
 const preview=evaluateGraph(parent,n).color.slice(),native=evaluateGraph(parent,n,()=>{},{nativeResolution:true}),direct=renderPixels(g.graph.nodes[root.a].genome,n,()=>{},null,{nativeResolution:true,referenceSize:420});
 for(let i=0;i<n*n;i++)for(let c=0;c<3;c++)assert.ok(Math.abs(native.color[i*3+c]-direct[i*4+c]/255)<1e-7);
 assert.deepEqual(native.color,preview);assert.deepEqual(evaluateGraph(parent,n).color,preview);
 const output=renderHybrid(g,n,()=>{},{nativeResolution:true});assert.equal(output.length,n*n*4);assert.equal(renderHybrid(g,n).length,output.length);assert.deepEqual(output,renderHybrid(g,n,()=>{},{nativeResolution:true}));
});
test('detail and export resolutions traverse a shared-parent hybrid graph natively',()=>{
 const a=source(21),b=source(22),first=makeHybrid(a,b,'mask',rng(7)),g=makeHybrid(first,a,'relief',rng(8));
 for(const n of [900,1600]){const events=[],pixels=renderHybrid(g,n,m=>events.push(m),{nativeResolution:true});assert.equal(pixels.length,n*n*4);assert.ok(events.some(m=>m.includes(`${n} × ${n}`)));assert.equal(events.filter(m=>m.startsWith('Rendering parent')).length,3);assert.ok(new Set(pixels).size>30);}
});

test('every hybrid operator supports native-resolution bundles',()=>{for(const method of Object.keys(METHODS)){const g=makeHybrid(source(51),source(52),method,rng(63)),bundle=evaluateGraph(g,96,()=>{},{nativeResolution:true});assert.equal(bundle.n,96);assert.ok(bundle.nativeResolution);assert.ok(bundle.color.every(Number.isFinite),method);assert.ok(bundle.height.every(Number.isFinite),method);}});


for(const seed of [61264839,615889054])test(`saved fracture artwork ${seed} retains preview regions, widths and lighting at 900 and 1600`,async()=>{
 const {readFile}=await import('node:fs/promises');
 const g=JSON.parse(await readFile(new URL(`./fixtures/fracture-${seed}.json`,import.meta.url),'utf8'));
 const preview=renderPixels(g,420),reference=420;
 for(const n of [900,1600]){
  const pixels=renderPixels(g,n,()=>{},null,{nativeResolution:true});let squared=0,absolute=0;
  // Compare the actual final RGB image at a common display size. Dimension
  // checks alone missed a regression that merged 97% of this image's regions.
  for(let y=0;y<reference;y++)for(let x=0;x<reference;x++)for(let c=0;c<3;c++){
   let sum=0,count=0;
   for(let yy=Math.floor(y*n/reference);yy<Math.floor((y+1)*n/reference);yy++)for(let xx=Math.floor(x*n/reference);xx<Math.floor((x+1)*n/reference);xx++){sum+=pixels[(yy*n+xx)*4+c];count++;}
   const d=(sum/count-preview[(y*reference+x)*4+c])/255;squared+=d*d;absolute+=Math.abs(d);
  }
  const samples=reference*reference*3;
  assert.ok(Math.sqrt(squared/samples)<.035,`${n}px structure/lighting differs from preview`);
  assert.ok(absolute/samples<.018,`${n}px colors differ from preview`);
 }
});
