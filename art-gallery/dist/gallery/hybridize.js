import {deformField,sourceNode} from '../guided-abstractions.js';
import {branchActive} from '../guided-branch-abstractions.js';

export const hybridize={
 id:'hybridize',label:'Hybridize',intent:'Construct a second structure before marks, material and lighting.',
 options:[
  {id:'none',label:'Single structure',prior:.70,effect:'Keep the original structure.'},
  {id:'carry',label:'Cross-advection',prior:.10,effect:'Transport the first structure along contours of the second.'},
  {id:'carve',label:'Difference',prior:.10,effect:'Cut valleys where the two heights agree.'},
  {id:'modulate',label:'Modulation',prior:.10,effect:'Use the second structure to vary the amplitude of the first.'}
 ]
};

export function eligible(c){
 return !branchActive(c)&&!['image','shade','relief','multiscale'].includes(c.rewrite)&&
  ['terrain','waves','cells','gyroid','radial','ridged','julia','fluid','reaction','gabor'].includes(c.field);
}

// Compare entire upstream trees, including inputs hidden by channel readers.
// A transformed copy would still share the original producer.
function operations(n,ops=new Set()){
 if(!n||typeof n!=='object')return ops;
 if(n.op)ops.add(n.op);
 for(const child of Object.values(n))operations(child,ops);
 return ops;
}

export function secondStructure(a,seed,random){
 const used=operations(a);
 const pick=options=>options[Math.floor(random()*options.length)];
 const op=pick(['cells','gyroid','waves','ridged','shapes','fbm'].filter(k=>!used.has(k)));
 if(!op)throw Error('No independent second structure');
 const b=sourceNode(op,seed);
 if(b.frequency)b.frequency*=.48+.7*random();
 if(op==='cells')b.siteCount=7+Math.floor(random()*17);
 if(op==='waves')b.planeFrequency=1+random()*4;
 if(op==='shapes')b.bandFrequency=8+random()*14;
 const edit=pick(['deform','ridge','terrace','invert'].filter(k=>!used.has(k)));
 if(edit==='deform')return deformField(pick(['bend','twist','wave']),b,undefined,seed+1);
 if(edit==='terrace')return {op:edit,a:b,levels:4+Math.floor(random()*5)};
 if(edit==='ridge')return {op:edit,a:b,amount:.7};
 if(edit==='invert')return {op:edit,a:b};
 throw Error('No independent edit');
}

export function combineStructures(a,b,mode){
 const used=operations(a);
 if([...operations(b)].some(k=>used.has(k)))throw Error('Hybrid structures must use distinct operations');
 switch(mode){
  case 'carry':return {op:'advect',a,flow:{op:'curl',field:b,amount:.9},steps:8,stepSize:.38};
  case 'carve':return {op:'difference',a,b,amount:1};
  case 'modulate':return {op:'multiply',a,b:{op:'linearRemap',a:b,outputMin:.26,outputMax:1}};
  default:throw Error('Unknown hybrid interaction');
 }
}
