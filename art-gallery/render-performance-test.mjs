import test from 'node:test';
import assert from 'node:assert/strict';
import {context,field,getFlow} from './dist/fields.js?v=polymorphic-transform-1';
import {renderPixels} from './dist/engine.js?v=polymorphic-transform-1';
import {evaluateGraph,evaluateRoot,renderHybrid,auditHybrid,chooseAudited} from './dist/hybrid-renderer.js?v=polymorphic-transform-1';
import {makeHybrid} from './dist/hybrid-genome.js?v=polymorphic-transform-1';
import {rng} from './dist/genetics.js?v=polymorphic-transform-1';
const source=seed=>({version:2,seed,layers:[{field:{op:'reaction',seed,scale:.3,detail:.4,bias:.2},mask:null,treatment:'relief',blend:'normal',opacity:1,palette:2,frequency:.4,light:.3}],effects:[],lineage:{kind:'discovery',parents:[]}});
test('simulation reuse crosses source render sizes without changing pixels or native fields',()=>{
 const g=source(8301),a={},b={};const first=renderPixels(g,64,()=>{},a);
 renderPixels(g,128,()=>{},b,{nativeResolution:true});
 assert.equal([...a.context.simCache.values()][0],[...b.context.simCache.values()][0]);
 assert.deepEqual(first,renderPixels(g,64));
 const changed=context();field({...g.layers[0].field,bias:.9},changed);
 assert.notEqual([...a.context.simCache.values()][0],[...changed.simCache.values()][0]);
});
test('cached symmetric flow is not transformed again and unrelated contexts stay empty',()=>{
 const node={op:'fluid',seed:8303,scale:.2,detail:.1,bias:.4,symmetry:{mode:'mirrorX',variation:'shared'}};
 const a=context(),b=context(),f=getFlow(node,a),copy=f.u.slice();
 assert.equal(b.simCache.size,0);assert.equal(getFlow(node,b),f);assert.deepEqual(f.u,copy);
});
test('previews evaluate at requested graph size and keep reference and native caches isolated',()=>{
 const g=makeHybrid(source(8401),source(8402),'mask',rng(8403)),n=64;
 const bundle=evaluateGraph(g,n),expected=new Uint8ClampedArray(n*n*4);
 for(let i=0;i<n*n;i++){for(let c=0;c<3;c++)expected[i*4+c]=Math.max(0,Math.min(1,bundle.color[i*3+c]))*255;expected[i*4+3]=255;}
 assert.deepEqual(renderHybrid(g,n),expected);
 assert.notDeepEqual(renderHybrid(g,n,()=>{},{referencePreview:true}),expected);
 renderHybrid(g,n,()=>{},{nativeResolution:true});assert.deepEqual(renderHybrid(g,n),expected);
});
test('scoring reuses the same ordinary audit output and keeps audit metadata serializable',()=>{
 const g=makeHybrid(source(8501),source(8502),'coupled',rng(8503));
 const output=evaluateRoot(g),expected=auditHybrid(g,output);
 assert.deepEqual(auditHybrid(g),expected);
 const [selected]=chooseAudited([[g]]);assert.deepEqual(selected.audit,expected);
 assert.deepEqual(JSON.parse(JSON.stringify(selected)),selected);
 assert.equal('color' in selected.audit,false);
});
test('simulation cache evicts old entries without changing recomputed results',()=>{
 const ctx=()=>({...context(8),simN:8});
 const node={op:'fluid',seed:8900,scale:.2,detail:.1,bias:.4};
 const original=getFlow(node,ctx());
 for(let i=1;i<=33;i++)getFlow({...node,seed:node.seed+i},ctx());
 const again=getFlow(node,ctx());assert.notEqual(again,original);assert.deepEqual(again,original);
});
