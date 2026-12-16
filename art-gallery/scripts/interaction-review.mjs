// Run from art-gallery with Node and ImageMagick installed.
import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRun,finishRun,compileRun} from '../dist/gallery-generator.js';
import {evaluateArtwork} from '../dist/hybrid-renderer.js';

const out='dist/interaction-review/';
for(const seed of [3926385819,2380252291,1129147736,2608005376,3455187757,271518653,4116248382,2780843877,1634893097]){
 const run=finishRun(createRun(seed)),genome=compileRun(run);
 writeFileSync(out+seed+'.json',JSON.stringify({format:'prodegal-program',version:2,genome}));
 for(const [name,g] of [['before',compileRun({...run,choices:{...run.choices,interaction:'none'}})],['after',genome]]){
  const {color}=evaluateArtwork(g,320);
  const input=new Uint8ClampedArray(color.map(v=>v*255));
  execFileSync('magick',['-size','320x320','-depth','8','rgb:-','-quality','94',out+seed+'-'+name+'.webp'],{input});
 }
}
