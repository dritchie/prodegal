// Resolve bundle members to the operations that compute them. Bundle storage
// stays in the renderer; the viewer draws individual computational dependencies.
const vectors=new Set(['gradient','curl','vector','vectorMix','vectorTransform','vectorChannel']);
const derived={luminance:['color'],edge:['color'],distance:['density'],normalX:['height'],normalY:['height'],speed:['velocity'],vorticity:['velocity'],orientation:['velocity']};
const hybridColor={
 mask:{a:['color'],b:['color']},shade:{a:['color','density'],b:['color']},
 guided:{a:['color','density','velocity'],b:['color']},advect:{a:['color','velocity'],b:['color']},
 relief:{a:['color'],b:['color','height']},multiscale:{a:['color'],b:['color']},
 coupled:{a:['color','density'],b:['color']},effects:{a:['color','orientation'],b:['color']},
 grow:{a:['color','density'],b:['color','velocity']},fracture:{a:['color','density'],b:['color','velocity']},
 deposit:{a:['color','density'],b:['color','velocity']},recursive:{a:['color','density'],b:['color','velocity']},iridescent:{a:['height','density'],b:['color']}
};
export function explicitDataflow(nodes,originalEdges){
 const byId=new Map(nodes.map(n=>[n.id,n])),incoming=id=>originalEdges.filter(e=>e.target===id),refs=new Map(),edges=[],edgeKeys=new Set(),hidden=new Set();
 for(const n of nodes){n.outputs=[];n.channelPreviews={};if(['channel','artworkChannel','vectorChannel'].includes(n.op)&&incoming(n.id).some(e=>e.port==='artwork'))hidden.add(n.id);}
 const link=(ref,target,port)=>{if(!ref||ref.id===target)return;const key=[ref.id,ref.output,target,port].join(':');if(edgeKeys.has(key))return;edgeKeys.add(key);edges.push({source:ref.id,output:ref.output,target,port});};
 const primary=n=>n.preview.type==='program'?'color':vectors.has(n.op)?'velocity':'field';
 function resolve(id,key,preview){
  const node=byId.get(id);if(!node)return null;
  const cacheKey=id+':'+key;if(refs.has(cacheKey))return refs.get(cacheKey);
  const inputs=incoming(id),input=port=>inputs.find(e=>e.port===port)?.source;
  if(node.op==='field'&&input('field')){hidden.add(id);return resolve(input('field'),'field',node.preview);}
  if(hidden.has(id))return resolve(input('artwork'),node.op==='vectorChannel'?'velocity':node.params.channel,node.preview);
  if(node.preview.type!=='program'){
   if(key==='height'||key==='color')key='field';
   // Other scalar outputs are derived from this operation's own field.
  }else if(node.op!=='output'){
   // Pigment carries height in its bundle so consumers share its color connection.
   // Other unchanged material fields still resolve to their existing producer.
   if(key==='height'&&node.layerHeight&&node.op!=='applyPalette')return resolve(node.layerHeight,'field',preview);
   if(['normalX','normalY'].includes(key)&&node.layerHeight)return resolve(node.layerHeight,key,preview);
   if(node.hybrid&&node.op==='iridescent'&&key==='height')return resolve(input('a'),'height',preview);
   if(node.hybrid&&node.op==='shade'&&key==='density')return resolve(input('a'),'density',preview);
   // Image post-processing changes color, not the fields traveling with it.
   if(!node.hybrid&&!node.layerEnd&&input('input')&&!['symmetry','transform','deform','composition'].includes(node.op)&&!['color','luminance','edge'].includes(key))return resolve(input('input'),key,preview);
   if(node.layerSource&&['velocity','chemA','chemB','age','region','thickness','tangent'].includes(key)){
    const candidates=[];const visit=nid=>{const n=byId.get(nid);if(!n||candidates.includes(n))return;candidates.push(n);for(const e of incoming(nid))visit(e.source);};visit(node.layerSource);
    const producer=candidates.find(n=>key==='velocity'?(n.op==='fluid'||vectors.has(n.op)):key.startsWith('chem')?n.op==='reaction':['growth','branches','fracture','tiles'].includes(n.op));
    if(producer)return resolve(producer.id,key,preview);
    if(key==='velocity'&&node.layerHeight)return resolve(node.layerHeight,key,preview);
   }
  }
  const ref={id,output:key};refs.set(cacheKey,ref);if(!node.outputs.includes(key))node.outputs.push(key);
  node.channelPreviews[key]=preview??(key===primary(node)?node.preview:node.preview.type==='program'?{type:'field',expr:key==='velocity'?{op:'vectorChannel',artwork:node.preview.program}:{op:'artworkChannel',artwork:node.preview.program,channel:key}}:{...node.preview,output:key});
  const dependency=(port,channel)=>{const parent=input(port);if(parent)link(resolve(parent,channel),id,port+'.'+channel);};
  if(node.hybrid){
   if(key==='color'){
    const demand=hybridColor[node.op]??{a:['color'],b:['color']};for(const [port,keys] of Object.entries(demand))for(const k of keys)dependency(port,k);
    if(node.op==='shade')dependency('a',node.params.materialChannel);
    if(['guided','coupled'].includes(node.op))dependency('b',node.params.guideChannel);
    if(node.op==='relief')dependency('a',node.params.variant%2?'distance':'density');
    if(node.op==='mask'&&node.params.variant===1){dependency('a','edge');dependency('b','edge');}
   }else if(derived[key]){for(const k of derived[key])resolve(id,k);}
   else if(key==='height'&&node.op==='relief'){dependency('a',node.params.variant%2?'distance':'density');dependency('b','height');}
   else if(key==='height'&&node.op==='advect'){dependency('a','velocity');dependency('b','height');}
   else if(['height','density','chemA','chemB'].includes(key)&&node.op==='coupled'){dependency('a','density');dependency('b',node.params.guideChannel);if(key==='height')dependency('b','height');}
   else if(['height','density'].includes(key)&&['grow','fracture','deposit','recursive'].includes(node.op)){dependency('a','density');dependency('b','velocity');if(key==='height')dependency('b','height');}
   else if(key==='density'&&node.op==='guided'){dependency('a','density');dependency('a','velocity');dependency('b',node.params.guideChannel);}
   else {dependency('a',key);dependency('b',key);}
   for(const e of inputs.filter(e=>!['a','b'].includes(e.port)))link(resolve(e.source,primary(byId.get(e.source))),id,e.port);
  }else{
   for(const e of inputs){if(e.port==='artwork')continue;const parent=byId.get(e.source);let k=primary(parent);
    if(parent.preview.type==='program'&&e.port==='input')k=derived[key]?derived[key][0]:key;
    if(e.port==='flow'||e.port.endsWith('.flow'))k='velocity';
    link(resolve(e.source,k),id,e.port);
   }
  }
  return ref;
 }
 // Keep real operations selectable even when their output is currently unused.
 for(const node of nodes)if(!hidden.has(node.id)&&node.op!=='output'){resolve(node.id,primary(node));for(const key of node.hybrid?({mask:['height'],shade:['height'],guided:['density'],advect:['height'],relief:['height'],multiscale:['height'],coupled:['height','density','chemA','chemB'],grow:['height','density'],fracture:['height','density'],deposit:['height','density'],recursive:['height','density']}[node.op]??[]):node.op==='reaction'?['chemA','chemB']:node.op==='fluid'?['dye','velocity','speed','vorticity']:[])resolve(node.id,key);}
 const output=nodes.find(n=>n.op==='output');for(const e of incoming(output.id))link(resolve(e.source,'color'),output.id,'input');
 const visible=nodes.filter(n=>!hidden.has(n.id));
 for(const node of visible){node.inputs=edges.filter(e=>e.target===node.id).map(e=>[e.port,e.source]);if(node.op==='output')node.outputs=[];node.width=280;node.height=Math.max(106,48+Math.ceil(node.label.length/13)*28);}
 return {nodes:visible,edges};
}
