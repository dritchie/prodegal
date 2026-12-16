import {scoreKeys} from './fragments.js';
import {graphDepth,importGraph,validateProgram,compactGraph} from '../hybrid-genome.js';
import {seededRandom} from '../guided-generation.js';
import {assertDistinctBlends} from '../guided-blends.js';

export const learned=c=>!!c.boardStart&&c.boardStart!=='fresh';
const startId=f=>(f.whole?'whole':f.components.map(p=>p.role).join('+')+(f.flame?'+flame':''))+'/'+f.key;
const keyOf=c=>c.boardStart.split('/')[1];

// The prefix keeps the remaining decisions reconstructible from a step
// history, including when stepping backwards in the lab.
export function continuation(c,abstractions){
 if(c.startProgram)return null;
 const roles=c.boardStart.split('/')[0].split('+');
 if(roles.includes('whole')&&!c.partner)return {id:'partner',label:'Lighting source'};
 function open(id,allowed){
  const a=abstractions.find(a=>a.id===id);
  return allowed?{...a,options:a.options.filter(o=>allowed.includes(o.id))}:a;
 }
 if(!roles.includes('whole')){
  if(!roles.includes('geometry')&&!c.field)return open('field',roles.includes('flame')?['flame']:['terrain','cells','waves','gyroid','radial','ridged']);
  if(!roles.includes('flame')&&!roles.includes('material')&&!roles.includes('ink')&&!c.surface)return open('surface');
  if(!roles.includes('palette')&&!c.palette)return open('palette');
 }
 if(!roles.includes('transform')&&!c.deformation)return open('deformation',['twist','bend','pinch']);
 return null;
}
function weighted(a,weights,beta){
 if(a.kind==='continuous')return {...a,continuous:true,beta};
 const total=a.options.reduce((s,o)=>s+o.prior,0);
 const logits=a.options.map(o=>Math.log(o.prior/total)+beta*(o.keys??[a.id+':'+o.id]).reduce((s,k)=>s+(weights[k]??0),0));
 const peak=Math.max(...logits),sum=logits.reduce((s,v)=>s+Math.exp(v-peak),0);
 return {...a,options:a.options.map((o,i)=>({...o,prior:o.prior/total,probability:Math.exp(logits[i]-peak)/sum}))};
}
function alternatives(id,label,items,mass){
 const start=id==='boardStart';
 return {id,label,options:[{id:'fresh',label:start?'New composition':'Keep original lighting',keys:[],prior:items.length?1-mass:1},
  ...items.map(f=>({id:start?startId(f):f.key,label:f.label+' · '+f.name,keys:scoreKeys(f),prior:mass/items.length,
   effect:start?'Build around this selection.':'Use this artwork’s luminance to light the first.'}))]};
}
function canPair(first,other){
 if(!other.whole||other.source===first.source)return false;
 const a=importGraph(JSON.parse(first.template)),b=importGraph(JSON.parse(other.template));
 return graphDepth(a)<8&&graphDepth(b)<8&&Object.keys(a.nodes).length+Object.keys(b.nodes).length<48&&
  !Object.keys(a.nodes).some(k=>Object.hasOwn(b.nodes,k));
}
export function boardPlanner(planner,library=[],abstractions){
 const {weights,beta}=planner;
 return {...planner,distribution(c){
  if(!Object.keys(c).length&&beta&&library.length)
   return weighted(alternatives('boardStart','Starting point',library,.22),weights,beta);
  if(!learned(c))return planner.distribution(c);
  let a=continuation(c,abstractions);
  if(!a)return null;
  if(a.id==='field'){
   // Avoid proposing a new form made from the same source as its texture.
   const start=library.find(f=>f.key===keyOf(c));
   const pattern=start?.components.flatMap(p=>p.recipes).find(r=>r.kind==='modulation');
   if(pattern){
    const source=JSON.parse(pattern.code).a.a.op;
    const options=a.options.filter(o=>({terrain:'fbm',radial:'shapes'}[o.id]??o.id)!==source);
    const total=options.reduce((s,o)=>s+o.prior,0);
    a={...a,options:options.map(o=>({...o,prior:o.prior/total}))};
   }
  }
  if(a.id==='partner'){
   const first=library.find(f=>f.key===keyOf(c));
   a=alternatives(a.id,a.label,first?library.filter(f=>canPair(first,f)):[],.12);
  }
  return weighted(a,weights,beta);
 }};
}
export function startingUnits(run){
 const first=run.library.find(f=>f.key===keyOf(run.choices));
 const second=run.library.find(f=>f.key===run.choices.partner);
 if(!first||second&&!canPair(first,second))throw Error('Invalid Mixing Board selection');
 return second?[first,second]:[first];
}
export function frame(g,run,partner){
 const {seed,choices:c}=run,r=seededRandom(seed^0x31ba);
 if(partner){
  const a=importGraph(JSON.parse(partner.template)),b=importGraph(g),root='v3-'+seed;
  const node={kind:'hybrid',a:a.root,b:b.root,seed,method:'shade',stack:[],amount:1,variant:0,detail:.4,
   materialChannel:'luminance',guideChannel:'height',mask:{op:'constant',value:.5},
   controls:{shade:{geometryWeight:1,blurRadius:.003,ambient:.53,diffuse:.94,shadingExponent:.85}}};
  g={version:3,fieldFormat:'literal-v1',seed,graph:{root,nodes:{...a.nodes,...b.nodes,[root]:node}}};
 }
 const stages=[];
 if(c.deformation){
  const warp={type:c.deformation,seed,amount:.07+r()*.13,frequency:.5,angle:r()*6.28,phase:r()*6.28,cx:r()-.5,cy:r()-.5};
  stages.push({op:'deform',boundary:'mirror',warps:[warp]});
 }

 if(g.version===3){
  // Packed sessions share one node dictionary. A partial template can
  // edit descendants, so isolate them as well as the new root.
  const {nodes,root}=compactGraph(g.graph);
  const key='v3-'+seed;
  const names=new Map(Object.keys(nodes).map((k,i)=>[k,k===root?key:key+'-part-'+i]));
  g.graph={root:key,nodes:Object.fromEntries(Object.entries(nodes).map(([k,n])=>[
   names.get(k),n.kind==='source'?n:{...n,a:names.get(n.a),b:names.get(n.b)}
  ]))};
 }else g.renderSeed??=g.seed;
 g.seed=seed;
 const root=g.version===3?g.graph.nodes[g.graph.root]:g;
 if(stages.length&&(root.pipeline?.length??0)<8)root.pipeline=[...(root.pipeline??[]),...stages];
 assertDistinctBlends(g);
 validateProgram(g);
 return g;
}
