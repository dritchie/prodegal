import {addedNode,compileAdded,plan} from './catalog.js';
import {accepts,declare,infer} from './field-types.js';
import {bundleConnections,buildGraph} from './graph.js?v=warp-distance-1';
import {at,nodeKey} from './editor.js?v=warp-distance-1';


const optional=(node,p)=>node.optional?.includes(p)||node.op==='applyPalette'&&p==='alpha';
export function assignments(model,source,target){
 const a=model.byId.get(source),b=model.byId.get(target);
 const free=b.sockets.filter(p=>!b.inputs.some(([key])=>key===p));
 const make=(port,output)=>({source,target,port,output});
 if(a.op==='fluid'&&free.includes('field')&&free.includes('flow'))return [make('field','dye'),make('flow','velocity')];
 if(b.op==='applyPalette'&&a.outputs.includes('value')&&a.outputs.includes('coverage'))
  return ['field','alpha'].filter(p=>free.includes(p)).map(p=>make(p,p==='field'?'value':'coverage'));
 const group=free.find(p=>p.includes('.')&&a.outputs.includes(p.split('.')[1]))?.split('.')[0];
 if(group)return free.filter(p=>p.startsWith(group+'.')&&a.outputs.includes(p.split('.')[1])).map(p=>make(p,p.split('.')[1]));
 const matches=free.flatMap(port=>{
  if(!b.generic?.includes(port))return a.outputs.filter(out=>accepts(a.fields[out],b.types[port])).map(out=>make(port,out));
  const sibling=b.incoming.find(e=>b.generic.includes(e.port));
  const preferred=sibling?model.byId.get(sibling.source).fields[sibling.output].kind:b.types[port];
  return a.outputs.filter(out=>['scalar','vector'].includes(a.fields[out].kind))
   .sort((x,y)=>Number(a.fields[y].kind===preferred)-Number(a.fields[x].kind===preferred)).map(out=>make(port,out));
 });
 return matches.slice(0,1);
}

const key=e=>e.target+'/'+e.port;
export function patch(model,changes){
 const edits=new Map(model.edits.map(e=>[key(e),e]));
 for(const e of changes){
  const prior=model.original.find(x=>key(x)===key(e));
  if(prior?.source===e.source&&prior?.output===e.output)edits.delete(key(e));
  else edits.set(key(e),{...e,from:e.source&&nodeKey(model.byId.get(e.source)),to:nodeKey(model.byId.get(e.target))});
 }
 return [...edits.values()];
}
export function addNode(model,record,context={},strict=true){
 const result=plan(model,record,context,strict);
 if(!result)throw Error('No matching connection.');
 const {node,changes}=result;
 const byId=new Map(model.byId);byId.set(node.id,node);
 return {edits:[...patch({...model,byId},changes),{...record,to:nodeKey(node)}],changes};
}
// Delete all outgoing connections in the same transaction as the node.
export function deleteNode(model,id){
 const node=model.byId.get(id);
 if(!node||id===model.root)return model.edits;
 const disconnect=model.edges.filter(e=>e.source===id).map(({target,port})=>({target,port}));
 const edits=patch(model,disconnect).filter(e=>e.target!==id);
 if(node.added)return edits;
 return [...edits,{target:id,to:nodeKey(node),deleted:true}];
}
export function wire(model,edits=[]){
 const deleted=new Set(edits.filter(e=>e.deleted).map(e=>e.target));
 if(deleted.has(model.root))throw Error('Output cannot be deleted.');
 model.nodes=model.nodes.filter(n=>!deleted.has(n.id));
 for(const record of edits)if(record.add)model.nodes.push(addedNode(record));
 const byId=model.byId=new Map(model.nodes.map(n=>[n.id,n]));
 model.original=model.edges;model.edits=edits;
 for(const n of model.nodes){
  if(n.added)continue;
  // A program exposes RGB-derived luminance and, where available, speed.
  if(n.preview.program&&n.op!=='output'){
   for(const [from,key] of [['color','luminance'],['velocity','speed']]){
    if(!n.outputs.includes(from)||n.outputs.includes(key))continue;
    n.outputs.push(key);
    n.channelPreviews[key]={type:'field',expr:{op:'artworkChannel',artwork:n.preview.program,channel:key}};
   }
  }
  n.sockets=n.inputs.map(([port])=>port);
  if(n.op==='applyPalette'&&!n.sockets.includes('alpha'))n.sockets.push('alpha');
  declare(n,model.edges.filter(e=>e.target===n.id));
 }
 const changed=new Map(edits.map(e=>[key(e),e]));
 model.edges=[...model.edges.filter(e=>!deleted.has(e.target)&&!deleted.has(e.source)&&!changed.has(key(e))),...edits.filter(e=>e.source).map(e=>({...e}))];
 model.connections=bundleConnections(model.edges);
 for(const n of model.nodes){
  n.incoming=model.edges.filter(e=>e.target===n.id);
  n.inputs=n.incoming.map(e=>[e.port,e.source]);
  for(const port of n.sockets){
   const e=n.incoming.find(x=>x.port===port);
   if(!e&&!optional(n,port))n.issue='Missing input · '+port;

  }
 }
 const active=new Set(),done=new Set();
 function visit(n,used){
  if(used)n.used=true;
  if(active.has(n)){n.issue='Circular dependency';return true;}
  if(done.has(n))return n.blocked;
  active.add(n);
  let blocked=false;
  for(const e of n.incoming)if(visit(byId.get(e.source),used))blocked=true;
  if(!blocked&&!n.issue&&!n.checked){infer(n,byId);n.checked=true;}
  active.delete(n);done.add(n);return n.blocked=blocked||!!n.issue;
 }
 const root=byId.get(model.root);
 visit(root,true);for(const n of model.nodes)visit(n,false);
 model.result=model.program;
 if(!edits.length)return model;
 // Rebuild expressions by their owner, so replacing one consumer leaves siblings alone.
 const specializations=new WeakMap();
 for(const n of model.nodes)if(n.specialization){
  for(const obj of [n.preview.expr,...(n.sharedEdits??(n.edit?[n.edit]:[])).map(e=>at(model.program,e.path))]){
   if(obj&&obj.op===n.op)specializations.set(obj,n.specialization);
  }
 }
 const owners=new WeakMap(),memo=new WeakMap(),palettes=new WeakMap(),stages=new WeakMap();
 for(const n of model.nodes){
  if(n.blocked||n.added)continue;
  const local=edits.filter(e=>e.target===n.id);
  if(!local.length||n===root)continue;
  const targets=(n.sharedEdits??(n.edit?[n.edit]:[])).map(edit=>at(model.program,edit.path));
  if(['effects','pipeline'].includes(n.edit?.path[0])&&n.edit.path.length===2&&local.length===1&&local[0].port==='input.color'&&n.sockets.length===1){
   stages.set(targets[0],local[0]);continue;
  }
  if(n.edit?.kind==='image'){
   const image=targets[0],plan=at(model.program,n.edit.path.slice(0,-1));
   // Image inputs store earlier indices, while mask and material inputs
   // store expressions. Never write an entire program into an index slot.
   const connections=local.map(e=>{
    if(!['background','foreground'].includes(e.port))return e;
    const output=byId.get(e.source)?.imageOutput;
    if(!output||at(model.program,output.path)!==plan||output.index>=n.edit.imageIndex){
     n.issue='Choose an earlier image in this graph.';
     return e;
    }
    return {...e,imageIndex:output.index};
   });
   if(!n.issue){
    for(const target of targets)owners.set(target,connections);
    owners.set(n.preview.program.images.at(-1),connections);
   }
   continue;
  }
  if(n.preview.expr)targets.push(n.preview.expr);
  if(n.edit?.kind==='palette'&&n.preview.program?.layers?.length===1){
   const palette=n.preview.program.layers[0];
   if(targets[0]?.treatment!=='applyPalette'&&palette.treatment==='applyPalette'&&targets[0]?.treatment!=='contours'){
    palettes.set(targets[0],palette);targets[0]=palette;
   }else targets.push(palette);
  }
  for(const e of local){
   if(!targets.length||!targets[0]||!(e.port in targets[0]||optional(n,e.port))||e.port.includes('.')||
      (n.edit?.kind==='palette'&&targets[0].treatment!=='applyPalette')){
    n.issue='This input needs a renderer extension · '+e.port;break;
   }
  }
  if(!n.issue)for(const obj of targets)if(obj)owners.set(obj,local);
 }
 const built=new Set();
 function materialize(n){
  if(n.added&&!built.has(n.id)){
   compileAdded(n,read);built.add(n.id);
  }
  return n.preview;
 }
 function read(e){
  const n=byId.get(e.source),p=materialize(n);
  if(e.output==='color')return n.added?p.program:copy(p.program);
  if(p.program)return {op:e.output==='velocity'?'vectorChannel':'artworkChannel',artwork:n.added?p.program:copy(p.program),...(e.output==='velocity'?{}:{channel:e.output})};
  if(!p.expr)throw Error('Unsupported channel source');
  const expr=n.added?p.expr:copy(p.expr);
  if(n.op==='fluid')return {...expr,output:e.output};
  if(['coverage','value'].includes(e.output))return {op:'patternChannel',source:expr,channel:e.output};
  if(e.output!=='field'&&e.output!=='velocity')throw Error('Unsupported channel · '+e.output);
  return expr;
 }
 function copy(obj){
  if(!obj||typeof obj!=='object')return obj;
  if(memo.has(obj))return memo.get(obj);
  if(palettes.has(obj)){
   const {opacity,blend,mask,pipeline,symmetry}=obj;
   const layer={...copy(palettes.get(obj)),opacity,blend};
   for(const [k,v] of Object.entries({mask,pipeline,symmetry}))if(v!==undefined)layer[k]=copy(v);
   return layer;
  }
  if(obj.version===2&&obj.pipeline?.some(e=>stages.has(e))){
   const index=obj.pipeline.map(e=>stages.has(e)).lastIndexOf(true);
   const base=read(stages.get(obj.pipeline[index]));
   if(base.version!==2)throw Error('Cannot append pipeline to this image');
   return {...base,pipeline:[...(base.pipeline??[]),...copy(obj.pipeline.slice(index))]};
  }
  if(obj.version===2&&obj.effects?.some(e=>stages.has(e))){
   const index=obj.effects.map(e=>stages.has(e)).lastIndexOf(true);
   const base=read(stages.get(obj.effects[index]));
   if(base.version!==2||base.pipeline?.length||base.symmetry)throw Error('Cannot append effects to this image');
   return {...base,effects:[...base.effects,...copy(obj.effects.slice(index))],pipeline:copy(obj.pipeline),symmetry:copy(obj.symmetry)};
  }
  const next=Array.isArray(obj)?[]:{};memo.set(obj,next);
  const local=owners.get(obj)??[];
  for(const [k,v]of Object.entries(obj))if(!local.some(e=>e.port===k))next[k]=copy(v);
  for(const e of local)if(e.source)next[e.port]=e.imageIndex??read(e);
  const spec=specializations.get(obj);
  if(spec==='vector')next.inputType='velocity';
  if(spec==='scalar')delete next.inputType;
  return next;
 }
 const output=root.incoming[0];
 try{
  if(!root.blocked&&!model.nodes.some(n=>n.used&&n.issue)){
   model.result=changed.has(root.id+'/input')?read(output):copy(model.program);
   buildGraph(model.result);
  }
  for(const n of model.nodes)if(!n.blocked){
   try{if(n.added)materialize(n);else{n.preview=copy(n.preview);n.channelPreviews=copy(n.channelPreviews);}}
   catch(error){n.issue=error.message;}
  }
  root.preview={type:'program',program:model.result};
 }catch(error){root.issue=error.message;}
 done.clear();visit(root,true);for(const n of model.nodes)visit(n,false);
 return model;
}
