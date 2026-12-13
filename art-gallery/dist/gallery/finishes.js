import {applyMotif} from './motifs.js';
export function strengthen(genome){
 function visit(n){
  if(!n||typeof n!=='object')return;
  if(n.op==='hatching'||n.op==='contourBands'){
   n.lineFrequency*=.68;n.lineWidth=Math.min(.48,n.lineWidth*1.75);
   if(n.op==='hatching')n.hatchSlope*=.55;
  }
  Object.values(n).forEach(visit);
 }
 if(!genome.layers){visit(genome.graph);return;}
 const ground=genome.layers[0].colors[0];
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
 const target=rgb(ground).reduce((a,b)=>a+b)<382?255:0;
 for(const layer of genome.layers){
  if(!layer.mask)continue;
  visit(layer.mask);
  layer.colors=layer.colors.map(h=>'#'+rgb(h).map(v=>Math.round(.72*v+.28*target).toString(16).padStart(2,'0')).join(''));
 }
}
import {deformField} from '../guided-abstractions.js';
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
 return {...sample,edits:{...sample.edits,finish:op}};
}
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
 return {...sample,edits:{...sample.edits,detail:op}};
}
export function tune(sample,key,value,applyJump=contourGround){
 const {genome:g,choices:c}=sample;
 if(!g.layers)return sample;
 if(key.startsWith('motif-')){
  if(!applyMotif(g,c,key.slice(6),value))return sample;
  return {...sample,edits:{...sample.edits,[key]:value}};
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
  if(!applyJump(g,layer,c,kind,key.slice(5),value,sample.seed))return sample;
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
 return {...sample,edits:{...sample.edits,[key]:value}};
}

// The accepted recipe only uses the partial contour underpainting.
// Other historical experiments stay outside the gallery dependency tree.
function contourGround(g,layer,c,kind,target,op,seed){
 if(target!=='contours'||kind!==target||op!=='partial'||!layer.mask)return false;
 if((Math.imul(seed,0x9e3779b1)>>>0)>=.5*4294967296)return false;
 const base=g.layers[0];
 if(base===layer||base.field.op!=='constant')return false;
 Object.assign(base,{field:layer.field,treatment:'relief',colors:layer.colors,slopeStrength:9,
  ambient:.15,diffuse:.44,specular:.29,shininess:32,lightElevation:.34});
 return true;
}
