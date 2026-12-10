import {test} from 'node:test';
import assert from 'node:assert/strict';
import {replaceArtwork} from './dist/graph-integration.js';
import {makeGenome,rng} from './dist/genetics.js';
import {makeHybrid,id} from './dist/hybrid-genome.js';
import {packState,unpackState} from './dist/exploration.js';
test('saving replaces all artwork references while preserving favorites, titles and collections',()=>{
 const g=makeGenome(rng(123)),key=id(g),state={generation:1,rounds:[[g]],favorites:{[key]:g},votes:{[key]:{g,vote:1}},titles:{[key]:{text:'My art'}},favoriteFolders:{[key]:'folder'},collections:{folder:{name:'Mine'}},descriptors:{[key]:[1]}};
 const edit=structuredClone(g);edit.seed++;
 const result=replaceArtwork(state,g,edit,'test'),newKey=id(result.artwork);
 assert.equal(state.rounds[0][0].seed,g.seed);assert.equal(result.state.rounds[0][0],result.artwork);assert.equal(result.state.favorites[newKey],result.artwork);assert.equal(result.state.votes[newKey].g,result.artwork);assert.equal(result.state.favoriteFolders[newKey],'folder');assert.equal(result.state.titles[newKey].text,'My art');assert.equal(result.state.descriptors[key],undefined);
 assert.equal(unpackState(packState(result.state)).rounds[0][0].seed,edit.seed);
});
test('edited hybrid nodes cannot overwrite shared nodes in other saved artworks',()=>{
 const a=makeGenome(rng(12)),b=makeGenome(rng(23)),g=makeHybrid(a,b,'shade',rng(34)),other=makeHybrid(g,a,'shade',rng(45));
 const state={generation:1,rounds:[[g,other]],favorites:{[id(g)]:g,[id(other)]:other},votes:{},descriptors:{}};
 const edited=structuredClone(g);edited.graph.nodes[edited.graph.root].amount=.123;
 const result=replaceArtwork(state,g,edited,'test');
 const restored=unpackState(packState(result.state));
 assert.equal(restored.rounds[0][0].graph.nodes[restored.rounds[0][0].graph.root].amount,.123);
 assert.deepEqual(restored.rounds[0][1],unpackState(packState(state)).rounds[0][1]);
});
