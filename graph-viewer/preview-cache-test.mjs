import test from 'node:test';import assert from 'node:assert/strict';
import {PreviewContextCache} from './preview-cache.js';
import {renderPreview,renderPreviewAsync,clearPreviewCache,previewDiagnostics} from './dist/preview.js';
import {buildGraph} from './graph.js';import {examples} from './examples.js';
test('shared scalar contexts preserve previews across siblings, edits and backend changes',async()=>{
 clearPreviewCache();const model=buildGraph(examples[0].program);
 for(const node of model.nodes){if(node.preview.type==='program')continue;assert.deepEqual(await renderPreviewAsync(node.preview,48,{renderer:'cpu'}),renderPreview(node.preview,48),node.label);}
 assert(previewDiagnostics().fields.hits>0);
 const expr={op:'waves',seed:2,scale:.2,detail:.5,bias:.4},descriptor={type:'field',expr};const before=await renderPreviewAsync(descriptor,48,{renderer:'cpu'});expr.seed=3;
 const after=await renderPreviewAsync(descriptor,48,{renderer:'cpu'});assert.deepEqual(after,renderPreview(descriptor,48));assert.notDeepEqual(after,before);
 assert.deepEqual(await renderPreviewAsync(descriptor,37,{renderer:'auto'}),renderPreview(descriptor,37));
});
test('bound height/normal previews match full parents and same-ID parent edits invalidate',async()=>{
 const a=structuredClone(examples[0].program),b=structuredClone(examples[2].program);
 for(const key of ['height','normalX','normalY','edge','orientation','chemA']){
  const d={type:'field',expr:{op:'channel',parent:'a',channel:key},binding:{a,b}};
  for(const renderer of ['cpu','auto'])assert.deepEqual(await renderPreviewAsync(d,48,{renderer}),renderPreview(d,48),key);
 }
 const d={type:'field',expr:{op:'channel',parent:'a',channel:'height'},binding:{a,b}};await renderPreviewAsync(d,48,{renderer:'cpu'});a.layers[0].field={op:'constant',value:.2};assert.deepEqual(await renderPreviewAsync(d,48,{renderer:'cpu'}),renderPreview(d,48));
});
test('cache accounts shared buffers once and evicts oversized contexts',()=>{
 const cache=new PreviewContextCache(n=>({n,cache:new Map()}),4096,2),a=cache.get(2,'cpu');const values=new Float32Array(256);a.cache.set('x',values);a.cache.set('y',values);cache.trim();assert(cache.bytes<2048);
 cache.get(3,'cpu');cache.get(4,'cpu');cache.trim();assert.equal(cache.entries.size,2);
 const huge=cache.get(5,'cpu');huge.cache.set('large',new Float32Array(2048));cache.trim();assert.equal(cache.entries.size,0);assert.equal(cache.bytes,0);
});
test('height previews do not evaluate an unused bound parent',async()=>{
 const a=examples[0].program,expr={op:'channel',parent:'a',channel:'height'};
 const expected=renderPreview({type:'field',expr,binding:{a,b:a}},48);
 for(const renderer of ['cpu','auto'])assert.deepEqual(await renderPreviewAsync({type:'field',expr,binding:{a,b:{version:99,seed:1}}},48,{renderer}),expected);
});
test('reaction channel previews reuse the requested simulation rather than a prior sibling',async()=>{
 clearPreviewCache();for(const seed of [71,72])for(const output of ['chemA','chemB']){const d={type:'field',expr:{op:'reaction',seed,scale:.2,detail:.3,bias:.4},output};assert.deepEqual(await renderPreviewAsync(d,32,{renderer:'cpu'}),renderPreview(d,32));}
});
