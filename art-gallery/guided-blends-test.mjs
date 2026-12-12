import test from 'node:test';
import assert from 'node:assert/strict';
import {compileRun,createRun,finishRun} from './dist/guided-generation.js';
import {assertDistinctBlends} from './dist/guided-blends.js';
import {generate} from './dist/generator-search/source/library-v6.mjs';
const run=finishRun(createRun(23));
function compile(choices){
 return compileRun({...run,choices:{...run.choices,appearance:'graphic',composition:'allover',region:'none',field:'terrain',rewrite:'none',deformation:'none',detailWeave:'none',imageBlend:'none',selective:'none',...choices}});
}
test('Hatching produces one coverage reader in both active generators',()=>{
 for(const g of [compile({marks:'hatch'}),generate(23,2,undefined,undefined,{forcedChoices:{appearance:'graphic',marks:'hatch',composition:'allover',region:'none',imageBlend:'none'}}).genome]){
  const mask=g.layers.at(-1).mask;
  assert.equal(mask.source.op,'hatching');
  assert.equal(Math.abs(mask.source.hatchSlope),3.5);
 }
});
test('parallel operation variants are rejected through channel selectors',()=>{
 const hatch=s=>({op:'patternChannel',source:{op:'hatching',hatchSlope:s}});
 assert.throws(()=>assertDistinctBlends({op:'mix',a:hatch(3),b:hatch(-3)}),/Parallel hatching/);
 assert.throws(()=>assertDistinctBlends({op:'mix',a:{op:'fbm',frequency:2},b:{op:'fbm',frequency:8}}),/Parallel fbm/);
});
test('compound choices keep a single producer of each type at blend inputs',()=>{
 for(const choices of [
  {marks:'flow',velocity:'curl',region:'offset',guide:'tangent'},
  {marks:'tone',deformation:'curl',detailWeave:'etched',branchAlignment:'deform'},
  {marks:'tone',rewrite:'advect',detailWeave:'folded',branchAlignment:'shared'}
 ])assertDistinctBlends(compile(choices));
});
