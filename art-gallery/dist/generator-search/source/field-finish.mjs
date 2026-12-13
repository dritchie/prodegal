import {sourceNode} from './engine/guided-abstractions.js';

// Locate the intact substrate before either lighting or a translucent veil.
// Use the same deterministic sample for all alternatives.
function substrate(g){
 const [base,veil]=g.layers;
 if(!base||base.mask||base.pipeline?.length||g.pipeline?.length)return;
 if(g.layers.length===2&&base.field.op==='flame'&&veil.mask?.op==='threshold'&&veil.opacity===.83)return base;
 if(g.layers.length===1&&base.treatment==='relief'&&
    !JSON.stringify(base.field).match(/"(traceFlow|deposition)"/))return base;
}
// Each mark maker reads the intact scalar field. Never stack two finishes.
export function markPlate(style,plate,seed){
 const {field,colors:[a,b,m,d,e]}=plate;
 const steps={op:'terrace',a:field,levels:4+seed%3};
 const ink=(source,colors)=>({...plate,colors,mask:{op:'patternChannel',channel:'coverage',
  source:{field,seed,...source}}});
 switch(style){
 case 'keyline':
  return [plate,ink({op:'contourBands',lineFrequency:5,lineWidth:.22,
   lineSharpness:32,baseCoverage:0},[d,e,a,a,b])];
 case 'drypoint':
  return [plate,ink({op:'traceFlow',flow:{op:'gradient',field,amount:.72},
   strokeCount:1550,steps:23,strokeOpacity:.78,strokeRadius:1.05,speedScale:.68},[a,d,e,d,m])];
 case 'mezzotint':
  return [{...plate,field:steps},ink({op:'stipplePattern',dotCount:8500,
   dotOpacity:.92,radiusMin:1.25,radiusRange:2.4},[e,d,a,a,b])];
 case 'chalk':
  return [plate,ink({op:'stipplePattern',dotCount:13500,dotOpacity:.87,radiusMin:.58,radiusRange:1.55},[a,a,b,d,e])];
 case 'screen':
  return [{...plate,field:steps},ink({op:'hatching',lineFrequency:4.8,lineWidth:.32,
   lineSharpness:28,hatchSlope:seed%2?1.6:-1.6,baseCoverage:0},[a,a,b,m,d])];
 case 'cut':
  return [{...plate,field:steps,colors:[a,b,d,m,e]}];
 case 'scumble':
  return [plate,ink({op:'traceFlow',flow:{op:'directionField',field,amount:.94,turns:.42},
   strokeCount:2600,steps:7,strokeOpacity:.8,strokeRadius:1.7,speedScale:1.2},[a,m,d,e,d])];
 default:throw Error('Unknown mark treatment');
 }
}
// Reuse the exact 884 gate, then branch on structure, never on image scores.
function hasBands(node){
 if(!node||typeof node!=='object')return false;
 return (node.op==='shapes'&&node.shape==='circle'&&node.profile==='bands')||
  Object.values(node).some(hasBands);
}
function chooseMarks(field,mode){
 // Flattening tightly repeated rings or branching networks closes their gaps.
 if(mode==='rings'){
  if(hasBands(field))return 'engrave';
  mode='open';
 }
 if(mode==='open'&&(/"op":"radial"/.test(JSON.stringify(field))||
    (field.op==='ridge'&&field.a?.op!=='cells')))return 'engrave';
 if(field.op==='cells')return 'cut';
 if(field.op==='ridge')return 'mezzotint';
 if(field.op==='mix'&&[field.a,field.b].some(n=>n?.op==='fluid'))return 'keyline';
 if(mode!=='select'){
  if(field.op==='advect')return 'keyline';
  if(field.op==='deform')return 'screen';
  if(field.op==='normalize'||field.op==='invert')return 'cut';
 }
 return 'engrave';
}
export function fieldFinish(g,style){
 const layer=substrate(g);
 if(!layer)return false;
 const seed=g.seed>>>0,field=layer.field;
 const fraction=(Math.imul(seed,0x85ebca6b)>>>0)/4294967296;
 if(['select','wide','open','rings'].includes(style)){
  if(g.layers.length!==1)return false;
  style=chooseMarks(field,style);
 }
 if(style==='reliefOnly'){
  if(g.layers.length!==1)return false;
  style='engrave';
 }
 const reserve=style==='reserve';
 const targeted=style==='etched'||style==='woodcut';
 if(reserve){
  if(g.layers.length!==2||fraction>=.4)return false;
 }else if(targeted){
  if(!['mix','ridge'].includes(field.op)||fraction>=.55)return false;
 }else if(fraction>=(g.layers.length===2 ? .55 : .25))return false;
 const [a,b,m,d,e]=layer.colors;
 const plate={...layer,treatment:'applyPalette'};
 for(const k of ['slopeStrength','ambient','diffuse','specular','shininess','lightElevation'])delete plate[k];
 if(['chalk','screen','cut','scumble','keyline','drypoint','mezzotint'].includes(style)){
  if(g.layers.length!==1)return false;
  g.layers=markPlate(style,plate,seed);
 }else if(style==='pigment'){
  const dye={...sourceNode('deposition',seed,field),edgeDeposition:.87,dropCount:12,
   dropSpreadMin:.07,dropSpreadRange:.14,flowInfluence:1.5,pigmentDiffusion:.09};
  // Let concentration control absorption without displacing the original field.
  g.layers=[plate,{...plate,colors:[a,a,b,m,d],opacity:.62,mask:{op:'normalize',a:dye}}];
 }else{
  const fine=reserve||targeted||style==='engrave';
  if(!fine&&style!=='brush')throw Error('Unknown field finish');
  const strokes={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',field,seed,
   flow:{op:'curl',field,amount:fine ? .7:.55},strokeCount:fine ? 1750:1150,steps:fine ? 48:22,
   strokeOpacity:fine ? .78:.68,strokeRadius:fine ? 1.1:2.8,speedScale:fine ? .72:.85}};
  // Keep strokes tangent to the smooth field even when the ground is stepped.
  if(style==='woodcut')plate.field={op:'terrace',a:field,levels:5};
  g.layers=[plate,{...plate,field,colors:reserve ? [a,d,e,d,m] : fine ? [b,d,e,d,m]:[b,m,e,e,d],mask:strokes}];
 }
 return true;
}
