import {retainedTexture,retainTexture,previewRetentionEnabled} from './gpu-preview-cache.js?v=gallery-reuse-1';
import {rgbColors} from './color-harmony.js';
import {textureImagePipeline,textureComponent,textureResize,pipelineSupported} from './gpu-pipeline.js?v=gallery-reuse-1';
import {context,particleField} from './fields.js?v=gallery-reuse-1';
import {rng} from './genetics.js?v=gallery-reuse-1';
import {particleLayer} from './gpu-particles.js?v=gallery-reuse-1';
import {gpuRun} from './gpu.js?v=gallery-reuse-1';
import {textureField} from './gpu-resident.js?v=gallery-reuse-1';
import {gpuShade,gpuPostprocess} from './gpu-rendering.js?v=gallery-reuse-1';
import {textureSymmetry} from './gpu-spatial.js?v=gallery-reuse-1';
const composite=`uniform sampler2D previous,layer,maskMap;uniform float size,opacity,hasMask,blendMode,compositionMode;uniform vec4 composition;uniform vec2 compositionExtra;
void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec2 uv=vec2(q)/size;vec4 a=at(previous,q),b=at(layer,q);float m=hasMask>.5?.12+.88*sampleClamped(maskMap,uv*float(textureSize(maskMap,0).x)).r:1.;
if(compositionMode>=0.){vec2 delta=uv-composition.xy;float d=length(delta);if(compositionMode==1.)d=abs(dot(delta,vec2(cos(compositionExtra.x),sin(compositionExtra.x))));if(compositionMode==2.)d=min(d,min(length(uv-(1.-composition.xy))*.8,length(uv-.5)*1.4));float c=1./(1.+exp((d-composition.z)/composition.w));if(compositionMode==3.)c=1.-c;m*=1.-compositionExtra.y+compositionExtra.y*c;}
float alpha=b.a*opacity*m;vec3 mixed=b.rgb;if(blendMode==1.)mixed=1.-(1.-a.rgb)*(1.-b.rgb);else if(blendMode==2.)mixed=a.rgb*b.rgb;else if(blendMode==3.)mixed=abs(a.rgb-b.rgb);else if(blendMode==4.)mixed=(1.-2.*b.rgb)*a.rgb*a.rgb+2.*b.rgb*a.rgb;result=vec4(a.rgb*(1.-alpha)+mixed*alpha,1.-(1.-a.a)*(1.-alpha));}`;
const heightAdd=`uniform sampler2D previous,field;uniform float opacity;void main(){ivec2 q=ivec2(gl_FragCoord.xy);result=vec4(at(previous,q).r+at(field,q).r*opacity,0,0,0);}`;
const divide=`uniform sampler2D source;uniform float total;void main(){result=at(source,ivec2(gl_FragCoord.xy))/total;}`;
function clear(gpu,n){const t=gpu.texture(n);gpu.draw('void main(){result=vec4(0);}',t);return t;}
function releaseExcept(gpu,keep,external=new Set()){for(const t of [...gpu.targets])if(!external.has(t)&&!keep.includes(t))gpu.free(t);}
export function gpuLayers(g,n,onProgress,channels,options,ctx,field,getFlow,colors,geometryModel,simulationField){
 if(!pipelineSupported(g.effects,n)||!pipelineSupported(g.pipeline,n)||g.layers.some(l=>!pipelineSupported(l.pipeline,n))||n<192||ctx.n<192||g.effects.some(e=>!['bloom','soften','directional','chromatic','chromaticDispersion','vignette','grain'].includes(e.op)))return null;
 return gpuRun('layerPipeline',gpu=>{
  if(g.layers.some(l=>['filaments','stipple'].includes(l.treatment))&&!gpu.gl.getExtension('EXT_float_blend'))return null;const external=new Set(gpu.targets),resident=!!options.residentBundle,random=rng(g.renderSeed??g.seed);
  let image=clear(gpu,n),height=(resident||g.pipeline?.length||channels&&(options.nativeResolution||options.needHeight))?clear(gpu,ctx.n):null,total=0;
  for(let i=0;i<g.layers.length;i++){
   const layerKey=previewRetentionEnabled()?JSON.stringify(['layers',n,ctx.n,!!options.nativeResolution,g.seed,g.renderSeed,g.composition,g.layers.slice(0,i+1)]):null;const cachedImage=!height?retainedTexture(gpu,layerKey):null;if(cachedImage){image=cachedImage;continue;}
   const l=g.layers[i];onProgress(`Rendering layer ${i+1} of ${g.layers.length}`);
   // Particle colors sample a fixed 192px field. Only build the output-size
   // field when a height consumer actually needs it.
   const particle=['filaments','stipple'].includes(l.treatment),f=!particle||height||l.pipeline?.length?textureField(gpu,l.field,ctx,field,getFlow,geometryModel,simulationField):null,mask=l.mask?textureSymmetry(gpu,textureField(gpu,l.mask,ctx,field,getFlow,geometryModel,simulationField),l.symmetry):null;
   let raw=particle?particleLayer(gpu,f,ctx.n,n,l,(l.colors?rgbColors(l.colors):colors[l.palette]),l.patternSeed===undefined?random:rng(l.patternSeed),l.treatment==='filaments'?getFlow(l.flow,ctx):null,{...options,particleValues:particleField(l.field,ctx)}):gpuShade(f,ctx.n,n,l,(l.colors?rgbColors(l.colors):colors[l.palette]),i===0,options.nativeResolution,true);
   if(!raw)throw new Error('Resident layer unavailable');
   // Defer RGB premultiplication to the fused Composite, never alpha twice.
   if(l.treatment==='applyPalette'&&l.alpha!==undefined){const map=textureField(gpu,typeof l.alpha==='number'?{op:'constant',value:l.alpha}:l.alpha,ctx,field,getFlow,geometryModel,simulationField),next=gpu.texture(n);gpu.draw('uniform sampler2D source,alphaMap;uniform float size;void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec4 c=at(source,q);float a=clamp(sampleClamped(alphaMap,vec2(q)/size*float(textureSize(alphaMap,0).x)).r,0.,1.);result=vec4(c.rgb,c.a*a);}',next,{source:raw,alphaMap:map},{size:n});raw=next;}
   let layerField=f;if(l.pipeline?.length){const staged=textureImagePipeline(gpu,{n,color:raw,height:textureResize(gpu,f,n),coverage:textureComponent(gpu,raw,'a')},l.pipeline,g.renderSeed??g.seed,{...ctx,previewPipelineKey:JSON.stringify(['layerPipeline',ctx.n,!!options.nativeResolution,g.seed,g.renderSeed,{...l,pipeline:undefined}])});const joined=gpu.texture(n);gpu.draw('uniform sampler2D color,coverage;void main(){ivec2 q=ivec2(gl_FragCoord.xy);result=vec4(at(color,q).rgb,at(coverage,q).r);}',joined,{color:staged.color,coverage:staged.coverage});raw=joined;layerField=textureResize(gpu,staged.height,ctx.n);}
   const layer=textureSymmetry(gpu,raw,l.symmetry,step=>colors[(l.palette+(step.paletteOffset??1))%colors.length]);
   const out=gpu.texture(n),c=g.composition;
   gpu.draw(composite,out,{previous:image,layer,maskMap:mask??f??raw},{size:n,opacity:l.opacity,hasMask:mask?1:0,blendMode:i===0?0:Math.max(0,['normal','screen','multiply','difference','softlight'].indexOf(l.blend)),compositionMode:c?Math.max(0,['island','diagonal','clusters','void'].indexOf(c.mode)):-1,composition:c?[c.x,c.y,c.radius,c.softness]:[0,0,1,1],compositionExtra:c?[c.angle??0,c.strength]:[0,0]});image=out;retainTexture(gpu,layerKey,image);
   if(height){const h=textureSymmetry(gpu,layerField,l.symmetry),next=gpu.scalar(ctx.n);gpu.draw(heightAdd,next,{previous:height,field:h},{opacity:l.opacity});height=next;total+=l.opacity;}
   releaseExcept(gpu,[image,height],external);if(options.nativeResolution){ctx.cache.clear();ctx.artworks?.clear();}
  }
  onProgress('Applying image-wide effects');
  // Coverage is a geometric channel: image effects must not blur or recolor it.
  let coverage;
  if(resident&&(!options.requestedFields||options.requestedFields.has('coverage'))||channels||g.pipeline?.length){coverage=gpu.scalar(n);gpu.draw('uniform sampler2D source;void main(){result=vec4(at(source,ivec2(gl_FragCoord.xy)).a,0,0,0);}',coverage,{source:image});coverage=textureSymmetry(gpu,coverage,g.symmetry);}

  const effectKey=previewRetentionEnabled()?JSON.stringify(['effects',n,ctx.n,!!options.nativeResolution,g.seed,g.renderSeed,g.composition,g.layers]):null;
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
