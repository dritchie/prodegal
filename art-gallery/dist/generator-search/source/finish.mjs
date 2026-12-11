// Apply a finishing operation to the shared scalar field before palette mapping.
import {sampleStyle} from './sampler-v9.mjs';
import {buildGraph} from './graph/graph.js';
import {deformField} from './engine/guided-abstractions.js';
export function finish(sample,recipe,seed){
 const {choices:c,genome:g}=sample;
 if(!g.layers)return sample;
 const kind=c.marks??c.appearance;
 const group=['texture','tone','gradient','atmosphere'].includes(kind)&&c.deformation==='none'?'soft':
  kind;
 const rule=recipe[group];
 const u=(Math.imul(seed^0x7a41e3,0x6c8e9cf5)>>>0)/4294967296;
 const op=Array.isArray(rule)?rule.find(r=>u<r.until)?.op:rule;
 if(!op)return sample;
 const layer=g.layers.find(l=>l.field.op!=='constant');
 if(!layer)return sample;
 const f=layer.field;
 if(op==='echo'){
  layer.field={op:'warp',a:f,b:f,amount:.72,displacementScale:.18,offsetX:.13,offsetY:-.09};
 }else if(op==='incise'){
  const detail={op:'patternChannel',channel:'coverage',source:{op:'contourBands',seed:g.seed,field:f,lineFrequency:14,lineWidth:.14,lineSharpness:32,baseCoverage:0}};
  layer.field={op:'mix',a:f,b:detail,amount:.18};
 }else if(op==='weather'){
  const driver={op:'fbm',basis:'perlin',seed:g.seed,frequency:2.7,octaves:4,lacunarity:2.03,persistence:.46};
  layer.field=deformField('curl',f,driver,g.seed);
  layer.field.warps[0].amount=.085;
 }else if(op==='light'){
  Object.assign(layer,{treatment:'relief',slopeStrength:6,ambient:.41,diffuse:.76,specular:.38,shininess:24,lightElevation:.46});
 }else if(op==='rake'){
  if(layer.treatment!=='relief')return sample;
  Object.assign(layer,{slopeStrength:14,ambient:.19,diffuse:.96,specular:.49,shininess:32,lightElevation:.32});
 }else if(op==='halo'){
  if(g.pipeline?.length)return sample;
  g.pipeline=[{op:'bloom',threshold:.37,highlightGain:1.6,blurRadius:.008,secondaryRadius:.004,intensity:.48}];
 }else if(op==='space'){
  const tune=n=>{
   if(!n||typeof n!=='object')return;
   if(['contourBands','hatching'].includes(n.op)){
    n.lineFrequency=Math.max(3,n.lineFrequency*.62);
    n.lineWidth=Math.min(.54,n.lineWidth*1.4);
    if(n.op==='hatching')n.hatchSlope*=.65;
   }
   Object.values(n).forEach(tune);
  };
  tune(layer.mask);
 }else throw Error(op);
 return {...sample,edits:{...sample.edits,finish:op},nodes:buildGraph(g).nodes.length};
}
export function sampleFinished(seed,c,norm){
 const base=sampleStyle(seed,c,norm);
 base.genome=JSON.parse(JSON.stringify(base.genome));
 return finish(base,c.finish,seed);
}
