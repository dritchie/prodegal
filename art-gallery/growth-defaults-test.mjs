import test from 'node:test';import assert from 'node:assert/strict';
import {migrateGrowth} from './dist/growth-format.js';import {field,context} from './dist/fields.js';import {geometry} from './dist/structures.js';
import {buildGraph} from '../graph-viewer/graph.js';import {examples} from '../graph-viewer/examples.js';import {parameterRows} from '../graph-viewer/inspector.js';
const old={op:'growth',seed:1019,scale:.44,detail:.58,bias:.7};
test('Growth migration preserves legacy geometry and explicit zero defaults',()=>{const n=migrateGrowth(old);assert.deepEqual(n.growthVelocity,[0,0]);assert.equal(n.growthBias,.5);assert.equal(migrateGrowth(n),n);assert.deepEqual(geometry(old),geometry(n));assert.equal(migrateGrowth({...old,growthBias:0}).growthBias,0);});
test('unconnected Growth uses configurable constants; connections override them',()=>{
 const a=migrateGrowth(old),render=n=>field(n,context(24));const original=render(a);
 assert.notDeepEqual(original,render({...a,growthBias:0}));assert.notDeepEqual(original,render({...a,growthVelocity:[2,-1]}));
 const driven={...a,driver:{op:'constant',value:.3},flow:{op:'vector',x:{op:'constant',value:.5},y:{op:'constant',value:.5},amount:1}};
 assert.deepEqual(render(driven),render({...driven,growthBias:0,growthVelocity:[2,-1]}));
});
test('every Growth inspector shows both inputs, using sources or constants',()=>{
 let count=0;for(const e of examples){const m=buildGraph(e.program);for(const n of m.nodes.filter(n=>n.op==='growth')){count++;const rows=parameterRows(n,m,[]);for(const [i,port,label]of [[0,'driver','Growth bias'],[1,'flow','Growth velocity']]){assert.equal(rows[i].label,label);assert.equal(!!rows[i].source,!!n.params[port]);}if(!n.params.driver)assert.equal(rows[0].value,'0.5');if(!n.params.flow)assert.equal(rows[1].value,'(0, 0)');}}assert(count>0);
});
