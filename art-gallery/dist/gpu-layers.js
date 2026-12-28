import {legacyPlan,maskInputs,stageOffset} from './image-graph.js';
import {previewRetentionEnabled} from './gpu-preview-cache.js?v=warp-distance-1';
import {rgbColors} from './color-harmony.js';
import {textureImagePipeline,textureComponent,textureResize,pipelineSupported} from './gpu-pipeline.js?v=warp-distance-1';
import {context,particleField} from './fields.js?v=warp-distance-1';
import {rng} from './genetics.js?v=warp-distance-1';
import {particleLayer} from './gpu-particles.js?v=warp-distance-1';
import {gpuRun} from './gpu.js?v=warp-distance-1';
import {textureField} from './gpu-resident.js?v=warp-distance-1';
import {gpuShade,gpuPostprocess} from './gpu-rendering.js?v=warp-distance-1';
import {textureSymmetry} from './gpu-spatial.js?v=warp-distance-1';
const composite=`uniform sampler2D previous,layer,maskMap;uniform float size,opacity,hasMask,backStraight,frontPremul,blendMode,compositionMode;uniform vec4 composition;uniform vec2 compositionExtra;
void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec2 uv=vec2(q)/size;vec4 a=at(previous,q),b=at(layer,q);if(backStraight>.5)a.rgb*=a.a;
if(frontPremul>.5)b.rgb=b.a>0.?b.rgb/b.a:vec3(0.);
float raw=sampleClamped(maskMap,uv*float(textureSize(maskMap,0).x)).r;
float m=hasMask>1.5?.12+.88*raw:hasMask>.5?clamp(raw,0.,1.):1.;
if(compositionMode>=0.){vec2 delta=uv-composition.xy;float d=length(delta);if(compositionMode==1.)d=abs(dot(delta,vec2(cos(compositionExtra.x),sin(compositionExtra.x))));if(compositionMode==2.)d=min(d,min(length(uv-(1.-composition.xy))*.8,length(uv-.5)*1.4));float c=composition.w==0.?step(d,composition.z):1./(1.+exp((d-composition.z)/composition.w));if(compositionMode==3.)c=1.-c;m*=1.-compositionExtra.y+compositionExtra.y*c;}
float alpha=b.a*opacity*m;vec3 mixed=b.rgb;if(blendMode==1.)mixed=1.-(1.-a.rgb)*(1.-b.rgb);else if(blendMode==2.)mixed=a.rgb*b.rgb;else if(blendMode==3.)mixed=abs(a.rgb-b.rgb);else if(blendMode==4.)mixed=(1.-2.*b.rgb)*a.rgb*a.rgb+2.*b.rgb*a.rgb;result=vec4(a.rgb*(1.-alpha)+mixed*alpha,1.-(1.-a.a)*(1.-alpha));}`;
const heightAdd=`uniform sampler2D previous,field;uniform float opacity;void main(){ivec2 q=ivec2(gl_FragCoord.xy);result=vec4(at(previous,q).r+at(field,q).r*opacity,0,0,0);}`;
const divide=`uniform sampler2D source;uniform float total;void main(){result=at(source,ivec2(gl_FragCoord.xy))/total;}`;
function clear(gpu,n){const t=gpu.texture(n);gpu.draw('void main(){result=vec4(0);}',t);return t;}
function releaseExcept(gpu,keep,external=new Set()){for(const t of [...gpu.targets])if(!external.has(t)&&!keep.includes(t))gpu.free(t);}
export function gpuLayers(g,n,onProgress,channels,options,ctx,field,getFlow,colors,geometryModel,simulationField){
 const plan=g.images??legacyPlan(g);
 if(!pipelineSupported(g.effects,n)||!pipelineSupported(g.pipeline,n)||plan.some(l=>!pipelineSupported(l.pipeline,n))||n<192||ctx.n<192||g.effects.some(e=>!['bloom','soften','directional','chromatic','chromaticDispersion','vignette','grain'].includes(e.op)))return null;
 return gpuRun('layerPipeline',gpu=>{
  if(plan.some(l=>['filaments','stipple'].includes(l.treatment))&&!gpu.gl.getExtension('EXT_float_blend'))return null;const external=new Set(gpu.targets),resident=!!options.residentBundle,random=rng(g.renderSeed??g.seed);
  const needHeight=resident||g.pipeline?.length||channels||plan.some(l=>l.pipeline?.length);
  const empty=clear(gpu,n),zero=needHeight?clear(gpu,ctx.n):null;
  const values=[],uses=plan.map(()=>0);
  for(const node of plan)if(node.kind==='stage')uses[node.input]++;else if(node.kind==='composite'){
   if(node.background>=0)uses[node.background]++;
   uses[node.foreground]++;
  }
  function take(i){
   if(i<0)return {image:empty,height:zero,total:0,premul:true};
   const value=values[i];
   if(!--uses[i])values[i]=null;
   return value;
  }
  function scalar(input){return textureField(gpu,input,ctx,field,getFlow,geometryModel,simulationField);}
  function paint(l){
   // Particle colors sample a fixed 192px field. Only build the output-size
   // field when a height consumer actually needs it.
   const particle=['filaments','stipple'].includes(l.treatment),f=!particle||needHeight?scalar(l.field):null;
   let raw=particle?particleLayer(gpu,f,ctx.n,n,l,(l.colors?rgbColors(l.colors):colors[l.palette]),l.patternSeed===undefined?random:rng(l.patternSeed),l.treatment==='filaments'?getFlow(l.flow,ctx):null,{...options,particleValues:particleField(l.field,ctx)}):gpuShade(f,ctx.n,n,l,(l.colors?rgbColors(l.colors):colors[l.palette]),!!l.firstContour,options.nativeResolution,true);
   if(!raw)throw new Error('Resident layer unavailable');
   // Defer RGB premultiplication to the fused Composite, never alpha twice.
   if(l.treatment==='applyPalette'&&l.alpha!==undefined){const map=textureField(gpu,typeof l.alpha==='number'?{op:'constant',value:l.alpha}:l.alpha,ctx,field,getFlow,geometryModel,simulationField),next=gpu.texture(n);gpu.draw('uniform sampler2D source,alphaMap;uniform float size;void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec4 c=at(source,q);float a=clamp(sampleClamped(alphaMap,vec2(q)/size*float(textureSize(alphaMap,0).x)).r,0.,1.);result=vec4(c.rgb,c.a*a);}',next,{source:raw,alphaMap:map},{size:n});raw=next;}
   let layerField=f;if(l.pipeline?.length){const staged=textureImagePipeline(gpu,{n,color:raw,height:textureResize(gpu,f,n),coverage:textureComponent(gpu,raw,'a')},l.pipeline,g.renderSeed??g.seed,{...ctx,previewPipelineKey:JSON.stringify(['layerPipeline',ctx.n,!!options.nativeResolution,g.seed,g.renderSeed,{...l,pipeline:undefined}])});const joined=gpu.texture(n);gpu.draw('uniform sampler2D color,coverage;void main(){ivec2 q=ivec2(gl_FragCoord.xy);result=vec4(at(color,q).rgb,at(coverage,q).r);}',joined,{color:staged.color,coverage:staged.coverage});raw=joined;layerField=textureResize(gpu,staged.height,ctx.n);}
   const layer=textureSymmetry(gpu,raw,l.symmetry,step=>colors[(l.palette+(step.paletteOffset??1))%colors.length]);
   return {image:layer,height:needHeight?textureSymmetry(gpu,layerField,l.symmetry):null,total:1};
  }
  function stage(source,l,seed){
   const staged=textureImagePipeline(gpu,{n,color:source.image,height:textureResize(gpu,source.height,n),coverage:textureComponent(gpu,source.image,'a')},l.pipeline,seed,ctx);
   const image=gpu.texture(n);
   gpu.draw('uniform sampler2D color,coverage;void main(){ivec2 q=ivec2(gl_FragCoord.xy);result=vec4(at(color,q).rgb,at(coverage,q).r);}',image,{color:staged.color,coverage:staged.coverage});
   return {...source,image,height:textureResize(gpu,staged.height,ctx.n)};
  }
  function combine(l){
   const a=take(l.background),b=take(l.foreground);
   const {mask,legacyMask,maskSymmetry,composition:c}=maskInputs(l);
   const map=mask.op==='constant'&&mask.value===1?null:textureSymmetry(gpu,scalar(mask),maskSymmetry);
   let image=gpu.texture(n),height=null;
   gpu.draw(composite,image,{previous:a.image,layer:b.image,maskMap:map??empty},{
    size:n,opacity:l.opacity,hasMask:map?(legacyMask?2:1):0,
    backStraight:a.premul?0:1,frontPremul:b.premul?1:0,
    blendMode:['normal','screen','multiply','difference','softlight'].indexOf(l.blend),
    compositionMode:c?['island','diagonal','clusters','void'].indexOf(c.mode):-1,
    composition:c?[c.x??.5,c.y??.5,c.radius??.3,c.softness??.1]:[0,0,1,1],
    compositionExtra:c?[c.angle??0,c.strength??1]:[0,0]
   });
   if(needHeight){
    height=gpu.scalar(ctx.n);
    gpu.draw(heightAdd,height,{previous:a.height,field:b.height},{opacity:l.opacity});
   }
   if(l.pipeline?.length)({image,height}=stage({image,height},l,g.renderSeed??g.seed));
   return {image:textureSymmetry(gpu,image,l.symmetry),height:height?textureSymmetry(gpu,height,l.symmetry):null,
    total:a.total+l.opacity*b.total,premul:true};
  }
  for(const [i,node] of plan.entries()){
   onProgress(`Rendering image operation ${i+1} of ${plan.length}`);
   let result;
   if(node.kind==='solid'){
    const image=gpu.texture(n);
    gpu.draw('uniform vec3 rgb;void main(){result=vec4(rgb,1.);}',image,{},{rgb:node.color});
    result={image,height:zero,total:0};
   }else if(node.kind==='paint')result=paint(node);
   else if(node.kind==='stage')result=stage(take(node.input),node,(g.renderSeed??g.seed)+997*stageOffset(plan,node));
   else result=combine(node);
   values.push(result);
   releaseExcept(gpu,[zero,empty,...values.flatMap(v=>v?[v.image,v.height]:[])],external);
   if(options.nativeResolution){ctx.cache.clear();ctx.artworks?.clear();}
  }
  let {image,height,total,premul}=values.at(-1);
  if(!premul){
   const out=gpu.texture(n);
   gpu.draw('uniform sampler2D source;void main(){vec4 c=at(source,ivec2(gl_FragCoord.xy));result=vec4(c.rgb*c.a,c.a);}',out,{source:image});
   image=out;
  }
  onProgress('Applying image-wide effects');
  // Coverage is a geometric channel: image effects must not blur or recolor it.
  let coverage;
  if(resident&&(!options.requestedFields||options.requestedFields.has('coverage'))||channels||g.pipeline?.length){coverage=gpu.scalar(n);gpu.draw('uniform sampler2D source;void main(){result=vec4(at(source,ivec2(gl_FragCoord.xy)).a,0,0,0);}',coverage,{source:image});coverage=textureSymmetry(gpu,coverage,g.symmetry);}

  const effectKey=previewRetentionEnabled()?JSON.stringify(['effects',n,ctx.n,!!options.nativeResolution,g.seed,g.renderSeed,plan]):null;
  const post=gpuPostprocess(image,n,g.effects.map(e=>e.guide?{...e,_orientation:textureField(gpu,e.guide,{...ctx,n,cache:new Map()},field,getFlow,geometryModel,simulationField)}:e),true,g.renderSeed??g.seed,effectKey);if(!post)throw new Error('Resident effects unavailable');
  let final=textureSymmetry(gpu,post,g.symmetry,step=>colors[(step.paletteOffset??1)%colors.length]);
  let finalHeight=null;if(height){finalHeight=gpu.scalar(ctx.n);gpu.draw(divide,finalHeight,{source:height},{total:total||1});}
  if(g.pipeline?.length){const staged=textureImagePipeline(gpu,{n,color:final,height:textureResize(gpu,textureSymmetry(gpu,finalHeight,g.symmetry),n),coverage},g.pipeline,g.renderSeed??g.seed,{...ctx,previewPipelineKey:JSON.stringify(['imagePipeline',ctx.n,!!options.nativeResolution,{...g,pipeline:undefined}])});final=staged.color;finalHeight=staged.height;coverage=staged.coverage;}
  if(resident){const color=gpu.texture(n,null,true);gpu.draw('uniform sampler2D source;void main(){result=vec4(clamp(at(source,ivec2(gl_FragCoord.xy)).rgb,0.,1.),1.);}',color,{source:final});releaseExcept(gpu,[color,finalHeight,coverage],external);return {color,height:finalHeight,coverage,context:ctx,heightMapped:!!g.pipeline?.length};}
  const out=gpu.readBytes(final);
  if(channels){channels.context=ctx;channels.coverage=gpu.read(coverage,1);if(finalHeight)channels.height=gpu.read(g.pipeline?.length?finalHeight:textureSymmetry(gpu,finalHeight,g.symmetry),1);}
  return out;
 });
}
