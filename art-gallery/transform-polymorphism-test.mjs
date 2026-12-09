import test from 'node:test';import assert from 'node:assert/strict';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
import {isVectorExpression} from './dist/expression-types.js?v=polymorphic-transform-1';
import {field,getFlow,context} from './dist/fields.js';
import {transformVectors,transformScalar} from './dist/spatial.js';
import {buildGraph} from '../graph-viewer/graph.js';
const scalar={op:'waves',seed:3,scale:.4,detail:.5,bias:.5},velocity={op:'curl',field:scalar,amount:.7},symmetry={mode:'mirrorX'};
test('Transform preserves scalar and velocity semantics, including vector direction',()=>{
 const ctx=context(24),source=getFlow(velocity,ctx),expected=transformVectors(source.u,source.v,source.n,symmetry);
 assert.deepEqual(getFlow({op:'transform',a:velocity,symmetry},ctx),{n:source.n,...expected});
 assert.deepEqual(getFlow({op:'vectorTransform',a:velocity,symmetry},context(24)),{n:source.n,...expected});
 assert.deepEqual(field({op:'transform',a:scalar,symmetry},context(24)),field({op:'symmetry',a:scalar,symmetry},context(24)));
 assert(isVectorExpression({op:'transform',a:{op:'transform',a:velocity,symmetry},symmetry}));
 assert(!isVectorExpression({op:'transform',a:scalar,symmetry}));
});
test('legacy Vector Transform saves as Transform and preserves Fluid velocity selection',()=>{
 const fluid={op:'fluid',seed:3,scale:.4,detail:.5,bias:.2};
 for(const a of [velocity,fluid]){
 const old={op:'advect',amount:.5,a:scalar,flow:{op:'vectorTransform',a,symmetry}},saved=encodePrograms(old),decoded=decodePrograms(saved);
 assert(!JSON.stringify(saved).includes('vectorTransform'));assert.equal(decoded.flow.op,'transform');assert(isVectorExpression(decoded.flow));
 assert.deepEqual(getFlow(decoded.flow,context(24)),getFlow(old.flow,context(24)));
 assert.deepEqual(decodePrograms(encodePrograms(decoded)),decoded);
 }
});
test('the viewer shows one Transform operation with a velocity input and output',()=>{
 const program={version:2,seed:1,layers:[{field:{op:'advect',a:scalar,amount:.5,flow:{op:'transform',a:velocity,symmetry}},treatment:'applyPalette',palette:7,opacity:1,blend:'normal'}],effects:[]};
 const model=buildGraph(program),node=model.nodes.find(n=>n.op==='transform');
 assert.equal(node.label,'Transform');assert(node.outputs.includes('velocity'));assert(model.edges.some(e=>e.target===node.id&&e.output==='velocity'));
});
