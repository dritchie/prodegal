import test from 'node:test';
import assert from 'node:assert/strict';
import {coordinateMapper,activeCoordinateWarps} from './dist/coordinate-warps.js?v=gallery-reuse-1';
import {context,field,particleField} from './dist/fields.js?v=gallery-reuse-1';
import {withRetainedFields,previewRetentionEnabled,retainTexture,retainedTexture,retainedBundle,finishPreviewTransaction,retainedAuditDiagnostics,configurePreviewRetention} from './dist/gpu-preview-cache.js?v=gallery-reuse-1';
import {pruneDiscovery} from './dist/discovery-pruning.js?v=gallery-reuse-1';

test('disabled coordinate warps never evaluate expensive inputs or admit a fourth warp',()=>{
 const fail=()=>{throw Error('unused dependency evaluated');};
 const warps=[{type:'flow',amount:0,flow:{}},{type:'displace',amount:0,driver:{}},{type:'curl',amount:-1,driver:{}},{type:'bend',amount:1}];
 assert.deepEqual(activeCoordinateWarps(warps),[]);
 assert.deepEqual(coordinateMapper(warps,{scalar:fail,velocity:fail,noise:fail})(.17,.29),[.17,.29]);
 assert.equal(activeCoordinateWarps([{type:'bend'}]).length,1);
});
test('particle sampling reuses values, keys edits separately, and preserves fixed-resolution output',()=>{
 const ctx=context(420),a={op:'constant',value:.2},b={op:'constant',value:.7};
 const first=particleField(a,ctx,true);
 assert.strictEqual(particleField(structuredClone(a),ctx,true),first);
 assert.deepEqual(first,field(a,{...context(192),simCache:ctx.simCache}));
 assert.notDeepEqual(particleField(b,ctx,true),first);
 assert.equal(first.length,192*192);
});
test('audit retention is bounded, excludes full pipeline bundles, and releases pins on failure',async()=>{
 const pins=new Map(),gpu={targets:new Set(),pin:t=>pins.set(t,(pins.get(t)??0)+1),unpin:t=>pins.set(t,pins.get(t)-1)};
 configurePreviewRetention(false);
 await assert.rejects(withRetainedFields(async()=>{
  assert.equal(previewRetentionEnabled('field'),true);assert.equal(previewRetentionEnabled(),false);
  for(let i=0;i<140;i++){const t={n:420,scalar:true};gpu.targets.add(t);retainTexture(gpu,String(i),t);finishPreviewTransaction(gpu);}
  assert.ok(retainedAuditDiagnostics().bytes<=48*1024*1024);assert.ok(retainedAuditDiagnostics().entries<=128);
  assert.equal(retainedBundle(gpu,'139'),undefined);
  assert.ok(retainedTexture(gpu,'139'));finishPreviewTransaction(gpu);
  await withRetainedFields(async()=>assert.equal(previewRetentionEnabled('field'),true));
  throw Error('cancelled audit');
 }),/cancelled audit/);
 assert.equal(previewRetentionEnabled('field'),false);assert.equal(retainedAuditDiagnostics().bytes,0);
 assert.ok([...pins.values()].every(n=>n===0));
 configurePreviewRetention(true);await withRetainedFields(async()=>assert.equal(previewRetentionEnabled(),true));assert.equal(previewRetentionEnabled(),true);configurePreviewRetention(false);
});
test('pruning reports the accepted audit without rendering it again',async()=>{
 const g={version:2,fieldFormat:'literal-v1',seed:42,layers:[{field:{op:'constant',value:.5},treatment:'applyPalette',palette:0,opacity:1,blend:'normal'}],effects:[]};let draws=0;
 const result=await pruneDiscovery(g,{render:async()=>{draws++;return new Uint8ClampedArray([20,20,20,255]);}});
 assert.equal(result.checks,0);assert.equal(draws,1);assert.equal(result.difference,0);
});
