import {constructionStudy,lineStudy,printMaterial,distancePrint,fractureInk} from './construction-study.js';
// Single-path edits using only the existing grammar. Work on the sampled
// program, never an imported or archived artwork.
import {compactBlackGround} from '../black-ground.js';
import {sourceNode} from '../guided-abstractions.js';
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

import {applyModular} from './modular.js';
function traceField(g,l){
    const field=l.field,seed=g.seed>>>0;
    const strokes={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed,field,
     flow:{op:'curl',field,amount:.75},strokeCount:2300,steps:36,strokeOpacity:.83,strokeRadius:1.35,speedScale:.85}};
    const [a,b,m,d,e]=l.colors;
    g.layers.push({...l,colors:[b,d,e,d,m],mask:strokes});
}

import {fieldFinish} from './field-finish.js';
import {paperForms,shapeStudy} from './shape-study.js';
// The footprint locates the edge. The signal may be a separate coverage map.
export function feather(footprint,signal,variant,cutoff=.012){
  // Close gaps smaller than the envelope radius so internal filaments
  // do not each acquire a separate feather. Distances are in canvas widths.
  const [radius,inset,width,floor]=variant;

  const outside={op:'distanceTransform',a:footprint,threshold:cutoff};
  const depth={op:'distanceTransform',a:outside,threshold:radius};
  const fade={op:'threshold',a:depth,amount:radius+inset,sharpness:4.4/width};
  // Sparse flames may never reach the requested inset. Rescale the
  // envelope so their thickest region still reaches full strength.
  const weight=variant[4]==='adaptive'?normalize(fade):floor?{op:'linearRemap',a:fade,outputMin:floor,outputMax:1}:fade;
  return {op:'multiply',a:signal,b:weight};
}

function featherStudy(g,mode){
 const l=g.layers.at(-1);
 if(!l)return false;
 const f=l.field;
 const operators=new Set();
 collectOperators(f);
 function collectOperators(node){
  if(!node||typeof node!=='object')return;
  if(node.op)operators.add(node.op);
  Object.values(node).forEach(collectOperators);
 }
 const has=op=>operators.has(op);
 const selective=mode==='selective';
 const deep=mode==='deep';
 const profile=deep?[.045,.025,.08,.18]:[.035,.009,.05,.48];
 if(l.mask?.source?.op==='traceFlow'&&l.treatment==='applyPalette'){
  // Sample a fixed subset of painters. Use the paint field to taper stroke groups.
  if((Math.imul(g.seed,0x85ebca6b)>>>0)/4294967296>=.21)return false;
  if(selective){
   // Thin the paint only where an existing underpainting can show through.
   const base=g.layers[0];
   if(g.layers.length!==2||base.field.op==='constant')return false;
   l.mask=feather(base.field,l.mask,[.024,.016,.08,.3],.48);
  }else l.mask=feather(f,l.mask,profile,.43);
 }else if(g.layers.length!==1||l.mask)return false;
 else if(l.treatment==='relief'&&['julia','growth','physarum','shapes'].some(has)){
  if(selective&&!has('julia')&&!has('growth'))return false;
  l.field=feather(f,f,selective?[.03,.013,.085,.32]:profile,.32);
 }else if(l.treatment==='applyPalette'&&has('flame')){
  // Taper the source before combining it with the continuous ground.
  const mix=f.op==='deform'?f.a:f;
  if(mix.op!=='mix')return false;
  const key=['a','b'].find(k=>mix[k].op==='flame');
  if(!key)return false;
  if(selective&&f.op!=='deform')return false;
  mix[key]=feather(mix[key],mix[key],selective?[.055,.028,.075,0]:profile);
 }else if(l.treatment==='applyPalette'&&(has('deposition')||has('physarum'))){
  if(selective&&f.op!=='deform')return false;
  l.field=feather(f,f,selective?[.022,.012,.065,.36]:profile,selective ? .44 : .28);
 }else return false;
 return true;
}

export function applyMotif(g,c,key,variant){
 if(key==="printMaterial")return printMaterial(g,variant);
 if(key==="fractureInk")return fractureInk(g,variant);
 if(key==="distancePrint")return distancePrint(g,variant);
 if(key==="lineStudy")return lineStudy(g,variant);
 if(key==='constructionStudy')return constructionStudy(g,variant);
 if(key==='featherStudy')return featherStudy(g,variant);
 if(key==='flameMargin'){
  const [fire,veil]=g.layers;
  if(g.layers.length!==2||fire.field.op!=='flame'||veil.mask?.op!=='threshold'||veil.opacity!==.83)return false;
  fire.field=feather(fire.field,fire.field,variant);
  return true;
 }
 if(key==='localLight'){
  const [fire,veil]=g.layers;
  if(g.layers.length!==2||fire.field.op!=='flame'||veil.mask?.op!=='threshold'||veil.opacity!==.83||veil.treatment!=='applyPalette')return false;
  // Read the unmasked pigment, before global effects. Its palette is nonmonotonic.
  const ground={...veil,opacity:1};
  delete ground.mask;
  const light={op:'channel',channel:'luminance',artwork:{version:2,seed:g.seed,layers:[ground],effects:[]}};
  const dark={op:'invert',a:light};
  if(variant==='softlight'){
   fire.blend='softlight';
   g.layers=[ground,fire];
  }else if(variant==='shadow'){
   veil.mask={op:'mix',a:veil.mask,b:dark,amount:.52};
  }else if(variant==='transmit'){
   fire.mask={op:'multiply',a:{op:'invert',a:veil.mask},b:light};
   g.layers=[ground,fire];
  }else if(variant==='peaks'){
   // Increase pigment coverage where high density meets a dark ground.
   const pressure={op:'multiply',a:dark,b:fire.field};
   veil.mask={op:'invert',a:{op:'multiply',a:{op:'invert',a:veil.mask},b:{op:'invert',a:pressure}}};
  }else return false;
  return true;
 }
 if(key==='flameEdge'){
  const [fire,veil]=g.layers;
  if(g.layers.length!==2||fire.field.op!=='flame'||veil.mask?.op!=='threshold'||veil.opacity!==.83)return false;
  const glow={op:'bloom',threshold:.32,highlightGain:1.45,blurRadius:.014,secondaryRadius:.036,intensity:.45};
  const diffuse={op:'soften',blendAmount:.65,blurRadius:.009,secondaryRadius:.022};
  if(variant==='bloom')fire.pipeline=[glow];
  else if(variant==='soft')fire.pipeline=[diffuse];
  else if(variant==='silk'){
   fire.pipeline=[{...diffuse,blendAmount:.26,blurRadius:.006,secondaryRadius:.015}];
   veil.mask.sharpness=7;
  }
  else if(variant==='veil')veil.mask.sharpness=4;
  else if(variant==='feather'||variant==='radiance'){
   // Diffuse more strongly outside bright filaments. Preserve the original
   // spatial relationship between the light and the intervening texture.
   fire.pipeline=[{...diffuse,blendAmount:.52,blurRadius:.005,secondaryRadius:.013,
    mask:{op:'invert',a:fire.field}}];
   if(variant==='radiance'){
    fire.pipeline.push({...glow,intensity:.32,threshold:.24});
    veil.mask.sharpness=7;
   }
  }else if(variant==='density'||variant==='halo'){
   // Put the light over the pigment, feathering by flame density.
   delete veil.mask;
   veil.opacity=1;
   fire.mask={op:'threshold',a:fire.field,amount:.16,sharpness:9};
   if(variant==='halo')fire.pipeline=[diffuse,glow];
   g.layers=[veil,fire];
  }else return false;
  return true;
 }
 if(key==='paperForms')return paperForms(g,variant);
 if(key==='shapeStudy')return shapeStudy(g,variant);
 if(key==='mistDepth'){
  const [back,veil]=g.layers;
  if(g.layers.length!==2||back.field.op!=='flame'||veil.mask?.op!=='threshold'||veil.opacity!==.83)return false;
  // Diffuse the intervening material only, leaving the distant wisps legible.
  if(variant==='translucent'){
   veil.mask.sharpness=8;
   veil.opacity=.73;
   return true;
  }
  veil.mask.sharpness=5;
  veil.pipeline=[...(veil.pipeline??[]),{op:'soften',blendAmount:.89,blurRadius:.022,secondaryRadius:.04}];
  return true;
 }
 if(key==='fieldFinish')return fieldFinish(g,variant);
 if(key==='flameSwap'){
  if(!variant.seeds.includes(g.seed))return false;
  const [back,front]=g.layers;
  if(back.field.op!=='flame'||!front.mask)throw Error('Expected masked flame');
  const field=back.field;
  switch(variant.style){
   case 'front':delete front.mask;front.opacity=1;g.layers=[front];break;
   case 'back':g.layers=[back];break;
   case 'poster':
    back.field={op:'terrace',a:field,levels:4};
    front.mask.sharpness=90;front.opacity=1;
    // Separate bands on two fields would repeat the same operation in parallel.
    // Use the mask alone to cut flat negative shapes out of the print.
    front.field={op:'constant',value:0};
    break;
   case 'brush':
    g.layers=[back];
    traceField(g,back);break;
   case 'haze':
    g.layers=[{...back,pipeline:[{op:'soften',blendAmount:.85,blurRadius:.013,secondaryRadius:.033}]}];break;
   default:throw Error('Unknown flame treatment');
  }
  return true;
 }
 if(key==='reliefSwap'){
  const l=g.layers[0],seed=g.seed>>>0;
  if(!variant.seeds.includes(g.seed)||g.layers.length!==1||l.treatment!=='relief'||l.pipeline?.length)return false;
  const field=l.field;
  for(const k of ['slopeStrength','ambient','diffuse','specular','shininess','lightElevation'])delete l[k];
  l.treatment='applyPalette';
  switch(variant.style){
   case 'palette':break;
   case 'pigment':l.field=normalize(sourceNode('deposition',seed,field));break;
   case 'flow':{
    traceField(g,l);
    break;
   }
   case 'print':l.field={op:'terrace',a:normalize(field),levels:5};break;
   case 'wash':l.field=normalize(field);l.pipeline=[{op:'soften',blendAmount:.62,blurRadius:.014,secondaryRadius:.03}];break;
   default:throw Error('Unknown relief replacement');
  }
  return true;
 }
 if(key==='modular')return applyModular(g,c,variant);
 const layer=g.layers.find(l=>l.field.op!=='constant');
 if(!layer)return false;
 const field=layer.field,seed=g.seed>>>0,kind=c.marks??c.appearance;
 const guide=sourceNode('fbm',(seed^131)>>>0);

 guide.frequency=1.65;
 if(key==='striation'){
  if(c.field!=='terrain'||!['texture','relief'].includes(kind))return false;
  const dense=variant==='crag';
  const target=pick(field,'fbm');
  if(!target)return false;
  const id=target.seed;
  return modifyAll([g.layers,g.pipeline,g.effects],'fbm',n=>{
   if(n.seed===id)Object.assign(n,{lacunarity:dense?2.85:1.62,persistence:dense?.33:.57,octaves:dense?4:6});
  });
 }
 if(key==='perspective'){
  if(c.field!=='gyroid'||kind==='flow'||layer.mask)return false;
  layer.field={op:'deform',a:field,boundary:'mirror',warps:[
   {type:variant,amount:.64,angle:(seed%4096)/4096*6.28,seed,cx:.08,cy:-.09}
  ]};
  return true;
 }
 if(key==='lightShape'){
  if(layer.treatment!=='relief'||kind==='flow')return false;
  const smooth=['gyroid','waves','cells'].includes(c.field);
  const granular=['terrain','ridged','deposition','growth','gabor','physarum'].includes(c.field);
  const eligible=variant.startsWith('cell')?c.field==='cells':
   variant.startsWith('smooth')?smooth:granular;
  if(!eligible)return false;
  const [slopeStrength,ambient,diffuse,specular,shininess,lightElevation]={
   cellChalk:[22,.29,.96,.29,9,.24],cellSilk:[19,.26,.98,.35,5,.24],
   cellIvory:[19,.32,.9,.26,8,.28],cellStone:[24,.23,.98,.3,10,.24],
   cellHaze:[16,.28,.91,.39,6,.33],
   cellPorcelain:[26,.29,.96,.29,9,.24],cellSlate:[32,.29,.96,.29,9,.24],
   cellQuartz:[40,.29,.96,.29,9,.24],cellMist:[28,.34,.9,.27,8,.24],
   cellBisque:[28,.29,.96,.24,6,.31],
   cellBloom:[19,.26,.98,.35,3,.24],cellGesso:[19,.3,.93,.31,5,.24],
   cellPearl:[19,.26,.98,.45,5,.24],cellDusk:[19,.26,.98,.35,5,.18],
   cellFlint:[22,.26,.98,.35,5,.24],
   cellFlat:[19,.26,.98,.35,1,.24],cellWide:[19,.26,.98,.35,2,.24],
   cellMuted:[19,.26,.98,.23,3,.24],cellOpal:[19,.3,.91,.4,3,.24],
   cellGloss:[21,.26,.98,.4,3,.24],
   cellFold:[19,.23,.98,.3,10,.24],cellDiffuse:[16,.23,.98,.16,22,.24],cellVelvet:[16,.23,.98,.3,10,.24],
   cellSoft:[13,.23,.98,.3,22,.24],cellSharp:[19,.23,.98,.3,22,.24],
   cellLift:[16,.29,.98,.3,22,.24],
   cellFill:[16,.27,.95,.65,44,.23],cellGlaze:[12,.23,.95,.6,32,.23],
   cellLow:[14,.24,.95,.52,32,.16],cellMatte:[16,.23,.98,.3,22,.24],
   cellRim:[18,.23,.95,.75,60,.2],
   satin:[6,.29,.83,.28,9,.6],glints:[10,.2,.9,.68,48,.49],
   smoothPearl:[8,.24,.85,.56,16,.65],smoothEdge:[16,.18,1,.65,44,.23]
  }[variant];
  Object.assign(layer,{slopeStrength,ambient,diffuse,specular,shininess,lightElevation});
  return true;
 }
 if(key==='structure'){
  const [op,params]={
   eddies:['fluid',{vortexRadiusMin:.12,vortexRadiusRange:.26,spinMin:1.3,spinRange:2.6,iterations:42}],
   plumes:['fluid',{dyeAmplitudeX:.45,dyeAmplitudeY:.08,vortexRadiusMin:.11,vortexRadiusRange:.15,iterations:55}],
   lace:['growth',{iterations:145,historyInterval:26,strokeWidth:.0025,repulsionRadius:.038}],
   loops:['growth',{iterations:160,retainHistory:false,strokeWidth:.006,neighborSpacing:.055}],
   tide:['deposition',{edgeDeposition:.93,dropSpreadMin:.06,dropSpreadRange:.18,pigmentDiffusion:.12}],
   dry:['deposition',{edgeDeposition:.99,dropSpreadMin:.05,dropSpreadRange:.08,pigmentDiffusion:.05,waterDiffusion:.16}],
   wash:['deposition',{edgeDeposition:.93,dropSpreadMin:.06,dropSpreadRange:.18,pigmentDiffusion:.23,iterations:85}],
   veins:['deposition',{edgeDeposition:.93,dropSpreadMin:.06,dropSpreadRange:.18,pigmentDiffusion:.12,flowInfluence:1.7}],
   stain:['deposition',{edgeDeposition:.93,dropSpreadMin:.06,dropSpreadRange:.18,pigmentDiffusion:.12,substrateAbsorption:.38,baseAbsorption:.09}],
   flecks:['deposition',{edgeDeposition:.93,dropSpreadMin:.04,dropSpreadRange:.12,pigmentDiffusion:.12,dropCount:13}],
   pools:['deposition',{edgeDeposition:.78,dropSpreadMin:.15,dropSpreadRange:.2,waterDiffusion:.48}]
  }[variant];
  if(c.field!==op)return false;
  return modifyAll([g.layers,g.pipeline,g.effects],op,n=>Object.assign(n,params));
 }
 if(['sculpt','ripple','enamel'].includes(key)){
  if(kind==='flow'||layer.mask||g.layers.length!==1)return false;
  const paint=layer.treatment==='applyPalette';
  if(key==='sculpt'&&!(paint&&field.op==='warp'||layer.treatment==='glaze'))return false;
  if(key==='ripple'&&!(layer.treatment==='relief'&&['shapes','waves','gyroid'].includes(field.op)))return false;
  if(key==='enamel'&&!(paint&&field.op==='deform'))return false;
  if(variant==='ridges')layer.field={op:'ridge',a:field};
  if(variant==='folds')layer.field={op:'deform',a:field,boundary:'mirror',warps:[{type:'noise',amount:.23,frequency:.38,seed}]};
  if(variant==='prism')layer.field={op:'advect',a:field,flow:{op:'gradient',field:cells(seed),amount:.85},steps:7,stepSize:.8};
  if(variant==='emboss')layer.field=distance(contour(field));
  if(variant==='vein')layer.field=bands(field,seed,7);
  if(variant!=='vein')Object.assign(layer,{treatment:'relief',slopeStrength:13,ambient:.26,diffuse:.94,specular:.33,shininess:9,lightElevation:.31});
  return true;
 }
 if(key==='inkGround'){
  const ground=g.layers[0];
  if(ground.field.op!=='constant'||!layer.mask||!ground.colors?.length)return false;
  const rgb=c=>[1,3,5].map(j=>parseInt(c.slice(j,j+2),16));
  const light=([r,g,b])=>(.21*r+.72*g+.07*b)/255;
  if(light(rgb(ground.colors[0]))<.52)return false;
  if(variant==='wash'||variant==='pen'){
   if(kind!=='flow')return false;
   return modifyAll(layer.mask,'traceFlow',n=>{
    n.strokeOpacity=variant==='wash'?.82:.94;
    n.strokeRadius*=variant==='wash'?1.8:.85;
    n.strokeCount=Math.round(n.strokeCount*(variant==='wash'?.83:1.6));
   });
  }
  function adjust(c,isPaper){
   const v=rgb(c),l=light(v);
   if(variant==='tint'||variant==='carbon'){
    // Translate the whole RGB triplet together. Limit chroma only at the gamut edge.
    const target=variant==='carbon'?(isPaper?.075:.85-.5*l):(isPaper?.17:.91-.67*l);
    const offsets=v.map(x=>x/255-l);
    const gain=Math.min(1.4,...offsets.map(x=>x<0?-target/x:x>0?(1-target)/x:Infinity));
    return '#'+offsets.map(x=>Math.round(255*(target+x*gain)).toString(16).padStart(2,'0')).join('');
   }
   const target=variant==='reverse'?1-l:variant==='slate'?(isPaper?.14:.53+.43*l):(isPaper?.76:.68*l);
   const t=(target-l)/Math.max(.00001,target>l?1-l:l);
   return '#'+v.map(x=>Math.round(t>0?x+t*(255-x):x*(1+t)).toString(16).padStart(2,'0')).join('');
  }
  for(const l of g.layers)if(l.colors)l.colors=l.colors.map(c=>adjust(c,l===ground));
  return true;
 }
 if(key==='engrave'){
  if(!layer.mask||!['hatch','contours'].includes(kind))return false;
  return modifyAll(layer.mask,kind==='hatch'?'hatching':'contourBands',n=>{
   const fine=variant==='fine';
   n.lineFrequency*=fine?1.8:.78;
   n.lineWidth*=fine?.72:.82;
   n.lineSharpness=fine?42:20;
  });
 }
 if(key==='honed'){
  if(g.layers.length!==1||layer.mask||kind==='flow'||layer.treatment!=='applyPalette'
    ||field.op!=='deform'||!['cells','waves','shapes','fluid'].includes(c.field))return false;
  if(variant==='edge')layer.field={op:'ridge',a:field};
  Object.assign(layer,{treatment:'relief',slopeStrength:17,ambient:.27,diffuse:.92,specular:.32,shininess:6,lightElevation:.28});
  return true;
 }
 if(key==='unfold'){
  if(layer.treatment!=='relief'||field.op!=='mix'||!['gyroid','waves','radial'].includes(c.field)||kind==='flow')return false;
  if(!field.a||!field.b||typeof field.amount!=='number')return false;
  layer.field=variant==='first'?field.a:field.b;
  return true;
 }
 if(key==='raking'){
  if(layer.treatment!=='relief'||field.op!=='mix'||kind==='flow'||c.field==='cells')return false;
  if(variant==='broad'&&layer.lightElevation!==.6)return false;
  if(variant==='sharp'&&layer.shininess!==32)return false;
  Object.assign(layer,{slopeStrength:19,ambient:.25,diffuse:.96,specular:.32,shininess:5,lightElevation:.24});
  return true;
 }
 if(key==='glint'){
  if(!['gradient','tone','atmosphere','texture'].includes(kind)||layer.mask||layer.treatment!=='applyPalette'||field.op!=='mix')return false;
  if(layer.colors?.length!==5)return false;
  const [a,b,c,d,e]=layer.colors;
  const tint=(p,m)=>'#'+[1,3,5].map(i=>{
   const v=parseInt(p.slice(i,i+2),16);
   return Math.round(m<0?v*(1+m):v+m*(255-v)).toString(16).padStart(2,'0');
  }).join('');
  layer.colors=variant==='ember'?[tint(a,-.5),a,d,tint(e,.38),b]:
   variant==='ink'?[tint(e,.22),c,tint(a,-.64),b,e]:
   [a,tint(c,.18),tint(e,.35),c,tint(b,-.33)];
  return true;
 }
 if(key==='pressure'){
  if(kind!=='contours'||!layer.mask)return false;
  return modifyAll(layer.mask,'contourBands',n=>{
   if(variant==='hairline')Object.assign(n,{lineWidth:.14,lineSharpness:55});
   if(variant==='ribbon')Object.assign(n,{lineWidth:.68,lineSharpness:13,lineFrequency:n.lineFrequency*.72});
   if(variant==='vellum')Object.assign(n,{baseCoverage:.23,lineWidth:.36,lineSharpness:18});
  });
 }
 if(key==='fleck'){
  if(kind!=='stipple'||!layer.mask)return false;
  return modifyAll(layer.mask,'stipplePattern',n=>{
   n.dotCount=variant==='dust'?28000:9000;
   n.radiusMin=variant==='dust'?.94:1.1;
   n.radiusRange=variant==='dust'?1.85:3.5;
   n.dotOpacity=.94;
  });
 }
 if(key==='weave'){
  if(c.field!=='gabor'||kind==='flow'||layer.mask)return false;
  return modifyAll([g.layers,g.effects,g.pipeline],'gabor',n=>Object.assign(n,{
   cellFrequency:variant==='tuft'?7:5,carrierFrequency:2,guideInfluence:3.2,envelopeFalloff:2.2
  }));
 }
 if(key==='softGrain'){
  if(layer.mask||layer.treatment!=='applyPalette'||!['advect','deform'].includes(field.op)
   ||!['terrain','radial','gyroid','ridged','deposition'].includes(c.field))return false;
  if(variant==='slope')layer.field={op:'advect',a:field,flow:{op:'gradient',field:cells(seed),amount:.78},steps:5,stepSize:.75};
  else if(variant==='contour')layer.field=distance(contour(field));
  else layer.field={op:'terrace',a:field,levels:14};
  return true;
 }
 if(key==='current'){
  if(kind==='flow'||layer.mask||layer.treatment!=='relief'||field.op!=='mix'||!['waves','gyroid','terrain'].includes(c.field))return false;
  const driver=variant==='flute'?{op:'gyroid',frequency:8,seed}:variant==='river'?guide:cells(seed);
  if(variant==='shale')driver.siteCount=32;
  if(variant==='river')driver.frequency=2.3;
  const tangent=variant==='river'||variant==='turn';
  layer.field={op:'advect',a:field,flow:{op:tangent?'curl':'gradient',field:driver,amount:.74},
    steps:variant==='shale'?4:7,stepSize:.8};
  return true;
 }
 if(key==='variedLens'){
  if(kind==='flow'||layer.mask||layer.treatment!=='relief'||field.op!=='mix'||!['waves','terrain'].includes(c.field))return false;
  const hash=k=>(Math.imul(seed,k)>>>0)/4294967296;
  const guide=cells(seed);
  guide.siteCount=8+Math.floor(24*hash(0x9e3779b1));
  if(variant==='round'||(variant==='mixed'&&c.field==='waves'))guide.distanceMode='nearest';
  if(variant==='broad')guide.siteCount=5+Math.floor(11*hash(0x9e3779b1));
  const steps=variant==='light'?3:4+Math.floor(7*hash(0x85ebca6b));
  layer.field={op:'advect',a:field,flow:{op:'gradient',field:guide,amount:.74},steps,stepSize:.8};
  return true;
 }
 if(key==='carve'){
  if(layer.mask||kind==='flow'||layer.treatment!=='applyPalette'||field.op!=='mix')return false;
  if(variant==='channel')layer.field=distance(contour(field));
  if(variant==='pleat')layer.field={op:'ridge',a:field};
  if(variant==='step')layer.field={op:'terrace',a:field,levels:9};
  if(variant==='pool')layer.field=distance(field);
  Object.assign(layer,{treatment:'relief',slopeStrength:15,ambient:.38,diffuse:.86,specular:.22,shininess:7,lightElevation:.37});
  return true;
 }
 if(key==='cutInk'){
  if(kind!=='hatch'||!layer.mask)return false;
  return modifyAll(layer.mask,'hatching',n=>{
   const sign=Math.sign(n.hatchSlope)||1;
   if(variant==='level')n.hatchSlope=sign*.42;
   if(variant==='diagonal')n.hatchSlope=sign*1.05;
   if(variant==='steep')n.hatchSlope=sign*3.2;
   if(variant==='wash')Object.assign(n,{baseCoverage:.16,lineWidth:.34});
   if(variant==='block')Object.assign(n,{lineWidth:.65,lineSharpness:18,lineFrequency:n.lineFrequency*.68});
  });
 }
 if(key==='printStudy'){
  if(g.layers.length!==1||layer.mask||layer.treatment!=='relief'||g.pipeline?.length||
     field.op!=='mix'||!['waves','gyroid'].includes(c.field))return false;
  layer.treatment='applyPalette';
  for(const key of ['slopeStrength','ambient','diffuse','specular','shininess','lightElevation','lightAzimuth'])delete layer[key];
  if(variant==='cutout'){
   layer.field={op:'threshold',a:field,amount:.5,sharpness:85};
   const [a,b,c,d,e]=layer.colors;
   layer.colors=[a,a,c,e,e];
  }
  if(variant==='poster')layer.field={op:'terrace',a:field,levels:5};
  if(variant==='woodcut')layer.field=bands(field,seed,6);
  if(variant==='brush'){
   layer.mask={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed,field,
    flow:{op:'curl',field,amount:1},strokeCount:1250,steps:42,strokeOpacity:.65,strokeRadius:3,speedScale:1}};
  }
  if(variant==='mist')layer.field={op:'mix',a:field,b:guide,amount:.36};
  return true;
 }
 // A routing table selects by the original source family only.
 if((key==='inkSurface'||key==='repeatPrint')&&typeof variant==='object'){
  variant=variant[c.field];
  if(!variant)return false;
 }
 if(key==='inkSurface'){
  if(g.layers.length!==1||layer.mask||layer.treatment!=='relief'||g.pipeline?.length||layer.pipeline?.length)return false;
  const carved=field.op==='normalize'&&field.a?.op==='distanceTransform'&&field.a.a?.op==='isocontour';
  const soft=field.op==='mix'&&['deposition','flame','fluid','gabor','physarum','ridged'].includes(c.field);
  if(!carved&&!soft)return false;
  const source=carved?field.a.a.a:field;
  const [a,b,m,d,e]=layer.colors;
  layer.treatment='applyPalette';
  for(const k of ['slopeStrength','ambient','diffuse','specular','shininess','lightElevation','lightAzimuth'])delete layer[k];
  layer.field=source;
  if(variant==='wash'){
   layer.colors=[a,b,d,e,a];
  }else if(variant==='plates'){
   layer.field={op:'terrace',a:source,levels:5};
   layer.colors=[a,d,b,e,m];
  }else if(variant==='etch'){
   layer.mask=bands(source,seed,5);
   layer.colors=c.palette.inkColors??layer.colors;
  }else{
   const fine=variant==='pen';
   layer.mask={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed,field:source,
    flow:{op:'curl',field:source,amount:1},strokeCount:fine?1800:800,steps:fine?95:64,
    strokeOpacity:fine?.52:.8,strokeRadius:fine?1.1:3.3,speedScale:1}};
   layer.colors=c.palette.inkColors??layer.colors;
  }
  return true;
 }
 if(key==='repeatPrint'){
  if(layer.treatment!=='relief'||g.layers.length!==1||layer.mask||g.pipeline?.length||layer.pipeline?.length||
     field.op!=='mix'||!['gyroid','radial'].includes(c.field))return false;
  const [a,b,m,d,e]=layer.colors;
  const shape=field.b.op==='terrace'?field.a:field;
  layer.treatment='applyPalette';
  for(const k of ['slopeStrength','ambient','diffuse','specular','shininess','lightElevation','lightAzimuth'])delete layer[k];
  if(variant==='paper'){
   layer.field={op:'terrace',a:shape,levels:6};
   layer.colors=[a,b,e,m,a];
  }else if(variant==='lacquer'){
   layer.field=shape;
   layer.colors=[a,d,a,e,b];
  }else if(variant==='lines'){
   layer.field=bands(shape,seed,4.5);
   layer.colors=[a,b,b,d,e];
  }else if(variant==='rays'){
   layer.field=shape;
   layer.colors=c.palette.inkColors??layer.colors;
   layer.mask={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed,field:shape,
    flow:{op:'gradient',field:shape,amount:.8},strokeCount:1900,steps:72,strokeOpacity:.56,strokeRadius:1.25,speedScale:1}};
  }else{
   layer.field=shape;
   layer.mask={op:'patternChannel',channel:'coverage',source:{op:'hatching',seed,field:shape,
    lineFrequency:4.6,lineWidth:.42,lineSharpness:24,hatchSlope:1.3,baseCoverage:.04}};
  }
  return true;
 }
 if(key==='lineGround'){
  if(kind!=='contours'||g.layers.length!==2||g.layers[0]!==layer||layer.treatment!=='relief'||
     layer.mask||g.pipeline?.length||layer.pipeline?.length||!g.layers[1].mask)return false;
  const pen=g.layers[1], [a,b,m,d,e]=layer.colors;
  layer.treatment='applyPalette';
  for(const k of ['slopeStrength','ambient','diffuse','specular','shininess','lightElevation','lightAzimuth'])delete layer[k];
  if(variant==='paper'||variant==='ink'){
   layer.field={op:'constant',value:0};
   layer.colors=Array(5).fill(variant==='paper'?e:a);
   pen.colors=variant==='paper'?[m,a,b,a,m]:[m,e,d,e,m];
  }else if(variant==='dusk'){
   layer.colors=[a,b,m,b,a];
   pen.colors=[d,e,d,e,d];
  }else if(variant==='screen'){
   layer.field={op:'terrace',a:field,levels:5};
   layer.colors=[a,m,d,m,e];
   pen.colors=[b,a,b,a,b];
  }
  pen.opacity=1;
  return true;
 }
 if(['compositionStudy','currentPrint','drift','partition'].includes(key)&&typeof variant==='object'){
  variant=variant[c.field];
  if(!variant)return false;
 }
 if(key==='compositionStudy'){
  if(layer.treatment!=='relief'||layer.mask||g.layers.length!==1||layer.pipeline?.length||g.pipeline?.length)return false;
  if(!['waves','gyroid','radial','shapes'].includes(c.field))return false;
  // Build a new focal mass. Keep the source as a subordinate mark or a guide.
  const random=k=>(Math.imul(seed,k)>>>0)/4294967296;
  const x=.18+.64*random(0x9e3779b1),y=.21+.58*random(0x85ebca6b);
  const circle=(radius,softness)=>({op:'shapes',shape:'circle',profile:'soft',seed,x,y,radius,softness});
  const mix=(a,b,amount)=>({op:'mix',a,b,amount});
  const shade=(f,colors,mask)=>({field:f,colors,palette:0,treatment:'applyPalette',opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
  const [a,b,m,d,e]=layer.colors;
  const origin=pick(field,c.field==='radial'?'shapes':c.field)??field;
  const hard=f=>({op:'threshold',a:f,amount:.5,sharpness:95});
  const cut=circle(.19+.19*random(0xc2b2ae35),.004);
  const haze=circle(.2+.24*random(0xc2b2ae35),.15);
  if(variant==='eclipse'){
   const cloud=sourceNode('deposition',seed,guide);
   g.layers=[shade(mix(haze,normalize(cloud),.48),[a,b,m,e,b])];
  }else if(variant==='figure'){
   g.layers=[shade(hard(origin),[a,a,b,m,m]),shade(cut,[d,d,m,e,e],cut)];
  }else if(variant==='inlay'){
   g.layers=[shade(cut,[a,a,m,d,d]),shade(origin,[e,b,a,b,e],bands(origin,seed,4))];
  }else if(variant==='tide'){
   const coast=normalize(mix(haze,guide,.6));
   g.layers=[shade(coast,[a,b,m,d,e]),shade(origin,[b,a,a,b,m],bands(coast,seed,9))];
  }else if(variant==='ribbon'){
   const plume=sourceNode('flame',seed);
   g.layers=[shade(mix(normalize(plume),haze,.36),[a,m,e,d,a])];
  }else return false;
  return true;
 }
 if(key==='currentPrint'){
  if(layer.treatment!=='relief'||layer.mask||g.layers.length!==1||layer.pipeline?.length||g.pipeline?.length)return false;
  if(!['waves','gyroid','radial','shapes'].includes(c.field))return false;
  const source=pick(field,c.field==='radial'?'shapes':c.field)??field;
  const [a,b,m,d,e]=layer.colors;
  const wind=(f,amount)=>({op:'deform',a:f,boundary:'mirror',warps:[{type:'curl',seed,amount,frequency:.5,angle:.2,phase:.3,cx:0,cy:0,driver:guide}]});
  const sharp=f=>({op:'threshold',a:f,amount:.48,sharpness:58});
  const wide=source.op==='shapes'?{...source,frequency:2.1+seed%27/10,bandFrequency:13+seed%11}:source;
  let ink=layer.colors,paint;
  if(variant==='diffuse'){
   paint=wind(wide,.105);
  }else if(variant==='stain'){
   paint=wind(normalize(sourceNode('deposition',seed,wide)),.145);
  }else if(variant==='veil'){
   paint=wind({op:'mix',a:wide,b:sourceNode('flame',seed),amount:.52},.12);
   ink=[a,b,d,e,b];
  }else if(variant==='cut'){
   paint=sharp(wind(wide,.028));
   ink=[a,b,e,d,m];
  }else if(variant==='strata'){
   paint={op:'terrace',a:wind(wide,.048),levels:5};
   ink=[a,d,b,m,e];
  }else return false;
  g.layers=[{field:paint,colors:ink,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3}];
  return true;
 }
 if(key==='drift'){
  if(layer.treatment!=='applyPalette'||layer.mask||g.layers.length!==1||layer.pipeline?.length||g.pipeline?.length||
     field.op!=='terrace'||!['waves','radial','ridged','gabor','physarum'].includes(c.field))return false;
  const [a,b,m,d,e]=layer.colors;
  const core=pick(field,c.field==='radial'?'shapes':c.field)??field.a;
  const wind=(f,amount)=>({op:'deform',a:f,boundary:'mirror',warps:[{type:'curl',seed,amount,frequency:.5,angle:.2,phase:.3,cx:0,cy:0,driver:guide}]});
  const glass=f=>({op:'advect',a:f,flow:{op:'gradient',field:cells(seed),amount:.78},steps:8,stepSize:.8});
  if(variant==='cloud'){
   layer.field=wind(core,.095);
  }else if(variant==='fresco'){
   layer.field=wind(field.a,.085);
  }else if(variant==='stone'){
   layer.field=glass(field);
  }else if(variant==='stencil'){
   layer.field={op:'threshold',a:glass(field.a),amount:.47,sharpness:42};
   layer.colors=[a,b,e,b,m];
  }else if(variant==='thread'){
   layer.field=field.a;
   layer.mask={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',field:field.a,seed,
    flow:{op:'curl',field:core,amount:1},strokeCount:2000,steps:78,strokeRadius:1.3,strokeOpacity:.45,speedScale:1}};
   layer.colors=c.palette.inkColors??layer.colors;
  }else return false;
  return true;
 }
 if(key==='partition'){
  if(layer.treatment!=='relief'||layer.mask||g.layers.length!==1||layer.pipeline?.length||g.pipeline?.length||
      !['cells','terrain'].includes(c.field))return false;
  const [a,b,m,d,e]=layer.colors;
  const sites=5+((Math.imul(seed,0x9e3779b1)>>>0)%24);
  const cell={...cells(seed),siteCount:sites};
  const source=c.field==='cells'?cell:guide;
  const glass=f=>({op:'advect',a:f,flow:{op:'gradient',field:cell,amount:.85},steps:7,stepSize:.8});
  const pigment=(f,colors,mask)=>({field:f,treatment:'applyPalette',colors,palette:0,blend:'normal',opacity:1,light:.3,...(mask?{mask}:{})});
  const flat=f=>({op:'threshold',a:f,amount:.51,sharpness:68});
  const dye=sourceNode('flame',seed);
  const boundary=glass(normalize({op:'mix',a:guide,b:dye,amount:.49}));
  if(variant==='shard'){
   g.layers=[pigment({op:'terrace',a:boundary,levels:5},[a,m,b,e,d])];
  }else if(variant==='map'){
   g.layers=[pigment(flat(boundary),[a,d,m,b,e]),pigment(source,[m,d,e,d,m],bands(boundary,seed,3))];
  }else if(variant==='batik'){
   g.layers=[pigment(boundary,[a,b,d,e,a])];
  }else if(variant==='stitch'){
   const marks={op:'patternChannel',channel:'coverage',source:{op:'hatching',seed,field:boundary,lineFrequency:3.4,lineWidth:.47,lineSharpness:35,hatchSlope:-1.7,baseCoverage:.02}};
   g.layers=[pigment(source,[a,b,d,e,d],marks)];
  }else if(variant==='gouache'){
   const marks={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed,field:boundary,flow:{op:'curl',field:source,amount:.85},strokeCount:1750,steps:85,strokeOpacity:.6,strokeRadius:1.4,speedScale:1}};
   g.layers=[pigment(boundary,[b,m,e,d,a],marks)];
  }else return false;
  return true;
 }
 if(key==='printGround'){
  if(layer.treatment!=='relief'||layer.mask||g.layers.length!==1||layer.pipeline?.length||g.pipeline?.length)return false;
  if(!['waves','gyroid','radial','shapes'].includes(c.field))return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  const [a,b,m,d,e]=layer.colors;
  const base=pick(field,c.field==='radial'?'shapes':c.field)??field;
  const mass=normalize(guide);
  const plate=(field,colors,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
  const step=(a,levels)=>({op:'terrace',a,levels});
  const edge={op:'threshold',a:mass,amount:.51,sharpness:65};
  const fold=normalize({op:'mix',a:mass,b:base,amount:.29});
  if(variant==='linocut'){
   g.layers=[plate(step(fold,4),[a,b,d,e,m]),plate(mass,[e,d,a,a,b],bands(fold,seed,5))];
  }else if(variant==='reserve'){
   g.layers=[plate(step(mass,3),[a,b,m,d,e]),plate(base,[e,b,a,m,d],edge)];
  }else if(variant==='brush'){
   const marks={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed,field:fold,flow:{op:'curl',field:mass,amount:.85},strokeCount:900,steps:54,strokeOpacity:.82,strokeRadius:2.6,speedScale:1}};
   g.layers=[plate(mass,[a,b,m,d,e]),plate(base,[b,m,e,d,a],marks)];
  }else if(variant==='wash'){
   const dye=sourceNode('deposition',seed,fold);
   g.layers=[plate(normalize(dye),[a,b,m,e,d])];
  }else if(variant==='mist'){
   const vapor=sourceNode('flame',seed);
   g.layers=[plate(normalize({op:'mix',a:fold,b:vapor,amount:.52}),[a,b,m,d,e])];
  }else return false;
  return true;
 }
 if(key==='airAndInk'){
  if(layer.treatment!=='relief'||layer.mask||g.layers.length!==1||layer.pipeline?.length||g.pipeline?.length||
     !['terrain','cells'].includes(c.field))return false;
  if(typeof variant==='object')variant=variant[c.field];
  const [a,b,m,d,e]=layer.colors;
  const plate=(field,colors,opacity=1,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity,blend:'normal',light:.3,...(mask?{mask}:{})});
  const plane=normalize(guide);
  const silhouette={op:'threshold',a:plane,amount:.56,sharpness:12};
  const flow={op:'curl',field:plane,amount:.72};
  const wet=f=>({op:'advect',a:f,flow,steps:9,stepSize:.65});
  if(variant==='distance'){
   const vapor=sourceNode('flame',seed);
   // Draw order is inverted here: the veil paints the background over
   // a luminous subject. These hints travel with the layers on save.
   g.layers=[{...plate(vapor,[a,b,d,e,m]),visualRole:'subject'},
    {...plate(field,[m,b,m,d,e],.83,silhouette),visualRole:'background'}];
  }else if(variant==='bloom'){
   const wash=sourceNode('deposition',seed,field);
   g.layers=[plate(wet(normalize(wash)),[a,b,m,e,d]),plate(plane,[b,b,d,d,e],.32)];
  }else if(variant==='drybrush'){
   const strokes={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed,field:plane,flow:{op:'gradient',field,amount:.6},strokeCount:2400,steps:32,strokeOpacity:.78,strokeRadius:1.8,speedScale:1}};
   g.layers=[plate(field,[a,m,d,b,a]),plate(plane,[b,e,d,e,m],1,strokes)];
  }else if(variant==='grain'){
   const fibers=sourceNode('gabor',seed,field);
   g.layers=[plate(wet(fibers),[a,b,d,e,b]),plate(plane,[m,b,a,b,d],.83,silhouette)];
  }else if(variant==='flow'){
   const fluid=sourceNode('fluid',seed);
   g.layers=[plate(normalize({op:'mix',a:fluid,b:field,amount:.36}),[a,b,m,d,e])];
  }else return false;
  return true;
 }
 if(key==='loadedBrush'){
  if(layer.treatment!=='relief'||layer.mask||g.layers.length!==1||layer.pipeline?.length||g.pipeline?.length||
     !['gabor','ridged','reaction','physarum','deposition','flame'].includes(c.field))return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  const [a,b,m,d,e]=layer.colors;
  const ground=normalize(guide);
  const swatch=(field,colors,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
  const ribbon=variant==='ribbon';
  const direction={op:ribbon?'gradient':'curl',field,amount:.9};
  const smear={op:'advect',a:ground,flow:direction,steps:8,stepSize:.9};
  if(variant==='rake'){
   g.layers=[swatch({op:'terrace',a:smear,levels:7},[a,b,d,e,m])];
  }else if(variant==='drag'){
   g.layers=[swatch(smear,[a,b,d,e,m])];
  }else{
   const short=variant==='dab';
   const strokes={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed,field:ground,flow:direction,strokeCount:short?3800:1350,steps:short?13:78,strokeOpacity:.86,strokeRadius:short?2.4:1.5,speedScale:1}};
   const ink=variant==='opaque'?{op:'terrace',a:ground,levels:4}:ground;
   g.layers=[swatch(field,[a,b,m,d,b]),swatch(ink,[m,e,d,b,a],strokes)];
  }
  return true;
 }
 if(key==='brushPlane'){
  if(layer.treatment!=='relief'||layer.mask||g.layers.length!==1||layer.pipeline?.length||g.pipeline?.length||
     !['waves','radial','cells'].includes(c.field))return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  const [a,b,m,d,e]=layer.colors;
  const plate=(field,colors,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
  const ground=normalize(guide);
  const sweep=variant==='sweep',chalk=variant==='chalk',flat=variant==='block';
  const flow={op:sweep?'curl':'gradient',field,amount:.75};
  const marks={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',seed,field:ground,flow,strokeCount:chalk?3500:1450,steps:sweep?72:32,strokeOpacity:.8,strokeRadius:chalk?1.2:2.1,speedScale:1}};
  const paper=flat?{op:'terrace',a:field,levels:4}:field;
  const ink=variant==='pool'?{op:'advect',a:ground,flow,steps:6,stepSize:.75}:ground;
  g.layers=[plate(paper,[a,m,d,b,a]),plate(ink,[b,e,d,e,m],marks)];
  return true;
 }
 if(key==='vaporStudy'){
  const [back,front]=g.layers;
  if(c.field!=='terrain'||g.layers.length!==2||back.field.op!=='flame'||front.mask?.op!=='threshold'||front.opacity!==.83)return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  const haze=back.field,ground=front.mask.a;
  const roll=(k)=>(Math.imul(seed,k)>>>0)/4294967296;
  if(variant==='crop'||variant==='open'){
   haze.viewScale=variant==='crop'?1.35+roll(0x85ebca6b):2+2*roll(0x85ebca6b);
   haze.transformCount=3+Math.floor(4*roll(0x9e3779b1));
  }else if(variant==='draft'){
   back.field={op:'deform',a:haze,boundary:'mirror',warps:[{type:'noise',amount:.34,frequency:.55,seed}]};
  }else if(variant==='scumble'){
   front.mask={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',field:ground,seed,flow:{op:'curl',field:ground,amount:.75},strokeCount:1000,steps:58,strokeOpacity:.75,strokeRadius:2.3,speedScale:1}};
  }else if(variant==='paper'){
   front.field={op:'terrace',a:front.field,levels:4};
   front.mask.sharpness=55;
  }else return false;
  return true;
 }
 if(key==='wetEdge'){
  if(layer.treatment!=='relief'||layer.mask||g.layers.length!==1||layer.pipeline?.length||g.pipeline?.length||
     !['waves','radial','cells'].includes(c.field))return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  const [a,b,m,d,e]=layer.colors;
  const plate=(field,colors,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
  const ink=normalize(guide);
  const stain={op:'advect',a:ink,flow:{op:'curl',field,amount:.63},steps:6,stepSize:.68};
  if(field.op===guide.op&&['resist','rim'].includes(variant))return false;
  const paper=normalize({op:'mix',a:field,b:guide,amount:.42});
  const tone=(a,levels)=>({op:'terrace',a,levels});
  if(variant==='bleed'){
   g.layers=[plate(stain,[a,b,e,d,m])];
  }else if(variant==='gilt'){
   g.layers=[plate(stain,[a,b,m,d,b]),plate(ink,[b,m,e,d,m],bands(stain,seed,4))];
  }else if(variant==='print'){
   g.layers=[plate(tone(stain,5),[a,m,b,d,e])];
  }else if(variant==='resist'){
   const lines=contour(paper);
   g.layers=[plate(paper,[a,d,b,m,e]),plate(ink,[a,a,e,e,d],lines)];
  }else if(variant==='rim'){
   const edge=distance(contour(paper));
   g.layers=[plate(edge,[a,e,d,b,m])];
  }else return false;
  return true;
 }
 if(key==='linePlate'){
  // Replayed parents may still have a disposable black ground until finalization.
  // The search works from compacted graphs, where that layer is absent.
  if(compactBlackGround(g)!==g)return false;
  const [paper,ink]=g.layers;
  if(g.layers.length!==2||paper.field.op!=='constant'||ink.mask?.source?.op!=='hatching')return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  const hatch=ink.mask.source;
  const origin=hatch.field;
  const pigment=ink.colors[2],base=paper.colors[0];
  const tint=t=>'#'+[1,3,5].map(j=>Math.round((1-t)*parseInt(base.slice(j,j+2),16)+t*parseInt(pigment.slice(j,j+2),16)).toString(16).padStart(2,'0')).join('');
  const grad=normalize(guide);
  if(variant==='cut'||variant==='veil'){
   paper.field=variant==='cut'?{op:'terrace',a:grad,levels:3}:grad;
   paper.colors=[base,base,tint(.14),tint(.48),tint(.58)];
   hatch.lineWidth=.6;
   hatch.lineFrequency*=.72;
  }else if(variant==='ribbon'){
   hatch.lineWidth=.66;
   hatch.lineFrequency*=.36;
   hatch.lineSharpness=56;
  }else if(variant==='paths'){
   ink.mask=bands(origin,seed,5);
   ink.mask.source.lineWidth=.48;
  }else if(variant==='screen'){
   if(origin.op===guide.op)return false;
   hatch.field=normalize({op:'mix',a:origin,b:guide,amount:.35});
   hatch.lineFrequency*=.55;
   hatch.lineWidth=.58;
  }else return false;
  return true;
 }
 if(key==='paperTooth'){
  if(layer.treatment!=='applyPalette'||layer.mask||g.layers.length!==1||field.op!=='terrace'||
     !['gabor','ridged','physarum','waves','radial'].includes(c.field))return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  const core=field.a;
  guide.frequency=variant==='rough'?7:3;
  if(variant==='pool'||variant==='rough'){
   layer.field={op:'advect',a:field,flow:{op:'curl',field:guide,amount:variant==='rough'?.24:.52},steps:4,stepSize:.45};
  }else if(variant==='split'){
   field.a={op:'deform',a:core,boundary:'mirror',warps:[{type:'noise',seed,amount:.06,frequency:3}]};
  }else if(variant==='dry'){
   layer.field={op:'mix',a:field,b:guide,amount:.16};
  }else if(variant==='marble'){
   layer.field={op:'advect',a:field,flow:{op:'gradient',field:cells(seed),amount:.37},steps:5,stepSize:.54};
  }else return false;
  return true;
 }
 if(key==='scaffold'){
  if(g.layers.length!==1||layer.mask||layer.treatment!=='relief'||layer.pipeline?.length||g.pipeline?.length||
     !['waves','radial','cells'].includes(c.field)||kind!=='texture')return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  // Keep only the palette and seed. A new skeleton determines both edges and fills.
  const [a,b,m,d,e]=layer.colors;
  const u=k=>(Math.imul(seed,k)>>>0)/4294967296;
  const plate=(field,colors,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
  const plane=normalize(guide);
  const slab={...sourceNode('shapes',seed),shape:['triangle','roundedBox','crescent','hexagon'][seed%4],profile:'fill',coordinateScale:.45+.49*u(135721),fillSharpness:90};
  const flat=(a,levels)=>({op:'terrace',a,levels});
  const drawing=(skeleton,thickness)=>{
   const depth=distance(skeleton);
   const line={op:'threshold',a:depth,amount:thickness,sharpness:160};
   g.layers=[plate(flat(plane,3),[a,b,m,b,a]),plate(depth,[e,d,m,b,a],line)];
  };
  if(variant==='arbor'){
   const tree={...sourceNode('branches',seed,plane),startX:.15+.7*u(71913),startY:.8,baseWidth:.004};
   g.layers=[plate(slab,[a,a,m,b,d]),plate(plane,[e,d,e,a,b],tree)];
  }else if(variant==='circuit'){
   const paths={...sourceNode('tiles',seed,plane),gridSize:3+seed%5,strokeWidth:.009};
   const depth=distance(paths);
   g.layers=[plate(flat(depth,5),[a,d,b,m,a]),plate(plane,[e,e,d,e,b],paths)];
  }else if(variant==='fan'){
   const rings={...sourceNode('growth',seed,slab),historyInterval:8,strokeWidth:.003};
   g.layers=[plate(plane,[a,b,m,b,a]),plate(slab,[e,d,m,b,e],rings)];
  }else if(variant==='islands'){
   const cracks={...sourceNode('fracture',seed,plane),initialCracks:4,crackWidth:.004};
   drawing(cracks,.06);
  }else if(variant==='lace'){
   const paths={...sourceNode('tiles',seed,slab),gridSize:4+seed%4,strokeWidth:.005};
   const inside=distance(paths);
   g.layers=[plate(slab,[a,b,m,d,e]),plate(inside,[e,d,b,a,m],bands(inside,seed,4))];
  }else return false;
  return true;
 }
 if(key==='cartography'){
  if(g.layers.length!==1||layer.mask||layer.treatment!=='relief'||layer.pipeline?.length||g.pipeline?.length||
     !['waves','radial','cells'].includes(c.field)||kind!=='texture')return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  const [a,b,m,d,e]=layer.colors;
  const plate=(field,colors,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
  const u=k=>(Math.imul(seed,k)>>>0)/4294967296;
  const radial=variant==='reef';
  const paths=variant==='fault'?{...sourceNode('fracture',seed,guide),initialCracks:5,crackWidth:.004}:
   variant==='braid'?{...sourceNode('tiles',seed,guide),gridSize:3+seed%5,strokeWidth:.007}:
   radial?{...sourceNode('growth',seed,guide),iterations:125,retainHistory:false,strokeWidth:.006}:
   {...sourceNode('branches',seed,guide),baseWidth:.0035,startX:.12+.76*u(71913),startY:.14+.72*u(42391),maxPoints:720};
  const depth=distance(paths);
  const steps=(a,levels)=>({op:'terrace',a,levels});
  if(variant==='river'||variant==='braid'){
   const curve={op:'deform',a:depth,boundary:'mirror',warps:[{type:'twist',seed,amount:.2+.58*u(28177),frequency:.4,cx:.25-u(39919)*.5,cy:.25-u(71913)*.5}]};
   g.layers=[plate(steps(curve,6),[a,e,b,d,a]),plate(curve,[d,b,m,a,e],bands(curve,seed,6))];
  }else{
   g.layers=[plate(steps(depth,7),[e,b,d,m,a]),plate(guide,[a,b,a,d,b],paths)];
  }
  return true;
 }
 if(key==='escapeDrawing'){
  if(g.layers.length!==1||layer.mask||layer.treatment!=='relief'||layer.pipeline?.length||g.pipeline?.length||
     !['waves','radial','cells'].includes(c.field)||kind!=='texture')return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  const [a,b,m,d,e]=layer.colors;
  const u=k=>(Math.imul(seed,k)>>>0)/4294967296;
  const [x,y]=[[-.79,.155],[-.4,.59],[.285,.012],[-.12,.75],[-.745,.113],[-.54,.526]][seed%6];
  const body={...sourceNode('julia',seed),iterations:26,real:x+.06*(u(78439)-.5),imaginary:y+.05*(u(98179)-.5),viewScale:1.55+1.75*u(56093)};
  const island={op:'threshold',a:body,amount:.36,sharpness:75};
  const coast=distance(island);
  const plate=(field,colors,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
  if(variant==='archipelago'){
   g.layers=[plate({op:'terrace',a:coast,levels:6},[b,m,d,b,a]),plate(body,[m,b,a,e,d],island)];
  }else if(variant==='tide'){
   const current={op:'advect',a:body,flow:{op:'curl',field:guide,amount:.43},steps:6,stepSize:.5};
   g.layers=[plate(current,[a,m,e,b,d])];
  }else if(variant==='resin'){
   const stain=normalize(sourceNode('deposition',seed,coast));
   g.layers=[plate(stain,[a,b,m,d,e]),plate(body,[e,d,m,b,a],island)];
  }else if(variant==='fresco'){
   const stain=normalize(sourceNode('deposition',seed,body));
   g.layers=[plate({op:'terrace',a:stain,levels:7},[a,b,m,d,e]),plate(body,[d,e,a,b,m],bands(body,seed,3))];
  }else if(variant==='filigree'){
   const paths=sourceNode('tiles',seed,body);
   g.layers=[plate(body,[a,b,d,m,e]),plate(coast,[e,m,a,b,d],paths)];
  }else return false;
  return true;
 }
 if(key==='networkPrint'){
  if(g.layers.length!==1||layer.mask||layer.treatment!=='relief'||layer.pipeline?.length||g.pipeline?.length||
     !['waves','radial','cells'].includes(c.field))return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  const [a,b,m,d,e]=layer.colors;
  const u=k=>(Math.imul(seed,k)>>>0)/4294967296;
  const plate=(field,colors,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
  const type=['tiles','branches','fracture','growth'][Math.floor(4*u(0x9e3779b1))];
  guide.frequency=.7+u(0xc2b2ae35)*3.2;
  const spine=sourceNode(type,seed,guide);
  if(type==='tiles')Object.assign(spine,{gridSize:2+Math.floor(u(0x85ebca6b)*10),strokeWidth:.006,connectionProbability:.26+.6*u(375199)});
  if(type==='branches')Object.assign(spine,{startX:.12+.76*u(245003),startY:.08+.84*u(42079),baseWidth:.0035,maxPoints:350+seed%800});
  if(type==='fracture')Object.assign(spine,{initialCracks:4+seed%13,crackWidth:.004,iterations:130});
  if(type==='growth')Object.assign(spine,{retainHistory:false,strokeWidth:.005,iterations:110});
  const depth=distance(spine),n=3+Math.floor(7*u(600011));
  const steps=(a,levels)=>({op:'terrace',a,levels});
  const zone={op:'threshold',a:depth,amount:.13+.45*u(203653),sharpness:85};
  const color=u(595971)<.5?[a,e,b,d,m]:[e,m,d,b,a];
  const ink=normalize(sourceNode('deposition',seed,depth));
  if(variant==='atlas'){
   g.layers=[plate(steps(depth,n),color),plate(guide,[b,d,a,b,d],spine)];
  }else if(variant==='rubbing'){
   g.layers=[plate(steps(depth,n),color),plate(ink,[a,m,e,d,e],zone)];
  }else if(variant==='float'){
   g.layers=[plate(ink,[a,b,m,d,e]),plate(steps(depth,n),color,zone)];
  }else if(variant==='pigment'){
   g.layers=[plate(ink,color),plate(depth,[d,b,e,a,m],bands(depth,seed,n))];
  }else if(variant==='mosaic'){
   const facets={op:'advect',a:depth,flow:{op:'gradient',field:cells(seed),amount:.75},steps:6,stepSize:.7};
   g.layers=[plate(steps(facets,n),color)];
  }else return false;
  return true;
 }
 if(key==='blockwork'){
  if(kind!=='contours'||!['waves','radial','cells','terrain','gyroid'].includes(c.field))return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  // Use the print's ink swatches and an independent key color for the ground.
  const [,b,m,d,e]=g.layers[g.layers.length-1].colors;
  const a='#111016';
  const plate=(field,colors,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
  const u=k=>(Math.imul(seed,k)>>>0)/4294967296;
  const tiled=variant==='lanes'||variant==='interlock';
  const path=tiled?{...sourceNode('tiles',seed,guide),gridSize:3+seed%6,strokeWidth:.008,connectionProbability:.16+.7*u(0x85ebca6b)}:
   {...sourceNode('branches',seed,guide),baseWidth:.004,maxPoints:720,startX:.12+.76*u(291347),startY:.1+.8*u(122713)};
  const depth=distance(path);
  const regions={op:'terrace',a:depth,levels:4+seed%4};
  if(variant==='lanes'||variant==='tributary'){
   g.layers=[plate(regions,[a,m,b,d,a]),plate(guide,[b,d,e,d,m],path)];
  }else if(variant==='orchard'){
   const ground=normalize(sourceNode('flame',seed));
   g.layers=[plate(ground,[a,b,m,d,a]),plate(regions,[e,b,a,d,a],bands(depth,seed,5))];
  }else if(variant==='cloisonne'){
   g.layers=[plate(depth,[a,e,a,m,b]),plate(guide,[a,b,a,d,a],bands(depth,seed,4))];
  }else if(variant==='interlock'){
   const keyline=bands(depth,seed,3);
   g.layers=[plate(regions,[a,b,d,a,m]),plate(guide,[e,d,a,b,e],keyline)];
  }else return false;
  return true;
 }
 if(key==='luminousInk'){
  if(kind!=='contours'||!['cells','terrain'].includes(c.field))return false;
  if(typeof variant==='object')variant=variant[c.field];
  if(!variant)return false;
  const [,b,m,d,e]=g.layers[g.layers.length-1].colors,a='#111016';
  const plate=(field,colors,mask)=>({field,colors,treatment:'applyPalette',palette:0,opacity:1,blend:'normal',light:.3,...(mask?{mask}:{})});
  const light=normalize({...sourceNode('flame',seed),viewScale:1.65+1.8*((Math.imul(seed,41527)>>>0)/4294967296)});
  const body={op:'threshold',a:light,amount:.22,sharpness:70};
  const margin=distance(body);
  const paths={...sourceNode('branches',seed,light),baseWidth:.004,maxPoints:720};
  const branch=distance(paths);
  const edges=bands(branch,seed,5);
  const paper=plate(light,[a,b,m,d,a]);
  if(variant==='reserve'){
   // Positive distance only outside the focal shape. Leave the interior open.
   const clear={op:'threshold',a:margin,amount:.04,sharpness:90};
   g.layers=[paper,plate(branch,[d,b,m,d,e],{op:'multiply',a:clear,b:edges})];
  }else if(variant==='shore'){
   g.layers=[paper,plate(margin,[b,d,m,b,a],bands(margin,seed,6))];
  }else if(variant==='plume'){
   g.layers=[paper,plate(branch,[d,e,a,b,m],edges)];
  }else if(variant==='faults'){
   const network=distance({...sourceNode('fracture',seed,light),initialCracks:9,crackWidth:.004});
   g.layers=[paper,plate(network,[m,b,e,d,b],bands(network,seed,4))];
  }else if(variant==='silk'){
   const current={op:'advect',a:branch,flow:{op:'curl',field:light,amount:.45},steps:6,stepSize:.6};
   g.layers=[paper,plate(current,[e,b,m,d,b],bands(current,seed,5))];
  }else return false;
  return true;
 }
 if(key==='chemistry'){
  if(c.field!=='reaction')return false;
  const [feedRate,killRate]=variant==='worms'?[.026,.057]:[.0545,.062];
  return modifyAll([g.layers,g.pipeline,g.effects],'reaction',n=>{
   Object.assign(n,{feedRate,killRate,iterations:590});
  });
 }
 if(['filaments','orbit','trail'].includes(key)){
  const op={filaments:'gabor',orbit:'julia',trail:'physarum'}[key];
  if(c.field!==op)return false;
  return modifyAll([g.layers,g.pipeline,g.effects],op,n=>{
   if(op==='gabor'){
    const [cellFrequency,carrierFrequency,guideInfluence,envelopeFalloff]={
     silk:[19,4,1.1,1.7],tuft:[7,2,3.2,2.2],woven:[10,3,2.4,2.2],
     comb:[7,2,.8,1.5],brush:[6,3,1.6,2.6],sweep:[5,2,4,1.7]
    }[variant];
    Object.assign(n,{cellFrequency,carrierFrequency,guideInfluence,envelopeFalloff});
   }else if(op==='julia'){
    // Main cardioid boundary c = z - z² for a neutral fixed point.
    const t=(.2+.6*((seed*0.61803398875)%1))*Math.PI*2;
    const r=variant==='inside'?.475:.525;
    Object.assign(n,{real:r*Math.cos(t)-r*r*Math.cos(2*t),
     imaginary:r*Math.sin(t)-r*r*Math.sin(2*t),iterations:90,viewScale:2.65});
   }else{
    const long=variant==='long';
    Object.assign(n,{sensorDistance:long?10:2,sensorAngle:long?.32:.9,
     turnAngle:long?.2:.65,randomTurning:.035,trailRetention:long?.983:.95});
   }
  });
 }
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
