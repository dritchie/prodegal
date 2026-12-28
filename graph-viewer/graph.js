import {hybridMethodLabel} from '../art-gallery/dist/hybrid-methods.js';
import {splitPattern,patternOps,patternColorField,patternCoverageField} from '../art-gallery/dist/pattern-format.js';
import {isVectorExpression} from '../art-gallery/dist/expression-types.js?v=warp-distance-1';
import {hybridSettings} from '../art-gallery/dist/operation-settings.js';
import {generatorInputs} from './generator-controls.js';
import {renderPrograms,decodePrograms,shapeFromCoverage,isIdentityComposite} from '../art-gallery/dist/program-format.js';
import {explicitDataflow} from './dataflow.js';
import {shareExpressions} from './shared-expressions.js';
const spatial=new Set(['transform','symmetry','deform','warp','fold','advect','vectorTransform']);
const simulations=new Set(['reaction','fluid','growth','branches','fracture','physarum','deposition','flame','coupled','guided','grow','deposit','recursive']);
const post=new Set(['bloom','soften','directional','chromatic','grain','vignette','effects','chromaticDispersion']);
const generators=new Set(['fbm','ridged','noise','cells','waves','gyroid','shapes','julia','constant','gabor','tiles']);
export function category(op){return spatial.has(op)?'spatial':simulations.has(op)?'simulation':post.has(op)?'post':generators.has(op)?'generator':['applyPalette','contours','relief','ink','filaments','stipple','iridescent','glaze'].includes(op)?'material':'operation'}
export const title=op=>({fold:'Legacy Fold',contourBands:'Contour Bands',hatching:'Hatching',stipplePattern:'Stipple',traceFlow:'Trace Flow',directionField:'Direction Field',add:'Add',vectorAdd:'Add',isocontour:'Isocontour',distanceTransform:'Distance Transform',growth:'Differential Curve Growth',chromaticDispersion:'Chromatic Dispersion',legacyGuidedComposite:'Legacy Guided Composite',relief:'Relief Lighting',applyPalette:'Apply Palette',fbm:'Fractal noise',ridged:'Ridged noise',reaction:'Reaction–diffusion',vectorMix:'Mix',vectorTransform:'Transform',artworkChannel:'Artwork channel',vectorChannel:'Vector channel'}[op]??op.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase()));
// Only expose controls consumed by this hybrid stage, not its shared storage record.
const hybridControls={chromaticDispersion:['variant'],mask:['detail','variant'],shade:['amount','detail','materialChannel'],guided:['amount','detail','seed','guideChannel','variant'],advect:['amount'],relief:['amount','detail','variant'],multiscale:['amount','detail'],coupled:['detail','seed','guideChannel'],effects:['amount','detail','variant','effect','seed'],grow:['amount','detail','seed','structure'],fracture:['amount','detail','seed','variant'],deposit:['amount','detail','seed'],recursive:['amount','detail','seed'],iridescent:['amount']};
const hybridParams=(node,method)=>({...Object.fromEntries((hybridControls[method]??[]).filter(key=>node[key]!==undefined).map(key=>[key,node[key]])),...hybridSettings(node,method)});
const hybridLabel=(node,method)=>method==='chromaticDispersion'?'Chromatic Dispersion':hybridMethodLabel(method);
export const outputLabel=channel=>({value:'Color value',edge:'Edges',chemA:'Chemical A',chemB:'Chemical B'}[channel]??title(channel));
export function bundleConnections(edges){
 const connections=[],pairs=new Map();
 for(const edge of edges){const key=edge.source+':'+edge.target;let connection=pairs.get(key);if(!connection){connection={source:edge.source,target:edge.target,channels:[]};pairs.set(key,connection);connections.push(connection);}edge.connection=connections.indexOf(connection);connection.channels.push({port:edge.port,output:edge.output});}
 return connections;
}
export function buildGraph(program){
 // Normalize explicit image references before copying expressions so that
 // repeated inputs keep their identity. Preserve legacy layer edit paths.
 program=program.layers?decodePrograms(program):renderPrograms(program);
 const paths=new WeakMap();
 function index(value,path=[]){if(!value||typeof value!=='object'||paths.has(value))return;paths.set(value,path);for(const [key,child]of Object.entries(value))index(child,[...path,Array.isArray(value)?Number(key):key]);}index(program);
 const bind=(id,value,extra={})=>{const node=nodes.find(n=>n.id===id),path=paths.get(value);if(node&&path&&!node.sequenceStep)node.edit={path,...extra};return id;};
 let nodes=[],edges=[];let serial=0;const fluidSources=new Map();
 const add=(op,params,preview,inputs=[],label=title(op))=>{
  const spec=params.symmetry??params;
  if(['symmetry','transform','vectorTransform'].includes(op)&&spec.mode==='sequence'){
   const flatten=s=>s.mode==='sequence'?(s.steps??[]).flatMap(flatten):[s],steps=flatten(spec);
   const replace=(v,replacement)=>{if(v===spec)return replacement;if(!v||typeof v!=='object'||ArrayBuffer.isView(v))return v;return Array.isArray(v)?v.map(x=>replace(x,replacement)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,replace(x,replacement)]));};
   let previous=inputs.find(([key])=>key==='a'||key==='input')?.[1];
   for(const [i,step] of steps.entries()){
    const partial=i===steps.length-1?preview:replace(preview,{mode:'sequence',steps:steps.slice(0,i+1)});
    previous=add(op,params.symmetry?{...params,symmetry:step}:step,partial,[[inputs.some(([key])=>key==='a')?'a':'input',previous]],label);
    const node=nodes.find(n=>n.id===previous);node.sequenceStep=true;node.sequenceIndex=i;if(paths.has(step))node.edit={path:paths.get(step),kind:'mappingStep'};
   }
   return previous;
  }
  const id='n'+serial++,node={id,op,label,kind:category(op),params:{...params},preview,inputs};nodes.push(node);for(const [port,source] of inputs)if(source)edges.push({source,target:id,port});return id;};
 function scalar(expr,binding=null,mode='field',bindingNodes=null,shared=null){

  if(!expr||typeof expr.op!=='string')throw new Error('Missing field operation');
  // Reuse the editable pattern for both its value and coverage readers.
  if(shared?.has(expr))return shared.get(expr);
  if(expr.op==='fluid'){
   const {output='dye',...physical}=expr,key=JSON.stringify(physical);let source=fluidSources.get(key);
   if(!source){source=add('fluid',physical,{type:'field',expr:{...physical,output:'dye'},binding});bind(source,expr);fluidSources.set(key,source);}
   return add('fluidChannel',{channel:output},{type:mode,expr,binding},[['source',source]]);
  }

  const inputs=[];for(const key of ['source','a','b','field','flow','driver','initialContours','initialField','seedField','feedField','x','y'])if(expr[key]?.op&&(generatorInputs(expr.op)===null||generatorInputs(expr.op).includes(key)))inputs.push([key,scalar(expr[key],binding,mode==='mask'&&key!=='field'?'mask':'field',bindingNodes,shared)]);
  if(['channel','vectorChannel'].includes(expr.op)&&!expr.artwork&&bindingNodes?.[expr.parent??'self'])inputs.push(['artwork',bindingNodes[expr.parent??'self']]);
  if(expr.artwork)inputs.push(['artwork',artwork(expr.artwork)]);
  const base={...expr};delete base.warps;
  let result=expr.op==='deform'?inputs.find(([key])=>key==='a')?.[1]:add(expr.op,base,{type:mode,expr:base,binding},inputs);
  if(expr.op!=='deform')bind(result,expr);
  for(const [index,warp] of (expr.warps??[]).entries()){
   const deps=[['input',result]];if(warp.driver)deps.push(['driver',scalar(warp.driver,binding,'field',bindingNodes)]);if(warp.flow)deps.push(['flow',scalar(warp.flow,binding,'field',bindingNodes)]);
   result=add('deform',{...(expr.op==='deform'?{boundary:expr.boundary??'repeat'}:{}),...warp},{type:mode,expr:{...expr,warps:expr.warps.slice(0,index+1)},binding},deps,'Deform');bind(result,warp,{parentPath:paths.get(expr)});
  }
  return result;
 }
 function stages(list,previous,makeProgram,binding=null){
  for(const [index,stage] of (list??[]).entries()){
   const stageBinding=binding??{a:makeProgram(index-1),b:makeProgram(index-1)};
   const bindNodes=binding?null:{self:previous,a:previous,b:previous};
   const steps=stage.op==='deform'?(stage.warps??[]).map((w,i)=>({params:{op:'deform',boundary:stage.boundary??'repeat',...w},partial:{...stage,warps:stage.warps.slice(0,i+1)}})):[{params:stage,partial:stage}];
   for(const {params,partial} of steps){
    const deps=[['input',previous]];
    for(const key of ['mask','field','driver','flow','guide'])if(params[key])deps.push([key,scalar(params[key],stageBinding,'field',bindNodes)]);
    const full=makeProgram(index);
    // Replace only this stage in the preview, retaining the preceding stages.
    const replace=g=>{if(g.version===2){if(g.pipeline?.[index]===stage)return {...g,pipeline:g.pipeline.map((s,i)=>i===index?partial:s)};if(g.effects?.[index]===stage)return {...g,effects:g.effects.map((s,i)=>i===index?partial:s)};if(g.images)return {...g,images:g.images.map(n=>n.pipeline?.[index]===stage?{...n,pipeline:n.pipeline.map((s,i)=>i===index?partial:s)}:n)};return {...g,layers:g.layers.map(l=>l.pipeline?.[index]===stage?{...l,pipeline:l.pipeline.map((s,i)=>i===index?partial:s)}:l)};}const root=g.graph.root,n=g.graph.nodes[root];return {...g,graph:{...g.graph,nodes:{...g.graph.nodes,[root]:{...n,pipeline:n.pipeline.map((s,i)=>i===index?partial:s)}}}};};
    previous=add(stage.op,params,{type:'program',program:replace(full)},deps);nodes.find(n=>n.id===previous).pipeline=true;bind(previous,stage.op==='deform'?stage.warps[steps.findIndex(step=>step.params===params)]:stage,{parentPath:paths.get(stage)});
   }
  }return previous;
 }

 // The final image is the output. Keep the original indices in intermediate
 // previews so shared branches and paths into the editable document stay aligned.
 function imageSource(g){
  const base={...g,effects:[],pipeline:[],symmetry:undefined};
  const ids=[];
  for(const [i,image] of g.images.entries()){
   const {kind,treatment,pipeline,symmetry,background,foreground,mask,...params}=image;
   const preview=overrides=>({...base,images:[...g.images.slice(0,i),{...image,pipeline:[],symmetry:undefined,...overrides}]});
   const inputs=[];
   let op=treatment;
   if(kind==='stage'){
    const last=stages(pipeline,ids[image.input],j=>j<0?
     {...base,images:g.images.slice(0,image.input+1)}:preview({pipeline:pipeline.slice(0,j+1)}));
    nodes.find(n=>n.id===last).imageOutput={index:i,path:paths.get(g.images)};
    ids.push(last);
    continue;
   }
   if(kind==='composite'){
    op='composite';
    if(background!==-1)inputs.push(['background',ids[background]]);
    inputs.push(['foreground',ids[foreground]],['mask',scalar(mask)]);
   }else if(kind==='solid'){
    op='solidColor';
   }else{
    for(const key of ['field','alpha','flow','height','coverage','driver']){
     if(params[key]?.op)inputs.push([key,scalar(params[key])]);
    }
   }
   let last=bind(add(op,params,{type:'program',program:preview()},inputs),image,{kind:'image',imageIndex:i});
   last=stages(pipeline,last,j=>preview({pipeline:pipeline.slice(0,j+1)}));
   if(symmetry)last=bind(add('symmetry',symmetry,{type:'program',program:preview({pipeline,symmetry})},[['input',last]]),symmetry);
   const end=nodes.find(n=>n.id===last);
   end.imageOutput={index:i,path:paths.get(g.images)};
   ids.push(last);
  }
  return ids.at(-1);
 }
 function source(g){
  let previous=null;const randomBefore=[];
  const base={...g,layers:[],effects:[],pipeline:[],symmetry:undefined,composition:undefined};
  const coverage=g.composition?bind(scalar(shapeFromCoverage(g.composition)),g.composition,{kind:'coverage'}):null;
  if(g.images)previous=imageSource(g);
  else for(const [index,l] of g.layers.entries()){
   let rawMask=l.mask?scalar(l.mask):null;
   if(rawMask&&l.symmetry)rawMask=add('transform',{symmetry:l.symmetry},{type:'transformedField',field:l.mask,symmetry:l.symmetry},[['a',rawMask]]);
   let mask=rawMask?add('linearRemap',{inputMin:0,inputMax:1,outputMin:.12,outputMax:1},{type:'compositeMask',field:l.mask,symmetry:l.symmetry},[['a',rawMask]]):null;
   if(mask&&coverage)mask=add('multiply',{}, {type:'compositeMask',field:l.mask,symmetry:l.symmetry,coverage:g.composition},[['a',mask],['b',coverage]]);
   else mask??=coverage;
   const pattern=splitPattern(l,g.renderSeed??g.seed,randomBefore.slice()),shared=new Map();
   const deps=[['field',scalar(l.field,null,'field',null,shared)]];if(l.treatment==='applyPalette'&&l.alpha?.op)deps.push(['alpha',scalar(l.alpha,null,'field',null,shared)]);if(!pattern&&l.treatment==='filaments'&&l.flow)deps.push(['flow',scalar(l.flow)]);
   const isolated={...l,opacity:1,blend:'normal',mask:null,pipeline:[],symmetry:undefined};
   const fieldSource=deps[0][1];
   const {opacity,blend,mask:layerMask,pipeline,symmetry,...imageParams}=l;
   let last;
   if(pattern){
    const patternId=scalar(pattern,null,'field',null,shared);bind(patternId,l,{kind:'pattern'});shared.set(pattern,patternId);
    for(const node of nodes)if(node.op==='directionField'&&!node.edit&&node.params.field===l.field)bind(node.id,l,{kind:'patternDirection'});
    const colorField=l.contourColorField??patternColorField(pattern),paletteLayer={...isolated,treatment:'applyPalette',field:colorField,alpha:patternCoverageField(pattern)};
    last=add('applyPalette',{palette:l.palette,...(l.colors?{colors:l.colors}:{})},{type:'program',program:{...base,layers:[paletteLayer]}},[['field',scalar(colorField,null,'field',null,shared)],['alpha',scalar(patternCoverageField(pattern),null,'field',null,shared)]]);
    if(l.treatment==='contours'&&index===0){
     const constant=scalar({op:'constant',value:0}),background=add('applyPalette',{palette:l.palette,...(l.colors?{colors:l.colors}:{})},{type:'program',program:{...base,layers:[{...paletteLayer,alpha:1,field:{op:'constant',value:0}}]}},[['field',constant]]);
     last=add('composite',{mask:1,opacity:1,blend:'normal'},{type:'program',program:{...base,layers:[isolated]}},[['layer',last],['base',background]]);
    }
    if(l.patternSeed===undefined&&['traceFlow','stipplePattern'].includes(pattern.op)){const {randomBefore:unused,...entry}=pattern;randomBefore.push(entry);}
   }else last=add(l.treatment,imageParams,{type:'program',program:{...base,layers:[isolated]}},deps);
   if(!nodes.find(n=>n.id===last).edit)bind(last,l,{kind:nodes.find(n=>n.id===last).op==='composite'?'patternComposite':'palette'});
   for(const node of nodes)if(node.op==='applyPalette'&&!node.edit)bind(node.id,l,{kind:'palette'});
   Object.assign(nodes.find(n=>n.id===last),{layerHeight:fieldSource,layerSource:fieldSource});
   last=stages(l.pipeline,last,i=>({...base,layers:[{...isolated,pipeline:l.pipeline.slice(0,i+1)}]}));
   if(l.symmetry)last=bind(add('symmetry',l.symmetry,{type:'program',program:{...base,layers:[{...isolated,pipeline:l.pipeline,symmetry:l.symmetry}]}},[['input',last]]),l.symmetry);
   if(isIdentityComposite(l,index,g)){previous=last;nodes.find(n=>n.id===last).layerEnd=true;continue;}
   previous??=scalar({op:'constant',value:0});
   const compositeInputs=[['layer',last]];
   compositeInputs.push(['base',previous]);
   if(mask)compositeInputs.push(['mask',mask]);

   previous=add('composite',{...(!mask?{mask:1}:{}),opacity:l.opacity,blend:index===0?'normal':l.blend},{type:'program',program:{...base,layers:g.layers.slice(0,index+1),composition:g.composition}},compositeInputs);
   bind(previous,l,{kind:'composite'});Object.assign(nodes.find(n=>n.id===previous),{layerEnd:true});
  }
  previous=stages(g.effects,previous,i=>({...g,effects:g.effects.slice(0,i+1),symmetry:undefined,pipeline:[]}));
  if(g.symmetry)previous=bind(add('symmetry',g.symmetry,{type:'program',program:{...g,pipeline:[]}},[['input',previous]]),g.symmetry);
  previous=stages(g.pipeline,previous,i=>({...g,pipeline:g.pipeline.slice(0,i+1)}));
  return previous;
 }
 function artwork(g){
  if(g.version===2)return source(g);
  if(g.version!==3)throw new Error('Open a version 2 or 3 procedural artwork.');
  const memo=new Map(),active=new Set();
  const sub=(key,node)=>({...g,graph:{root:key,nodes:{...g.graph.nodes,[key]:node??g.graph.nodes[key]}}});
  function visit(key){if(memo.has(key))return memo.get(key);if(active.has(key))throw new Error('Cyclic graph');active.add(key);const n=g.graph.nodes[key];if(!n)throw new Error('Missing graph node');let last;
   if(n.kind==='source')last=artwork(n.genome);
   else{
    const a=visit(n.a),b=visit(n.b),binding={a:sub(n.reverse?n.b:n.a),b:sub(n.reverse?n.a:n.b)};
    // The first stage honors reverse; subsequent stages consume the previous
    // result as A and the original B, exactly as the renderer's stack loop does.
    let priorProgram;
    for(const [i,method] of [n.method,...n.stack].entries()){
     const stageA=i?last:(n.reverse?b:a),stageB=i?b:(n.reverse?a:b);
     const stageBinding=i?{a:priorProgram,b:sub(n.b)}:binding;
     const deps=[['a',stageA],['b',stageB]];
     if(['mask','effects'].includes(method))deps.push(['mask',scalar(n.mask,stageBinding,'mask',{a:stageA,b:stageB})]);
     const stageProgram=sub(key,{...n,stack:n.stack.slice(0,i),pipeline:[],symmetry:undefined});
     if(method==='effects'&&n.effect==='chromatic'){
      const previewNode={...n,stack:n.stack.slice(0,i),pipeline:[],symmetry:undefined};
      if(i)previewNode.stack[i-1]='chromaticDispersion';else previewNode.method='chromaticDispersion';
      const dispersion=add('chromaticDispersion',hybridParams(n,'chromaticDispersion'),{type:'program',program:sub(key,previewNode)},[['a',stageA],['b',stageB]],'Chromatic Dispersion');
      nodes.find(node=>node.id===dispersion).hybrid=true;bind(dispersion,n,{kind:'hybrid',method:'effects'});
      last=add('legacyGuidedComposite',{maskGain:hybridSettings(n,'effects').maskGain,guideContribution:hybridSettings(n,'effects').guideContribution},{type:'program',program:stageProgram},[...deps,['foreground',dispersion]],'Legacy Guided Composite');
     }else last=add(method,hybridParams(n,method),{type:'program',program:stageProgram},deps,hybridLabel(n,method));
     nodes.find(node=>node.id===last).hybrid=true;bind(last,n,{kind:'hybrid',method});
     priorProgram=stageProgram;
    }
    if(n.symmetry)last=bind(add('symmetry',n.symmetry,{type:'program',program:sub(key,{...n,pipeline:[]})},[['input',last]]),n.symmetry);
    last=stages(n.pipeline,last,i=>sub(key,{...n,pipeline:n.pipeline.slice(0,i+1)}),binding);
   }active.delete(key);memo.set(key,last);return last;
  }return visit(g.graph.root);
 }
 const root=artwork(program);const output=add('output',{}, {type:'program',program},[['input',root]],'Output');
 ({nodes,edges}=explicitDataflow(nodes,edges));
 ({nodes,edges}=shareExpressions(nodes,edges,program));
 // Placement and edge routes are calculated together by ELK in the layout worker.
 return {nodes,edges,connections:bundleConnections(edges),root:output,program};
}
