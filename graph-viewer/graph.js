import {explicitDataflow} from './dataflow.js';
const spatial=new Set(['transform','symmetry','deform','warp','fold','advect','vectorTransform']);
const simulations=new Set(['reaction','fluid','growth','branches','fracture','physarum','deposition','flame','coupled','guided','grow','deposit','recursive']);
const post=new Set(['bloom','soften','directional','chromatic','grain','vignette','effects']);
const generators=new Set(['fbm','ridged','noise','cells','waves','radial','gyroid','shapes','julia','constant','gabor','tiles']);
export function category(op){return spatial.has(op)?'spatial':simulations.has(op)?'simulation':post.has(op)?'post':generators.has(op)?'generator':['applyPalette','contours','relief','ink','filaments','stipple','iridescent','glaze'].includes(op)?'material':'operation'}
export const title=op=>({applyPalette:'Apply Palette',fbm:'Fractal noise',ridged:'Ridged noise',reaction:'Reaction–diffusion',vectorMix:'Vector mix',vectorTransform:'Vector transform',artworkChannel:'Artwork channel',vectorChannel:'Vector channel'}[op]??op.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase()));
// Only expose controls consumed by this hybrid stage, not its shared storage record.
const hybridControls={mask:['detail','variant'],shade:['amount','detail','materialChannel'],guided:['amount','detail','seed','guideChannel'],advect:['amount'],relief:['amount','detail','variant'],multiscale:['amount','detail'],coupled:['detail','seed','guideChannel'],effects:['amount','detail','variant','effect','seed'],grow:['amount','detail','seed','structure'],fracture:['amount','detail','seed','variant'],deposit:['amount','detail','seed'],recursive:['amount','detail','seed'],iridescent:['amount']};
const hybridParams=(node,method)=>Object.fromEntries((hybridControls[method]??[]).filter(key=>node[key]!==undefined).map(key=>[key,node[key]]));
const hybridLabel=(node,method)=>method==='effects'?`Masked ${{chromatic:'chromatic dispersion',directional:'directional blur',soften:'soft diffusion'}[node.effect]??node.effect??'effects'}`:title(method);
export const outputLabel=channel=>({edge:'Edges',chemA:'Chemical A',chemB:'Chemical B'}[channel]??title(channel));
export function bundleConnections(edges){
 const connections=[],pairs=new Map();
 for(const edge of edges){const key=edge.source+':'+edge.target;let connection=pairs.get(key);if(!connection){connection={source:edge.source,target:edge.target,channels:[]};pairs.set(key,connection);connections.push(connection);}edge.connection=connections.indexOf(connection);connection.channels.push({port:edge.port,output:edge.output});}
 return connections;
}
export function buildGraph(program){
 let nodes=[],edges=[];let serial=0;
 const add=(op,params,preview,inputs=[],label=title(op))=>{const id='n'+serial++,node={id,op,label,kind:category(op),params:{...params},preview,inputs};nodes.push(node);for(const [port,source] of inputs)if(source)edges.push({source,target:id,port});return id;};
 function scalar(expr,binding=null,mode='field',bindingNodes=null){
  if(!expr||typeof expr.op!=='string')throw new Error('Missing field operation');
  const inputs=[];for(const key of ['a','b','field','flow','driver','seedField','feedField','x','y'])if(expr[key]?.op)inputs.push([key,scalar(expr[key],binding,mode==='mask'&&key!=='field'?'mask':'field',bindingNodes)]);
  if(['channel','vectorChannel'].includes(expr.op)&&!expr.artwork&&bindingNodes?.[expr.parent??'self'])inputs.push(['artwork',bindingNodes[expr.parent??'self']]);
  if(expr.artwork)inputs.push(['artwork',artwork(expr.artwork)]);
  const base={...expr};delete base.warps;
  let result=expr.op==='deform'?inputs.find(([key])=>key==='a')?.[1]:add(expr.op,base,{type:mode,expr:base,binding},inputs);
  for(const [index,warp] of (expr.warps??[]).entries()){
   const deps=[['input',result]];if(warp.driver)deps.push(['driver',scalar(warp.driver,binding,'field',bindingNodes)]);if(warp.flow)deps.push(['flow',scalar(warp.flow,binding,'field',bindingNodes)]);
   result=add('deform',warp,{type:mode,expr:{...expr,warps:expr.warps.slice(0,index+1)},binding},deps,title(warp.type));
  }
  return result;
 }
 function stages(list,previous,makeProgram,binding=null){for(const [index,stage] of (list??[]).entries()){const deps=[['input',previous]];const stageBinding=binding??{a:makeProgram(index-1),b:makeProgram(index-1)};for(const key of ['mask','field'])if(stage[key])deps.push([key,scalar(stage[key],stageBinding,'field',binding?null:{self:previous,a:previous,b:previous})]);for(const [wi,warp] of (stage.warps??[]).entries()){if(warp.driver)deps.push([`warps.${wi}.driver`,scalar(warp.driver,stageBinding)]);if(warp.flow)deps.push([`warps.${wi}.flow`,scalar(warp.flow,stageBinding)]);}previous=add(stage.op,stage,{type:'program',program:makeProgram(index)},deps);}return previous;}
 function source(g){
  let previous=null;
  const base={...g,layers:[],effects:[],pipeline:[],symmetry:undefined,composition:undefined};
  for(const [index,l] of g.layers.entries()){
   const mask=l.mask?scalar(l.mask):null;
   const deps=[['field',scalar(l.field)]];if(l.treatment==='filaments'&&l.flow)deps.push(['flow',scalar(l.flow)]);
   const isolated={...l,opacity:1,blend:'normal',mask:null,pipeline:[],symmetry:undefined};
   const fieldSource=deps[0][1];
   let last=add(l.treatment,{...l},{type:'program',program:{...base,layers:[isolated]}},deps);
   Object.assign(nodes.find(n=>n.id===last),{layerHeight:fieldSource,layerSource:fieldSource});
   if(l.symmetry)last=add('symmetry',l.symmetry,{type:'program',program:{...base,layers:[{...isolated,symmetry:l.symmetry}]}},[['input',last]]);
   last=stages(l.pipeline,last,i=>({...base,layers:[{...isolated,symmetry:l.symmetry,pipeline:l.pipeline.slice(0,i+1)}]}));
   // Opacity and blending belong to the layer, not to additional operations.
   // Its last real operation exposes the composed layer output to consumers.
   const layerOutput=nodes.find(node=>node.id===last);
   Object.assign(layerOutput,{layerEnd:true,layerSource:fieldSource,...(index===0&&!l.symmetry&&!l.pipeline?.some(s=>['deform','transform'].includes(s.op))?{layerHeight:fieldSource}:{layerHeight:null})});
   layerOutput.preview={type:'program',program:{...base,layers:g.layers.slice(0,index+1)}};
   Object.assign(layerOutput.params,{opacity:l.opacity,blend:l.blend});
   const connect=(port,id)=>{layerOutput.inputs.push([port,id]);edges.push({source:id,target:last,port});};
   if(previous)connect('base',previous);
   if(mask)connect('mask',mask);
   previous=last;
  }
  if(g.composition)previous=add('composition',g.composition,{type:'program',program:{...base,layers:g.layers,composition:g.composition}},[['input',previous]]);
  previous=stages(g.effects,previous,i=>({...g,effects:g.effects.slice(0,i+1),symmetry:undefined,pipeline:[]}));
  if(g.symmetry)previous=add('symmetry',g.symmetry,{type:'program',program:{...g,pipeline:[]}},[['input',previous]]);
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
     last=add(method,hybridParams(n,method),{type:'program',program:stageProgram},deps,hybridLabel(n,method));
     nodes.find(node=>node.id===last).hybrid=true;
     priorProgram=stageProgram;
    }
    if(n.symmetry)last=add('symmetry',n.symmetry,{type:'program',program:sub(key,{...n,pipeline:[]})},[['input',last]]);
    last=stages(n.pipeline,last,i=>sub(key,{...n,pipeline:n.pipeline.slice(0,i+1)}),binding);
   }active.delete(key);memo.set(key,last);return last;
  }return visit(g.graph.root);
 }
 const root=artwork(program);const output=add('output',{}, {type:'program',program},[['input',root]],'Output');
 ({nodes,edges}=explicitDataflow(nodes,edges));
 const depths=new Map(),columns=new Map();
 for(const n of nodes){n.depth=Math.max(0,...n.inputs.map(([,id])=>(depths.get(id)??-1)+1));depths.set(n.id,n.depth);const column=columns.get(n.depth)??[];column.push(n);columns.set(n.depth,column);}
 let columnX=0;for(const [,column] of [...columns.entries()].sort(([a],[b])=>a-b)){for(const n of column)n.x=columnX;columnX+=Math.max(...column.map(n=>n.width))+110;}
 const nodeHeight=n=>n.height;
 const columnHeight=column=>column.reduce((sum,n)=>sum+nodeHeight(n)+32,0);
 const height=Math.max(...[...columns.values()].map(columnHeight));
 for(const column of columns.values()){let y=(height-columnHeight(column))/2;for(const n of column){n.y=y;y+=nodeHeight(n)+32;}}
 return {nodes,edges,connections:bundleConnections(edges),root:output,width:Math.max(...nodes.map(n=>n.x+n.width)),height};
}
