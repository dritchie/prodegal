import test from 'node:test';
import assert from 'node:assert/strict';
import {compileRun,createRun,finishRun,guidedBatch,seededRandom} from './dist/gallery-generator.js';
import {applyInteraction,interactionPlan} from './dist/gallery/interactions.js';
import {validateProgram} from './dist/hybrid-genome.js';
import {evaluateArtwork} from './dist/hybrid-renderer.js';

const kinds=['drawing','relational','coupled'];
test('independent fields, serial transformations, and replay',()=>{
 const seen=new Set();
 for(const g of guidedBatch(undefined,seededRandom(41),500)){
  const t=g.generationTrace,k=t.choices.interaction;
  if(!k||k==='none')continue;
  seen.add(k);
  validateProgram(g);
  assert.equal(t.features['interaction:'+k],1);
  assert.deepEqual(compileRun(t).layers,g.layers);
  const [base,ink]=g.layers;
  const donor=k==='drawing'?ink.field.source.field:k==='coupled'?ink.field.feedField:ink.field;
  assert.ok(!JSON.stringify(base).includes('"op":"'+donor.op+'"'));
  if(k==='drawing'){
   assert.equal(ink.field.source,ink.mask.source);
   assert.equal(ink.field.source.flow.field.a.a,base.field);
  }else if(k==='coupled'){
   assert.equal(ink.mask.a,ink.field);
   assert.equal(ink.field.seedField,base.field);
  }else{
   assert.equal(ink.mask.a.a,base.field);
   assert.equal(ink.mask.a.b,donor);
  }
  for(const other of kinds)assert.throws(()=>applyInteraction(g,other,t.seed));
 }
 assert.deepEqual([...seen].sort(),kinds.slice().sort());
});
test('exclude donors hidden in readers, masks or warped branches',()=>{
 const g={layers:[{treatment:'relief',colors:['#000000'],field:{op:'warp',a:{op:'fluidChannel',source:{op:'waves'}},b:{op:'cells'}}}]};
 for(let i=0;i<8;i++)assert.ok(['gyroid','fbm'].includes(interactionPlan(g,i).op));
 g.layers[0].mask={op:'waves'};
 assert.equal(interactionPlan(g,1),undefined);
});
test('old runs keep the base, new controls change the rendered output',()=>{
 const run=finishRun(createRun(3926385819));
 const original=compileRun({...run,fieldInteractions:false});
 assert.equal(original.generationTrace.interaction,undefined);
 const before=evaluateArtwork(original,96).color;
 for(const k of kinds){
  const g=compileRun({...run,weights:{['interaction:'+k]:15}});
  assert.equal(g.generationTrace.interaction.selected,k);
  const after=evaluateArtwork(g,96).color;
  assert.ok(after.every(Number.isFinite));
  assert.ok(after.some((v,i)=>Math.abs(v-before[i])>.03));
 }
});
