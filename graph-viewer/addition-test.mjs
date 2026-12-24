import test from 'node:test';
import assert from 'node:assert/strict';
import {buildGraph} from './dist/graph.js';
import {catalog,newRecord,plan} from './dist/catalog.js';
import {wire,addNode,patch,deleteNode} from './dist/wiring.js';
import {examples} from './dist/examples.js';
import {renderPreview} from './dist/preview.js';
import {EditorHistory} from './dist/editor.js';
import {validateProgram} from './dist/engine/hybrid-genome.js';
const load=name=>wire(buildGraph(examples.find(e=>e.name===name).program));
const node=(op,id='new')=>newRecord(op,id,{x:10,y:30});
const restore=(m,edits)=>wire(buildGraph(m.program),edits);
function add(m,record,context){return restore(m,addNode(m,record,context).edits);}
const checkExport=m=>{
 const saved=new EditorHistory(m.program).export(m.result);
 validateProgram(saved);const reopened=buildGraph(saved);
 assert.ok(!m.byId.get(m.root).blocked);
 assert.deepEqual(renderPreview(reopened.nodes.find(n=>n.id===reopened.root).preview,32),renderPreview(m.byId.get(m.root).preview,32));
 return reopened;
};
test('all catalog entries have independent defaults, usable sockets, and render when supplied',()=>{
 const base=load('Velocity blend');
 for(const {op}of catalog){
  const record=node(op),m=add(base,record),n=m.byId.get('new');
  assert.notEqual(record.params,node(op).params);
  const edges=n.sockets.filter(p=>!n.optional.includes(p)).map(port=>{
   const [source,output]=port==='flow'?['n2','velocity']:port==='input.color'?['n7','color']:['n1','field'];
   return {source,output,target:n.id,port};
  });
  const ready=restore(m,patch(m,edges)),candidate=ready.byId.get(n.id);
  assert.ok(!candidate.blocked,op+' '+candidate.issue);
  const output=candidate.outputs[0];
  const dest=output==='velocity'?['n6','flow']:output==='color'?[m.root,'input']:['n7','field'];
  checkExport(restore(ready,patch(ready,[{source:n.id,output,target:dest[0],port:dest[1]}])));
  for(const output of candidate.outputs){
   const pixels=renderPreview(candidate.channelPreviews[output],32);
   assert.equal(pixels.length,4096,op+' · '+output);
  }
 }
});
test('insertion into either channel of a bundle changes only that channel and round-trips',()=>{
 const m=load('Ink');
 for(const edge of m.edges.filter(e=>e.target==='n5')){
  const next=add(m,node('normalize'),edge);
  assert.equal(next.edges.filter(e=>e.target==='n5'&&e.source==='n2').length,1);
  assert.equal(next.byId.get('new').incoming[0].output,edge.output);
  assert.equal(next.result.layers[0][edge.port].op,'normalize');
  checkExport(next);
 }
});
test('color insertion and nested insertion compile in order',()=>{
 const m=load('Warped cells');
 const first=add(m,node('bloom'),m.edges.find(e=>e.target==='n6'));
 const second=add(first,node('soften','second'),first.edges.find(e=>e.source==='new'));
 assert.deepEqual(second.result.effects.map(e=>e.op),['bloom','bloom','soften','vignette']);
 checkExport(second);
});
test('creation in either direction, shared references, deletion and parameter history',()=>{
 const m=load('Ink'),h=new EditorHistory(m.program);
 const first=add(m,node('applyPalette'),{source:'n2'});
 assert.equal(first.byId.get('new').incoming.length,2);
 const next=add(first,node('fbm','noise'),{target:'new',port:'field'});
 assert.equal(next.byId.get('new').incoming.find(e=>e.port==='field').source,'noise');
 h.replace(h.program,next.edits);
 h.commit(next.byId.get('noise'),[{path:['frequency'],value:15}]);
 const result=restore(m,h.edits);
 assert.equal(result.byId.get('new').preview.program.layers[0].field.frequency,15);
 assert.ok(h.undo());assert.deepEqual(h.edits,next.edits);
 assert.ok(h.undo());assert.equal(h.edits.length,0);
 h.redo();assert.ok(restore(m,JSON.parse(JSON.stringify(h.edits))).byId.has('new'));
 const removed=restore(m,deleteNode(next,'noise'));assert.ok(!removed.byId.has('noise'));assert.ok(removed.byId.get('new').issue);
});
test('filter accounts for source, destination, vector specialization and bounds',()=>{
 const m=load('Velocity blend'),flow=m.edges.find(e=>e.port==='flow');
 assert.equal(plan(m,node('constant'),flow),null);
 assert.equal(plan(m,node('gradient'),flow),null);
 assert.ok(plan(m,node('transform'),flow));
 const next=add(m,node('transform'),flow);
 assert.equal(next.byId.get('new').specialization,'vector');
 checkExport(next);
 const ink=load('Ink'),alpha=ink.edges.find(e=>e.port==='alpha');
 assert.ok(plan(ink,node('normalize'),alpha));
 assert.equal(plan(ink,node('gradient'),alpha),null);
});
