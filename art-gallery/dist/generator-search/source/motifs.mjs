// Single-path edits using only the existing grammar. Work on the sampled
// program, never an imported or archived artwork.
import {sourceNode} from './engine/guided-abstractions.js';
const normalize=a=>({op:'normalize',a});
const distance=a=>normalize({op:'distanceTransform',a,threshold:.3});
const contour=a=>({op:'isocontour',a,isoLevel:.5,width:.006});
const cells=seed=>({op:'cells',seed,siteCount:17,distanceMode:'boundaries'});
const bands=(field,seed,lineFrequency)=>({op:'patternChannel',channel:'coverage',
 source:{op:'contourBands',field,seed,lineFrequency,lineWidth:.32,lineSharpness:24,baseCoverage:0}});

function modifyAll(root,op,edit){
 let changed=false;
 const seen=new WeakSet();
 function visit(n){
  if(!n||typeof n!=='object'||seen.has(n))return;
  seen.add(n);
  if(n.op===op){edit(n);changed=true;return;}
  Object.values(n).forEach(visit);
 }
 visit(root);
 return changed;
}

export function applyMotif(g,c,key,variant){
 const layer=g.layers.find(l=>l.field.op!=='constant');
 if(!layer)return false;
 const field=layer.field,seed=g.seed>>>0,kind=c.marks??c.appearance;
 const guide=sourceNode('fbm',(seed^131)>>>0);

 guide.frequency=1.65;
 if(key==='lensDepth'||key==='lensScale'){
  if(field.op!=='advect'||field.flow?.op!=='gradient'||field.flow.field?.op!=='cells')return false;
  if(key==='lensDepth')field.steps=variant;
  else field.flow.field.siteCount=variant;
  return true;
 }
 if(key==='tubeWidth'||key==='tubeGrid'){
  if(c.field!=='tiles'||field.op!=='invert')return false;
  // JSON round trips duplicate the shared tile guide in accent masks.
  // Keep every use aligned to the same paths.
  return modifyAll([g.layers,g.pipeline,g.effects],'tiles',path=>{
   if(key==='tubeWidth')path.strokeWidth=variant;
   else path.gridSize=variant;
  });
 }
 if(key==='cellNetwork'){
  if(c.field!=='cells'||kind==='flow')return false;
  return modifyAll(g.layers,'cells',n=>{
   n.distanceMode='boundaries';
   if(variant==='broad')n.siteCount=Math.max(6,Math.round(n.siteCount*.42));
  });
 }
 if(key==='inoculate'){
  if(c.field!=='reaction')return false;
  return modifyAll(g.layers,'reaction',n=>{
   n.seedField=variant==='cells'?{op:'invert',a:cells(seed)}:sourceNode(variant,seed,guide);
   n.seedStrength=.75;
   n.iterations=235;
  });
 }
 if(key==='tilePaths'){
  if(c.field!=='tiles')return false;
  return modifyAll(g.layers,'tiles',n=>{
   n.gridSize=variant==='lace'?12:7;
   n.strokeWidth=.0045;
   n.guideInfluence=.88;
   n.driver=variant==='lace'?cells(seed):guide;
  });
 }
 if(key==='flowLines'){
  if(kind!=='flow')return false;
  return modifyAll(g.layers,'traceFlow',n=>{
   const wide=variant==='ribbon';
   n.strokeCount=wide?180:530;
   n.strokeRadius=wide?3:1.65;
   n.steps=wide?150:82;
   n.strokeOpacity=wide ? .9 : .68;
   if(!wide)n.flow={op:'curl',field:n.field,amount:.72};
  });
 }
 if(key==='stream'){
  if(kind!=='flow'||!['waves','cells','terrain'].includes(c.field))return false;
  const arch={op:'shapes',shape:'circle',profile:'soft',x:.36,y:.57,radius:.23,softness:.08,seed};
  return modifyAll(g.layers,'traceFlow',n=>{
   n.strokeCount=825;
   n.steps=variant==='shelter'?82:135;
   n.strokeRadius=1.37;
   if(variant==='shelter'){
    const around={op:'curl',field:arch,amount:1.3};
    n.flow=n.flow.op==='curl'?around:{op:'vectorAdd',a:n.flow,b:around};
   }else{
    n.flow={op:'curl',field:distance(contour(n.field)),amount:.86};
   }
  });
 }
 if(kind==='flow')return false;
 const soft=['gradient','atmosphere','tone'].includes(kind);
 const threshold=(a,amount,sharpness)=>({op:'threshold',a,amount,sharpness});
 const ink=!!layer.mask;
 if(key==='blankInk'){
  if(!ink||kind!=='contours')return false;
  // Keep existing ground. Reserve a soft margin or irregular break in the ink.
  const mask=variant==='break'?threshold(guide,.41,22):
   {op:'shapes',shape:'circle',profile:'soft',seed,x:.42,y:.54,radius:.5,softness:.06};
  layer.mask={op:'multiply',a:layer.mask,b:mask};
 }else if(key==='seedMap'){
  if(c.field!=='reaction')return false;
  return modifyAll(g.layers,'reaction',n=>{
   const source=variant==='waves'?{op:'waves',seed,frequency:2,planeFrequency:3.5,radialFrequency:2,planeAmplitude:.4,radialAmplitude:.12,modulation:.75}:
    sourceNode(variant,seed,guide);
   n.seedField=variant==='waves'||variant==='shapes'?contour(source):source;
   n.feedField=variant==='branches'?distance(source):guide;
   n.seedStrength=.48;
  });
 }else if(key==='inlay'){
  if(!soft||ink)return false;
  const d=distance(contour(field));
  const ridge=bands(d,seed,5);
  layer.field={op:'multiply',a:ridge,b:{op:'linearRemap',a:field,outputMin:.45,outputMax:1}};
  Object.assign(layer,{treatment:'relief',slopeStrength:4,ambient:.55,diffuse:.7,specular:.27,shininess:14});
 }else if(key==='tileBend'){
  if(c.field!=='tiles'||ink)return false;
  layer.field={op:'deform',a:field,boundary:'mirror',warps:[{type:variant,amount:.48,angle:seed%6,cx:0,cy:0,seed}]};
 }else if(key==='polish'){
  if(ink||c.field!=='waves'||layer.treatment==='relief')return false;
  const surface=variant==='facets'?cells(seed):guide;
  layer.field={op:'advect',a:field,flow:{op:'gradient',field:surface,amount:.86},steps:7,stepSize:.8};
  layer.pipeline=[...(layer.pipeline||[]),{op:'relief',field:surface,slopeStrength:3,ambient:.6,diffuse:.55,specular:.17,shininess:24}];
 }else if(key==='rings'||key==='tileTubes'){
  if(ink||!(key==='tileTubes'?c.field==='tiles':['growth','fracture','tiles','branches'].includes(c.field)))return false;
  const skeleton=pick(field,c.field);
  if(!skeleton)return false;
  const d=distance(skeleton);
  // Replace the entire finish with a single distance surface.
  if(key==='rings'){
   const warped={op:'deform',a:d,boundary:'mirror',warps:[{type:'noise',amount:.085,frequency:2.1,seed}]};
   layer.field=variant==='strata'?bands(d,seed,8):bands(warped,seed,14);
  }else{
   layer.field=variant==='tubes'?{op:'invert',a:d}:bands(d,seed,5);
   Object.assign(layer,{treatment:'relief',slopeStrength:6,ambient:.42,diffuse:.72,specular:.29,shininess:18});
  }
 }else if(key==='ornament'){
  if(!soft||ink)return false;
  const d=distance(contour(field));
  layer.field=variant==='bevel'?d:bands(d,seed,6);
  if(variant==='bevel')Object.assign(layer,{treatment:'relief',slopeStrength:5,ambient:.48,diffuse:.71,specular:.28,shininess:20});
 }else if(key==='quiet'){
  if(ink||g.layers.length!==1||!['texture','relief'].includes(kind)||!['terrain','gyroid','cells'].includes(c.field))return false;
  const u=(Math.imul(seed,0x9e3779b1)>>>0)/4294967296;
  const opening={op:'shapes',shape:'circle',profile:'soft',seed,x:.18+.65*u,y:.38,radius:.19,softness:.045};
  const sweep={op:'waves',seed,frequency:1.2,planeFrequency:1.25,radialFrequency:0,planeAmplitude:.48,radialAmplitude:0,modulation:.48};
  layer.mask=variant==='opening'?{op:'invert',a:opening}:variant==='sweep'?threshold(sweep,.42,18):threshold(guide,.4,25);
  g.layers.unshift({field:{op:'constant',value:0},treatment:'applyPalette',palette:0,colors:Array(5).fill(c.palette.ground),opacity:1,blend:'normal',light:.3});
 }else if(key==='localGrain'){
  if(c.field!=='terrain'||ink)return false;
  const fine=sourceNode('ridged',(seed+991)>>>0);
  fine.frequency=13;
  const envelope=variant==='edge'?{op:'isocontour',a:field,isoLevel:.5,width:.06}:
    threshold(variant==='valley'?{op:'invert',a:field}:field,.52,20);
  const detail={op:'linearRemap',a:fine,outputMin:-.11,outputMax:.11};
  layer.field={op:'add',a:field,b:{op:'multiply',a:envelope,b:detail}};
 }else if(key==='refract'){
  if(ink||!['waves','gyroid'].includes(c.field))return false;
  const driver=variant==='facets'?cells(seed):guide;
  layer.field={op:'advect',a:field,flow:{op:'gradient',field:driver,amount:.86},steps:9,stepSize:.85};
 }else throw Error('Unknown motif '+key);
 return true;
}

function pick(node,op){
 if(!node||typeof node!=='object')return;
 if(node.op===op)return node;
 for(const child of Object.values(node)){
  const found=pick(child,op);
  if(found)return found;
 }
}
