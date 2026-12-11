import test from 'node:test';
import assert from 'node:assert/strict';
import {buildGraph} from './graph.js';
import {editProgram,EditorHistory} from './editor.js';
import {renderPixels} from '../art-gallery/dist/engine.js';
const noise=()=>({op:'fbm',seed:42,frequency:3,octaves:3,basis:'perlin',lacunarity:2,persistence:.5});
const layer=()=>({field:noise(),treatment:'applyPalette',palette:0,opacity:1,blend:'normal'});
const program=()=>({version:2,fieldFormat:'literal-v1',seed:1,layers:[layer(),{...layer(),mask:noise(),opacity:.5}],effects:[],pipeline:[{op:'relief',field:noise(),mask:noise(),amount:.3}]});
test('identical unbound fields share a node across layers and pipeline; pixels are unchanged',()=>{
 const input=program(),graph=buildGraph(input),fields=graph.nodes.filter(n=>n.op==='fbm');assert.equal(fields.length,1);assert.equal(fields[0].sharedEdits.length,5);
 assert.deepEqual(renderPixels(graph.program,48),renderPixels(input,48));
 const ids=new Set(graph.nodes.map(n=>n.id));for(const e of graph.edges){assert.ok(ids.has(e.source));assert.ok(ids.has(e.target));assert.notEqual(e.source,e.target);}
});
test('shared parameter edit updates every use; undo and redo preserve the sharing',()=>{
 const h=new EditorHistory(program()),node=buildGraph(h.program).nodes.find(n=>n.op==='fbm');
 h.commit(node,[{path:['frequency'],value:8}]);
 const changed=buildGraph(h.program).nodes.filter(n=>n.op==='fbm');assert.equal(changed.length,1);assert.equal(changed[0].params.frequency,8);assert.equal(changed[0].sharedEdits.length,5);
 h.undo();assert.equal(buildGraph(h.program).nodes.find(n=>n.op==='fbm').params.frequency,3);
 h.redo();assert.equal(buildGraph(h.program).nodes.find(n=>n.op==='fbm').params.frequency,8);
});
test('different expressions and self channels in different stages remain separate',()=>{
 const g=program();g.layers[1].field.seed=43;g.pipeline=[{op:'relief',field:{op:'channel',parent:'self',channel:'height'}},{op:'relief',field:{op:'channel',parent:'self',channel:'height'}}];
 const graph=buildGraph(g);assert.equal(graph.nodes.filter(n=>n.op==='fbm').length,2);
 assert.ok(graph.nodes.filter(n=>n.op==='relief').length>=2);
});
