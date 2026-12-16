import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {compileRun,finishRun,stepRun,createRun} from '../dist/gallery-generator.js';
import {fragmentLibrary,roleLabel} from '../dist/gallery/fragments.js';
import {evaluateArtwork} from '../dist/hybrid-renderer.js';

const out='dist/board-review/';
const examples=[
 [2321441243,55,'palette'],[2321441243,11,'geometry'],[2116166803,14,'transform'],
 [1903576844,11,'geometry'],[1903576844,11,'material'],
 [542567372,5,'geometry'],[542567372,5,'material'],
 [2664237830,5,'geometry'],[2664237830,5,'material'],[2664237830,5,'geometry','transform','material']
];
const rendered=new Set();
function render(name,g){
 if(rendered.has(name))return;
 const {color}=evaluateArtwork(g,288);
 const input=new Uint8ClampedArray(color.map(v=>v*255));
 execFileSync('magick',['-size','288x288','-depth','8','rgb:-','-quality','95',out+name+'.webp'],{input});
 rendered.add(name);
}
const examplesData=[];
for(const [seed,target,...enabled] of examples){
 const g=compileRun(finishRun(createRun(seed)));
 const library=fragmentLibrary({mixingBoard:[{g,active:true,enabled,groups:[enabled]}]});
 const run=finishRun(stepRun(createRun(target,{library,weights:{}}),'fresh'));
 const unit=library[0];
 const transfer=key=>compileRun({...run,fieldInteractions:false,fragmentOverrides:{[unit.role]:key}});
 const before=transfer('fresh'),genome=transfer(unit.key);
 assert.equal(genome.generationTrace.choices.reuse[0]?.key,unit.key);
 assert.deepEqual(compileRun(genome.generationTrace).layers,genome.layers);
 const name=[seed,target,...enabled].join('-');
 render(seed,g);
 render(target,before);
 render(name,genome);
 writeFileSync(out+name+'.json',JSON.stringify({format:'prodegal-program',version:2,genome}));
 examplesData.push({seed,target,name,label:enabled.map(roleLabel).join(' + ')});
}
writeFileSync(out+'examples.json',JSON.stringify(examplesData));
