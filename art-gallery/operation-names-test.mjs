import test from 'node:test';
import assert from 'node:assert/strict';
import {renameOperations} from './dist/operation-names.js';
import {packState,unpackState} from './dist/exploration.js';
import {exportLibrary,importLibrary} from './dist/library.js';
import {id,makeHybrid} from './dist/hybrid-genome.js';
import {rng} from './dist/genetics.js';
const source=seed=>({version:2,seed,layers:[{field:{op:'waves',seed,scale:.4,detail:.4,bias:.3},treatment:'pigment',palette:2,opacity:1,blend:'normal',frequency:.4,light:.3}],effects:[]});
function oldState(){
 const a=source(1),b=source(2),g=makeHybrid(a,b,'shade',rng(3));
 const node=g.graph.nodes[g.graph.root];node.method='material';node.stack=['material','relief'];g.lineage.method='material';
 for(const n of Object.values(g.graph.nodes))if(n.kind==='source')n.genome.layers[0].treatment='pigment';
 const nested=source(4);nested.layers[0].field={op:'artworkChannel',channel:'height',artwork:g};
 return {rounds:[[g,nested]],favorites:{[id(g)]:g,[id(nested)]:nested},votes:{[id(g)]:{g,vote:1,reviewedAt:123}},generation:4,collections:{one:{name:'Pigment Material'}},favoriteFolders:{[id(g)]:'one'},titles:{[id(g)]:{text:'Pigment and Material',source:'saved'}},descriptors:{}};
}
test('renaming reaches nested artworks, method stacks and lineage, preserving IDs and metadata',()=>{
 const old=oldState(),before=structuredClone(old),next=renameOperations(old),g=Object.values(next.favorites)[0];
 assert.deepEqual(old,before);assert.notEqual(next,old);assert.equal(renameOperations(next),next);
 assert.equal(g.graph.nodes[g.graph.root].method,'shade');assert.deepEqual(g.graph.nodes[g.graph.root].stack,['shade','relief']);assert.equal(g.lineage.method,'shade');
 assert.equal(Object.values(next.favorites)[1].layers[0].field.artwork,g);
 for(const n of Object.values(g.graph.nodes))if(n.kind==='source')assert.equal(n.genome.layers[0].treatment,'applyPalette');
 assert.deepEqual(Object.keys(next.favorites),Object.keys(old.favorites));
 for(const key of ['titles','collections','favoriteFolders','descriptors'])assert.equal(next[key],old[key]);
 assert.equal(next.votes[id(g)].reviewedAt,123);
 assert.deepEqual(renameOperations({material:'ink',kind:'other',method:'material',text:'pigment'}),{material:'ink',kind:'other',method:'material',text:'pigment'});
});
test('old packed libraries import and export with canonical operation identifiers',()=>{
 const state=oldState(),canonical=packState(state);
 const old=JSON.parse(JSON.stringify(canonical).replaceAll('"applyPalette"','"pigment"').replaceAll('"shade"','"material"'));
 assert.deepEqual(unpackState(old),unpackState(canonical));
 const backup=exportLibrary(state);backup.library=old;
 const blank={rounds:[],votes:{},favorites:{},collections:{},favoriteFolders:{},titles:{}};
 const imported=importLibrary(blank,JSON.stringify(backup));assert.equal(imported.added,2);
 const text=JSON.stringify(exportLibrary(imported.state));assert(!text.includes('"treatment":"pigment"'));assert(!text.includes('"method":"material"'));
 assert.deepEqual(imported.state.favoriteFolders,state.favoriteFolders);assert.equal(Object.values(imported.state.titles)[0].text,'Pigment and Material');
});
test('renamed shading matches the pre-migration renderer byte for byte',async()=>{
 const {createHash}=await import('node:crypto');
 const {makeGenome}=await import('./dist/genetics.js');
 const {renderHybrid}=await import('./dist/hybrid-renderer.js');
 // Captured from the original engine before renaming, including its random choices.
 const expected=['183a71c6b6ac980bc30e031ddabea62ff00799ca3bae31845790f9e75da5946f','5e731178e051867ee44e9f364fda37d70efd82ebdb3da3c8b9778556fb457f7a','6567c75225b25902e6670dfecd4a4a996cdf5078c639511cfee3e55c2137bc70','b875f260c024d0104a19d82d0fa39eaabfbbfa9195929774ed634f94c0d07496'];let index=0;
 for(const reverse of [false,true]){
  const a=makeGenome(rng(13)),b=makeGenome(rng(15));
  for(const g of [a,b]){g.layers=g.layers.slice(0,1);g.layers[0].field={op:'gyroid',seed:g.seed,scale:.4,detail:.3,bias:.5};g.layers[0].treatment='applyPalette';g.effects=[];}
  const g=makeHybrid(a,b,'shade',rng(4),{reverse,stack:['shade','effects']});
  for(const nativeResolution of [false,true])assert.equal(createHash('sha256').update(renderHybrid(g,32,()=>{},{nativeResolution})).digest('hex'),expected[index++]);
 }
});
