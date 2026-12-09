import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {examples} from '../graph-viewer/examples.js';
import {buildGraph} from '../graph-viewer/graph.js';
import {evaluateArtwork} from './dist/hybrid-renderer.js';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
import {validateProgram,breedCandidates,mutateHybrid,METHODS} from './dist/hybrid-genome.js';
import {ACTIVE_HYBRID_METHODS,isLegacyHybrid} from './dist/hybrid-methods.js';
import {rng} from './dist/genetics.js';
const originalHashes={
  "Legacy \u00b7 Spatial mask": "754e877f7ab834ca4d5baf2db5f94891dd1fb42f0872644f506541b8095cea81",
  "Shade": "6c5f75a3ba765d6157d1e27738fd798d4792559f898a5f3e6f35cd4e9e249976",
  "Legacy \u00b7 Field-guided filaments": "1767ec41a841b64b5efbfd566516a03a981c67cf646c0b0cff3ac3e78a5d3452",
  "Legacy \u00b7 Cross-advection": "b8a4d93a7615b0d45bd59acfd930523181db2a8ab19c2e32eaade7ddd1d0e25e",
  "Emboss": "93d3fc70632290d6f7cd0eaeb8504b4215f2d076ddd7757687b760603f20aa81",
  "Multiscale synthesis": "93e790bd4e3874a33ff42db76c31a55dde1ac451dda6660581a888173e033f92",
  "Legacy \u00b7 Coupled growth": "cebd458946705e03a65094df423c67469ab66b7ec59c450c7dbe02e5d0cfed82",
  "Legacy \u00b7 Spatial effects": "18f88339a19fb9dd321b790bbe60ed898e5a129f78e0432b6fba52de3a190ced",
  "Legacy \u00b7 Guided structural growth": "06f9afc70d5e5d76c348e4e5d6bee09b0cbac8d5f70a36b93d080cfbc1b66f8e",
  "Legacy \u00b7 Fracture and expose": "ebac14c4c420e2c49211ff09255f8264c7c7c40fbe384275f63de82b65c81e28",
  "Legacy \u00b7 Pigment on substrate": "b0b59f29211e8862c2cfce8fa8cf7510f87e4a637c10d8672f5190ee58cbd8fd",
  "Legacy \u00b7 Recursive transformation": "7d71847381f025f3e1b88274a1b73902e98e75fe2a47b6711653d630726dff72",
  "Legacy \u00b7 Thin-film material": "c7a7d198df634cf96426cf0405b66f1bb64989adb6d86224a7676cbd6532e499",
  "Legacy \u00b7 Hybrid of hybrids": "c78729cf573fbcb83ee67d3a87d647edfbcc724212284663af4c411114858bda",
  "Legacy \u00b7 Stacked hybrid materials": "f12f42428f21cb35badf5e834a07834200fa3fe4ea0aa40003a05a35698e4a92"
};
test('every original hybrid and nested stack preserves its exact saved rendering',()=>{
 for(const [name,expected] of Object.entries(originalHashes)){
  const g=examples.find(e=>e.name===name).program,before=JSON.stringify(g),saved=encodePrograms(g);
  for(const program of [g,saved]){const pixels=evaluateArtwork(program,32).color;assert.equal(createHash('sha256').update(Buffer.from(pixels.buffer)).digest('hex'),expected,name);}
  assert.equal(JSON.stringify(g),before);assert.equal(encodePrograms(saved),saved);
 }
});
test('retired hybrids are labeled Legacy without relabeling ordinary operations',()=>{
 for(const e of examples.filter(e=>e.group==='Legacy'))for(const n of buildGraph(e.program).nodes){
  if(n.hybrid&&isLegacyHybrid(n.op))assert(n.label.startsWith('Legacy '),e.name+': '+n.label);
  else if(!n.hybrid)assert(!n.label.startsWith('Legacy '),n.label);
 }
 for(const method of ACTIVE_HYBRID_METHODS)assert(!METHODS[method].startsWith('Legacy'));
});
test('modular Hybrid examples use only ordinary operations and survive serialization',()=>{
 const replacements=examples.filter(e=>e.group==='Hybrids'&&e.program.version===2);assert.equal(replacements.length,12);
 for(const e of replacements){const saved=encodePrograms(e.program);validateProgram(saved);const graph=buildGraph(saved);
  assert(!graph.nodes.some(n=>n.hybrid),e.name);assert(!graph.nodes.some(n=>n.label.startsWith('Legacy')),e.name);
  assert.deepEqual(evaluateArtwork(saved,32).color,evaluateArtwork(e.program,32).color,e.name);
 }
 const needs={'Spatial mask':['composite'],'Field-guided filaments':['traceFlow','mix','composite'],'Cross-advection':['advect'],'Coupled growth':['reaction','composite'],'Spatial effects':['chromaticDispersion','composite'],'Guided structural growth':['branches','composite'],'Fracture and expose':['fracture','composite'],'Pigment on substrate':['deposition','composite'],'Guided fractal flame':['flame','composite'],'Thin-film material':['iridescent']};
 for(const [name,ops] of Object.entries(needs)){const graph=buildGraph(examples.find(e=>e.name===name).program);for(const op of ops)assert(graph.nodes.some(n=>n.op===op),name+': '+op);}
});
test('new default crossings and method mutations do not introduce retired recipes',()=>{
 const groups=breedCandidates(examples[0].program,examples[1].program,{complexity:3},rng(18));
 for(const g of groups.flat()){const n=g.graph.nodes[g.graph.root];assert(ACTIVE_HYBRID_METHODS.includes(n.method));assert(n.stack.every(m=>ACTIVE_HYBRID_METHODS.includes(m)));}
 const parent=examples.find(e=>e.name==='Shade').program;
 for(let seed=1;seed<=80;seed++){const g=mutateHybrid(parent,rng(seed)),n=g.graph.nodes[g.graph.root];assert(ACTIVE_HYBRID_METHODS.includes(n.method));assert(n.stack.every(m=>ACTIVE_HYBRID_METHODS.includes(m)));}
});
