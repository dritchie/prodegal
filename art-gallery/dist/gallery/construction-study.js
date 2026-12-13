import {sourceNode,mapping} from '../guided-abstractions.js';
import {shapeLayout,paperLayout} from './shape-study.js';

const steps=(a,levels)=>({op:'terrace',a,levels});
const unit=a=>({op:'normalize',a});
const mask=(a,amount,sharpness)=>({op:'threshold',a,amount,sharpness});
const sample=(seed,salt)=>(Math.imul(seed,salt)>>>0)/4294967296;
const wash=seed=>({...sourceNode('fbm',seed),frequency:1.6,octaves:3});

// Keep the original path available for a keyline, independent of the fills.
export function regions(path,levels){
 const depth=unit({op:'distanceTransform',a:path,threshold:.3});
 return {path,depth,flats:steps(depth,levels)};
}

export function spaceRepeats(a,seed,amount){
 return {op:'deform',a,boundary:'mirror',warps:[{type:'curl',seed,amount,
  frequency:.5,angle:.2,phase:.3,cx:0,cy:0,driver:{...wash(seed),octaves:2}}]};
}

export function brush(ink,direction,pigment,coverage){
 const marks={...ink.mask,source:{...ink.mask.source,field:pigment,flow:direction}};
 return {...ink,field:pigment,mask:coverage?{op:'multiply',a:marks,b:coverage}:marks};
}

export function deposit(guide,seed){
 return unit({...sourceNode('deposition',seed,guide),edgeDeposition:.85,dropCount:13,
  dropSpreadMin:.045,dropSpreadRange:.11,flowInfluence:1.45,pigmentDiffusion:.085});
}

// Shift brightness without clipping individual channels or changing hue order.
export function setValues(colors,targets){
 const seen=new Map();
 return colors.map((color,i)=>{
  if(seen.has(color))return seen.get(color);
  const rgb=[1,3,5].map(j=>parseInt(color.slice(j,j+2),16)/255);
  const value=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2],target=targets[i];
  const offsets=rgb.map(x=>x-value);
  const gain=Math.min(1.15,...offsets.map(x=>x===0?Infinity:x<0?-target/x:(1-target)/x));
  const result='#'+offsets.map(x=>Math.round(255*(target+gain*x)).toString(16).padStart(2,'0')).join('');
  seen.set(color,result);
  return result;
 });
}

export function discretize(plate,levels){
 return {...plate,field:levels?steps(plate.field,levels):plate.field};
}

export function reserve(signal,guide,cutoff,sharpness){
 return {op:'multiply',a:signal,b:mask(guide,cutoff,sharpness)};
}

export function constructionStudy(g,variant){
 const seed=g.seed>>>0,plate=g.layers.at(-1);
 if(!plate||plate.pipeline?.length||g.pipeline?.length)return false;
 const f=plate.field,one=g.layers.length===1&&!plate.mask;
 const print=one&&plate.treatment==='applyPalette'&&f.op==='terrace';
 const pick=sample(seed,0x85ebca6b);
 const broad=unit(wash(seed+71));
 switch(variant){
 case 'lattice':
 case 'regions':{
  if(!['tiles','branches'].includes(plate.mask?.op)||g.layers.length!==2)return false;
  const line=variant==='lattice'?paperLayout('carving',seed).a.a:seed%2?{op:'isocontour',a:shapeLayout('hinge',seed),isoLevel:.5,width:.005}:
   shapeLayout('window',seed).a.a;
  const {path,flats}=regions(line,4+seed%3);
  g.layers[0].field=flats;
  plate.mask=path;
  return true;
 }
 case 'contrast':{
  if(!print||pick>=.38||plate.colors?.length!==5)return false;
  const luminance=plate.colors.map(c=>[.2126,.7152,.0722].reduce((v,w,j)=>v+w*parseInt(c.slice(1+2*j,3+2*j),16)/255,0));
  const lo=Math.min(...luminance),hi=Math.max(...luminance);
  if(hi-lo<.001)return false;
  const gamma=seed%2 ? .72 : 1.45;
  plate.colors=setValues(plate.colors,luminance.map(v=>.045+.91*((v-lo)/(hi-lo))**gamma));
  return true;
 }
 case 'values':
  if(!print||pick>=.38||plate.colors?.length!==5)return false;
  plate.colors=setValues(plate.colors,seed%2?[.09,.25,.32,.86,.4]:[.92,.75,.61,.16,.83]);
  return true;
 case 'perspective':
 case 'spacing':
  if(!print||!JSON.stringify(f).includes('"transform"'))return false;
  const framed={op:'transform',a:f.a,symmetry:{...mapping('mobius',seed),variant:'plane',
   zoom:.9+.28*pick,strength:.22+.23*pick,direction:seed%31*.2,angle:0}};
  plate.field=steps(variant==='perspective'?framed:spaceRepeats(f.a,seed,.095),f.levels);
  return true;
 case 'ribbons':
 case 'brush':{
  if(plate.mask?.source?.op!=='traceFlow'||pick>=.25)return false;
  if(variant==='ribbons'){
   // Keep the original coverage pattern and recolor along a broad field.
   g.layers[g.layers.length-1]=brush(plate,plate.mask.source.flow,broad);
   return true;
  }
  const direction={op:'curl',field:f,amount:.78};
  g.layers[g.layers.length-1]=brush(plate,direction,broad,mask(broad,.32,9));
  return true;
 }
 case 'wash':
 case 'deposit':
  if(!one||plate.treatment!=='applyPalette'||f.op!=='deform'||pick>=.78)return false;
  if(variant==='wash'){
   const guide={...sourceNode('shapes',seed),shape:['crescent','capsule','roundedBox'][seed%3],
    profile:'fill',coordinateScale:.66,fillSharpness:12};
   plate.field=spaceRepeats(deposit(guide,seed),seed,.13);
   return true;
  }
  plate.field=deposit(seed%2?shapeLayout('fold',seed):shapeLayout('arches',seed),seed);
  return true;
 case 'steps':
  if(!one||plate.treatment!=='relief'||sample(seed,0x27d4eb2d)>=.33||f.op==='terrace')return false;
  g.layers[0]=discretize(plate,5+seed%4);
  return true;
 case 'opening':
 case 'reserve':
  if(!print||pick>=.35)return false;
  if(variant==='opening'){
   const plane={...sourceNode('waves',seed),frequency:1.25,planeFrequency:3.4,
    radialAmplitude:0,planeAmplitude:.5,modulation:.04};
   plate.field=reserve(f,plane,.15,160);
  }else plate.field=reserve(f,broad,.41,120);
  return true;
 default:return false;
 }
}

// Paths and regions can be rendered separately. The path is never added
// over a displaced copy of itself.
export function drawingPath(kind,seed){
 const u=sample(seed,0x9e3779b1);
 const guide={...wash(seed),frequency:1.45+1.7*u,octaves:2};
 if(['meander','coast','reed'].includes(kind)){
  const field=kind==='coast'?{...guide,frequency:2.8+u*1.6}:
   kind==='reed'?{...sourceNode('waves',seed),frequency:4+3*u,planeFrequency:3.5,
    planeAmplitude:.48,radialAmplitude:0,modulation:.68}:
   {...sourceNode('gyroid',seed),frequency:9+6*u};
  const line={op:'isocontour',a:field,isoLevel:.5,width:.009};
  if(kind==='meander')return line;
  // Start growth on open as well as closed contours. Limit the length
  // of the evolution to keep pauses between adjacent turns.
  return {...sourceNode('growth',seed,field),initialContours:line,iterations:18+seed%21,
   strokeWidth:.006,retainHistory:false,repulsionRadius:.032,subdivisionSpacing:.023,
   outwardForce:.00035,maxCurvePoints:640};
 }
 if(kind==='shore')return {op:'isocontour',a:{...guide,frequency:3.4+u*1.6},isoLevel:.51,width:.01};
 if(kind==='knots'){
  const tile={...sourceNode('tiles',seed,guide),gridSize:3+seed%4,connectionProbability:.33+.38*u,strokeWidth:.007};
  return {op:'transform',a:tile,symmetry:{...mapping('mobius',seed),variant:'plane',
   strength:.28+.27*u,angle:seed%23*.26,direction:seed%11*.54,zoom:.86+u*.3}};
 }
 if(kind==='shell'){
  const waves={...sourceNode('gyroid',seed),frequency:10+u*6};
  return {op:'isocontour',a:spaceRepeats(waves,seed,.12),isoLevel:.51,width:.008};
 }
 if(kind==='loops'){
  const growth={...sourceNode('growth',seed,guide),iterations:65+seed%50,
   initialRadius:.22+.08*u,strokeWidth:.005,retainHistory:false,maxCurvePoints:520};
  delete growth.initialContours;
  return growth;
 }
 if(kind==='islands'){
  const field={...sourceNode('cells',seed),siteCount:4+seed%6,distanceMode:'nearest'};
  return {op:'isocontour',a:spaceRepeats(field,seed,.11),isoLevel:.52+.27*u,width:.005};
 }
 if(kind==='current'){
  const ribbons={...sourceNode('waves',seed),frequency:4+3*u,planeFrequency:4+seed%3,
   planeAmplitude:.48,radialAmplitude:0,modulation:.55+.4*u};
  return {op:'isocontour',a:ribbons,isoLevel:.5,width:.005};
 }
 throw Error('Unknown drawing path');
}

export function graphicField(kind,seed){
 const u=sample(seed,0x9e3779b1);
 if(kind==='offset'){
  const folds=drawingPath('current',seed).a;
  return steps({op:'transform',a:folds,symmetry:{...mapping('wallpaper',seed),
   frequency:1.32+.75*u,group:seed%2?'p4g':'p3m1',angle:seed%11*.28,
   cx:.37*(sample(seed,0x7feb352d)-.5),cy:.42*(sample(seed,0x94d049bb)-.5)}},5);
 }
 if(kind==='pleat'||kind==='quilt'){
  const bands=drawingPath('current',seed).a;
  const repeat={op:'transform',a:bands,symmetry:kind==='pleat'?mapping('mirrorX',seed):
    {...mapping('wallpaper',seed),frequency:.75+u*.55,group:seed%2?'p4g':'p3m1'}};
  return steps(repeat,4+seed%3);
 }
 if(kind==='loom'){
  const strips={...sourceNode('waves',seed),frequency:2.7+2*u,planeFrequency:6,
   planeAmplitude:.5,radialAmplitude:0,modulation:0};
  const blocks={...sourceNode('shapes',seed),profile:'fill',shape:'roundedBox',coordinateScale:.6+.4*u,fillSharpness:90};
  const grid={op:'transform',a:blocks,symmetry:{...mapping('wallpaper',seed),frequency:1.2+u,group:'p4g'}};
  return steps({op:'mix',a:strips,b:grid,amount:.58},5);
 }
 const path=drawingPath('current',seed);
 return steps({op:'transform',a:path.a,symmetry:{...mapping('mobius',seed),
  variant:'plane',strength:.2+.4*u,angle:seed%7*.29,direction:seed%13*.42,zoom:1}},4+seed%3);
}

export function lineStudy(g,kind){
 const [base,ink]=g.layers;
 const contour=['meander','coast','reed','shore','knots','shell'].includes(kind);
 if(kind==='expanded'||kind==='expandedStudio'){
  // Retain all the original branch drawings. Add nonbranching paths
  // on contour prints and vary the phase and scale of folded graphics.
  if(lineStudy(g,'newInk')||lineStudy(g,'offset'))return true;
  return kind==='expandedStudio'&&sample(g.seed,0x94d049bb)<.38&&
    (constructionStudy(g,'ribbons')||constructionStudy(g,'contrast'));
 }
 if(['collection','studio','offset','newInk'].includes(kind)){
  const u=sample(g.seed,0x27d4eb2d);
  if(kind==='studio'&&sample(g.seed,0x94d049bb)<.38&&
     (constructionStudy(g,'ribbons')||constructionStudy(g,'contrast')))return true;
  if(g.layers.length!==2||!ink.mask)return false;
  if(kind!=='offset'&&base.field.op==='constant'&&ink.mask.source?.op==='contourBands'&&!g.pipeline?.length){
   const path=drawingPath(u<.55?'shore':'knots',g.seed);
   const [a,b,m,d,e]=ink.colors;
   base.field=regions(path,4+g.seed%3).flats;
   base.colors=[base.colors[0],a,b,m,a];
   ink.field=unit(wash(g.seed+71));
   ink.colors=[d,e,d,e,m];ink.mask=path;
   return true;
  }
  if(kind==='newInk')return false;
  if(kind!=='offset'&&ink.mask.op==='branches'&&u<.38)return lineStudy(g,u<.14?'shore':'knots');
  if(kind!=='offset')return lineStudy(g,u<.48?'offset':'quilt');
 }
 if(g.layers.length!==2||!ink.mask||(!contour&&g.pipeline?.length))return false;
 if(['loom','pulse','pleat','quilt','offset'].includes(kind)){
  if(base.field.op!=='constant'||ink.mask.source?.op!=='hatching')return false;
  const [a,b,m,d,e]=ink.colors;
  g.layers=[{...base,field:graphicField(kind,g.seed),colors:[base.colors[0],d,b,e,m]}];
  return true;
 }
 if(ink.mask.op!=='branches'||base.field.op!=='terrace')return false;
 const path=drawingPath(kind,g.seed);
 base.field=regions(path,base.field.levels).flats;
 ink.mask=path;
 return true;
}

// Presets share the same continuous height. Smooth (Soft Relief) also
// uses it for pigment, while Matte and Lit Ink retain the flat print.
const reliefPresets={
 matte:{stepped:true,strength:4,lightElevation:.64,ambient:.55,diffuse:.6,specular:.09,shininess:9},
 cast:{stepped:true,strength:8,lightElevation:.56,ambient:.34,diffuse:.88,specular:.38,shininess:16},
 smooth:{stepped:false,strength:8,lightElevation:.56,ambient:.34,diffuse:.88,specular:.38,shininess:16}
};

export function lightPrint(g,height,folded,{stepped,strength,...lighting}){
 if(!stepped)g.layers[0].field=height;
 g.pipeline=[{op:'relief',field:height,slopeStrength:strength*(folded?1:2),...lighting}];
}

// Use a separate seed stream so choosing a finish does not change the layout.
export function materialDraw(seed){
 let x=Math.imul(seed^0xb5297a4d,0x7feb352d);
 x=Math.imul(x^(x>>>15),0x846ca68b);
 return ((x^(x>>>16))>>>0)/4294967296;
}
export function choosePrintMaterial(seed,weights){
 let roll=materialDraw(seed);
 for(const name of ['matte','cast','smooth','bristle']){
  roll-=weights[name]??0;
  if(roll<0)return name;
 }
 return null;
}

// Read the continuous field directly from the print. Only the two
// expanded layouts qualify, including their exact path and spacing.
export function printLayout(g){
 const [base,ink]=g.layers;
 if(!base||base.field.op!=='terrace'||g.pipeline?.length)return false;
 const field=base.field.a;
 const folded=g.layers.length===1&&field.op==='transform'&&field.symmetry?.mode==='wallpaper'&&
  field.a.op==='waves'&&field.a.radialAmplitude===0&&field.symmetry.cx!==undefined;
 const path=field.op==='normalize'&&field.a.op==='distanceTransform'&&field.a.a;
 const drawn=g.layers.length===2&&path&&['isocontour','transform'].includes(path.op)&&
  JSON.stringify(path)===JSON.stringify(ink.mask)&&ink.field.a?.seed===g.seed+71;
 return folded||drawn?{field,folded,drawn}:null;
}
export function printMaterial(g,kind){
 const layout=printLayout(g);
 if(!layout)return false;
 const {field,folded,drawn}=layout;
 const [base,ink]=g.layers;
 const seed=g.seed;
 if(kind&&typeof kind==='object')kind=choosePrintMaterial(seed,kind);
 if(Object.hasOwn(reliefPresets,kind)){
  lightPrint(g,field,folded,reliefPresets[kind]);
 }else if(kind==='bristle'){
  // Preserve the darkest flats. Apply sparse color along each contour.
  const pigment=unit(wash(seed+813));
  const strokes={op:'traceFlow',seed,field:pigment,flow:{op:'curl',field,amount:.64},
   strokeCount:1550,steps:29,strokeOpacity:.86,strokeRadius:1.55,speedScale:.75};
  const paint={...base,field:pigment,opacity:.58,mask:{op:'patternChannel',channel:'coverage',source:strokes}};
  g.layers=[base,paint,...(drawn?[ink]:[])];
 }else if(kind==='sweep'||kind==='dab'){
  const along=kind==='sweep';
  const flow=along?{op:'curl',field,amount:.78}:{op:'directionField',field,amount:.88,turns:.45};
  const strokes={op:'traceFlow',seed,field,flow,strokeCount:along?1800:3600,
   steps:along?38:9,strokeOpacity:.85,strokeRadius:along?1.35:2.1,speedScale:.83};
  const [a,b,m,d,e]=base.colors;
  const paint={...base,field,colors:[b,m,d,e,a],mask:{op:'patternChannel',channel:'coverage',source:strokes}};
  base.field=field;
  g.layers=[base,paint,...(drawn?[ink]:[])];
 }else return false;
 return true;
}

// Draw the space around cracks. The distance field controls the strokes,
// while the slow pigment variation is independent of their placement.
export function fractureInk(g,kind){
 const [base,ink]=g.layers??[];
 if(g.layers?.length!==2||ink?.mask?.op!=='branches'||base.field.op!=='terrace')return false;
 const seed=g.seed;
 if(!['wash','bands','paper','selective'].includes(kind))return false;
 if(kind==='selective'&&sample(seed^(seed>>>16),2246822519)>=.7)return false;
 const driver={...wash(seed+31),basis:'perlin',frequency:3+sample(seed,2654435761)*2.5,lacunarity:2.03,persistence:.45};
 const path={op:'fracture',seed,driver,iterations:60,initialCracks:6,maxTips:28,crackWidth:.002};
 const {depth}=regions(path);
 const lines={op:'hatching',seed,field:depth,lineFrequency:3.6+1.6*sample(seed,16777619),
  lineWidth:.27,lineSharpness:30,hatchSlope:-3.5,baseCoverage:0};
 const [a,b,c,,e]=ink.colors;
 const colors=setValues([base.colors[0],e,a,b,c],[.19,.34,.54,.76,.91]);
 const strokes={...ink,field:kind==='bands'?depth:unit(wash(seed+813)),colors,
  mask:{op:'patternChannel',channel:'coverage',source:lines}};
 if(kind==='paper'){
  strokes.colors=setValues([base.colors[0],e,a,b,c],[.05,.09,.16,.26,.4]);
  g.layers=[{...base,field:{op:'constant',value:0},colors:Array(5).fill(c)},strokes];
 }else g.layers=[strokes];
 delete g.pipeline;
 g.effects=[];
 return true;
}

// Coverage is independent of the pigment. Retain the continuous distance
// so a color treatment can track the drawing without a second transform.
export function distanceLines(depth,seed,mark){
 if(mark==='iso')return {op:'isocontour',a:depth,isoLevel:.21,width:.035};
 const hatch=mark==='hatch'||mark==='open';
 if(!hatch&&mark!=='bands')throw Error('Unknown line pattern '+mark);
 const source={op:hatch?'hatching':'contourBands',field:depth,seed,
  lineFrequency:3.4+1.6*sample(seed,16777619),lineWidth:hatch?.27:.21,
  lineSharpness:30,baseCoverage:0};
 if(hatch)source.hatchSlope=-3.5;
 if(mark==='open'){
  source.lineFrequency=1.65+.75*sample(seed,16777619);
  source.lineWidth=.31;
  source.hatchSlope=-1.55;
 }
 return {op:'patternChannel',channel:'coverage',source};
}

export function linePigment(ink,depth,seed,kind){
 const pigment=ink.field;
 if(kind==='wash')return {field:pigment,colors:ink.colors};
 const [a,b,c,d,e]=ink.colors;
 const colors=setValues([a,b,c,d,e],[.33,.53,.81,.96,.53]);
 if(kind==='pool')return {field:steps(pigment,4),colors};
 if(kind==='ribbon')return {field:unit({...sourceNode('waves',seed),frequency:2.3,planeFrequency:1.7,
  radialAmplitude:0,planeAmplitude:.5,modulation:.35}),colors};
 if(kind==='tide')return {field:{op:'mix',a:depth,b:pigment,amount:.58},colors};
 throw Error('Unknown line pigment '+kind);
}

// Keep the original fracture drawing intact half the time. Use the
// regular hatch spacing from the matched Loop and Knot studies.
export function washLayout(seed){
 const u=sample(seed^(seed>>>13),3266489917);
 return u<.5?'cracks':u<.8?'knots':'loops';
}

export function distancePrint(g,variant){
 const [ink]=g.layers??[],source=ink?.mask?.source,original=source?.field;
 if(g.layers?.length!==1||source?.op!=='hatching'||original?.a?.a?.op!=='fracture'||
    ink.field.op!=='normalize'||ink.field.a?.op!=='fbm')return false;
 const seed=g.seed;
 let [layout,mark,pigment]=variant.split('/');
 if(variant==='collection/hatch/wash'){
  layout=washLayout(seed);
  if(layout==='cracks')return false;
 }
 if(layout==='assorted'){
  const u=sample(seed^(seed>>>13),3266489917);
  layout=u<.4?'cracks':u<.72?'knots':'shore';
  mark=layout==='cracks'?'hatch':'open';
 }
 if(!['cracks','knots','shore','loops'].includes(layout))return false;
 if(pigment==='varied'){
  const v=sample(seed^(seed>>>15),1597334677);
  pigment=v<.55?'wash':v<.85?'tide':'ribbon';
  if(layout==='cracks'&&pigment==='wash')return false;
 }
 const depth=layout==='cracks'?original:regions(drawingPath(layout,seed)).depth;
 const coverage=distanceLines(depth,seed,mark);
 g.layers=[{...ink,...linePigment(ink,depth,seed,pigment),mask:coverage}];
 return true;
}
