import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGenome,rng,programNodes,crossover,mutate} from './dist/genetics.js';
import {COMPOSITION_FAMILIES,SPATIAL_PLANS,LINE_SOURCES} from './dist/composed-generator.js';
import {validateProgram} from './dist/hybrid-genome.js';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
import {inspectGrowthInput} from './dist/growth-input-policy.js';
import {renderPixels} from './dist/engine.js';

test('composition grammar is deterministic, bounded, serializable and keeps both symmetry regimes',()=>{
 const families=new Set(),plans=new Set(),marks={},lineSources=new Set();let asymmetric=0,double=0,interior=0,preserved=0;
 for(let seed=0;seed<600;seed++){
  const g=makeGenome(rng(seed)),nodes=programNodes(g);families.add(g.lineage.family);plans.add(g.lineage.spatialPlan);marks[g.lineage.markMode]=(marks[g.lineage.markMode]??0)+1;if(g.lineage.lineSource)lineSources.add(g.lineage.lineSource);
  if(g.lineage.appearance==='preserved'){preserved++;assert.equal(g.layers.length,1);assert.equal(g.layers[0].treatment,'applyPalette');assert.deepEqual(g.lineage.insertions,[]);assert.deepEqual(g.effects,[]);assert(!g.layers[0].pipeline);}
  assert.deepEqual(g,makeGenome(rng(seed)));validateProgram(g);validateProgram(decodePrograms(encodePrograms(g)));
  assert(g.layers.length>=1&&g.layers.length<=3);assert(nodes.length<180,`${seed}: ${nodes.length} nodes`);
  assert.equal(g.layers[0].opacity,1);assert(!g.layers[0].mask&&!g.layers[0].alpha);
  if(g.lineage.symmetryPasses===0)asymmetric++;
  if(g.lineage.symmetryPasses>=2)double++;
  if(g.lineage.insertions.some(i=>i.depth>0))interior++;
  for(const n of nodes)if(n.op==='growth')assert(inspectGrowthInput(n).accepted);
 }
 assert.deepEqual(families,new Set(COMPOSITION_FAMILIES));assert.deepEqual(plans,new Set(SPATIAL_PLANS));assert.deepEqual(lineSources,new Set(LINE_SOURCES));for(const mode of ['field','drawing','mixed'])assert(marks[mode]>70);assert(asymmetric>250);assert(double>80&&double<250);assert(interior>250);assert(preserved>100&&preserved<240);
});

test('single-layer parents survive crossover without erasing the recipient',()=>{
 const a=makeGenome(rng(10)),b=makeGenome(rng(20));a.layers=a.layers.slice(0,1);b.layers=b.layers.slice(0,1);
 const before=JSON.stringify([a,b]),child=crossover(a,b,rng(1));
 assert(child.layers.some(l=>JSON.stringify(l.field)===JSON.stringify(a.layers[0].field)));
 assert(child.layers.some(l=>JSON.stringify(l.field)===JSON.stringify(b.layers[0].field)));
 assert.equal(JSON.stringify([a,b]),before);validateProgram(mutate(child,rng(41)));
});

test('representative compositions render and round-trip without changing pixels',()=>{
 for(const seed of [1,5,13,301,303,318,501,508]){
  const g=makeGenome(rng(seed)),pixels=renderPixels(g,48);
  assert.equal(pixels.length,48*48*4);const colors=new Set();for(let i=0;i<pixels.length;i+=4)colors.add(`${pixels[i]},${pixels[i+1]},${pixels[i+2]}`);assert(colors.size>1,`flat output at ${seed}`);
  assert.deepEqual(pixels,renderPixels(decodePrograms(encodePrograms(g)),48));
 }
});
