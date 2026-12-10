import test from 'node:test';import assert from 'node:assert/strict';
import {configurePreviewRetention,previewCache,retainTexture,retainedTexture,finishPreviewTransaction,clearRetainedPreviews} from '../art-gallery/dist/gpu-preview-cache.js?v=warp-distance-1';
test('preview retention is opt-in and leased textures survive eviction until the render finishes',()=>{
 const gpu={targets:new Set(),pins:new Map(),pin(t){this.pins.set(t,(this.pins.get(t)??0)+1);},unpin(t){const count=this.pins.get(t)-1;if(count)this.pins.set(t,count);else{this.pins.delete(t);this.targets.delete(t);}}};
 const a={n:2,scalar:true},b={n:2,scalar:true};gpu.targets.add(a);gpu.targets.add(b);
 configurePreviewRetention(false);retainTexture(gpu,'a',a);assert.equal(gpu.pins.size,0);
 configurePreviewRetention(true);previewCache(gpu).maxEntries=1;retainTexture(gpu,'a',a);retainTexture(gpu,'b',b);
 assert(gpu.targets.has(a),'evicted in-flight result must remain alive');assert.equal(retainedTexture(gpu,'b'),b);
 finishPreviewTransaction(gpu);assert(!gpu.targets.has(a));assert(gpu.targets.has(b));assert.equal(gpu.pins.get(b),1);
 clearRetainedPreviews(gpu);assert.equal(gpu.targets.size,0);configurePreviewRetention(false);
});
