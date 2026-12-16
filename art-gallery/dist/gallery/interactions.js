import {sourceNode} from '../guided-abstractions.js';

export const interaction={
 id:'interaction',label:'Field interaction',intent:'Use an independent field to articulate one surface.',
 options:[
  {id:'none',label:'Keep surface',prior:.7,effect:'Leave the surface intact.'},
  {id:'drawing',label:'Structure-guided drawing',prior:.1,effect:'Carry pigment along the contours of the surface.'},
  {id:'relational',label:'Relational mask',prior:.1,effect:'Reveal pigment where two fields differ.'},
  {id:'coupled',label:'Coupled simulation',prior:.1,effect:'Seed chemical growth from the surface and vary its feed independently.'}
 ]
};

// Inspect the final substrate, including drivers and embedded channel sources.
// A donor must introduce a different operation, even under a warp or reader.
export function interactionPlan(g,seed){
 if(g.layers?.length!==1||g.composition)return;
 const [layer]=g.layers;
 if(layer.mask||!layer.colors?.length||!['relief','iridescent'].includes(layer.treatment))return;
 const ops=new Set();
 function visit(n){
  if(!n||typeof n!=='object')return;
  if(n.op)ops.add(n.op);
  for(const v of Object.values(n))visit(v);
 }
 visit(layer);
 if(['reaction','traceFlow','artworkChannel','constant'].includes(layer.field.op)||
    ['reaction','traceFlow','artworkChannel','difference','threshold','patternChannel'].some(op=>ops.has(op)))return;
 const donors=['cells','fbm','gyroid','waves'].filter(op=>!ops.has(op));
 if(!donors.length)return;
 return {op:donors[seed%donors.length],seed:(seed^0x4ecbd791)>>>0};
}

export function applyInteraction(g,kind,seed){
 if(kind==='none')return;
 const plan=interactionPlan(g,seed);
 if(!plan)throw Error('Field interaction requires an independent donor and an intact surface');
 const [{field,colors,symmetry}]=g.layers;
 const donor=sourceNode(plan.op,plan.seed);
 const ink={treatment:'applyPalette',palette:0,colors:[...colors].reverse(),blend:'normal',
  ...(symmetry?{symmetry}:{})};
 if(kind==='drawing'){
  const distance={op:'distanceTransform',a:{op:'isocontour',a:field,isoLevel:.5,width:.004},threshold:.25};
  const source={op:'traceFlow',field:donor,flow:{op:'curl',field:distance,amount:.85},
   seed,strokeCount:950,steps:33,strokeOpacity:.85,strokeRadius:1.25,speedScale:.8};
  ink.field={op:'patternChannel',source,channel:'value'};
  ink.mask={op:'patternChannel',source,channel:'coverage'};
  ink.opacity=.64;
 }else if(kind==='relational'){
  ink.field=donor;
  ink.mask={op:'threshold',a:{op:'difference',a:field,b:donor,amount:1},amount:.38,sharpness:14};
  ink.opacity=.68;
 }else if(kind==='coupled'){
  ink.field={...sourceNode('reaction',plan.seed,field),feedField:donor,feedInfluence:.022};
  ink.mask={op:'threshold',a:ink.field,amount:.65,sharpness:15};
  ink.opacity=.62;
 }else throw Error('Unknown field interaction');
 g.layers.push(ink);
}
