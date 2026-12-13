import {compactBlackGround} from '../../black-ground.js';
import {sampleFinished} from './finish.mjs';
import {buildGraph} from './graph/graph.js';
import * as edits from '../../gallery/finishes.js';
function measured(edit){
 return (sample,...args)=>{
  const result=edit(sample,...args);
  if(result!==sample)result.nodes=buildGraph(result.genome).nodes.length;
  return result;
 };
}
export const refineDetail=measured(edits.refineDetail);
export const tune=measured((sample,key,value)=>edits.tune(sample,key,value,jump));
import {generate,fieldWithPrior} from './library-v6.mjs';
export function sampleDetailed(seed,c,norm,archived){
 if(c.optimizePriors)archived=undefined;
 if(c.libraryPriors?.field){
  const original=archived?.choices.field??generate(seed,c.libraryVersion).choices.field;
  const field=fieldWithPrior(seed,original,c.libraryPriors.field);
  if(field!==original){
   archived=undefined;
   c={...c,sourceMode:'fixed',fixedSource:field};
  }
 }
 const sample=archived??sampleFinished(seed,c,norm);
 let result=refineDetail({...sample,seed},c.detail,c.singlePass??true);
 for(const [key,value] of Object.entries(c.tune??{})){
  // Old controls were converted after the historical edits, before new trials.
  if(c.convertControl&&!['reaction','hatch','jump-contours'].includes(key))c.convertControl(result.genome);
  const rule=c.motifRules?.[key];
  if(rule){
   const kind=result.choices.marks??result.choices.appearance;
   if(rule.styles&&!rule.styles.includes(kind))continue;
   if((Math.imul(seed,0x27d4eb2d)>>>0)/4294967296>=rule.rate)continue;
  }
  const fields=c.gates?.[key];
  if(!fields||fields.includes(result.choices.field))result=tune(result,key,value);
 }
 return finalizeGround(result,c.iteration);
}

// Ink edits need the original ground, even if it starts black. Compact only
// after all edits and preserve the graph counts of archived experiments.
export function finalizeGround(sample,iteration){
 if(iteration<=566)return sample;
 const genome=compactBlackGround(sample.genome);
 return genome===sample.genome?sample:{...sample,genome,nodes:buildGraph(genome).nodes.length};
}

import {sourceNode,rewriteField} from './engine/guided-abstractions.js';
function jump(g,layer,c,kind,target,op,sampleSeed){
 const regular=['waves','gyroid','cells'].includes(c.field);
 const group=kind==='texture'?(regular?'plain':'complex'):
  kind==='relief'?(regular?'ridges':'rough'):kind;
 const eligible={
  haze:['tone','gradient','atmosphere'].includes(kind),
  rippleLight:kind==='relief'&&['waves','cells'].includes(c.field),
  ripples:c.field==='radial'&&kind==='texture',
  plates:c.field==='radial'&&kind==='relief',
  mesh:group==='plain'&&c.field!=='cells',
  facets:group==='plain'&&c.field==='cells',
  islands:kind==='relief'&&['deposition','fluid','physarum'].includes(c.field),
  clouds:['tone','gradient','atmosphere'].includes(kind),
  shadows:kind==='texture'&&layer.field.op==='difference'&&layer.field.b?.op==='warp',
  stripped:kind==='relief'&&['waves','cells'].includes(c.field)&&layer.field.op==='difference',
  rock:kind==='relief'&&['terrain','ridged','gabor'].includes(c.field),
  pen:kind==='contours'&&g.layers[0].field.op==='constant',
  strata:group==='ridges'&&c.field!=='gyroid',
  lattice:group==='ridges'&&c.field==='gyroid',
  mist:kind==='atmosphere'||kind==='gradient'||kind==='tone',
  ink:kind==='hatch',
  rings:c.field==='radial'&&kind!=='contours'&&kind!=='hatch'
 };
 if(!eligible[target]&&target!==group&&!(target==='soft'&&['gradient','atmosphere','tone'].includes(group)))return false;
 const f=layer.field;
 const driver=sourceNode('fbm',g.seed^1234);
 const fluid=sourceNode('fluid',g.seed,driver);
 const mix=(a,b,amount)=>({op:'mix',a,b,amount});
 const warp=(a,b)=>({op:'warp',a,b,amount:.63,displacementScale:.26,offsetX:.18,offsetY:-.11,boundary:'mirror'});
 if(op==='partial'){
  if((Math.imul(sampleSeed,0x9e3779b1)>>>0)>=.5*4294967296)return false;
  op='undercut';
 }
 if(op==='crest')layer.field={op:'ridge',a:f};
 else if(op==='cutPaper')layer.field={op:'terrace',a:f,levels:9};
 else if(op==='bend'||op==='taper'){
  layer.field={op:'deform',a:f,boundary:'mirror',warps:[{type:op,amount:.42,angle:(g.seed%360)*Math.PI/180,cx:0,cy:0,seed:g.seed}]};
 }else if(op==='drift'||op==='scrape'){
  const ridges=sourceNode('ridged',g.seed,driver);
  const displaced=warp(f,ridges);
  layer.field=op==='drift'?displaced:mix(f,{op:'difference',a:f,b:displaced},.63);
 }else if(op==='scuff'||op==='dust'){
  const n=sourceNode('fbm',g.seed,driver);
  n.frequency=8.4;
  layer.field=op==='scuff'?warp(f,n):mix(f,n,.14);
 }else if(op==='veil'||op==='frost'){
  const detail={op:'difference',a:f,b:warp(f,f)};
  layer.field=op==='veil'?mix(f,detail,.53):{op:'ridge',a:detail};
 }else if(op==='silver'||op==='tint'){
  if(op==='silver')layer.field={op:'invert',a:f};
  else layer.field=mix(f,f.a,.22);
 }else if(op==='short'||op==='long'){
  Object.assign(f.b,{amount:op==='short' ? .23 : .95,displacementScale:op==='short' ? .12 : .48});
 }else if(op==='fault'||op==='facet'){
  const detail={op:'difference',a:f,b:warp(f,f)};
  layer.field=op==='fault'?detail:mix(f,detail,.27);
 }else if(op==='bleed'||op==='break'){
  if(!layer.mask)return false;
  layer.mask=op==='bleed'?mix(layer.mask,warp(layer.mask,f),.35):{op:'difference',a:layer.mask,b:warp(layer.mask,f)};
 }else if(op==='unscaled'||op==='fold'){
  if(f.op!=='normalize'||f.a.op!=='difference')return false;
  layer.field=op==='unscaled'?f.a:{op:'ridge',a:f.a};
 }else if(op==='split'||op==='interfere'){
  const bent=warp(f,sourceNode('cells',g.seed,driver));
  layer.field=op==='split'?bent:{op:'difference',a:f,b:bent};
 }else if(op==='etched'||op==='emboss'){
  const edge=rewriteField('contour',f,driver,g.seed);
  layer.field=op==='etched'?mix(f,edge,.35):warp(f,edge);
 }else if(op==='lace'||op==='braid'){
  if(!layer.mask)return false;
  layer.mask=op==='lace'?warp(layer.mask,f):mix(layer.mask,warp(layer.mask,f),.44);
 }else if(op==='slip'||op==='torn'){
  const w=warp(f,sourceNode('ridged',g.seed,driver));
  layer.field=op==='slip'?mix(f,w,.43):{op:'difference',a:f,b:w};
 }else if(op==='chisel')layer.field=rewriteField('advect',f,f,g.seed);
 else if(op==='inlay')layer.field=rewriteField('image',f,driver,g.seed);
 else if(op==='raw')layer.field={op:'difference',a:f,b:warp(f,f)};
 else if(op==='negative')layer.field={op:'normalize',a:{op:'difference',a:f,b:warp(f,f)}};
 else if(op==='cross')layer.field=mix(f,warp(sourceNode('gyroid',g.seed,driver),f),.28);
 else if(op==='foil'||op==='glass'){
  if(!layer.mask||g.layers[0]===layer)return false;
  const base=g.layers[0];
  base.field=op==='foil'?f:warp(f,f);
  base.treatment=op==='foil'?'iridescent':'applyPalette';
  base.colors=layer.colors;
 }else if(op==='vortex')layer.field=warp(f,fluid);
 else if(op==='veins')layer.field=mix(f,warp(fluid,f),.48);
 else if(op==='undercut'||op==='tarnish'){
  if(!layer.mask)return false;
  const base=g.layers[0];
  if(base===layer||base.field.op!=='constant')return false;
  if(op==='undercut'){
   base.field=f;
   Object.assign(base,{treatment:'relief',colors:layer.colors,slopeStrength:9,ambient:.15,diffuse:.44,specular:.32,shininess:32,lightElevation:.34});
  }else{
   layer.mask=mix(layer.mask,warp(f,driver),.39);
  }
 }else throw Error(op);
 return true;
}
