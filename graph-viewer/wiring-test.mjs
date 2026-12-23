import test from 'node:test';
import assert from 'node:assert/strict';
import {wire,patch,assignments} from './dist/wiring.js';
import {buildGraph} from './dist/graph.js';
import {examples} from './dist/examples.js';
import {EditorHistory} from './dist/editor.js';
import {validateProgram} from './dist/engine/hybrid-genome.js';
const load=name=>wire(buildGraph(examples.find(e=>e.name===name).program));
function change(m,...changes){
 const next=wire(buildGraph(m.program),patch(m,changes));
 if(!next.byId.get(next.root).blocked){
  const saved=new EditorHistory(m.program).export(next.result);
  validateProgram(saved);buildGraph(saved);
 }
 return next;
}
test('examples start valid',()=>{for(const e of examples)assert.ok(!wire(buildGraph(e.program)).nodes.some(n=>n.issue),e.name);});
test('branch bypass, undo and redo',()=>{
 const m=load('Warped cells'),next=change(m,{source:'n0',target:'n4',port:'field',output:'field'});
 assert.equal(next.result.layers[0].field.op,'cells');assert.ok(!next.byId.get('n3').used);
 const h=new EditorHistory(m.program);h.replace(h.program,next.edits);h.undo();assert.deepEqual(h.edits,[]);h.redo();assert.deepEqual(h.edits,next.edits);
 const bypass=change(m,{source:'n4',target:'n6',port:'input.color',output:'color'});
 assert.equal(bypass.result.effects.length,1);
});
test('invalid drafts block output and can be repaired',()=>{
 const m=load('Warped cells'),broken=change(m,{target:m.root,port:'input'});
 assert.ok(broken.byId.get(m.root).issue);
 assert.equal(change(broken,...assignments(broken,'n6',m.root)).edits.length,0);
 for(const replacement of [{source:'n3',output:'field'},{source:'n5',output:'color'}])
  assert.ok(change(m,{...replacement,target:'n2',port:'a'}).byId.get(m.root).blocked);
});
test('pattern mappings can be split, removed and restored',()=>{
 const m=load('Ink'),split=change(m,{source:'n0',target:'n5',port:'field',output:'field'});
 assert.equal(split.result.layers[0].field.op,'cells');assert.equal(split.result.layers[0].alpha.channel,'coverage');
 const empty=change(m,{target:'n5',port:'field'},{target:'n5',port:'alpha'});
 const defaults=assignments(empty,'n2','n5');assert.equal(defaults.length,2);assert.equal(change(empty,...defaults).edits.length,0);
});
import {renderPixels} from './dist/engine/engine.js';
test('rewired previews differ from originals and match reopened files',()=>{
 for(const [name,source,target] of [['Ink','n0','n5'],['Warped cells','n0','n4']]){
  const m=load(name),next=change(m,{source,target,port:'field',output:'field'});
  const pixels=renderPixels(next.result,48);
  assert.notDeepEqual(pixels,renderPixels(m.program,48));
  assert.deepEqual(pixels,renderPixels(new EditorHistory(m.program).export(next.result),48));
 }
});
