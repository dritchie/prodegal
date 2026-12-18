import {operationSettings} from './operation-settings.js';
import {isVectorExpression} from './expression-types.js?v=warp-distance-1';
export const patternOps=['contourBands','hatching','stipplePattern','traceFlow'];
export const patternTreatment={contourBands:'contours',hatching:'ink',stipplePattern:'stipple',traceFlow:'filaments'};
const opFor=Object.fromEntries(Object.entries(patternTreatment).map(([a,b])=>[b,a]));
export function splitPattern(layer,seed,randomBefore=[]){
 const op=opFor[layer.treatment??layer.op];if(!op)return null;
 const settings=operationSettings(layer),pattern={op,field:layer.field,...settings};
 if(op==='traceFlow'){
  delete pattern.fieldInfluence;
  pattern.flow=(settings.fieldInfluence===0)?layer.flow:{op:'add',inputType:'velocity',a:layer.flow,b:{op:'directionField',field:layer.field,amount:settings.fieldInfluence,turns:6.283/(2*Math.PI)}};
 }
 if(['traceFlow','stipplePattern'].includes(op)){pattern.seed=layer.patternSeed??seed; if(layer.patternSeed===undefined&&randomBefore.length)pattern.randomBefore=randomBefore;}
 return pattern;
}
const read=(source,channel)=>({op:'patternChannel',source,channel});
export const patternColorField=pattern=>pattern.op==='contourBands'
 ?{op:'linearRemap',a:pattern.field,inputMin:0,inputMax:1,outputMin:.3,outputMax:1}
 :read(pattern,'value');
export function patternCoverageField(pattern,image={}){
 let mask=read(pattern,'coverage');
 for(const stage of image.pipeline??[]){
  if(stage.op==='deform')mask={...stage,a:mask};
  if(stage.op==='transform')mask={op:'transform',a:mask,symmetry:stage.symmetry};
 }
 return image.symmetry?{op:'transform',a:mask,symmetry:image.symmetry}:mask;
}
// The serialized image expression separates colorization, coverage, and the
// first contour layer's palette-colored background. Evaluation may fuse this
// exact expression back into the established CPU/GPU kernels.
export function encodePatternLayer(layer,index,seed,randomBefore=[]){
 const image=layer.image,pattern=splitPattern(image,seed,randomBefore);if(!pattern)return layer;
 const settings=operationSettings(image),{op,field,flow,frequency,...rest}=image;
 for(const k of Object.keys(settings))delete rest[k];
 const {pipeline,symmetry,patternSeed,contourColorField,contourBackgroundLight,...palette}=rest;
 let result={op:'applyPalette',...palette,field:contourColorField??patternColorField(pattern),alpha:read(pattern,'coverage')},composite=layer.composite;
 if(op==='contours'&&index===0)result={op:'composite',foreground:result,background:{op:'applyPalette',...palette,...(contourBackgroundLight!==undefined?{light:contourBackgroundLight}:{}),field:{op:'constant',value:0}},mask:{op:'constant',value:1},opacity:1,blend:'normal'};
 // A first image already contains premultiplied RGB for display over black.
 // Retain its alpha; an explicit identity Composite would only add clutter.
 if(index===0&&!pipeline?.length&&!symmetry&&composite?.opacity===1&&composite.blend==='normal'&&composite.mask?.op==='constant'&&composite.mask.value===1)composite=null;
 const {composite:previousComposite,...baseLayer}=layer;
 // Compatibility information describes the original random stream and unused
 // stored controls; it is not an executable material or a palette operation.
 return {...baseLayer,...(composite?{composite}:{}),image:{...result,...(pipeline?{pipeline}:{}),...(symmetry?{symmetry}:{})},patternFormat:{version:3,original:{frequency,...Object.fromEntries(Object.keys(settings).filter(k=>Object.hasOwn(image,k)).map(k=>[k,image[k]])),...(flow?{flow}:{}),...Object.fromEntries(['scale','detail','bias'].filter(k=>Object.hasOwn(image,k)).map(k=>[k,image[k]]))}}};
}
export function decodePatternLayer(layer,index,programSeed){
 if(!layer.patternFormat)return layer;
 const version=layer.patternFormat.version;if(![1,2,3].includes(version))throw new Error('Unknown material pattern format');
 const image=layer.image,first=image.op==='composite',palette=first?image.foreground:image;
 let maskSource=first?image.mask:layer.composite?.mask;while(maskSource?.a)maskSource=maskSource.a;
 const pattern=version===1?palette?.field?.source:version===3?palette?.alpha?.source:maskSource?.source;
 if(palette?.op!=='applyPalette'||!patternOps.includes(pattern?.op))throw new Error('Invalid pattern color input');
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 // Learned contours can route a separate scalar to the palette and sample
 // the background light independently. Keep both inputs through edit/export.
 const explicitContour=version===3&&first&&pattern.op==='contourBands';
 const overrides={};
 if(explicitContour){
  if(!equal(palette.field,patternColorField(pattern))&&typeof palette.field?.op==='string'&&!isVectorExpression(palette.field))overrides.contourColorField=palette.field;
  if(Number.isFinite(image.background?.light)&&image.background.light!==palette.light)overrides.contourBackgroundLight=image.background.light;
 }
 if(version===1){if(!equal(palette.field,read(pattern,'value'))||!equal(palette.coverage,read(pattern,'coverage'))||!equal(palette.height,pattern.field))throw new Error('Unsupported pattern channel routing');}
 else if((!overrides.contourColorField&&!equal(palette.field,patternColorField(pattern)))||'coverage' in palette||'height' in palette)throw new Error('Unsupported pattern color routing');
 if(version===3&&!equal(palette.alpha,read(pattern,'coverage')))throw new Error('Invalid palette alpha');
 const original=layer.patternFormat.original??{},treatment=patternTreatment[pattern.op];
 if(first){const {field,alpha,coverage,height,op,...colors}=palette;if(index!==0||treatment!=='contours'||image.opacity!==1||image.blend!=='normal'||!equal(image.mask,version!==2?{op:'constant',value:1}:read(pattern,'coverage'))||!equal(image.background,{op:'applyPalette',...colors,...(overrides.contourBackgroundLight!==undefined?{light:overrides.contourBackgroundLight}:{}),field:{op:'constant',value:0}}))throw new Error('Invalid contour background');}
 const {field,alpha,coverage,height,op,...colors}=palette,{seed,randomBefore,flow,...parameters}=pattern;delete parameters.op;delete parameters.field;
 let sourceFlow=flow,fieldInfluence=0;
 if(['vectorAdd','add'].includes(flow?.op)&&flow.b?.op==='directionField'&&equal(flow.b.field,pattern.field)&&flow.b.turns===6.283/(2*Math.PI)){sourceFlow=flow.a;fieldInfluence=flow.b.amount;}
 const restored={op:treatment,...colors,field:pattern.field,...original,...parameters,...overrides,...(seed!==undefined&&seed!==programSeed?{patternSeed:seed}:{}),...(treatment==='filaments'?{flow:sourceFlow,fieldInfluence}:{}),...(image.pipeline?{pipeline:image.pipeline}:{}),...(image.symmetry?{symmetry:image.symmetry}:{})};
 // Reuse original omitted defaults so saving/loading does not change identities.
 for(const k of Object.keys(operationSettings(restored)))if(!Object.hasOwn(original,k)&&restored[k]===operationSettings({op:treatment,frequency:original.frequency})[k])delete restored[k];
 const {patternFormat,...out}=layer;
 if(version===2&&!first){const coverage=patternCoverageField(pattern,image),mask=out.composite?.mask;
  if(equal(mask,coverage))out.composite={...out.composite,mask:{op:'constant',value:1}};
  else if(mask?.op==='multiply'&&equal(mask.a,coverage))out.composite={...out.composite,mask:mask.b};
  else throw new Error('Invalid pattern composite mask');
 }
 return {...out,image:restored};
}
export function patternFormat(value,encode){
 function visit(v){if(!v||typeof v!=='object'||ArrayBuffer.isView(v))return v;if(Array.isArray(v))return v.map(visit);
  let out={...v};for(const [k,x]of Object.entries(v))if(!['titles','collections','favoriteFolders','descriptors','audit','lineage'].includes(k))out[k]=visit(x);
  if(out.version===2&&out.layerFormat&&Array.isArray(out.layers)){
   const prior=[];out.layers=out.layers.map((l,i)=>{if(encode){if(l.patternFormat)return l;const p=splitPattern(l.image,out.renderSeed??out.seed,prior.slice()),next=encodePatternLayer(l,i,out.renderSeed??out.seed,prior.slice());if(p&&l.image.patternSeed===undefined&&['traceFlow','stipplePattern'].includes(p.op)){const {randomBefore,...entry}=p;prior.push(entry);};return next;}return decodePatternLayer(l,i,out.renderSeed??out.seed);});
  }return out;
 }return visit(value);
}
