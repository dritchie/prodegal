// Typed, reusable graph edits. Every result remains on a path to the output.
import {generatorSettings} from './generator-settings.js';
import {WARP_TYPES} from './coordinate-warps.js';
export const sourceVariants=[['ridged','Mountain ridges'],['reaction','Chemical islands'],['fluid','Advected pigment'],['julia','Fractal filigree'],['growth','Growing loops'],['branches','Branching veins'],['fracture','Fractured seams'],['flame','Recursive wisps'],['tiles','Connected tile paths'],['deposition','Pigment deposits'],['gabor','Oriented fibers'],['physarum','Living networks'],['shapes','Geometric silhouettes']];
export const rewriteVariants=[['none','Keep structure'],['erode','Erode with a finer field'],['ridge','Fold tonal values'],['contour','Extract boundary curves'],['distance','Expand boundary distance'],['advect','Carry structure through flow'],['arithmetic','Couple two spatial scales'],['image','Read a shaded image channel'],['shade','Shade with a second structure'],['relief','Emboss a second structure'],['multiscale','Fuse coarse and fine images']];
export const flowVariants=[['direction','Follow local orientation'],['curl','Follow level sets'],['gradient','Follow slopes'],['components','Independent velocity components'],['add','Add circulating velocity'],['mix','Blend circulating velocity'],['transform','Transform the velocity frame'],['image','Read image velocity']];
export const symmetryVariants=['mirrorY','mirrorXY','dihedral','wallpaper','logPolar','hyperbolic','mobius','kelvin','joukowski'];
export {WARP_TYPES};
export function sourceNode(op,seed,guide){let n={op,seed,scale:.4,detail:.45,bias:.5};Object.assign(n,generatorSettings(n));
 if(['ridged','fbm'].includes(op))Object.assign(n,{basis:'perlin',frequency:3,octaves:4,lacunarity:2.03,persistence:.5});
 if(op==='reaction')Object.assign(n,{iterations:380,feedRate:.037,killRate:.06,spotCount:24,seedField:guide,feedField:guide});
 if(op==='fluid')Object.assign(n,{iterations:24,dyeFrequencyX:9,dyeFrequencyY:13,vortexCount:6});
 if(op==='growth')Object.assign(n,{iterations:90,maxCurvePoints:240,retainHistory:true,historyInterval:15,strokeWidth:.0018,initialContours:{op:'isocontour',a:guide,isoLevel:.5,width:.002}});
 if(op==='branches')Object.assign(n,{driver:guide,iterations:100,maxPoints:500,startX:.34,startY:.8,baseWidth:.001,thicknessScale:.0008});
 if(op==='fracture')Object.assign(n,{driver:guide,iterations:60,initialCracks:6,maxTips:28,crackWidth:.002});
 if(op==='tiles')Object.assign(n,{driver:guide,gridSize:5,strokeWidth:.007,connectionProbability:.7});
 if(op==='deposition')Object.assign(n,{driver:guide,iterations:45,dropCount:7,gpuResolution:192});
 if(op==='gabor')Object.assign(n,{driver:guide,cellFrequency:12,carrierFrequency:9});
 if(op==='physarum')Object.assign(n,{driver:guide,iterations:90,agentCount:450});
 if(op==='flame')Object.assign(n,{samplesPerPixel:6,transformCount:4,burnIn:40});
 if(op==='shapes')Object.assign(n,{shape:['circle','roundedBox','hexagon','star'][seed%4],profile:'bands',coordinateScale:1.15,bandFrequency:30});
 delete n.scale;delete n.detail;delete n.bias;return n;
}
const norm=a=>({op:'normalize',a}),mix=(a,b,amount)=>({op:'mix',a,b,amount});
const small=(field,seed,treatment='applyPalette')=>({version:2,fieldFormat:'literal-v1',seed,layers:[{field,treatment,palette:0,opacity:1,blend:'normal',light:.3}],effects:[]});
export function velocityEdit(kind,field,seed){const curl={op:'curl',field,amount:.65},direction={op:'directionField',field,amount:.8,turns:.8};
 if(kind==='curl')return curl;if(kind==='gradient')return {op:'gradient',field,amount:.8};
 if(kind==='components')return {op:'vector',x:field,y:{op:'invert',a:field},amount:.7};
 if(['add','mix'].includes(kind))return {op:kind,inputType:'velocity',a:direction,b:curl,amount:.5};
 if(kind==='transform')return {op:'transform',inputType:'velocity',a:curl,symmetry:{mode:'mirrorX',angle:.4,zoom:1,variation:'none'}};
 if(kind==='image')return {op:'vectorChannel',artwork:small(sourceNode('fluid',seed,field),seed+1)};
 return direction;
}
export function rewriteField(kind,field,detail,seed){
 if(kind==='erode')return norm({op:'difference',a:field,b:{op:'linearRemap',a:detail,outputMin:0,outputMax:.3}});
 if(kind==='ridge')return {op:'ridge',a:field};
 if(kind==='contour')return mix(field,{op:'isocontour',a:field,isoLevel:.48,width:.004},.65);
 if(kind==='distance')return norm({op:'distanceTransform',a:{op:'isocontour',a:field,isoLevel:.5,width:.003},threshold:.3});
 if(kind==='advect')return {op:'advect',a:field,flow:velocityEdit('curl',detail,seed),steps:7,stepSize:.45};
 if(kind==='arithmetic')return {op:'field',field:norm({op:'add',a:{op:'multiply',a:field,b:{op:'linearRemap',a:detail,outputMin:.6,outputMax:1}},b:{op:'linearRemap',a:detail,outputMin:0,outputMax:.2}})};
 if(kind==='image')return mix(field,{op:'artworkChannel',channel:'luminance',artwork:small(field,seed,'iridescent')},.45);
 if(['shade','relief','multiscale'].includes(kind)){
  const a=small(field,seed,'applyPalette'),b=small(detail,seed+1,'relief'),ak=`v2-${seed}`,bk=`v2-${seed+1}`,root=`v3-${seed+2}`;
  const artwork={version:3,fieldFormat:'literal-v1',seed:seed+2,graph:{root,nodes:{[ak]:{kind:'source',genome:a},[bk]:{kind:'source',genome:b},[root]:{kind:'hybrid',method:kind,seed,a:ak,b:bk,stack:[],amount:.4,detail:.35,variant:0,materialChannel:'height',guideChannel:'height',mask:{op:'constant',value:.5}}}}};
  return mix(field,{op:'artworkChannel',channel:'luminance',artwork},.4);
 }
 return field;
}
export function deformField(kind,field,driver,seed){if(!kind||kind==='none')return field;return {op:'deform',a:field,boundary:'mirror',warps:[{type:kind,seed,amount:.18,frequency:.5,angle:.2,phase:.3,cx:0,cy:0,...(['displace','curl'].includes(kind)?{driver}:{}),...(kind==='flow'?{flow:sourceNode('fluid',seed,driver)}:{})}]};}
export function mapping(mode,seed){const m={mode,count:3+seed%4,angle:.2,zoom:1,variation:'none'};if(mode==='wallpaper')Object.assign(m,{group:'p4g',frequency:1.4,boundary:'mirror'});if(mode==='logPolar')Object.assign(m,{ratio:2.2,radius:.3,sectors:4,spiral:.15});if(mode==='hyperbolic')Object.assign(m,{view:'disk',p:5,q:4,boundary:'mirror'});if(mode==='mobius')Object.assign(m,{variant:'disk',strength:.25,direction:.5,boundary:'mirror'});if(mode==='kelvin')Object.assign(m,{radius:.25,boundary:'mirror'});if(mode==='joukowski')Object.assign(m,{radius:.18,direction:'forward',boundary:'mirror'});return m;}
