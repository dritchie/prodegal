import test from 'node:test';import assert from 'node:assert/strict';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
import {isVectorExpression} from './dist/expression-types.js';
import {validateComposition} from './dist/composition-schema.js';
import {field,getFlow,context} from './dist/fields.js';
import {renderPixels} from './dist/engine.js';
import {buildGraph} from '../graph-viewer/graph.js';
import {parameterRows} from '../graph-viewer/inspector.js';
const scalar={op:'waves',seed:3,scale:.4,detail:.5,bias:.5},a={op:'curl',field:scalar,amount:.7},b={op:'gradient',field:scalar,amount:.3};
const program=flow=>({version:2,seed:1,layers:[{field:{op:'advect',a:scalar,amount:.5,flow},treatment:'applyPalette',palette:7,opacity:1,blend:'normal'}],effects:[]});
test('Add has literal scalar and componentwise vector semantics',()=>{
 assert(field({op:'add',a:{op:'constant',value:2},b:{op:'constant',value:-.5}},context(24)).every(v=>v===1.5));
 const x=getFlow(a,context(24)),y=getFlow(b,context(24)),sum=getFlow({op:'add',a,b},context(24));
 for(const k of ['u','v'])assert.deepEqual(sum[k],Float32Array.from(x[k],(v,i)=>v+y[k][i]));
 assert(isVectorExpression({op:'add',a,b}));assert(!isVectorExpression({op:'add',a:scalar,b:scalar}));
 assert.throws(()=>validateComposition({op:'add',a,b:scalar}),/matching types/);
});
test('Mix interpolates vectors and preserves legacy defaults on migration',()=>{
 const x=getFlow(a,context(24)),y=getFlow(b,context(24));
 for(const amount of [0,.25,.5,1]){const mixed=getFlow({op:'mix',a,b,amount},context(24));for(const k of ['u','v'])assert.deepEqual(mixed[k],Float32Array.from(x[k],(v,i)=>v*(1-amount)+y[k][i]*amount));}
 assert.deepEqual(getFlow({op:'mix',a,b},context(24)),getFlow({op:'mix',a,b,amount:.5},context(24)));
 for(const op of ['vectorAdd','vectorMix'])for(const amount of [undefined,0,.3,1]){
  const old={op,a,b,...(amount===undefined?{}:{amount})},saved=encodePrograms(program(old)),decoded=decodePrograms(saved),flow=decoded.layers[0].field.flow;
  assert.equal(flow.op,op==='vectorAdd'?'add':'mix');assert(!JSON.stringify(saved).includes(op));assert.deepEqual(getFlow(flow,context(24)),getFlow(old,context(24)));assert.deepEqual(renderPixels(saved,32),renderPixels(program(old),32));assert.equal(encodePrograms(saved),saved);
 }
});
test('Fluid velocity stays typed through nested Add, Mix and Transform',()=>{
 const fluid={op:'fluid',seed:3,scale:.4,detail:.5,bias:.2},old={op:'vectorMix',a:{op:'vectorAdd',a:fluid,b},b:{op:'vectorTransform',a:fluid,symmetry:{mode:'mirrorX'}}};
 const decoded=decodePrograms(encodePrograms(program(old))),flow=decoded.layers[0].field.flow;
 assert(isVectorExpression(flow));assert(isVectorExpression(flow.a));assert.deepEqual(getFlow(flow,context(24)),getFlow(old,context(24)));validateComposition(decoded);
});
test('viewer uses Add and Mix with typed input roles and ordinary controls',()=>{
 for(const op of ['vectorAdd','vectorMix']){const model=buildGraph(program({op,a,b,amount:.25})),node=model.nodes.find(n=>n.op===(op==='vectorAdd'?'add':'mix'));
  assert.equal(node.label,op==='vectorAdd'?'Add':'Mix');assert(node.outputs.includes('velocity'));assert(model.edges.filter(e=>e.target===node.id).every(e=>e.output==='velocity'));
  const rows=parameterRows(node,model,[]);assert.equal(rows[0].label,'Base velocity');assert.equal(rows[1].label,op==='vectorAdd'?'Added velocity':'Blended velocity');assert.equal(rows.length,op==='vectorAdd'?2:3);
 }
});
