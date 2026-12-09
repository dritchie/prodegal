import test from 'node:test';
import assert from 'node:assert/strict';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
import {encodeDeformations,decodeDeformations} from './dist/deformation-format.js';
import {examples} from '../graph-viewer/examples.js';
import {buildGraph} from '../graph-viewer/graph.js';
import {renderPixels} from './dist/engine.js';
import {parameterSections} from '../graph-viewer/inspector.js';
const warps=[{type:'twist',amount:.23},{type:'wave',amount:.31,frequency:.62},{type:'pinch',amount:.2}];
const base={op:'waves',scale:.4,seed:42};
function singleNodes(x){if(!x||typeof x!=='object')return;if(x.op==='deform'){assert.equal(typeof x.type,'string');assert(!('warps' in x));}for(const v of Object.values(x))singleNodes(v);}
test('one deformation per serialized node; old coordinate chains roundtrip without extra sampling',()=>{
 for(const original of [
  {op:'deform',a:base,warps},
  {op:'deform',a:{op:'deform',a:base,warps:warps.slice(0,2)},warps},
  {op:'shapes',shape:'circle',warps},
  {pipeline:[{op:'deform',boundary:'mirror',warps},{op:'deform',warps:[warps[0]]}]}
 ]){const next=encodeDeformations(original);singleNodes(next);assert.deepEqual(decodeDeformations(next),original);assert.equal(encodeDeformations(next),next);}
 const pipeline=encodeDeformations({pipeline:[{op:'deform',warps}]}).pipeline;
 assert.equal(pipeline.length,3);assert.deepEqual(pipeline.map(s=>s.type),warps.map(w=>w.type));
 const independent={pipeline:[{op:'deform',type:'twist',amount:.2},{op:'deform',type:'wave',amount:.4}]};
 assert.equal(decodeDeformations(independent).pipeline.length,2);
});
test('layer and global image chains preserve pixels, expose flat controls, and preview each prefix',()=>{
 for(const scope of ['global','layer']){
  const g=structuredClone(examples.find(e=>e.name==='Layered growth & image pipeline').program);
  if(scope==='global')g.pipeline=[{op:'deform',boundary:'repeat',warps}];
  else{g.pipeline=[];g.layers[0].pipeline=[{op:'deform',boundary:'repeat',warps}];}
  const encoded=encodePrograms(g);singleNodes(encoded);assert.deepEqual(decodePrograms(encoded),decodePrograms(g));assert.deepEqual(renderPixels(encoded,24),renderPixels(g,24));
  const graph=buildGraph(encoded),nodes=graph.nodes.filter(n=>n.pipeline&&n.op==='deform');assert.equal(nodes.length,3);
  for(const [i,node] of nodes.entries()){
   assert.equal(node.params.type,warps[i].type);assert(!parameterSections(node,graph,[]).some(s=>s.label&&s.rows.some(r=>r.key==='type')));
   const preview=node.preview.program,stages=scope==='global'?preview.pipeline:preview.layers[0].pipeline;
   assert.deepEqual(stages[0].warps,warps.slice(0,i+1));
  }
 }
});
test('hybrid pipelines split into per-deformation previews',()=>{
 const g=structuredClone(examples.find(e=>e.name==='Legacy · Stacked hybrid materials').program);
 g.graph.nodes[g.graph.root].pipeline=[{op:'deform',warps}];
 const encoded=encodePrograms(g);singleNodes(encoded);assert.deepEqual(decodePrograms(encoded),decodePrograms(g));
 const nodes=buildGraph(encoded).nodes.filter(n=>n.pipeline&&n.op==='deform');assert.equal(nodes.length,3);
 for(const [i,n] of nodes.entries()){const p=n.preview.program;assert.deepEqual(p.graph.nodes[p.graph.root].pipeline[0].warps,warps.slice(0,i+1));}
 assert.throws(()=>decodeDeformations({op:'deform',type:'twist',warps}),/one deformation/);
 assert.throws(()=>decodeDeformations({pipeline:[{op:'deform',type:'twist',warps}]}),/one deformation/);
});
