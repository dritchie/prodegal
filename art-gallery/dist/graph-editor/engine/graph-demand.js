import {pipelineDemands} from './pipeline-demand.js?v=render-demand-1';
// Channel requirements are conservative at simulation boundaries. They may
// retain an extra input, but never substitute a different field or resolution.
export const GRAPH_CHANNELS=['color','height','density','coverage','u','v','chemA','chemB','age','region','thickness','tangent'];
export const STORED_CHANNELS=GRAPH_CHANNELS.slice(0,8);
const derived={luminance:['color'],edge:['color'],distance:['density'],normalX:['height'],normalY:['height'],speed:['u','v'],orientation:['u','v'],vorticity:['u','v']};
export function addChannel(set,key){for(const k of derived[key]??[key])set.add(k);}
export function boundChannels(expr){
 const out={a:new Set(),b:new Set(),self:new Set()};
 function visit(n){if(!n||typeof n!=='object')return;if(!n.artwork&&['channel','vectorChannel'].includes(n.op)){const set=out[n.parent??'self'];if(set)for(const k of n.op==='vectorChannel'?['u','v']:[n.channel])addChannel(set,k);}for(const [k,v] of Object.entries(n))if(k!=='artwork')if(Array.isArray(v))v.forEach(visit);else if(v&&typeof v==='object')visit(v);}
 visit(expr);return out;
}
const simulationMethods=new Set(['guided','coupled','grow','fracture','deposit','recursive']);
export const usesReference=method=>simulationMethods.has(method);
export function referenceNodes(graph){
 const required=new Set(),seen=new Set();
 function require(id){if(required.has(id))return;required.add(id);const n=graph.nodes[id];if(n.kind!=='source'){require(n.a);require(n.b);}}
 function visit(id){if(seen.has(id))return;seen.add(id);const n=graph.nodes[id];if(n.kind==='source')return;
  if([n.method,...n.stack].some(usesReference)){require(n.a);require(n.b);}
  // A simulation in a stack consumes the preceding operation's reference.
  if(n.stack.some(usesReference))require(id);
  visit(n.a);visit(n.b);
 }visit(graph.root);return required;
}
export function graphDemands(graph,{full=false}={}){
 const demands=new Map();
 const merge=(a,b)=>{for(const k of b)addChannel(a,k);return a;};
 function visit(id,requested){
  const current=demands.get(id)??new Set(),old=current.size;merge(current,requested);current.add('color');current.add('height');
  if(current.has('u')||current.has('v')){current.add('u');current.add('v');}
  if(demands.has(id)&&current.size===old)return;demands.set(id,current);
  const n=graph.nodes[id];if(n.kind==='source')return;
  let needed=merge(new Set(),pipelineDemands(n.pipeline,[...current])[0]);
  const parent=boundChannels(n.pipeline),bNeed=new Set(parent.b);
  for(const method of [...n.stack].reverse()){
   const [a,b]=inputs({...n,reverse:false},method,needed);merge(bNeed,b);needed=a;
  }
  if(n.stack.length){merge(needed,STORED_CHANNELS);merge(bNeed,STORED_CHANNELS);}
  const [a,b]=inputs(n,n.method,needed);merge(a,parent.a);merge(b,bNeed);visit(n.a,a);visit(n.b,b);
 }
 function inputs(node,method,needed){
  const a=new Set(['color','height']),b=new Set(['color','height']);
  // Auxiliary outputs are inherited/averaged unless the method overrides them.
  // Keeping both inputs for overridden outputs is intentionally conservative.
  merge(a,needed);merge(b,needed);
  if(['mask','effects'].includes(method)){const mask=boundChannels(node.mask);merge(a,mask.a);merge(b,mask.b);}
  if(method==='shade'){addChannel(a,node.materialChannel);a.add('density');}
  if(method==='relief')a.add('density');
  if(method==='iridescent')a.add('density');
  if(['advect','effects','chromaticDispersion','guided'].includes(method)){a.add('u');a.add('v');}
  if(['guided','coupled'].includes(method)){a.add('density');addChannel(b,node.guideChannel);}
  if(['grow','fracture','deposit','recursive'].includes(method)){a.add('density');b.add('u');b.add('v');}
  return node.reverse?[b,a]:[a,b];
 }
 visit(graph.root,full?GRAPH_CHANNELS:['color']);return demands;
}
