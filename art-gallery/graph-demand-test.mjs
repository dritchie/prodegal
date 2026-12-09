import test from 'node:test';import assert from 'node:assert/strict';
import {graphDemands,referenceNodes,boundChannels} from './dist/graph-demand.js';
import {evaluateGraph} from './dist/hybrid-renderer.js?v=render-demand-1';
import {demandFixtures} from './benchmarks/demand-fixtures.js';
const fixture=name=>demandFixtures().find(f=>f.name===name).g;
test('image-only graphs drop unused auxiliaries and native reference cones',()=>{
 const g=fixture('mask 420'),demands=graphDemands(g.graph);for(const needed of demands.values()){assert(!needed.has('chemA'));assert(!needed.has('chemB'));assert(!needed.has('u'));assert(!needed.has('v'));assert(!needed.has('coverage'));}
 assert.equal(referenceNodes(g.graph).size,0);
 const bundle=evaluateGraph(g,32,()=>{},{nativeResolution:true});const descriptor=Object.getOwnPropertyDescriptor(bundle,'reference');assert.equal(typeof descriptor.get,'function');assert.equal(bundle.reference.n,420);assert.equal(Object.getOwnPropertyDescriptor(bundle,'reference').get,undefined);
});
test('simulation input cones and stacks retain canonical controls',()=>{
 const g=fixture('nested coupled'),required=referenceNodes(g.graph),root=g.graph.nodes[g.graph.root];assert(required.has(root.a));assert(required.has(root.b));
 assert(referenceNodes(fixture('stacked simulations').graph).has('v3-600'));
 const d=graphDemands(fixture('channel chemA').graph);assert([...d.values()].some(keys=>keys.has('chemA')));
});
test('parent demand follows nested expressions, velocity, and external artwork boundaries',()=>{
 const d=boundChannels([{op:'deform',warps:[{type:'displace',driver:{op:'channel',parent:'a',channel:'normalX'}}]},{op:'glaze',mask:{op:'channel',parent:'b',channel:'edge'}},{op:'vectorChannel',parent:'a'},{op:'artworkChannel',artwork:{op:'channel',parent:'b',channel:'chemA'},channel:'height'}]);
 assert.deepEqual([...d.a].sort(),['height','u','v']);assert.deepEqual([...d.b],['color']);
});
