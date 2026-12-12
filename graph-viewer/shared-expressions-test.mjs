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

test('repeated embedded artwork shares the whole Emboss branch and all edit paths',()=>{
 const source=seed=>({kind:'source',genome:{version:2,fieldFormat:'literal-v1',seed,layers:[{...layer(),field:{...noise(),seed}}],effects:[]}});
 const read=(amount=.4)=>({op:'artworkChannel',channel:'luminance',artwork:{
  version:3,fieldFormat:'literal-v1',seed:3,graph:{root:'c',nodes:{
   a:source(1),b:source(2),c:{kind:'hybrid',method:'relief',seed:3,a:'a',b:'b',amount,detail:.35,variant:0,stack:[]}
  }}
 }});
 const branch=amount=>({op:'mix',a:noise(),b:read(amount),amount:.5});
 const input={...program(),layers:[{...layer(),field:{op:'difference',a:branch(),b:branch()}}],pipeline:[]};
 const graph=buildGraph(input);
 const hybrids=g=>g.nodes.filter(n=>n.edit?.kind==='hybrid');
 assert.equal(hybrids(graph).length,1);
 const [emboss]=hybrids(graph);
 assert.equal(emboss.sharedEdits.length,2);
 const used=new Set(graph.edges.map(e=>e.source));
 assert.ok(graph.nodes.every(n=>n.id===graph.root||used.has(n.id)));
 const changed=buildGraph(editProgram(graph.program,emboss,[{path:['amount'],value:.7}]));
 assert.equal(hybrids(changed).length,1);
 assert.equal(hybrids(changed)[0].params.amount,.7);
 input.layers[0].field.b=branch(.2);
 assert.equal(hybrids(buildGraph(input)).length,2);
});
