import {patternFormat} from './pattern-format.js';
import {migrateOperationSettings} from './operation-settings.js';
import {migrateGeneratorSettings} from './generator-settings.js?v=warp-distance-1';
import {migrateFracture} from './fracture-format.js';
import {migrateBranches} from './branches-format.js';
import {migrateGrowth} from './growth-format.js';
import {migrateReaction} from './reaction-format.js';
import {migrateFluid,encodeFluid} from './fluid-format.js';
import {migrateNoise} from './noise-format.js';
import {encodeGuidedComposites,decodeGuidedComposites} from './guided-composite-format.js';
import {encodeDeformations,decodeDeformations} from './deformation-format.js?v=warp-distance-1';
import {migrateFields,shapeFromCoverage,coverageFromShape} from './field-format.js?v=warp-distance-1';
export {shapeFromCoverage} from './field-format.js?v=warp-distance-1';
import {renameOperations} from './operation-names.js?v=warp-distance-1';
// Persistent language format. Rendering/genetic kernels lower these explicit
// operations to their existing execution records so GPU fusion stays available.
export const LAYER_FORMAT='explicit-compositing-v4';
const v3Format='explicit-compositing-v3';
const v2Format='explicit-compositing-v2';
// Only the first layer can bypass compositing without changing accumulated channels.
export function isIdentityComposite(layer,index,program){
 if(index!==0||layer.opacity!==1||layer.blend!=='normal'||layer.mask||program.composition)return false;
 // Keep the established encoding for untransformed layers, including legacy patterns.
 if(!layer.symmetry&&!layer.pipeline?.length)return treatments.has(layer.treatment);
 // Symmetry resamples coverage and surface effects preserve it. A fully opaque
 // material therefore still hides the initial black canvas after these steps.
 if(layer.treatment==='applyPalette')return layer.alpha===undefined||layer.alpha===1;
 return ['relief','iridescent','glaze'].includes(layer.treatment);
}
const previousFormat='explicit-compositing-v1';
export const coverageModes={island:'radialFade',void:'radialCutout',diagonal:'angledBand',clusters:'multipleSpots'};
const legacyModes=Object.fromEntries(Object.entries(coverageModes).map(([a,b])=>[b,a]));
const treatments=new Set(['applyPalette','contours','relief','ink','filaments','stipple','iridescent','glaze']);
function transform(value,encode){
 const seen=new WeakMap();
 function visit(item){
  if(!item||typeof item!=='object'||ArrayBuffer.isView(item))return item;
  if(seen.has(item))return seen.get(item);
  let out=item;seen.set(item,item);
  for(const [key,value] of Object.entries(item)){
   if(['titles','collections','favoriteFolders','descriptors','audit'].includes(key))continue;
   const next=visit(value);if(next!==value){if(out===item)out=Array.isArray(item)?item.slice():{...item};out[key]=next;}
  }
  if(item.version===2&&Array.isArray(item.layers)){
   if(encode&&[previousFormat,v2Format,v3Format].includes(item.layerFormat)){out=visit(transform(out,false));}
   else if(encode&&!item.layerFormat){
    out={...out,layerFormat:LAYER_FORMAT,layers:out.layers.map((layer,index)=>{
     const {treatment,mask,opacity,blend,...image}=layer;
     const local=mask?{op:'linearRemap',a:image.symmetry?{op:'transform',a:mask,symmetry:image.symmetry}:mask,inputMin:0,inputMax:1,outputMin:.12,outputMax:1}:null;
     const coverage=out.composition?shapeFromCoverage(out.composition):null;
     const combined=local&&coverage?{op:'multiply',a:local,b:coverage}:local??coverage??{op:'constant',value:1};
     if(isIdentityComposite(layer,index,out))return {image:{op:treatment,...image}};
     return {image:{op:treatment,...image},composite:{op:'composite',background:index?{op:'previousComposite',index:index-1}:{op:'constant',value:0},mask:combined,...Object.fromEntries(['opacity','blend'].filter(k=>Object.hasOwn(layer,k)).map(k=>[k,layer[k]]))}};
    })};
    delete out.composition;
   }else if(!encode&&item.layerFormat){
    if(![LAYER_FORMAT,v3Format,v2Format,previousFormat].includes(item.layerFormat))throw new Error('Unsupported layer format');
    let sharedCoverage,coverageSet=false;
    out={...out,layers:out.layers.map((layer,index)=>{
     if(!layer.image||!treatments.has(layer.image.op==='pigment'?'applyPalette':layer.image.op)||(layer.composite?.op!=='composite'&&!([LAYER_FORMAT,v3Format].includes(item.layerFormat)&&index===0&&!layer.composite)))throw new Error('Invalid image/composite operations');
     const {op,...image}=layer.image;
     if(['mask','opacity','blend','treatment'].some(k=>k in image))throw new Error('Compositing settings must belong to Composite');
     if(!layer.composite){const result={treatment:op==='pigment'?'applyPalette':op,...image,opacity:1,blend:'normal'};if(!isIdentityComposite(result,index,{}))throw new Error('Invalid omitted Composite');sharedCoverage=null;coverageSet=true;return result;}
     const {op:compositeOp,...composite}=layer.composite;
     if(item.layerFormat!==previousFormat){
      const expected=index?{op:'previousComposite',index:index-1}:item.layerFormat===v2Format?{op:'solidColor',color:[0,0,0]}:{op:'constant',value:0};
      if(JSON.stringify(composite.background)!==JSON.stringify(expected))throw new Error('Unsupported Composite background');
      delete composite.background;const parts=['multiplyMasks','multiply'].includes(composite.mask?.op)?[composite.mask.a,composite.mask.b]:[composite.mask];let local=null,coverage=null;
      for(const part of parts){if(part?.op==='linearRemap'&&part.inputMin===0&&part.inputMax===1&&part.outputMin===.12&&part.outputMax===1){if(image.symmetry){if(part.a?.op!=='transform'||JSON.stringify(part.a.symmetry)!==JSON.stringify(image.symmetry))throw new Error('Invalid mask transform');local=part.a.a;}else local=part.a;}else if(coverageFromShape(part)){coverage=coverageFromShape(part);}else if(part?.op==='remapMask'&&part.min===.12&&part.max===1&&JSON.stringify(part.symmetry)===JSON.stringify(image.symmetry)){local=part.field;}else if(part?.op==='coverageMask'&&legacyModes[part.mode]){const {op,mode,...params}=part;coverage={mode:legacyModes[mode],...params};}else if(part?.op!=='constant'||part.value!==1)throw new Error('Unsupported Composite mask');}
      if(coverageSet&&JSON.stringify(coverage)!==JSON.stringify(sharedCoverage))throw new Error('Inconsistent coverage masks');sharedCoverage=coverage;coverageSet=true;if(local)composite.mask=local;else delete composite.mask;
     }
     if(['mask','opacity','blend','treatment'].some(k=>k in image))throw new Error('Compositing settings must belong to Composite');
     return {treatment:op==='pigment'?'applyPalette':op,...image,...composite};
    })};delete out.layerFormat;
    if(item.layerFormat!==previousFormat&&sharedCoverage)out.composition=sharedCoverage;
    if(out.coverageMask){const {op,mode,...params}=out.coverageMask;if(op!=='coverageMask'||!legacyModes[mode])throw new Error('Invalid coverage mask');out.composition={mode:legacyModes[mode],...params};delete out.coverageMask;}
   }
  }
  seen.set(item,out);return out;
 }
 return visit(value);
}
const encodeBase=value=>migrateOperationSettings(migrateGeneratorSettings(encodeFluid(encodeGuidedComposites(encodeDeformations(transform(migrateNoise(migrateFields(migrateFracture(migrateBranches(migrateGrowth(migrateReaction(renameOperations(value))))))),true))))));
const decodeBase=value=>migrateOperationSettings(migrateGeneratorSettings(migrateFluid(migrateNoise(migrateFields(transform(decodeDeformations(decodeGuidedComposites(migrateFracture(migrateBranches(migrateGrowth(migrateReaction(renameOperations(value))))))),false))))));

export const encodePrograms=value=>{const result=patternFormat(encodeBase(patternFormat(value,false)),true);return JSON.stringify(result)===JSON.stringify(value)?value:result;};
export const decodePrograms=value=>decodeBase(patternFormat(value,false));

// Rendering uses explicit image dependencies. decodePrograms remains the
// compatibility API for older editing and genetic operations.
import {prepareImages} from './image-graph.js';
export const renderPrograms=value=>decodeBase(patternFormat(prepareImages(value),false));
