// Public image expressions are nested. Flatten them once in dependency order
// so object sharing survives the JSON bridge to the tensor compiler.
import {encodePatternLayer,decodePatternLayer,patternOps,patternColorField} from './pattern-format.js';
import {isVectorExpression} from './expression-types.js?v=warp-distance-1';
import {coverageFromShape} from './field-format.js?v=warp-distance-1';

const materials=new Set(['applyPalette','glaze','relief','iridescent','ink','contours','stipple','filaments']);
const modes=new Set(['normal','screen','multiply','difference','softlight']);
const skip=new Set(['titles','collections','favoriteFolders','descriptors','audit','lineage']);
const one={op:'constant',value:1};
function requireInput(ok,why){if(!ok)throw Error('Invalid image graph: '+why);}

export function imagePlan(g){
 const canvas={},images=[],outputs=[],seen=new Map();
 const add=n=>images.push(n)-1;
 function emit(x){
  requireInput(x&&typeof x==='object','missing image');
  if(x.op==='previousComposite'){
   requireInput(Number.isInteger(x.index)&&outputs[x.index]!==undefined,'unresolved previousComposite');
   return outputs[x.index];
  }
  if(seen.has(x))return seen.get(x);
  let id;
  if(x.op==='constant'||x.op==='solidColor'){
   const color=x.op==='constant'?Array(3).fill(x.value):x.color;
   requireInput(Array.isArray(color)&&color.length===3&&color.every(Number.isFinite),'invalid solid color');
   id=add({kind:'solid',color});
  }else if(x.op==='imageStage'){
   id=add({kind:'stage',input:emit(x.input),pipeline:x.pipeline});
  }else if(x.op==='composite'){
   const background=x.background===canvas?-1:emit(x.background),foreground=emit(x.foreground);
   const {opacity=1,blend='normal',mask=one,pipeline,symmetry}=x;
   requireInput(modes.has(blend)&&Number.isFinite(opacity)&&opacity>=0&&opacity<=1,'invalid blend or opacity');
   requireInput(mask&&typeof mask.op==='string'&&!isVectorExpression(mask),'expected scalar mask');
   id=add({kind:'composite',background,foreground,opacity,blend,mask,pipeline,symmetry});
  }else{
   const {op,...params}=x;
   const treatment=op==='pigment'?'applyPalette':op;
   requireInput(materials.has(treatment)&&x.field&&!isVectorExpression(x.field),'invalid material or field');
   id=add({...params,kind:'paint',treatment});
  }
  seen.set(x,id);
  return id;
 }
 if(g.image){
  requireInput(!g.layers,'ambiguous output');
  emit(g.image);
 }else{
  requireInput(Array.isArray(g.layers)&&g.layers.length>=1,'source count');
  for(const [i,l] of g.layers.entries()){
   let {image,composite}=l;
   if(l.patternFormat){
    // Fuse the pattern and its channel readers only. Its background and
    // mask are independent graph inputs, even on the first contour.
    if(l.patternFormat.version===3){
     const nested=image.op==='composite';
     const input=nested?image.foreground:image,pattern=input?.alpha?.source;
     const canonical=input?.op==='applyPalette'&&patternOps.includes(pattern?.op)&&
      input.alpha.op==='patternChannel'&&input.alpha.channel==='coverage'&&
      !('coverage' in input||'height' in input)&&
      JSON.stringify(input.field)===JSON.stringify(patternColorField(pattern));
     const leaf=canonical?decodePatternLayer({...l,image:input},i,g.renderSeed??g.seed).image:input;
     const {field,alpha,op,...colors}=image.foreground??{};
     const fused=canonical&&nested&&leaf.op==='contours'&&image.opacity===1&&image.blend==='normal'&&
      image.mask?.op==='constant'&&image.mask.value===1&&
      JSON.stringify(image.background)===JSON.stringify({op:'applyPalette',...colors,field:{op:'constant',value:0}});
     image=fused?{...leaf,firstContour:true,pipeline:image.pipeline,symmetry:image.symmetry}:
      nested?{...image,foreground:leaf}:leaf;
    }else{
     ({image,composite}=decodePatternLayer(l,i,g.renderSeed??g.seed));
     if(i===0&&image.op==='contours')image={...image,firstContour:true};
    }
   }
   requireInput(!composite||composite.op==='composite','invalid composite');
   if(i===0&&composite?.background?.op==='constant'&&composite.background.value===0)
    composite={...composite,background:canvas};
   outputs.push(emit(composite?{...composite,foreground:image}:image));
  }
 }
 return images;
}

function validatePlan(images){
 requireInput(Array.isArray(images)&&images.length,'empty image plan');
 for(const [i,n] of images.entries()){
  const prior=k=>Number.isInteger(k)&&k>=0&&k<i;
  if(n?.kind==='solid'){
   requireInput(Array.isArray(n.color)&&n.color.length===3&&n.color.every(Number.isFinite),'invalid solid color');
  }else if(n?.kind==='stage'){
   requireInput(prior(n.input)&&Array.isArray(n.pipeline),'invalid stage input');
  }else if(n?.kind==='paint'){
   requireInput(materials.has(n.treatment)&&n.field?.op&&!isVectorExpression(n.field),'invalid material or field');
   requireInput(!isVectorExpression(n.alpha),'expected scalar alpha');
  }else{
   requireInput(n?.kind==='composite'&&prior(n.foreground)&&(n.background===-1||prior(n.background)),'invalid image reference');
   requireInput(modes.has(n.blend)&&Number.isFinite(n.opacity)&&n.opacity>=0&&n.opacity<=1,'invalid blend or opacity');
   requireInput(n.mask?.op&&!isVectorExpression(n.mask),'expected scalar mask');
  }
 }
}

// Explicit programs bypass the legacy layer decoder, including in nested
// artwork-channel references and hybrid parents.
export function prepareImages(value){
 const memo=new Map(),active=new Set();
 function visit(v,depth){
  if(!v||typeof v!=='object'||ArrayBuffer.isView(v))return v;
  requireInput(!active.has(v)&&depth<=128,'cyclic input or excessive depth');
  if(memo.has(v))return memo.get(v);
  active.add(v);
  let out=v;
  for(const [k,x] of Object.entries(v)){
   if(skip.has(k))continue;
   const y=visit(x,depth+1);
   if(x!==y){if(out===v)out=Array.isArray(v)?v.slice():{...v};out[k]=y;}
  }
  if(out.version===2&&(out.image||out.layerFormat==='explicit-compositing-v4')){
   const {image,layers,layerFormat,...meta}=out;
   out={effects:[],pipeline:[],...meta,images:imagePlan(out)};
  }
  if(out.version===2&&out.images!==undefined)validatePlan(out.images);
  active.delete(v);memo.set(v,out);return out;
 }
 return visit(value,0);
}

export function paintNodes(g){return g.images?g.images.filter(x=>x.kind==='paint'):g.layers;}

// Older files express the edges implicitly. Only the adapter knows about
// the old mask floor and the implicit canvas.
export function legacyPlan(g){
 const images=[];
 for(const [i,l] of g.layers.entries()){
  const {mask,opacity=1,blend,...paint}=l;
  const background=images.length-1;
  // A decoded first contour may still need independent palette and coverage
  // inputs. Restore the nested expression before applying the outer mask.
  if(!i&&paint.treatment==='contours'&&paint.contourColorField){
   const {treatment,...params}=paint;
   const layer=encodePatternLayer({image:{op:treatment,...params}},i,g.renderSeed??g.seed);
   images.push(...imagePlan({layers:[layer]}));
  }else images.push({...paint,kind:'paint',firstContour:!i});
  const foreground=images.length-1;
  images.push({kind:'composite',background,foreground,mask:mask??one,opacity,
   blend:i?blend??'normal':'normal',legacyMask:!!mask,maskSymmetry:l.symmetry,composition:g.composition});
 }
 return images;
}

// Recognize explicit coverage in older encodings for analytic evaluation at
// display resolution. Arbitrary other mask expressions remain literal.
export function maskInputs(node){
 let {mask,composition,legacyMask,maskSymmetry}=node;
 if(!legacyMask){
  if(mask.op==='multiply'&&coverageFromShape(mask.b)){
   composition=coverageFromShape(mask.b);mask=mask.a;
  }else if(coverageFromShape(mask)){composition=coverageFromShape(mask);mask=one;}
  if(mask.op==='linearRemap'&&mask.inputMin===0&&mask.inputMax===1&&mask.outputMin===.12&&mask.outputMax===1){
   mask=mask.a;legacyMask=true;
  }
 }
 if(composition)composition={x:.5,y:.5,radius:.3,softness:.1,angle:0,strength:1,...composition};
 return {mask,composition,legacyMask,maskSymmetry};
}

// Preserve the stage positions used to seed effects before a pipeline split.
export function stageOffset(plan,node){
 let offset=0;
 while(node.kind==='stage'){
  node=plan[node.input];
  offset+=node.pipeline?.length??0;
 }
 return offset;
}

// Old learned draws contain copied pipelines and no original node IDs.
// Recover exact common prefixes only on import, before assigning edit paths.
export function restoreImageForks(program){
 function visit(value){
  if(!value||typeof value!=='object')return;
  for(const child of Object.values(value))visit(child);
  const plan=value.images;
  if(value.version!==2||!plan?.length||plan.some(n=>n.kind==='stage'))return;
  const prefixes=new Map(),images=[],ids=[];
  const paths=plan.map(({pipeline=[],...base})=>{
   // Unseeded particle materials consume a shared random stream.
   if(base.symmetry||(['filaments','stipple'].includes(base.treatment)&&base.patternSeed===undefined))return [];
   let children=prefixes;
   return [base,...pipeline].map(item=>{
    const key=JSON.stringify(item);
    if(!children.has(key))children.set(key,{uses:0,next:new Map()});
    const prefix=children.get(key);
    prefix.uses++;
    children=prefix.next;
    return prefix;
   });
  });
  for(const [i,node] of plan.entries()){
   const path=paths[i],pipeline=node.pipeline??[];
   let base=node,start=0;
   if(node.kind==='composite')base={...node,background:ids[node.background]??-1,foreground:ids[node.foreground]};
   for(const [j,prefix] of path.entries()){
    if(prefix.uses===1)break;
    if(prefix.uses===path[j+1]?.uses)continue;
    if(prefix.id===undefined)prefix.id=images.push({...base,pipeline:pipeline.slice(start,j)})-1;
    base={kind:'stage',input:prefix.id};
    start=j;
   }
   ids.push(base.kind!=='stage'?images.push(base)-1:
    start===pipeline.length?base.input:images.push({...base,pipeline:pipeline.slice(start)})-1);
  }
  value.images=images;
 }
 const copy=structuredClone(program);
 visit(copy);
 return copy;
}
