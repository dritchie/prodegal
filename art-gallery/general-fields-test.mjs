import test from 'node:test';
import assert from 'node:assert/strict';
import {field,context} from './dist/fields.js';
import {maskField} from './dist/hybrid-renderer.js';
import {encodePrograms,decodePrograms,shapeFromCoverage} from './dist/program-format.js';
import {compositionMask} from './dist/materials.js';
import {normalizeGrid} from './dist/resolution.js';
import {buildGraph} from '../graph-viewer/graph.js';
const constant=value=>({op:'constant',value});
const base={version:2,seed:1,effects:[],layers:[{treatment:'applyPalette',field:constant(.2),palette:0,frequency:.2,light:.4,opacity:1,blend:'normal'}]};
test('literal Multiply and Linear Remap do not normalize or clamp',()=>{
 assert.equal(field({op:'multiply',a:constant(.2),b:constant(.3)},context(4))[0],Math.fround(Math.fround(.2)*Math.fround(.3)));
 const remap={op:'linearRemap',a:constant(2),inputMin:0,inputMax:1,outputMin:.2,outputMax:1.6};assert.equal(field(remap,context(4))[0],3);
 assert.throws(()=>field({...remap,inputMax:0},context(4)),/nonzero/);
 assert.equal(field({op:'normalize',a:constant(2)},context(4))[0],.5);
 const a={n:2,height:new Float32Array(4).fill(.2)},b={n:2,height:new Float32Array(4).fill(.3)};
 assert.equal(maskField({op:'multiply',a:{op:'channel',parent:'a',channel:'height'},b:{op:'channel',parent:'b',channel:'height'}},a,b)[0],Math.fround(Math.fround(.2)*Math.fround(.3)));
});
test('legacy scalar modulation expands once; literal and hybrid expressions remain distinct',()=>{
 const old={...base,layers:[{...base.layers[0],field:{op:'multiply',a:{op:'radial',scale:4},b:{op:'radial',scale:7}}}]};
 const next=encodePrograms(old),expr=next.layers[0].image.field;assert.equal(expr.op,'normalize');assert.equal(expr.a.op,'multiply');assert.equal(expr.a.b.op,'linearRemap');assert.equal(encodePrograms(next),next);
 const ctx=context(32),a=field(old.layers[0].field.a,ctx),b=field(old.layers[0].field.b,ctx),expected=normalizeGrid(Float32Array.from(a,(v,i)=>v*(.2+b[i]*1.4)),32),actual=field(expr,context(32));
 assert(Math.max(...actual.map((v,i)=>Math.abs(v-expected[i])))<1e-6);
 const modern=encodePrograms({...old,fieldFormat:'literal-v1'});assert.equal(modern.layers[0].image.field.op,'multiply');
 const hybrid={version:3,graph:{root:'r',nodes:{r:{kind:'hybrid',mask:{op:'multiply',a:constant(.2),b:constant(.3)}}}}};
 const migrated=decodePrograms(hybrid).graph.nodes.r.mask;assert.equal(migrated.op,'normalize');assert.equal(migrated.a.op,'multiply');assert.equal(migrated.a.b.op,'constant');
});
test('Shapes reproduces all old spatial patterns and is classified as a generator',()=>{
 for(const mode of ['island','void','diagonal','clusters']){
  const c={mode,x:.3,y:.6,radius:.23,softness:.08,strength:.75,angle:.7},expr=shapeFromCoverage(c),n=24,values=field(expr,context(n));
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)assert.equal(values[y*n+x],Math.fround(compositionMask(c,x/n,y/n)));
  const graph=buildGraph({...base,composition:c,layers:[{...base.layers[0],mask:constant(.6),symmetry:{mode:'mirrorX'}}]});
  assert(graph.nodes.some(n=>n.op==='shapes'&&n.kind==='generator'));assert(graph.nodes.some(n=>n.op==='transform'));assert(graph.nodes.some(n=>n.op==='linearRemap'));assert(graph.nodes.some(n=>n.op==='multiply'));
  assert(!graph.nodes.some(n=>['coverageMask','multiplyMasks','remapMask'].includes(n.op)));
  const saved=encodePrograms({...base,composition:c});assert(!JSON.stringify(saved).includes('coverageMask'));assert.deepEqual(decodePrograms(saved).composition,c);
 }
});
