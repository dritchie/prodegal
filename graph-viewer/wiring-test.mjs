import test from 'node:test';
import assert from 'node:assert/strict';
import {wire,patch,assignments,deleteNode} from './dist/wiring.js';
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

import {accepts,fixes,infer} from './dist/field-types.js';
test('Output points to an explicit color conversion without casting',()=>{
 const m=load('Ink'),bad=change(m,{source:'n0',output:'field',target:m.root,port:'input'});
 const output=bad.byId.get(m.root);
 assert.equal(output.types.input,'color');
 assert.match(output.issue,/color field/);
 assert.match(output.diagnostic.fixes[0],/Apply Palette/);
 assert.ok(output.blocked);
});
test('Mix changes specialization and reports only the first incompatible consumer',()=>{
 const m=load('Velocity blend');
 const mixed=change(m,{source:'n1',output:'field',target:'n5',port:'a'});
 const problem=mixed.byId.get('n5').diagnostic;
 assert.equal(problem.signatures.length,2);
 assert.deepEqual(problem.checks.map(args=>args.map(a=>a.matches)),[[true,false],[false,true]]);
 assert.equal(problem.checks[0][1].expected,'Scalar field');
 assert.equal(problem.checks[1][0].expected,'Vector field');
 assert.deepEqual(problem.received.map(x=>x.label),['A','B']);
 for(const name of ['Gradient','Curl','Direction Field','Vector'])assert.ok(problem.fixes.some(x=>x.includes(name)));
 assert.equal(mixed.byId.get('n6').issue,undefined);
 const scalar=change(mixed,{source:'n3',output:'field',target:'n5',port:'b'});
 assert.equal(scalar.byId.get('n5').specialization,'scalar');
 assert.equal(scalar.byId.get('n6').diagnostic.expected,'Vector field');
 const valid=change(scalar,{source:'n5',output:'velocity',target:'n7',port:'field'});
 assert.ok(!valid.byId.get(valid.root).blocked);
 assert.equal(valid.result.layers[0].field.op,'mix');
 assert.equal(valid.result.layers[0].field.inputType,undefined);
});
test('Alpha rejects unproven or out-of-range scalars and offers bounded converters',()=>{
 const m=load('Add'),sum=m.nodes.find(n=>n.op==='add'),dest=m.nodes.find(n=>n.op==='applyPalette');
 const alpha={source:sum.id,output:'field',target:dest.id,port:'alpha'};
 assert.ok(!change(m,alpha).byId.get(dest.id).blocked);
 const bad=change(m,alpha,{source:'n0',output:'field',target:sum.id,port:'a'});
 assert.equal(bad.byId.get(sum.id).fields.field.hi,1.5);
 const error=bad.byId.get(dest.id).diagnostic;
 assert.match(error.expected,/Unit scalar/);
 assert.match(error.fixes.join(' '),/Normalize.*Threshold/);
 assert.equal(accepts({kind:'scalar'},'unit'),false);
 assert.equal(accepts({kind:'scalar',lo:0,hi:1},'binary'),false);
 assert.equal(accepts({kind:'scalar',lo:0,hi:1,binary:true},'unit'),true);
});
test('Converters use available channel readers and respect bounds',()=>{
 const fluid=load('Trace Flow · fluid').byId.get('n1'),palette=load('Ink').byId.get('n5');
 assert.match(fixes(fluid.fields.velocity,'unit',fluid).join(),/Speed/);
 assert.match(fixes(palette.fields.color,'scalar',palette).join(),/Luminance/);
 assert.match(fixes(palette.fields.color,'unit',palette).join(),/Luminance, then Normalize/);
 assert.deepEqual(fixes(palette.fields.color,'binary',palette),[]);
});
test('Add and Transform infer vector or scalar types from live inputs',()=>{
 for(const op of ['add','transform'])for(const kind of ['vector','scalar']){
  const generic=op==='add'?['a','b']:['a'];
  const n={op,outputs:['field'],generic,sockets:generic,types:{},fields:{},incoming:generic.map(port=>({port,source:'s',output:'field'}))};
  infer(n,new Map([['s',{label:'Source',fields:{field:{kind}}}]]));
  assert.equal(n.fields.field.kind,kind);
 }
});

test('deletion removes just the selected node and its incident edges in every example',()=>{
 for(const {name,program} of examples){
  const m=wire(buildGraph(program));
  assert.equal(deleteNode(m,m.root),m.edits);
  for(const n of m.nodes){
   if(n.id===m.root)continue;
   const next=wire(buildGraph(program),deleteNode(m,n.id));
   assert.deepEqual(next.nodes.map(x=>x.id),m.nodes.filter(x=>x!==n).map(x=>x.id),name);
   const links=edges=>edges.map(({source,target,output,port})=>[source,target,output,port]);
   assert.deepEqual(links(next.edges),links(m.edges.filter(e=>e.source!==n.id&&e.target!==n.id)),name);
  }
 }
});
test('delete shared source, undo, redo, and reload the draft',()=>{
 const m=load('Contours'),h=new EditorHistory(m.program);
 const children=new Set(m.edges.filter(e=>e.source==='n0').map(e=>e.target));
 assert.ok(children.size>1);
 h.replace(h.program,deleteNode(m,'n0'));
 assert.ok(h.undo());assert.deepEqual(h.edits,[]);
 assert.ok(h.redo());
 const draft=JSON.parse(JSON.stringify(h.snapshot())),next=wire(buildGraph(draft.program),draft.edits);
 for(const id of children)assert.ok(next.byId.get(id).issue);
 assert.ok(next.byId.get(next.root).blocked);
});
test('repair and export after removing a bundled source',()=>{
 const m=load('Ink'),removed=wire(buildGraph(m.program),deleteNode(m,'n2'));
 assert.ok(removed.byId.get(m.root).blocked);
 const repaired=change(removed,...assignments(removed,'n0','n5'));
 assert.ok(!repaired.byId.get(m.root).blocked);
 const reopened=buildGraph(new EditorHistory(m.program).export(repaired.result));
 assert.ok(!reopened.nodes.some(n=>n.op==='hatching'));
 assert.equal(reopened.program.layers[0].field.op,'cells');
 assert.deepEqual(renderPixels(reopened.program,48),renderPixels(repaired.result,48));
});
test('deleting an already bypassed node preserves the replacement connection',()=>{
 const m=load('Warped cells');
 const bypass=change(m,{source:'n0',target:'n4',output:'field',port:'field'});
 const next=wire(buildGraph(m.program),deleteNode(bypass,'n3'));
 assert.equal(next.byId.get('n4').incoming[0].source,'n0');
 assert.deepEqual(next.result,bypass.result);
});
