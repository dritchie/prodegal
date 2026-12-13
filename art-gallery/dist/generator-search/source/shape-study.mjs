import {mapping,sourceNode} from './engine/guided-abstractions.js';
import {markPlate} from './field-finish.mjs';

function sample(seed,salt){
 let n=Math.imul(seed^salt,0x7feb352d);
 n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
const map=(a,symmetry)=>({op:'transform',a,symmetry});
export function shapeLayout(name,seed){
 const u=k=>sample(seed,k);
 const sym=mode=>mapping(mode,seed);
 const motif=['capsule','cross','roundedBox','triangle','crescent','diamond','hexagon'][seed%7];
 const warp=(type,amount)=>({type,amount,seed,frequency:.14,angle:u(3),phase:u(7),cx:.12,cy:-.08});
 const shape={...sourceNode('shapes',seed),shape:motif,profile:'bands',
  coordinateScale:.65+.55*u(4),bandFrequency:21+24*u(2)};
 const grid={...sym('wallpaper'),group:u(8)<.5?'p4g':'p3m1',frequency:1.1+u(9)};
 switch(name){
 case 'portal':{
  // Repeat the contour, then concentrate detail toward one side.
  Object.assign(shape,{profile:'outline',outlineSharpness:42,warps:[warp('taper',.5)]});
  const net=map(map(shape,grid),{...sym('mobius'),strength:.34+.24*u(6),direction:u(12)});
  return {op:'normalize',a:{op:'distanceTransform',a:net,threshold:.3}};
 }
 case 'hinge':
  Object.assign(shape,{coordinateScale:.45+.28*u(4),bandFrequency:16+16*u(2),
   warps:[warp('bend',.84),warp('twist',.24)]});
  return map(shape,sym(u(8)<.5?'mirrorX':'mirrorY'));
 case 'window':{
  // The outline is a skeleton. Its complement becomes progressively wider flats.
  Object.assign(shape,{profile:'outline',outlineSharpness:40,coordinateScale:.76+.45*u(9),
   warps:[warp('bend',.54),warp('wave',.23)]});
  const net=map(shape,sym('mirrorXY'));
  return {op:'normalize',a:{op:'distanceTransform',a:net,threshold:.32}};
 }
 case 'fold':
  shape.warps=[warp('bend',.7),warp('taper',.45)];
  return map(shape,sym('mirrorXY'));
 case 'tiling':
  shape.warps=[warp('twist',.19)];
  return map(map(shape,grid),{...sym('mobius'),strength:.15+.26*u(5),direction:u(12)});
 case 'arches':{
  Object.assign(shape,{profile:'outline',outlineSharpness:48,warps:[warp('bend',.8)]});
  const line=map(shape,grid);
  return {op:'normalize',a:{op:'distanceTransform',a:line,threshold:.32}};
 }
 case 'orbit':
  shape.warps=[warp('wave',.31)];
  return map(map(shape,{...sym('dihedral'),count:3+seed%3}),sym('joukowski'));
 default:throw Error('Unknown shape layout');
 }
}
// Separate composition from the palette and the mark maker. A low-frequency
// mask opens quiet regions without overlaying a second copy of the pattern.
function compose(field,mode,seed){
 const u=k=>sample(seed,k);
 if(mode==='framing'){
  return map(field,{...mapping('mobius',seed),variant:'plane',angle:6.28*u(43),
   strength:.08+.45*u(41),zoom:.66+1.32*u(32),cx:.45*(u(14)-.5),cy:.45*(u(18)-.5)});
 }
 if(mode==='reserve'||mode==='panels'){
  const plane={...sourceNode('waves',seed),frequency:1.4,planeFrequency:mode==='reserve'?4.1:9,
   radialAmplitude:0,planeAmplitude:.5,modulation:mode==='reserve'?.48:0};
  const mask={op:'threshold',a:plane,amount:mode==='reserve'?.18:.11,sharpness:110};
  return {op:'multiply',a:field,b:mask};
 }
 return field;
}
export function shapeStudy(g,variant){
 const [base,ink]=g.layers,seed=g.seed>>>0;
 const {pool='relief'}=variant;
 const onPaper=pool!=='relief'&&g.layers.length===2&&base.field.op==='constant'&&
  ink.field.op==='mix'&&['hatching','traceFlow'].includes(ink.mask?.source?.op);
 const ticket=sample(seed,91);
 if(onPaper){
  if(sample(seed,632)>=(pool==='paper' ? .45 : .23))return false;
 }else{
 if(g.layers.length!==1||base.treatment!=='relief'||base.mask||base.pipeline?.length||
    g.pipeline?.length||ticket>=.28)return false;
  if(pool==='paper')return false;
  if((pool==='shared'||pool==='sparse')&&ticket>=(pool==='shared' ? .15 : .10))return false;
  if(pool==='simple'&&!['cells','deform','advect'].includes(base.field.op))return false;
 }
 let {layout,finish='cut'}=typeof variant==='string'?{layout:variant}:variant;
 const mode=layout;
 if(['reserve','panels','framing','contrast'].includes(mode))layout='collection';
 // The same geometry and swatches can be compared across rendering treatments.
 if(['collection','posters','inlay'].includes(layout)){
  const pick=sample(seed,208);
  const accent=sample(seed,626);
  const family=layout;
  layout=pick<.38?'arches':pick<.64?'tiling':pick<.84?'portal':'fold';
  if(family==='posters')finish=accent<.7?'block':'cut';
  else if(family==='inlay')finish=accent<.55?'inset':'cut';
  else finish=layout==='portal'?'block':'cut';
 }
 const options=['arches','portal','window','hinge','tiling'];
 const chosen=layout==='assorted'?options[Math.floor(sample(seed,52)*options.length)]:layout;
 const plate={field:compose(shapeLayout(chosen,seed),mode,seed),colors:base.colors,treatment:'applyPalette',
  opacity:1,blend:'normal',palette:0,light:.3};
 if(onPaper)plate.colors=[base.colors[0],...ink.colors.slice(1)];
 // A single ink needs its paper as a contrasting endpoint even under inversion.
 if(variant.paper&&onPaper&&new Set(ink.colors).size===1){
  const paper=base.colors[0],tone=ink.colors[0];
  const tint=t=>'#'+[1,3,5].map(i=>Math.round((1-t)*parseInt(paper.slice(i,i+2),16)+
   t*parseInt(tone.slice(i,i+2),16)).toString(16).padStart(2,'0')).join('');
  plate.colors=[paper,tint(.25),tint(.5),tint(.75),tone];
 }
 if(mode==='contrast'&&!(onPaper&&variant.paper)){
  const [,b,m,d]=base.colors;
  plate.colors=sample(seed,41)<.5?['#15151a',b,m,d,'#fff9e8']:['#fff9e8',d,m,b,'#15151a'];
 }
 if(finish==='inset'){
  // Narrow key color between two broad flat masses.
  const [a,b,m,d,e]=plate.colors;
  g.layers=[{...plate,colors:[a,b,e,d,a],field:{op:'terrace',a:plate.field,levels:7}}];
 }else if(finish==='block'){
  const [a,b,m,d,e]=plate.colors;
  g.layers=[{...plate,colors:[a,e,m,b,b],field:{op:'terrace',a:plate.field,levels:5}}];
 }else g.layers=markPlate(finish,plate,seed);
 let render=variant.render;
 if(render==='folds')render=!onPaper&&chosen==='fold'?'deep':null;
 if(render==='bevel')render=!onPaper&&chosen==='portal'?'stepped':null;
 if(render==='adaptive'){
  render=onPaper?null:chosen==='fold'?'deep':chosen==='portal'?'stepped':null;
 }
 if(render){
  const print=g.layers[0];
  const relief=(field,strength)=>({...print,field,treatment:'relief',slopeStrength:strength,
   lightElevation:.44,ambient:.36,diffuse:.84,specular:.32,shininess:12});
  switch(render){
   case 'low':g.layers=[relief(plate.field,3)];break;
   case 'deep':g.layers=[relief(plate.field,15)];break;
   case 'stepped':g.layers=[relief(print.field,15)];break;
   case 'screen':case 'scumble':
    g.layers=markPlate(render,{...plate,colors:print.colors},seed);break;
   default:throw Error('Unknown shape rendering');
  }
 }
 return true;
}
