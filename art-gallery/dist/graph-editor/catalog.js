import {buildGraph,category,title} from './graph.js?v=warp-distance-1';
import {examples} from './examples.js?v=warp-distance-1';
import {generatorInputs} from './generator-controls.js';
import {declare,infer,accepts} from './field-types.js';

export const categories={generator:'Generators',operation:'Operations',spatial:'Spatial transformations',simulation:'Simulations',material:'Materials',post:'Post-processing'};
const aliases={fbm:'noise fractal perlin',ridged:'noise',applyPalette:'color colour map rgb',normalize:'normalise range',multiply:'product',add:'sum',mix:'blend',threshold:'mask',gradient:'vector slope',curl:'vector flow',vector:'velocity xy',directionField:'angle velocity',soften:'blur',linearRemap:'range scale',invert:'inverse',shapes:'circle band spots',reaction:'diffusion chemistry',deform:'twist',transform:'rotate mirror',chromaticDispersion:'rgb shift'};
const patterns=['hatching','traceFlow','contourBands','stipplePattern'];
const specs=new Map();
function register(ops,inputs=[],outputs=['field']){
 for(const op of ops.split(' ')){
  const kind=category(op),label=title(op),optional=generatorInputs(op)??(op==='applyPalette'?['alpha']:[]);
  specs.set(op,{op,kind,label,inputs:[...inputs,...optional],optional,outputs,
   keywords:[label,op,aliases[op]??'',categories[kind]].join(' ').toLowerCase()});
 }
}
register('constant cells fbm ridged shapes waves gyroid julia tiles gabor');
register('reaction growth branches fracture flame deposition physarum');
register('fluid',[],['dye','velocity','speed','vorticity']);
register('add mix multiply difference warp',['a','b']);
register('normalize linearRemap invert ridge threshold terrace isocontour distanceTransform transform symmetry deform',['a']);
register('advect',['a','flow']);
register('gradient curl directionField',['field'],['velocity']);
register('vector',['x','y'],['velocity']);
register('contourBands hatching stipplePattern',['field'],['value','coverage']);
register('traceFlow',['field','flow'],['value','coverage']);
register('applyPalette iridescent glaze relief',['field'],['color','coverage','luminance']);
register('bloom vignette soften directional grain chromaticDispersion',['input.color'],['color','luminance']);
export const catalog=[...specs.values()].sort((a,b)=>a.label.localeCompare(b.label));

// Use the same complete, migrated control records as the bundled examples.
// Store a private copy on creation, never a reference to a sample's inputs.
const presets=new Map();
let cursor=0;
function defaults(op){
 while(!presets.has(op)&&cursor<examples.length){
  const m=buildGraph(examples[cursor++].program);
  for(const n of m.nodes){
   if(n.hybrid||n.pipeline&&n.kind!=='post'||!specs.has(n.op)||presets.has(n.op))continue;
   const params={...n.params};
   for(const [k,v]of Object.entries(params))if(v?.op||['op','inputType','treatment','randomBefore'].includes(k))delete params[k];
   presets.set(n.op,params);
  }
 }
 if(!presets.has(op))throw Error('Missing defaults for '+op);
 return structuredClone(presets.get(op));
}
export function newRecord(op,id,position){
 return {add:true,target:id,op,params:defaults(op),position};
}
export function addedNode(record){
 const {target:id,op,params,position}=record,s=specs.get(op);
 if(!s)throw Error('Unknown node type '+op);
 const node={id,op,added:true,pipeline:s.kind==='post',params,kind:s.kind,label:s.label,width:280,height:Math.max(106,48+Math.ceil(s.label.length/13)*28),
  edit:{path:[id],kind:'added'},inputs:[],sockets:[...s.inputs],optional:s.optional,outputs:[...s.outputs],
  channelPreviews:{},preview:{type:'field',expr:{op,...params}},initialPosition:position,...position};
 declare(node,[]);
 return node;
}

// Materialize a new node once per graph revision. Consumers read its channels
// by ID, just as they do for imported operations.
export function compileAdded(n,read){
 const inputs=Object.fromEntries(n.incoming.map(e=>[e.port,read(e)]));
 let preview;
 if(n.kind==='post'){
  const base=inputs['input.color'];
  const key=base.version===2&&!base.symmetry&&!base.pipeline?.length?'effects':'pipeline';
  const stage={op:n.op,...n.params};
  if(base.version===3){
   const {graph}=base,root=graph.nodes[graph.root];
   const updated={...root,pipeline:[...(root.pipeline??[]),stage]};
   preview={type:'program',program:{...base,graph:{...graph,nodes:{...graph.nodes,[graph.root]:updated}}}};
  }else preview={type:'program',program:{...base,[key]:[...(base[key]??[]),stage]}};
 }else if(n.kind==='material'){
  const layer={treatment:n.op,opacity:1,blend:'normal',...n.params,...inputs};
  preview={type:'program',program:{version:2,fieldFormat:'literal-v1',seed:1,layers:[layer],effects:[]}};
 }else{
  let expr={op:n.op,...n.params,...inputs};
  if(n.specialization==='vector')expr.inputType='velocity';
  if(n.op==='deform'){
   const {boundary,...warp}=n.params;
   expr={op:'deform',a:inputs.a,boundary,warps:[warp]};
  }
  preview={type:'field',expr};
 }
 n.preview=preview;
 for(const key of n.outputs){
  if(preview.program)n.channelPreviews[key]=key==='color'?preview:{type:'field',expr:{op:'artworkChannel',artwork:preview.program,channel:key}};
  else n.channelPreviews[key]=patterns.includes(n.op)||n.op==='fluid'?{...preview,output:key}:preview;
 }
 return preview;
}

const edge=(a,output,b,port)=>({source:a.id,output,target:b.id,port});
function compatible(n,port,t,model){
 if(!n.generic?.includes(port))return accepts(t,n.types[port]);
 const other=n.incoming.find(e=>e.port!==port&&n.generic.includes(e.port));
 return ['scalar','vector'].includes(t.kind)&&(!other||model.byId.get(other.source).fields[other.output].kind===t.kind);
}
function specialize(n,k){
 if(n.generic){
  n.specialization=k;
  n.fields.field={kind:k};
  for(const p of n.generic)n.types[p]=k;
 }
}
// Plan both sides before changing the document. Inserting into a bundle
// replaces only the chosen mapping. Other consumers and channels survive.
export function plan(model,record,context,strict=true){
 const n=addedNode(record),a=model.byId.get(context.source),b=model.byId.get(context.target);
 const changes=[];n.incoming=[];
 const outputs=context.output?[context.output]:a?.outputs;
 const free=b?.sockets.filter(p=>!b.incoming.some(e=>e.port===p));
 const ports=context.port?[context.port]:free?.length?free:b?.sockets;
 function link(from,keys,to,slots){
  if(!keys.length||!slots.length)return false;
  const pair=(k,p)=>edge(from,k,to,p);
  if(keys.includes('value')&&keys.includes('coverage')&&to.op==='applyPalette'&&slots.includes('field')&&slots.includes('alpha')){
   changes.push(pair('value','field'),pair('coverage','alpha'));return true;
  }
  if(from.op==='fluid'&&keys.includes('velocity')&&keys.includes('dye')&&slots.includes('field')&&slots.includes('flow')){
   changes.push(pair('dye','field'),pair('velocity','flow'));return true;
  }
  for(const p of slots)for(const k of keys){
   if(!compatible(to,p,from.fields[k],model))continue;
   changes.push(pair(k,p));return true;
  }
  if(strict)return false;
  changes.push(pair(keys[0],slots[0]));return true;
 }
 if(a){
  if(!link(a,outputs,n,n.sockets))return null;
  n.incoming=changes.slice();
  if(n.generic)specialize(n,a.fields[n.incoming[0].output].kind);
 }else if(b&&n.generic){
  specialize(n,ports.some(p=>b.types[p]==='vector')?'vector':'scalar');
 }
 if(!n.generic||n.generic.every(p=>n.incoming.some(e=>e.port===p)))infer(n,model.byId);
 if(b&&!link(n,n.outputs,b,ports))return null;
 return {node:n,changes};
}
