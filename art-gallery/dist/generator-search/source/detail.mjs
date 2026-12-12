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
export function sampleDetailed(seed,c,norm,archived){
 const sample=archived??sampleFinished(seed,c,norm);
 let result=refineDetail({...sample,seed},c.detail,c.singlePass??true);
 for(const [key,value] of Object.entries(c.tune??{})){
  const fields=c.gates?.[key];
  if(!fields||fields.includes(result.choices.field))result=tune(result,key,value);
 }
 return result;
}
export function tune(sample,key,value){
 const {genome:g,choices:c}=sample;
 if(!g.layers||c.marks==='flow')return sample;
 const layer=g.layers.find(l=>l.field.op!=='constant');
 if(!layer)return sample;
 const kind=c.marks??c.appearance;
 if(key.startsWith('jump-')){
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
 if(op==='drift'||op==='scrape'){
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
