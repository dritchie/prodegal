import {operationSettings,hybridSettings,structuralSettings} from './operation-settings.js';
import {legacyPlan,maskInputs,stageOffset} from './image-graph.js';
import {renderPrograms as decodePrograms} from './program-format.js';
import {rgbColors} from './color-harmony.js';
import {pipelineDemands,projectBundle} from './pipeline-demand.js?v=warp-distance-1';
import {channel as bundleChannel} from './hybrid-renderer.js?v=warp-distance-1';
import {resampleSpatial,mappedJacobian,prepareSpatial} from './spatial-transforms.js?v=warp-distance-1';
import {deformationMap,bindingKey} from './fields.js?v=warp-distance-1';
import {rgbAt,grainValues,sampleClamped} from './resolution.js?v=warp-distance-1';
import {gpuLayers} from './gpu-layers.js?v=warp-distance-1';
import {gpuShade,gpuBlur,gpuPostprocess} from './gpu-rendering.js?v=warp-distance-1';
import {thinFilm,pigmentGlaze,compositionMask} from './materials.js?v=warp-distance-1';
import {transformImage,transformScalar,transformVectors,recolor} from './spatial.js?v=warp-distance-1';
import {palettes,rng,clamp} from './genetics.js?v=warp-distance-1';
import {context,field,particleField,getFlow,shadeField,geometryModel,simulationField} from './fields.js?v=warp-distance-1';
import {sample} from './simulation.js?v=warp-distance-1';
export * from './genetics.js?v=warp-distance-1';
const colors=palettes.map(p=>p.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)));
function color(p,t){t=clamp(t)*3.999;const i=Math.floor(t),f=t-i;return p[i].map((v,c)=>v*(1-f)+p[i+1][c]*f)}
function mix(a,b,mode){switch(mode){case'screen':return 1-(1-a)*(1-b);case'multiply':return a*b;case'difference':return Math.abs(a-b);case'softlight':return (1-2*b)*a*a+2*b*a;default:return b}}
export function blur(src,n,radius){const accelerated=gpuBlur(src,n,radius);if(accelerated)return accelerated;const r=Math.max(1,Math.floor(radius)),tmp=new Float32Array(src.length),out=new Float32Array(src.length),div=2*r+1;for(let y=0;y<n;y++)for(let c=0;c<3;c++){let sum=0;for(let k=-r;k<=r;k++)sum+=src[(y*n+clamp(k,0,n-1))*3+c];for(let x=0;x<n;x++){tmp[(y*n+x)*3+c]=sum/div;sum+=src[(y*n+clamp(x+r+1,0,n-1))*3+c]-src[(y*n+clamp(x-r,0,n-1))*3+c]}}for(let x=0;x<n;x++)for(let c=0;c<3;c++){let sum=0;for(let k=-r;k<=r;k++)sum+=tmp[(clamp(k,0,n-1)*n+x)*3+c];for(let y=0;y<n;y++){out[(y*n+x)*3+c]=sum/div;sum+=tmp[(clamp(y+r+1,0,n-1)*n+x)*3+c]-tmp[(clamp(y-r,0,n-1)*n+x)*3+c]}}return out}
export function postprocess(input,n,effects,seed,parentContext=null){effects=effects.map(e=>e.guide?{...e,_orientation:field(e.guide,{...context(n),...(parentContext??{}),n,cache:new Map()})}:e);const accelerated=gpuPostprocess(input,n,effects);if(accelerated)return accelerated;let pixels=input.slice();const r=rng(seed+873);for(const e of effects){const amount=e.amount,cfg=operationSettings(e);if(e.op==='bloom'){const bright=Float32Array.from(pixels,v=>Math.max(0,v-cfg.threshold)*cfg.highlightGain),glow=blur(blur(bright,n,n*cfg.blurRadius),n,n*cfg.secondaryRadius);for(let i=0;i<pixels.length;i++)pixels[i]=1-(1-clamp(pixels[i]))*Math.exp(-glow[i]*cfg.intensity)}else if(e.op==='soften'){const soft=blur(blur(pixels,n,n*cfg.blurRadius),n,n*cfg.secondaryRadius);for(let i=0;i<pixels.length;i++)pixels[i]=pixels[i]*(1-cfg.blendAmount)+soft[i]*cfg.blendAmount}else if(e.op==='directional'){const src=pixels.slice(),dx=Math.cos(e.angle*6.283),dy=Math.sin(e.angle*6.283),len=n*cfg.blurLength;for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(let c=0;c<3;c++){let sum=0;for(let k=-4;k<=4;k++){sum+=rgbAt(src,n,x+dx*k*len/4,y+dy*k*len/4,c)}const i=(y*n+x)*3+c;pixels[i]=src[i]*(1-cfg.blendAmount)+sum/9*cfg.blendAmount}}else if(['chromatic','chromaticDispersion'].includes(e.op)){const src=pixels.slice(),shift=n*cfg.channelShift;for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*3;pixels[i]=rgbAt(src,n,x+shift,y,0);pixels[i+2]=rgbAt(src,n,x-shift,y,2)}if(e._orientation){const shifted=pixels.slice(),distance=n*(e.samplingDistance??.0125),sampleColor=(x,y,c)=>{x=((x%n)+n)%n;y=((y%n)+n)%n;const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,at=(xx,yy)=>shifted[(yy*n+xx)*3+c];return(at(ix,iy)*(1-fx)+at((ix+1)%n,iy)*fx)*(1-fy)+(at(ix,(iy+1)%n)*(1-fx)+at((ix+1)%n,(iy+1)%n)*fx)*fy;};for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,angle=e._orientation[i]*6.283,dx=Math.cos(angle)*distance,dy=Math.sin(angle)*distance;for(let c=0;c<3;c++)pixels[i*3+c]=(shifted[i*3+c]+sampleColor(x+dx,y+dy,c)+sampleColor(x-dx,y-dy,c))/3;}}}else if(e.op==='grain'){const noise=grainValues(n,e.seed===undefined?r:rng(e.seed+873),amount);for(let i=0;i<pixels.length;i+=3){const k=noise[i/3];for(let c=0;c<3;c++)pixels[i+c]+=k}}else if(e.op==='vignette'){for(let y=0;y<n;y++)for(let x=0;x<n;x++){const d=((x/n-cfg.centerX)**2+(y/n-cfg.centerY)**2),v=1-d*amount*cfg.falloff;for(let c=0;c<3;c++)pixels[(y*n+x)*3+c]*=v}}}return pixels}
function stamp(rgb,alpha,n,x,y,col,weight,radius){const rad=Math.max(.65*n/420,radius);for(let yy=Math.max(0,Math.floor(y-rad));yy<=Math.min(n-1,Math.ceil(y+rad));yy++)for(let xx=Math.max(0,Math.floor(x-rad));xx<=Math.min(n-1,Math.ceil(x+rad));xx++){const d=Math.hypot(xx-x,yy-y),a=Math.max(0,1-d/rad)*weight;if(!a)continue;const i=yy*n+xx;alpha[i]=Math.min(1,alpha[i]+a);for(let c=0;c<3;c++)rgb[i*3+c]=col[c]}}
// Lighting on a nonperiodic surface uses the available part of the
// finite-difference stencil. Keep its gain constant even at the last pixel.
function materialSlope(a,n,x,y,dx,dy,frame){
 if(frame&&(x-dx<0||y-dy<0||x+dx>n-1||y+dy>n-1)){
  const x0=Math.max(0,x-dx),x1=Math.min(n-1,x+dx)
  const y0=Math.max(0,y-dy),y1=Math.min(n-1,y+dy)
  const span=dx?x1-x0:y1-y0
  return span>0?(sample(a,n,x1,y1)-sample(a,n,x0,y0))*(2*(dx+dy)/span):0
 }
 return sample(a,n,x+dx,y+dy)-sample(a,n,x-dx,y-dy)
}
function renderPixelsCPU(g,size=420,onProgress=()=>{},channels=null,options={}){
 const ctx=options.context??context(options.nativeResolution?size:Math.max(192,size)),n=size,len=n*n,random=rng(g.renderSeed??g.seed);
 ctx.nativeResolution=!!options.nativeResolution;
 const plan=g.images??legacyPlan(g),values=[],uses=plan.map(()=>0);
 for(const node of plan)if(node.kind==='stage')uses[node.input]++;else if(node.kind==='composite'){
  uses[node.foreground]++;
  if(node.background>=0)uses[node.background]++;
 }
 const needHeight=!!(channels||plan.some(x=>x.pipeline?.length));
 function paint(l){
 const frame=l.normalBoundary==='frame';
 const r=l.patternSeed===undefined?random:rng(l.patternSeed),cfg=operationSettings(l);const resident=shadeField(l.field,ctx,n,l,(l.colors?rgbColors(l.colors):colors[l.palette]),!!l.firstContour,options.nativeResolution,!!channels?.height||!!l.pipeline?.length),f=resident?resident.field:field(l.field,ctx),p=(l.colors?rgbColors(l.colors):colors[l.palette]),layer=new Float32Array(len*3),alpha=new Float32Array(len),freq=cfg.lineFrequency;
const particle=['filaments','stipple'].includes(l.treatment),pf=particle?particleField(l.field,ctx,true):null;
const shaded=resident??gpuShade(f,ctx.n,n,l,p,!!l.firstContour,options.nativeResolution);if(shaded){layer.set(shaded.rgb);alpha.set(shaded.alpha);}else if(l.treatment==='filaments'){const flow=getFlow(l.flow,ctx);for(let k=0;k<cfg.strokeCount;k++){let x=r()*n,y=r()*n;const start=sample(pf,192,x/n*192,y/n*192),col=color(p,start);for(let step=0;step<cfg.steps;step++){const u=sample(flow.u,flow.n,x/n*flow.n,y/n*flow.n),v=sample(flow.v,flow.n,x/n*flow.n,y/n*flow.n),fv=sample(pf,192,x/n*192,y/n*192);const reference=options.referenceSize??420,speed=(.9+reference/420)*n/reference*cfg.speedScale;const xx=x+(u+Math.cos(fv*6.283)*cfg.fieldInfluence)*speed,yy=y+(v+Math.sin(fv*6.283)*cfg.fieldInfluence)*speed;const distance=Math.hypot(xx-x,yy-y),parts=Math.max(1,Math.ceil(distance*420/n));for(let s=0;s<parts;s++)stamp(layer,alpha,n,x+(xx-x)*s/parts,y+(yy-y)*s/parts,col,cfg.strokeOpacity,n/420*cfg.strokeRadius);x=xx;y=yy;if(x<0||x>=n||y<0||y>=n)break}}}
else if(l.treatment==='stipple'){for(let k=0;k<cfg.dotCount;k++){const x=r()*n,y=r()*n,v=sample(pf,192,x/n*192,y/n*192);if(r()>v)continue;stamp(layer,alpha,n,x,y,color(p,v),cfg.dotOpacity,(cfg.radiusMin+r()*cfg.radiusRange)*n/420)}}
else for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,sx=x/n*ctx.n,sy=y/n*ctx.n,v=sampleClamped(f,ctx.n,sx,sy);let col=color(p,v),a=1;
if(l.treatment==='contours'){const wave=Math.abs(Math.sin(v*freq*Math.PI));a=clamp((cfg.lineWidth-wave)*cfg.lineSharpness);col=color(p,.3+v*.7);if(!!l.firstContour){a=1;col=col.map((c,k)=>p[0][k]*(1-clamp((cfg.lineWidth-wave)*cfg.lineSharpness))+c*clamp((cfg.lineWidth-wave)*cfg.lineSharpness))}}
if(l.treatment==='ink'){const wave=Math.abs(Math.sin((v*freq+x/n*cfg.hatchSlope)*Math.PI));const edge=clamp((cfg.lineWidth-wave)*cfg.lineSharpness);col=color(p,.1+edge*.85);a=cfg.baseCoverage+edge*(1-cfg.baseCoverage)}
if(l.treatment==='iridescent'){const dx=materialSlope(f,ctx.n,sx,sy,ctx.n/192,0,frame)*cfg.slopeStrength,dy=materialSlope(f,ctx.n,sx,sy,0,ctx.n/192,frame)*cfg.slopeStrength;col=thinFilm(col,v,dx,dy,l.frequency,cfg);}if(l.treatment==='glaze')col=pigmentGlaze(col,v,cfg);if(l.treatment==='relief'){const step=ctx.n/192,dx=materialSlope(f,ctx.n,sx,sy,step,0,frame)*cfg.slopeStrength,dy=materialSlope(f,ctx.n,sx,sy,0,step,frame)*cfg.slopeStrength;const inv=1/Math.sqrt(dx*dx+dy*dy+1),lx=Math.cos(l.light*6.283),ly=Math.sin(l.light*6.283),light=clamp((dx*lx+dy*ly+cfg.lightElevation)*inv);const spec=Math.pow(light,cfg.shininess)*cfg.specular;col=col.map(c=>c*(cfg.ambient+light*cfg.diffuse)+spec)}for(let c=0;c<3;c++)layer[i*3+c]=col[c];alpha[i]=a}
// Keep straight color inside the fused layer pipeline; Composite multiplies it
// by alpha exactly once, producing premultiplied output color plus coverage.
if(l.treatment==='applyPalette'&&l.alpha!==undefined){const input=typeof l.alpha==='number'?null:field(l.alpha,ctx);for(let y=0;y<n;y++)for(let x=0;x<n;x++)alpha[y*n+x]*=clamp(input?sampleClamped(input,ctx.n,x/n*ctx.n,y/n*ctx.n):l.alpha);}
let staged=null;if(l.pipeline?.length){const h=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)h[y*n+x]=sampleClamped(f,ctx.n,x/n*ctx.n,y/n*ctx.n);staged=applyImagePipeline({n,color:layer,height:h,coverage:alpha},l.pipeline,g.renderSeed??g.seed,ctx);layer.set(staged.color);alpha.set(staged.coverage);}

 const transformed=transformImage(layer,alpha,n,l.symmetry,(image,step)=>recolor(image,palettes[(l.palette+(step.paletteOffset??1))%palettes.length]));
 let height=null;
 if(needHeight){
  const hf=transformScalar(staged?.height??f,staged?n:ctx.n,l.symmetry),width=staged?n:ctx.n;
  height=width===n?hf:Float32Array.from({length:len},(_,i)=>sampleClamped(hf,width,(i%n)*width/n,Math.floor(i/n)*width/n));
 }
 return {color:transformed.rgb,coverage:transformed.alpha,height,weight:1};
 }
 function take(i){
  if(i<0)return null;
  const value=values[i];
  if(!--uses[i])values[i]=null;
  return value;
 }
 function composite(node){
  const a=take(node.background),b=take(node.foreground);
  const {mask,composition,legacyMask,maskSymmetry}=maskInputs(node);
  const input=mask.op==='constant'?null:transformScalar(field(mask,ctx),ctx.n,maskSymmetry);
  const color=new Float32Array(3*len),coverage=new Float32Array(len);
  const weight=(a?.weight??0)+node.opacity*b.weight;
  const height=needHeight?new Float32Array(len):null;
  for(let i=0;i<len;i++){
   const u=(i%n)/n,v=Math.floor(i/n)/n;
   const raw=input?sampleClamped(input,ctx.n,u*ctx.n,v*ctx.n):mask.value;
   const w=b.coverage[i]*node.opacity*(legacyMask?.12+.88*raw:clamp(raw))*compositionMask(composition,u,v);
   const prior=a?.coverage[i]??0;
   coverage[i]=1-(1-prior)*(1-w);
   for(let k=i*3;k<i*3+3;k++){
    const back=a?(a.premultiplied?a.color[k]:a.color[k]*prior):0;
    const front=b.premultiplied?(b.coverage[i]?b.color[k]/b.coverage[i]:0):b.color[k];
    color[k]=back*(1-w)+mix(back,front,node.blend)*w;
   }
   if(height)height[i]=(a?.height?.[i]??0)+(b.height?.[i]??0)*node.opacity;
  }
  let out={color,height,coverage};
  if(node.pipeline?.length)out=applyImagePipeline({n,...out},node.pipeline,g.renderSeed??g.seed,ctx);
  if(node.symmetry){
   const t=transformImage(out.color,out.coverage,n,node.symmetry);
   out={color:t.rgb,coverage:t.alpha,height:height?transformScalar(out.height,n,node.symmetry):null};
  }
  return {...out,weight,premultiplied:true};
 }
 for(const [i,node] of plan.entries()){
  onProgress(`Rendering image operation ${i+1} of ${plan.length}`);
  if(node.kind==='solid'){
   values.push({color:Float32Array.from({length:3*len},(_,j)=>node.color[j%3]),coverage:new Float32Array(len).fill(1),weight:0});
  }else if(node.kind==='paint')values.push(paint(node));
  else if(node.kind==='stage'){
   const source=take(node.input),seed=(g.renderSeed??g.seed)+997*stageOffset(plan,node);
   values.push(applyImagePipeline({n,...source,height:source.height??new Float32Array(len)},node.pipeline,seed,ctx));
  }else values.push(composite(node));
  if(options.nativeResolution){ctx.cache.clear();ctx.artworks?.clear();}
 }
 const result=values.at(-1),rgb=result.color;
 if(!result.premultiplied)for(let i=0;i<len;i++)for(let c=0;c<3;c++)rgb[3*i+c]*=result.coverage[i];
 if(channels){
  channels.context=ctx;channels.coverage=result.coverage;
  channels.height=Float32Array.from(result.height??new Float32Array(len),v=>v/(result.weight||1));
  if(g.symmetry)channels.height=transformScalar(channels.height,n,g.symmetry);
 }
onProgress('Applying image-wide effects');const post=postprocess(rgb,n,g.effects,g.renderSeed??g.seed,ctx);let processed=transformImage(post,null,n,g.symmetry,(image,step)=>recolor(image,palettes[(step.paletteOffset??1)%palettes.length])).rgb;if(channels&&g.symmetry)channels.coverage=transformScalar(channels.coverage,n,g.symmetry);if(g.pipeline?.length){const staged=applyImagePipeline({n,color:processed,height:channels.height,coverage:channels.coverage},g.pipeline,g.renderSeed??g.seed,ctx);processed=staged.color;channels.height=staged.height;channels.coverage=staged.coverage;}const out=new Uint8ClampedArray(len*4);for(let i=0;i<len;i++){for(let c=0;c<3;c++)out[i*4+c]=clamp(processed[i*3+c])*255;out[i*4+3]=255}return out}

export function renderPixels(g,size=420,onProgress=()=>{},channels=null,options={}){
 g=decodePrograms(g);
 if(g.pipeline?.length&&!channels)channels={};const ctx=options.context??context(options.nativeResolution?size:Math.max(192,size));ctx.nativeResolution=!!options.nativeResolution;
 return gpuLayers(g,size,onProgress,channels,options,ctx,field,getFlow,colors,geometryModel,simulationField)??renderPixelsCPU(g,size,onProgress,channels,{...options,context:ctx});
}

// An ordered unary image pipeline. Geometry/coverage travel with the image;
// color-only operations leave them intact. Every stage has its own controls.
export function applyImagePipeline(input,stages=[],seed=0,parentContext=null,requested=null){
 const demands=requested?pipelineDemands(stages,requested):null;let b=demands?projectBundle(input,demands[0]):input;
 for(const [index,s] of stages.entries()){
  const cfg=operationSettings(s),n=b.n,ctx={...context(n),...(parentContext??{}),n,cache:new Map(),vectorCache:new Map(),bindingKey:(parentContext?.bindingKey??'')+bindingKey(b)};
  const previousChannel=ctx.resolveChannel,previousBundle=ctx.resolveBundle;
  let selfBundle;const self=()=>selfBundle??=stageBundle(b);
  ctx.resolveBundle=p=>p==='self'?self():previousBundle?.(p);
  ctx.resolveChannel=(p,k)=>p==='self'?bundleChannel(self(),k):previousChannel?.(p,k);
  if(s.op==='deform'||s.op==='transform'){
   const out={...b},map=s.op==='deform'?deformationMap(s.warps,ctx):null;
   const spec={boundary:s.boundary??'repeat'},plan=map?prepareSpatial(n,spec,map):null;
   const scalar=a=>map?resampleSpatial(a,n,spec,1,map,plan):transformScalar(a,n,s.symmetry);
   if(b.color)out.color=map?resampleSpatial(b.color,n,spec,3,map,plan):transformImage(b.color,null,n,s.symmetry).rgb;
   for(const k of ['height','coverage','density','chemA','chemB','age','region','thickness','tangent'])if(b[k])out[k]=scalar(b[k]);
   if(b.u&&b.v){if(!map)Object.assign(out,transformVectors(b.u,b.v,n,s.symmetry));else{out.u=scalar(b.u);out.v=scalar(b.v);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,j=mappedJacobian(map,(x+.5)/n-.5,(y+.5)/n-.5),u=out.u[i],v=out.v[i];let sx=1,sy=1;if(s.boundary==='mirror'){sx=((j.u+.5)%2+2)%2<1?1:-1;sy=((j.v+.5)%2+2)%2<1?1:-1;}out.u[i]=clamp(j.a*u*sx+j.b*v*sy,-1e4,1e4);out.v[i]=clamp(j.c*u*sx+j.d*v*sy,-1e4,1e4);}}}
   delete out.structure;for(const k of ['luminance','edge','distance','normalX','normalY','orientation','speed','vorticity'])delete out[k];b=demands?projectBundle(out,demands[index+1]):out;continue;
  }
  if(demands&&!demands[index+1].has('color')){b=projectBundle(b,demands[index+1]);continue;}
  const mask=s.mask?field(s.mask,ctx):null;let color;
  if(['glaze','relief','iridescent'].includes(s.op)){
   const frame=s.normalBoundary==='frame',height=s.field?field(s.field,ctx):b.height??imageChannel(b,'luminance');color=b.color.slice();if(s.op==='glaze'){for(let i=0;i<n*n;i++){const h=height[i];for(let c=0;c<3;c++){const v=b.color[i*3+c];color[i*3+c]=Math.exp(-(1-v)*(cfg.baseAbsorption+h*cfg.concentrationScale))*(.65+.35*v);}}}else for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,h=height[i],step=n/192,dx=materialSlope(height,n,x,y,step,0,frame),dy=materialSlope(height,n,x,y,0,step,frame);let c=Array.from(b.color.subarray(i*3,i*3+3));
    if(s.op==='iridescent')c=thinFilm(c,h,dx*cfg.slopeStrength,dy*cfg.slopeStrength,s.frequency??.5,cfg);
    else{const lx=Math.cos((s.light??.25)*6.283),ly=Math.sin((s.light??.25)*6.283),light=clamp((dx*cfg.slopeStrength*lx+dy*cfg.slopeStrength*ly+cfg.lightElevation)/Math.sqrt(1+(dx*cfg.slopeStrength)**2+(dy*cfg.slopeStrength)**2));c=c.map(v=>v*(cfg.ambient+light*cfg.diffuse)+Math.pow(light,cfg.shininess)*cfg.specular);}
    color.set(c,i*3);
   }
  }else color=postprocess(b.color,n,[s],seed+index*997,ctx);
  const weight=['glaze','relief','iridescent'].includes(s.op)?s.amount??1:1;
  if(mask||weight!==1)for(let i=0;i<n*n;i++){const t=clamp((mask?.[i]??1)*weight);for(let c=0;c<3;c++)color[i*3+c]=b.color[i*3+c]*(1-t)+color[i*3+c]*t;}
  b={...b,color};for(const k of ['luminance','edge','distance'])delete b[k];if(demands)b=projectBundle(b,demands[index+1]);
 }
 return b;
}
function imageChannel(b,k){
 if(b[k])return b[k];if(k==='luminance'||k==='density'){const a=new Float32Array(b.n*b.n);for(let i=0;i<a.length;i++)a[i]=b.color[i*3]*.2126+b.color[i*3+1]*.7152+b.color[i*3+2]*.0722;return a;}
 return bundleChannel(stageBundle(b),k);
}

function stageBundle(b){
 const out={...b},n=b.n,lazy=(key,fn)=>{if(!(key in out))Object.defineProperty(out,key,{configurable:true,get(){const value=fn();Object.defineProperty(out,key,{value,writable:true,enumerable:true,configurable:true});return value;}});};
 lazy('height',()=>imageChannel(b,'luminance'));lazy('coverage',()=>new Float32Array(n*n).fill(1));lazy('density',()=>imageChannel(b,'luminance'));lazy('chemA',()=>new Float32Array(n*n).fill(1));lazy('chemB',()=>new Float32Array(n*n));
 let vectors;const velocity=()=>{if(vectors)return vectors;const u=new Float32Array(n*n),v=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;u[i]=(sample(out.height,n,x,y+n/420)-sample(out.height,n,x,y-n/420))*15;v[i]=-(sample(out.height,n,x+n/420,y)-sample(out.height,n,x-n/420,y))*15;}return vectors={u,v};};lazy('u',()=>velocity().u);lazy('v',()=>velocity().v);return out;
}
