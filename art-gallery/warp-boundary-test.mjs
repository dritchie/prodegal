import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,sampleBoundary,normalize} from './dist/simulation.js';
import {field,context} from './dist/fields.js';
import {maskField} from './dist/hybrid-renderer.js';
import {parameterRows} from '../graph-viewer/inspector.js';
test('mirror sampling removes opposite-edge jumps, including offset driver samples',()=>{
 const n=16,a=Float32Array.from({length:n*n},(_,i)=>(i%n)/(n-1));
 for(const x of [-40.3,-.2,0,15,15.8,40.3])assert.equal(sampleBoundary(a,n,x,7,'repeat'),sample(a,n,x,7));
 assert.equal(sampleBoundary(a,n,-.2,7),0);assert.equal(sampleBoundary(a,n,15.8,7),1);
 assert.equal(sampleBoundary(a,n,-20,7,'clamp'),0);assert.equal(sampleBoundary(a,n,40,7,'clamp'),1);
 assert(Math.abs(sampleBoundary(a,n,15.9,7)-sampleBoundary(a,n,16.1,7))<.02);
 assert(Math.abs(sample(a,n,15,7)-sample(a,n,16,7))>.9);
});
test('Warp applies its boundary mode to both the source and displacement lookup',()=>{
 const n=24,a={op:'waves',seed:3,scale:.3,detail:.4,bias:.5},b={op:'waves',seed:8,scale:.2,detail:.7,bias:.5};
 for(const boundary of ['mirror','repeat','clamp']){
  const node={op:'warp',a,b,amount:.8,boundary},ctx=context(n),src=field(a,ctx),driver=field(b,ctx);
  const expected=Float32Array.from(src,(_,i)=>{const x=i%n,y=Math.floor(i/n),dx=(driver[i]-.5)*n*.8*.65,dy=(sampleBoundary(driver,n,x+13/192*n,y+7/192*n,boundary)-.5)*n*.8*.65;return sampleBoundary(src,n,x+dx,y+dy,boundary)});
  assert.deepEqual(field(node,ctx),normalize(expected),boundary);
 }
 assert.deepEqual(field({op:'warp',a,b,amount:.8},context(n)),field({op:'warp',a,b,amount:.8,boundary:'mirror'},context(n)));
});
test('hybrid mask Warp mirrors by default and exposes the boundary mode',()=>{
 const n=8,h=Float32Array.from({length:n*n},(_,i)=>(i%n)/(n-1)),bundle={n,height:h},expr={op:'warp',amount:1,a:{op:'channel',parent:'a',channel:'height'},b:{op:'channel',parent:'b',channel:'height'}};
 assert.deepEqual(maskField(expr,bundle,bundle),maskField({...expr,boundary:'mirror'},bundle,bundle));
 assert.notDeepEqual(maskField(expr,bundle,bundle),maskField({...expr,boundary:'repeat'},bundle,bundle));
 const node={id:'warp',op:'warp',params:{amount:.5},inputs:[],preview:{type:'field'}};
 assert(parameterRows(node,{nodes:[node],edges:[]},[]).some(r=>r.label==='Boundary'&&r.value==='Mirror'));
});
