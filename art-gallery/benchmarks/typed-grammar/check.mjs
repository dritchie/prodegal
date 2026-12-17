// Verify the published programs with the actual embedded editor modules.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {validateProgram} from '../../dist/graph-editor/engine/hybrid-genome.js';
import {buildGraph} from '../../dist/graph-editor/graph.js';
const read=name=>readFileSync('dist/typed-grammar/'+name);
const rows=JSON.parse(read('index.json'));
assert.equal(rows.length,300);
const groups=[0,0,0],counts=[0,0,0],ops=new Set();
for (const [i,row] of rows.entries()){
 assert.equal(row.id,i+1);
 const program=JSON.parse(read(row.id+'.json'));
 validateProgram(program);
 const graph=buildGraph(program);
 assert.equal(graph.nodes.length,row.nodes);
 assert.equal(program.seed,row.seed);
 assert.equal(program.layers.length,row.layers);
 const image=read(row.id+'.webp');
 assert.equal(image.toString('ascii',8,12),'WEBP');
 assert.equal(image.readUInt32LE(4)+8,image.length);
 groups[row.band]++;
 counts[row.layers-1]++;
 const sources=new Set();
 function visit(node){
  if(!node||typeof node!=='object')return;
  if(node.op)ops.add(node.op);
  if(node.op&&node.seed!==undefined){
   assert(!sources.has(node.op));
   sources.add(node.op);
  }
  Object.values(node).forEach(visit);
 }
 visit(program);
}
assert.deepEqual(groups,[100,100,100]);
console.log({groups,counts,ops:[...ops].sort()});
