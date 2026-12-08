import test from 'node:test';import assert from 'node:assert/strict';
import {fluidSettings,migrateFluid,encodeFluid} from './dist/fluid-format.js';
import {fluid,fluidInitial} from './dist/simulation.js';
import {field,context,getFlow} from './dist/fields.js';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
import {examples} from '../graph-viewer/examples.js';import {buildGraph} from '../graph-viewer/graph.js';import {parameterRows} from '../graph-viewer/inspector.js';
test('legacy Fluid values and every output threshold migrate exactly',()=>{
 for(const bias of [0,.339999,.34,.669999,.67,1]){
  const old={op:'fluid',seed:29,scale:.37,detail:.42,bias},next=migrateFluid(old);
  assert.equal(next.dyeFrequencyX,12+old.scale*30);assert.equal(next.dyeFrequencyY,8+bias*20);assert.equal(next.viscosity,.015+bias*.06);assert.equal(next.vortexCount,5+Math.floor(old.detail*8));assert.equal(next.output,bias<.34?'dye':bias<.67?'vorticity':'speed');
  assert.deepEqual(fluidInitial(16,next),fluidInitial(16,old));assert.deepEqual(fluid(16,next),fluid(16,old));assert.equal(migrateFluid(next),next);
 }
});
test('dye, viscosity, and output controls are independent',()=>{
 const base=migrateFluid({op:'fluid',seed:29,scale:.37,detail:.42,bias:.5}),a=fluid(16,base);
 for(const key of ['dyeFrequencyX','dyeFrequencyY']){const b=fluid(16,{...base,[key]:base[key]+9});assert.deepEqual(b.u,a.u);assert.deepEqual(b.v,a.v);assert.notDeepEqual(b.dye,a.dye);}
 const thick=fluid(16,{...base,viscosity:.2});assert.notDeepEqual(thick.u,a.u);assert.deepEqual(fluidInitial(16,{...base,viscosity:.2}),fluidInitial(16,base));
 for(const output of ['dye','vorticity','speed'])assert.deepEqual(fluid(16,{...base,output}),a);
 const ctx=context(16);ctx.simN=16;const outputs=['dye','vorticity','speed'].map(output=>field({...base,output},ctx));assert.notDeepEqual(outputs[0],outputs[1]);assert.notDeepEqual(outputs[1],outputs[2]);
 const explicit=migrateFluid({...base,bias:1,viscosity:0,dyeFrequencyX:0,dyeFrequencyY:0,output:'dye'});assert.equal(explicit.viscosity,0);assert.equal(explicit.output,'dye');assert.equal(explicit.dyeFrequencyY,0);
});
test('saved recipes and inspector expose explicit controls without the old coupled fields',()=>{
 const original=examples.find(e=>e.name==='Fluid dye').program,next=encodePrograms(original);assert.equal(encodePrograms(next),next);
 const m=buildGraph(next),node=m.nodes.find(n=>n.op==='fluid'),rows=parameterRows(node,m,[]);
 for(const label of ['Seed','Vortex count','Horizontal dye frequency','Vertical dye frequency','Viscosity','Iterations','Time step','Minimum vortex radius'])assert(rows.some(r=>r.label===label));assert(!rows.some(r=>['Scale','Detail','Bias','Output'].includes(r.label)));
 for(const key of ['bias','detail','scale'])assert(!(key in decodePrograms(next).layers[0].field));
});

test('each consumer carries a typed channel reference, with no output setting on Fluid',()=>{
 const old={op:'fluid',seed:29,scale:.37,detail:.42,bias:.8},scalar=encodeFluid({field:old}),vector=encodeFluid({flow:old});
 assert.equal(scalar.field.op,'fluidChannel');assert.equal(scalar.field.channel,'speed');assert(!('output'in scalar.field.source));assert.equal(vector.flow.channel,'velocity');
 assert.deepEqual(migrateFluid(scalar).field,migrateFluid(old));assert.deepEqual(fluid(16,migrateFluid(vector).flow),fluid(16,old));
 assert.equal(encodeFluid(scalar),scalar);assert.equal(encodeFluid(vector),vector);
 assert.throws(()=>migrateFluid({field:{...vector.flow}}),/channel type/);assert.throws(()=>migrateFluid({flow:{...scalar.field}}),/channel type/);
});
test('one simulation can feed different named channels to different consumers',()=>{
 const physical=encodeFluid({op:'fluid',seed:29,scale:.37,detail:.42,bias:.8}).source;
 const g=structuredClone(examples.find(e=>e.name==='Fluid dye').program);g.layers[0].field={op:'mix',amount:.5,a:{op:'fluidChannel',source:physical,channel:'dye'},b:{op:'fluidChannel',source:physical,channel:'vorticity'}};g.layers[0].flow={op:'fluidChannel',source:physical,channel:'velocity'};
 const saved=encodePrograms(g);assert.equal(encodePrograms(saved),saved);const m=buildGraph(saved),fluids=m.nodes.filter(n=>n.op==='fluid');assert.equal(fluids.length,1);assert(!m.nodes.some(n=>n.op==='fluidChannel'));assert.deepEqual(new Set(fluids[0].outputs),new Set(['dye','vorticity','speed','velocity']));
 const mix=m.nodes.find(n=>n.op==='mix');assert.deepEqual(new Set(m.edges.filter(e=>e.target===mix.id).map(e=>e.output)),new Set(['dye','vorticity']));assert(!('output'in fluids[0].params));
 const rows=parameterRows(mix,m,[]);assert(rows.some(r=>r.source==='Fluid · Dye'));assert(rows.some(r=>r.source==='Fluid · Vorticity'));
});
