// Isolated composition study. Existing discovery remains unchanged.
import {makeGenome,rng,leaf} from '../../dist/genetics.js';
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const remap=(a,lo,hi)=>({op:'linearRemap',a,outputMin:lo,outputMax:hi});
const mix=(a,b,amount)=>({op:'mix',a,b,amount});
const norm=a=>({op:'normalize',a});
const threshold=(a,amount,sharpness=22)=>({op:'threshold',a,amount,sharpness});
const warp=(a,b,amount=.4)=>({op:'warp',a,b,amount,displacementScale:.5,offsetX:.13,offsetY:-.09,boundary:'mirror'});
export function makeCompositionStudy(seed){
 const source=makeGenome(rng(seed)),r=rng(seed+43187),palette=source.colorPalette;
 const n={...leaf(r,'fbm',false),frequency:1.3+r()*1.2,octaves:2,persistence:.35};
 const family=pick(r,['currents','faults','interference','clusters']);let carrier;
 if(family==='currents')carrier={...leaf(r,'fluid',false),dyeFrequencyX:3+r()*5,dyeFrequencyY:3+r()*5,vortexCount:3+r()*3|0};
 if(family==='faults')carrier=norm({op:'distanceTransform',a:{...leaf(r,'fracture',false),initialCracks:3,branchProbability:.015,crackWidth:.002},threshold:.15});
 if(family==='interference')carrier={...leaf(r,'waves',false),frequency:1.5+r(),planeFrequency:2,radialAmplitude:0,planeAmplitude:.5,modulation:.3};
 if(family==='clusters')carrier={...leaf(r,'cells',false),siteCount:3+r()*4|0,distanceMode:'nearest'};
 carrier=warp(carrier,n,.35+r()*.25);
 const lightGround=r()<.3,ground=lightGround?.96:.015,mainMask=threshold(mix(carrier,source.layers[0].field,.12),.28+r()*.13,65+r()*80);
 const detail=source.layers[0].field;
 const body=remap(mix(carrier,warp(detail,carrier,.25),.72),lightGround?.12:.22,lightGround?.72:.82);
 const layer=(field,alpha=1)=>({field,alpha,treatment:'applyPalette',colors:[...palette.colors],palette:0,opacity:1,blend:'normal'});
 const layers=[layer({op:'constant',value:ground}),layer(body,mainMask)];
 const accentMode=pick(r,['crossing','islands','traces']);
 if(accentMode==='crossing'){
  const band={...leaf(r,'waves',false),frequency:1.2,planeFrequency:2+r(),planeAmplitude:.5,radialAmplitude:0};
  const alpha={op:'multiply',a:threshold(warp(band,n,.5),.84,85),b:threshold(carrier,.5,55)};
  layers.push(layer(remap(carrier,.65,.95),alpha));
 }else if(accentMode==='islands')layers.push(layer(remap(detail,.58,.94),threshold(carrier,.86,95)));
 else{
  const strokes={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed:seed+71,field:carrier,flow:{op:'curl',field:n,amount:.6},strokeCount:450,steps:90,strokeOpacity:.5,strokeRadius:.8,speedScale:.9}};
  layers.push(layer(remap(carrier,.65,.95),{op:'multiply',a:strokes,b:threshold(carrier,.34,16)}));
 }
 const base={version:2,fieldFormat:'literal-v1',seed:source.seed,colorPalette:structuredClone(palette),layers,effects:[],lineage:{kind:'discovery',generator:'composition-study',family,accentMode,appearance:'preserved',parents:[]}};
 // Reapply the source's sampled symmetry to the composition, not merely its
 // interior texture. Preserve its mode choices and asymmetric probability.
 const symmetries=[];function collect(n){if(!n||typeof n!=='object')return;if(n.op==='symmetry'&&n.symmetry&&!symmetries.some(s=>JSON.stringify(s)===JSON.stringify(n.symmetry)))symmetries.push(structuredClone(n.symmetry));for(const k of ['a','b','field','source','driver','initialContours'])collect(n[k]);}
 collect(source.layers[0].field);
 if(symmetries.length){
  base.pipeline=[{op:'transform',symmetry:symmetries[0]}];
  if(source.lineage.symmetryPasses>=2&&symmetries.length>1)base.pipeline.push({op:'deform',warps:[{type:'noise',amount:.12,frequency:.25,phase:.3,angle:.2,seed:seed+171,octaves:3,lacunarity:2,persistence:.45}]},{op:'transform',symmetry:symmetries[1]});
 }
 base.lineage.symmetryPasses=base.pipeline?.filter(s=>s.op==='transform').length??0;
 const first=structuredClone(base),treatment=pick(r,['applyPalette','applyPalette','relief','glaze','iridescent']);
 if(treatment!=='applyPalette'){
  const stage={op:treatment,amount:.35,light:r(),frequency:.4};
  if(treatment==='relief')Object.assign(stage,{slopeStrength:5,ambient:.55,diffuse:.55,specular:.1,shininess:14});
  if(treatment==='glaze')Object.assign(stage,{baseAbsorption:.25,concentrationScale:1.4});
  if(treatment==='iridescent')Object.assign(stage,{baseThickness:110,thicknessRange:350,slopeStrength:5});
  base.layers[1].pipeline=[stage];base.lineage.appearance='developed';
 }
 base.lineage.material=treatment;first.lineage.material='applyPalette';
 return {g:base,skeleton:first,seed,family,material:treatment,symmetryPasses:base.lineage.symmetryPasses,insertions:[]};
}
