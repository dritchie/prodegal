import {field,context} from '../fields.js';
import {withCpuRendering} from '../gpu.js?v=warp-distance-1';

// Match executable fields, not trace metadata. Only inspect the bounded,
// single-source variations used for the second structure.
export function junction(n){
 const b=n?.op==='difference'?n.b:
  n?.op==='multiply'&&n.b?.op==='linearRemap'&&n.b.outputMin===.26&&n.b.outputMax===1?n.b.a:
  n?.op==='advect'&&n.flow?.op==='curl'?n.flow.field:null;
 if(!['invert','ridge','terrace','deform'].includes(b?.op)||
    !['cells','gyroid','waves','ridged','shapes','fbm'].includes(b.a?.op))return;
 if(b.warps?.some(w=>w.driver||w.flow))return;
 return b;
}

// Measure spatial variation relative to contrast. At 48 samples across,
// a sinusoid with five cycles has a difference/contrast ratio near .64.
// Broad changes stay with Shape. A rapidly varying pattern can travel as
// Texture. Never render a full artwork or simulate a user's saved graph.
const cache=new Map();
export function finePattern(b){
 // Even tightly spaced rings, stripes and cell boundaries can organize
 // the whole image. Only let irregular grain separate from the form.
 if(!['fbm','ridged'].includes(b.a.op))return false;
 const key=JSON.stringify(b);
 if(cache.has(key))return cache.get(key);
 const n=48;
 const pixels=withCpuRendering(()=>field(b,{...context(n),referenceTerraces:true,terraceRanges:new Map()}));
 const mean=pixels.reduce((s,x)=>s+x,0)/pixels.length;
 let energy=0,variation=0;
 for(let i=0;i<pixels.length;i++){
  energy+=(pixels[i]-mean)**2;
  if(i%n)variation+=(pixels[i]-pixels[i-1])**2;
  if(i>=n)variation+=(pixels[i]-pixels[i-n])**2;
 }
 const fine=energy>1e-6&&variation>.64**2*energy;
 if(cache.size>=128)cache.delete(cache.keys().next().value);
 cache.set(key,fine);
 return fine;
}
