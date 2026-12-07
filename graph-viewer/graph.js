const spatial=new Set(['transform','symmetry','deform','warp','fold','advect','vectorTransform']);
const simulations=new Set(['reaction','fluid','growth','branches','fracture','physarum','deposition','flame','coupled','guided','grow','deposit','recursive']);
const post=new Set(['bloom','soften','directional','chromatic','grain','vignette']);
const generators=new Set(['fbm','ridged','noise','cells','waves','radial','gyroid','shapes','julia','constant','gabor','tiles']);
export function category(op){return spatial.has(op)?'spatial':simulations.has(op)?'simulation':post.has(op)?'post':generators.has(op)?'generator':['pigment','contours','relief','ink','filaments','stipple','iridescent','glaze'].includes(op)?'material':'operation'}
export const title=op=>({fbm:'Fractal noise',ridged:'Ridged noise',reaction:'Reaction–diffusion',vectorMix:'Vector mix',vectorTransform:'Vector transform',artworkChannel:'Artwork channel',vectorChannel:'Vector channel'}[op]??op.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase()));
export function buildGraph(program){
 const nodes=[],edges=[];let serial=0;
 const add=(op,params,preview,inputs=[],label=title(op))=>{const id='n'+serial++,node={id,op,label,kind:category(op),params,preview,inputs};nodes.push(node);for(const [port,source] of inputs)if(source)edges.push({source,target:id,port});return id;};
 function scalar(expr,binding=null,mode='field'){
  if(!expr||typeof expr.op!=='string')throw new Error('Missing field operation');
  const inputs=[];for(const key of ['a','b','field','flow','driver','seedField','feedField','x','y'])if(expr[key]?.op)inputs.push([key,scalar(expr[key],binding,mode==='mask'&&key!=='field'?'mask':'field')]);
  if(expr.artwork)inputs.push(['artwork',artwork(expr.artwork)]);
  const base={...expr};delete base.warps;
  let result=expr.op==='deform'?inputs.find(([key])=>key==='a')?.[1]:add(expr.op,base,{type:mode,expr:base,binding},inputs);
  for(const [index,warp] of (expr.warps??[]).entries()){
   const deps=[['input',result]];if(warp.driver)deps.push(['driver',scalar(warp.driver,binding)]);if(warp.flow)deps.push(['flow',scalar(warp.flow,binding)]);
   result=add('deform',warp,{type:mode,expr:{...expr,warps:expr.warps.slice(0,index+1)},binding},deps,title(warp.type));
  }
  return result;
 }
 function stages(list,previous,makeProgram,binding=null){for(const [index,stage] of (list??[]).entries()){const deps=[['input',previous]];const stageBinding=binding??{a:makeProgram(index-1),b:makeProgram(index-1)};for(const key of ['mask','field'])if(stage[key])deps.push([key,scalar(stage[key],stageBinding)]);for(const [wi,warp] of (stage.warps??[]).entries()){if(warp.driver)deps.push([`warps.${wi}.driver`,scalar(warp.driver,stageBinding)]);if(warp.flow)deps.push([`warps.${wi}.flow`,scalar(warp.flow,stageBinding)]);}previous=add(stage.op,stage,{type:'program',program:makeProgram(index)},deps);}return previous;}
 function source(g){
  let previous=null;
  const base={...g,layers:[],effects:[],pipeline:[],symmetry:undefined,composition:undefined};
  for(const [index,l] of g.layers.entries()){
   const deps=[['field',scalar(l.field)]];if(l.treatment==='filaments'&&l.flow)deps.push(['flow',scalar(l.flow)]);
   const isolated={...l,opacity:1,blend:'normal',mask:null,pipeline:[],symmetry:undefined};
   let last=add(l.treatment,l,{type:'program',program:{...base,layers:[isolated]}},deps);
   if(l.symmetry)last=add('symmetry',l.symmetry,{type:'program',program:{...base,layers:[{...isolated,symmetry:l.symmetry}]}},[['input',last]]);
   last=stages(l.pipeline,last,i=>({...base,layers:[{...isolated,symmetry:l.symmetry,pipeline:l.pipeline.slice(0,i+1)}]}));
   const blendInputs=[['layer',last]];if(previous)blendInputs.unshift(['base',previous]);if(l.mask)blendInputs.push(['mask',scalar(l.mask)]);
   previous=add(l.blend??'normal',{opacity:l.opacity,blend:l.blend},{type:'program',program:{...base,layers:g.layers.slice(0,index+1)}},blendInputs,index===0?'Opacity':title(l.blend??'normal'));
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
    const deps=[['a',a],['b',b]];if(['mask','effects'].includes(n.method))deps.push(['mask',scalar(n.mask,binding,'mask')]);
    last=add(n.method,n,{type:'program',program:sub(key,{...n,stack:[],pipeline:[],symmetry:undefined})},deps);
    for(const [i,method] of n.stack.entries())last=add(method,n,{type:'program',program:sub(key,{...n,stack:n.stack.slice(0,i+1),pipeline:[],symmetry:undefined})},[['a',last],['b',b]]);
    if(n.symmetry)last=add('symmetry',n.symmetry,{type:'program',program:sub(key,{...n,pipeline:[]})},[['input',last]]);
    last=stages(n.pipeline,last,i=>sub(key,{...n,pipeline:n.pipeline.slice(0,i+1)}),binding);
   }active.delete(key);memo.set(key,last);return last;
  }return visit(g.graph.root);
 }
 const root=artwork(program);const output=add('output',{}, {type:'program',program},[['input',root]],'Output');
 const depths=new Map(),rows=new Map();for(const n of nodes){n.depth=Math.max(0,...n.inputs.map(([,id])=>(depths.get(id)??-1)+1));depths.set(n.id,n.depth);const row=rows.get(n.depth)??0;rows.set(n.depth,row+1);n.x=n.depth*240;n.y=row*112;}
 // Center each column to keep converging branches legible.
 const maxRows=Math.max(...rows.values());for(const n of nodes)n.y+=(maxRows-rows.get(n.depth))*56;
 return {nodes,edges,root:output,width:Math.max(...nodes.map(n=>n.x))+176,height:maxRows*112};
}
