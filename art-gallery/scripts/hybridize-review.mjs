// Run from art-gallery with Node and ImageMagick.
import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRun,finishRun,compileRun} from '../dist/gallery-generator.js';
import {evaluateArtwork} from '../dist/hybrid-renderer.js';

const out='dist/hybridize-review/';
function render(name,g){
 const {color}=evaluateArtwork(g,320);
 const input=new Uint8ClampedArray(color.map(v=>v*255));
 execFileSync('magick',['-size','320x320','-depth','8','rgb:-','-quality','95',out+name+'.webp'],{input});
}
const seeds=[89399966,2116166803,3769834547,1459380420,
 2321441243,887972553,642382219,407450423,
 1135233420,2139827430,542567372,1903576844];
for(const seed of seeds){
 const genome=compileRun(finishRun(createRun(seed)));
 const mode=genome.generationTrace.choices.hybridize;
 const op={carry:'advect',carve:'difference',modulate:'multiply'}[mode];
 // Remove only the junction, including shared occurrences in masks and marks.
 let a,b;
 const layers=JSON.parse(JSON.stringify(genome.layers,(key,n)=>{
  if(n?.op!==op)return n;
  const other=mode==='carry'?n.flow?.field:mode==='carve'?n.b:n.b?.a;
  if(other?.a?.seed!==((seed^0x73ac14bf)>>>0))return n;
  a=n.a;b=other;
  return a;
 }));
 if(!a)throw Error('Missing junction for '+seed);
 const plate=field=>({version:2,fieldFormat:'literal-v1',seed,effects:[],layers:[{field,palette:0,colors:['#090909','#444444','#808080','#bbbbbb','#fafafa'],treatment:'applyPalette',opacity:1,blend:'normal'}]});
 console.log(seed,mode,a.op,b.op,b.a.op,genome.layers.at(-1).treatment);
 writeFileSync(out+seed+'.json',JSON.stringify({format:'prodegal-program',version:2,genome}));
 for(const [name,g] of Object.entries({a:plate(a),b:plate(b),before:{...genome,layers},after:genome})){
  render(seed+'-'+name,g);
 }
}

// Controlled comparison, distinct from the unforced sample below it.
for(const hybridize of ['carry','modulate']){
 const run=finishRun(createRun(2321441243));
 const genome=compileRun({...run,choices:{...run.choices,hybridize}});
 render(hybridize+'-after',genome);
 writeFileSync(out+hybridize+'.json',JSON.stringify({format:'prodegal-program',version:2,genome}));
}
