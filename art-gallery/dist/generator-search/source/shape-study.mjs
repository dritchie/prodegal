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

// Each construction returns one scalar field. The mark maker is independent.
export function paperLayout(name,seed){
 const u=k=>sample(seed,k);
 const guide={...sourceNode('fbm',seed),frequency:1.5};
 const depth=a=>({op:'normalize',a:{op:'distanceTransform',a,threshold:.32}});
 const shape={...sourceNode('shapes',seed),shape:['cross','triangle','ring','capsule','diamond','crescent'][seed%6],
  coordinateScale:.62+.51*u(8),profile:'outline',outlineSharpness:42,
  warps:[{type:'bend',seed,amount:.46,angle:u(5),cx:.14,cy:-.12}]};
 const offset={...mapping('mobius',seed),variant:'plane',angle:u(4)*6.28,
  zoom:.85+.5*u(15),strength:.25+.4*u(22),direction:u(19)*6.28,cx:.31*u(12)-.15};
 switch(name){
 case 'carving':{
  const lattice={...mapping('wallpaper',seed),group:['p3m1','p4g','p6m'][Math.floor(u(47)*3)],
   frequency:.82+1.34*u(9),angle:u(94)*Math.PI, cx:u(36)*.4-.2, cy:u(44)*.4-.2};
  shape.warps.push({type:'twist',seed,amount:.08+.19*u(75),cx:.1,cy:-.12});
  return depth(map(shape,lattice));
 }
 case 'links':{
  const paths={...sourceNode('tiles',seed,shape),gridSize:3+seed%5,connectionProbability:.3+.46*u(3)};
  return depth(paths);
 }
 case 'mosaic':{
  const lattice={...mapping('wallpaper',seed),frequency:1+u(21),group:'p3m1'};
  const net=map(shape,lattice);
  // Vary the spacing of the repeats before extracting the region boundaries.
  const folded=map(net,{...offset,zoom:1.1+.48*u(17)});
  return depth(folded);
 }
 case 'arcade':{
  const paths={...sourceNode('tiles',seed,guide),gridSize:3+seed%4,connectionProbability:.18+.5*u(3)};
  return depth(map(paths,offset));
 }
 case 'delta':{
  const curves={...sourceNode('growth',seed,guide),initialContours:shape,iterations:72,
   retainHistory:false,strokeWidth:.006};
  return depth(curves);
 }
 case 'weave':{
  const lattice={...mapping('wallpaper',seed),frequency:1.2+.7*u(9),group:'p4g'};
  // A second, slower rhythm controls which regions of the lattice open up.
  const cells={op:'cells',seed,siteCount:4+seed%6,distanceMode:'nearest'};
  return {op:'multiply',a:depth(map(shape,lattice)),b:cells};
 }
 case 'strata':{
  const bands={...shape,profile:'bands',bandFrequency:18+17*u(31)};
  return map(map(bands,mapping('mirrorY',seed)),offset);
 }
 default:throw Error('Unknown paper layout');
 }
}
export function paperForms(g,variant){
 const [layer,ink]=g.layers,seed=g.seed>>>0;
 const paper=variant.pool==='hatch'||(variant.pool==='both'&&g.layers.length===2);
 const limited=variant.pool==='both';
 if(paper){
  if(g.layers.length!==2||layer.field.op!=='constant'||ink.mask?.source?.op!=='hatching'||
     sample(seed,329)>=(variant.paperRate??.52))return false;
 }else if(g.layers.length!==1||layer.treatment!=='relief'||layer.mask||layer.pipeline?.length||
    g.pipeline?.length||layer.field.op==='terrace'||layer.field.op==='transform'||
    sample(seed,776)>=(variant.reliefRate??.32))return false;
 let {layout,finish='cut'}=typeof variant==='string'?{layout:variant}:variant;
 if(limited&&!paper){
  // Preserve elaborate sources whose internal landmarks already organize the image.
  if(variant.simple&&layer.field.op==='mix')return false;
  layout='mosaic';
  finish='print';
 }else if(layout==='openwork'){
  // The triangular outline tends to make dense stars on a triangular grid.
  layout=seed%7===3?'carving':'arches';
 }else if(layout==='assortment'){
  // Give a portion of the drawings curved joints and offset repeats.
  const t=sample(seed,42);
  layout=t<.34?'carving':t<.57?'mosaic':'arches';
  if(layout==='mosaic')finish='print';
 }else if(layout==='alternating'){
  layout=sample(seed,74)<.55?'arches':'tiling';
 }
 const field=['arches','tiling','fold'].includes(layout)?shapeLayout(layout,seed):layout==='original'?{op:'normalize',a:layer.field}:paperLayout(layout,seed);
 const plate={field,colors:layer.colors,treatment:'applyPalette',
  opacity:1,blend:'normal',palette:0,light:.3};
 if(paper){
  const ground=layer.colors[0];
  const [tone,,middle,,accent]=ink.colors;
  const half='#'+[1,3,5].map(i=>Math.round((parseInt(ground.slice(i,i+2),16)+
    parseInt(middle.slice(i,i+2),16))/2).toString(16).padStart(2,'0')).join('');
  plate.colors=[ground,tone,half,accent,middle];
 }
 if(finish==='print'){
  const [a,b,m,d,e]=plate.colors;
  const scale={op:'linearRemap',a:field,inputMin:0,inputMax:.65,outputMin:0,outputMax:1};
  g.layers=[{...plate,colors:[a,e,b,m,d],field:{op:'terrace',a:scale,levels:5}}];
 }else g.layers=markPlate(finish,plate,seed);
 return true;
}
