import {compactBlackGround} from '../../black-ground.js';
import {applyMotif} from './motifs.mjs';
import {sampleFinished} from './finish.mjs';
import {buildGraph} from './graph/graph.js';
const sparse=['fracture','growth','branches','julia','reaction','flame'];
export function refineDetail(sample,recipe,singlePass=true){
 const {genome:g,choices:c}=sample;
 if(!g.layers||c.marks==='flow')return sample;
 const group=sparse.includes(c.field)?'sparse':c.field==='radial'?'radial':['gradient','tone','atmosphere'].includes(c.marks??c.appearance)?'soft':null;
 const op=recipe[group];
 if(!op)return sample;
 const layer=g.layers.find(l=>l.field.op!=='constant');
 if(!layer)return sample;
 const f=layer.field;
 const mix=(a,b,amount)=>({op:'mix',a,b,amount});
 const noise={op:'fbm',basis:'perlin',seed:g.seed,frequency:4.7,octaves:5,lacunarity:2.07,persistence:.52};
 if(['distance','distort','steps','wash'].includes(op)){
  const d={op:'normalize',a:{op:'distanceTransform',a:f,threshold:.35}};
  const surface=op==='distort'?{op:'warp',a:d,b:noise,amount:.38,displacementScale:.19,offsetX:.13,offsetY:-.09}:
   op==='steps'?mix(d,{op:'terrace',a:d,levels:9},.52):d;
  // A displaced incoming field already ends in Warp. Use the warped
  // distance surface directly instead of superimposing both results.
  layer.field=op==='wash'?mix(d,noise,.28):
   singlePass&&f.op===surface.op?surface:mix(f,surface,.68);
 }else if(op==='patina'){
  layer.field=mix(f,noise,.26);
 }else if(op==='cut'){
  layer.field={op:'warp',a:f,b:noise,amount:.42,displacementScale:.14,offsetX:.25,offsetY:.05};
 }else if(op==='offset'){
  layer.field={op:'warp',a:f,b:f,amount:.32,displacementScale:.12,offsetX:.16,offsetY:-.14};
 }else throw Error(op);
 return {...sample,edits:{...sample.edits,detail:op},nodes:buildGraph(g).nodes.length};
}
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
export function tune(sample,key,value){
 const {genome:g,choices:c}=sample;
 if(!g.layers)return sample;
 if(key.startsWith('motif-')){
  if(!applyMotif(g,c,key.slice(6),value))return sample;
  return {...sample,edits:{...sample.edits,[key]:value},nodes:buildGraph(g).nodes.length};
 }
 if(c.marks==='flow')return sample;
 const layer=g.layers.find(l=>l.field.op!=='constant');
 if(!layer)return sample;
 const kind=c.marks??c.appearance;
 if(key==='glazeDepth'){
  if(layer.treatment!=='glaze')return sample;
  layer.concentrationScale=value;
 }else if(key==='softSpecular'){
  if(layer.treatment!=='relief'||!['radial','gyroid','waves'].includes(c.field))return sample;
  layer.shininess=value;
  layer.specular=value===10 ? .29 : .52;
 }else if(key==='inkRhythm'){
  const n=layer.mask?.source;
  if(kind!=='contours'||!n?.lineFrequency)return sample;
  n.lineFrequency*=value;
  n.lineWidth=Math.min(.5,n.lineWidth/Math.sqrt(value));
 }else if(key==='nib'||key==='slope'){
  const n=layer.mask?.source;
  if(kind!=='hatch'||n?.op!=='hatching')return sample;
  if(key==='nib')n.lineWidth=value;
  else n.hatchSlope=Math.sign(n.hatchSlope)*value;
 }else if(['orbit','waveform','carrier','sites','period','bands','terrainMass','ringPitch','cellRange','waveRange','cellSpacing','waveBend'].includes(key)){
  const family={orbit:'radial',waveform:'waves',carrier:'gabor',sites:'cells',period:'gyroid',bands:'shapes',terrainMass:'terrain',ringPitch:'radial',cellRange:'cells',waveRange:'waves',cellSpacing:'cells',waveBend:'waves'}[key];
  if(c.field!==family)return sample;
  const seen=new Set();
  function adjust(n){
   if(!n||typeof n!=='object'||seen.has(n))return;
   seen.add(n);
   if(key==='terrainMass'&&n.op==='fbm'&&n.persistence===.45){
    n.frequency*=value;
    n.octaves=value<1?6:3;
    n.persistence=value<1 ? .49 : .4;
   }
   if(key==='ringPitch'&&n.op==='shapes'&&n.profile==='bands')n.frequency*=value;
   if(key==='cellRange'&&n.op==='cells'){
    const u=(Math.imul(n.seed,0x9e3779b1)>>>0)/4294967296;
    n.siteCount=Math.round(value*(.72+.56*u));
   }
   if(key==='waveRange'&&n.op==='waves'){
    const u=(Math.imul(n.seed,0x9e3779b1)>>>0)/4294967296;
    n.planeFrequency*=1+value*(2*u-1);
    n.radialFrequency*=1+value*(1-2*u);
   }
   if(key==='cellSpacing'&&n.op==='cells'){
    // Keep more open space around ink and reserve finer structure for light.
    const ink=kind==='hatch'||kind==='contours';
    n.siteCount=Math.round(n.siteCount*(ink ? .82 : value));
   }
   if(key==='waveBend'&&n.op==='waves'){
    const u=(Math.imul(n.seed,0x9e3779b1)>>>0)/4294967296;
    n.modulation*=1+value*(2*u-1);
    n.radialAmplitude*=1+value*(u-.5);
   }
   if(key==='period'&&n.op==='gyroid')n.frequency*=value;
   if(key==='sites'&&n.op==='cells')n.siteCount=value;
   if(key==='bands'&&n.op==='shapes')n.bandFrequency=value;
   if(key==='orbit'&&n.op==='shapes'&&n.profile==='bands'){
    n.x=n.x<.5 ? .27 : .73;
    n.y=n.y<.5 ? .37 : .63;
    if(value==='broad')n.frequency*=.61;
   }
   if(key==='waveform'&&n.op==='waves'){
    n.modulation=1.25;
    n.planeFrequency=value==='long'?1.4:4.2;
    n.radialFrequency=value==='long'?2.7:5.1;
    n.radialAmplitude=typeof value==='number'?value:.21;
   }
   if(key==='carrier'&&n.op==='gabor'){
    n.carrierFrequency=value==='ribbon'?1.4:2.5;
    n.cellFrequency=value==='ribbon'?3:4;
    n.envelopeFalloff=value==='ribbon'?1.8:5;
   }
   Object.values(n).forEach(adjust);
  }
  adjust(g.layers);
 }else if(key.startsWith('jump-')){
  if(!jump(g,layer,c,kind,key.slice(5),value,sample.seed))return sample;
 }else if(['contours','hatch'].includes(key)){
  if(kind!==key)return sample;
  const sources=key==='hatch'&&!layer.mask?.source?[layer.mask?.a?.source,layer.mask?.b?.source]:[layer.mask?.source];
  if(!sources.some(n=>n?.lineFrequency))return sample;
  for(const source of new Set(sources)){
   if(!source?.lineFrequency)continue;
   source.lineFrequency=Math.max(2,source.lineFrequency*value);
   source.lineWidth=Math.min(.58,source.lineWidth/Math.sqrt(value));
  }
 }else if(['gabor','fluid','deposition','shapes','waves'].includes(key)){
  if(c.field!==key)return sample;
  const seen=new Set();
  const visit=n=>{
   if(!n||typeof n!=='object'||seen.has(n))return;
   seen.add(n);
   if(n.op===key){
    if(key==='gabor')n.carrierFrequency=value;
    if(key==='fluid')n.vortexCount=value;
    if(key==='deposition')n.dropCount=value;
    if(key==='shapes')n.coordinateScale=value;
    if(key==='waves')n.modulation=value;
   }
   Object.values(n).forEach(visit);
  };
  visit(g.layers);
 }else if(key==='reaction'){
  if(c.field!=='reaction')return sample;
  const visit=n=>{
   if(!n||typeof n!=='object')return;
   if(n.op==='reaction'){
    n.spotCount=value;
    n.spotRadiusMin=value===12?3:1.5;
    n.seedStrength=value===12 ? .28 : .39;
   }
   Object.values(n).forEach(visit);
  };
  visit(g.layers);
 }else if(key==='softLight'){
  if(!['tone','gradient','atmosphere'].includes(kind))return sample;
  Object.assign(layer,{treatment:'relief',slopeStrength:7,ambient:.46,diffuse:.67,specular:.28,shininess:18,lightElevation:value});
 }else if(key==='waveLight'){
  if(c.field!=='waves'||kind!=='relief'||layer.treatment!=='relief')return sample;
  layer.slopeStrength=value;
 }else throw Error(key);
 return {...sample,edits:{...sample.edits,[key]:value},nodes:buildGraph(g).nodes.length};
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
