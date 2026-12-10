// Whole-artwork color assignment with authored, perceptually varied ramps.
// See COLOR-HARMONY.md for sources and the limits of these design heuristics.
export const HARMONIES={analogous:[-30,0,30],complementary:[0,180],splitComplementary:[0,150,210],triadic:[0,120,240]};
export const rgbColors=colors=>colors.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
export {designedPalette as samplePalette} from './palette-designs.js';
import {designedPalette as samplePalette} from './palette-designs.js';
export function assignPalette(g,r=Math.random,palette=samplePalette(r)){
 g.colorPalette=palette;
 // Preserve the designed value/hue progression on every surface. Randomly
 // shuffling interior stops created muddy gradients and competing hue bands.
 const ramp=()=>[...palette.colors];
 const visit=value=>{if(!value||typeof value!=='object')return;
  if(value.layers){value.colorPalette=palette;for(const layer of value.layers)layer.colors=ramp();}
  if(value.variation==='alternate')value.colors=ramp();
  for(const [key,child] of Object.entries(value))if(!['colorPalette','colors','artwork'].includes(key))visit(child);
 };
 visit(g);
 // Recolored ancestors are new node values. Scope their identities to this
 // artwork so persistence cannot deduplicate them with differently colored
 // ancestors in other saved graphs. Keep the public root ID unchanged.
 if(g.graph){const root=g.graph.root,keys=Object.fromEntries(Object.keys(g.graph.nodes).map(key=>[key,key===root?key:`${key}@${root}`]));
  g.graph.nodes=Object.fromEntries(Object.entries(g.graph.nodes).map(([key,node])=>[keys[key],node.kind==='source'?node:{...node,a:keys[node.a],b:keys[node.b]}]));
 }
 return g;
}
