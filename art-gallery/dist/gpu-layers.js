import {context} from './fields.js?v=terrace-levels-1';
import {rng} from './genetics.js?v=terrace-levels-1';
import {particleLayer} from './gpu-particles.js?v=terrace-levels-1';
import {gpuRun} from './gpu.js?v=terrace-levels-1';
import {textureField} from './gpu-resident.js?v=terrace-levels-1';
import {gpuShade,gpuPostprocess} from './gpu-rendering.js?v=terrace-levels-1';
import {textureSymmetry} from './gpu-spatial.js?v=terrace-levels-1';
const composite=`uniform sampler2D previous,layer,maskMap;uniform float size,opacity,hasMask,blendMode,compositionMode;uniform vec4 composition;uniform vec2 compositionExtra;
void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec2 uv=vec2(q)/size;vec4 a=at(previous,q),b=at(layer,q);float m=hasMask>.5?.12+.88*sampleClamped(maskMap,uv*float(textureSize(maskMap,0).x)).r:1.;
if(compositionMode>=0.){vec2 delta=uv-composition.xy;float d=length(delta);if(compositionMode==1.)d=abs(dot(delta,vec2(cos(compositionExtra.x),sin(compositionExtra.x))));if(compositionMode==2.)d=min(d,min(length(uv-(1.-composition.xy))*.8,length(uv-.5)*1.4));float c=1./(1.+exp((d-composition.z)/composition.w));if(compositionMode==3.)c=1.-c;m*=1.-compositionExtra.y+compositionExtra.y*c;}
float alpha=b.a*opacity*m;vec3 mixed=b.rgb;if(blendMode==1.)mixed=1.-(1.-a.rgb)*(1.-b.rgb);else if(blendMode==2.)mixed=a.rgb*b.rgb;else if(blendMode==3.)mixed=abs(a.rgb-b.rgb);else if(blendMode==4.)mixed=(1.-2.*b.rgb)*a.rgb*a.rgb+2.*b.rgb*a.rgb;result=vec4(a.rgb*(1.-alpha)+mixed*alpha,1.-(1.-a.a)*(1.-alpha));}`;
const heightAdd=`uniform sampler2D previous,field;uniform float opacity;void main(){ivec2 q=ivec2(gl_FragCoord.xy);result=vec4(at(previous,q).r+at(field,q).r*opacity,0,0,0);}`;
const divide=`uniform sampler2D source;uniform float total;void main(){result=at(source,ivec2(gl_FragCoord.xy))/total;}`;
function clear(gpu,n){const t=gpu.texture(n);gpu.draw('void main(){result=vec4(0);}',t);return t;}
function releaseExcept(gpu,keep,external=new Set()){for(const t of [...gpu.targets])if(!external.has(t)&&!keep.includes(t))gpu.free(t);}
export function gpuLayers(g,n,onProgress,channels,options,ctx,field,getFlow,colors,geometryModel,simulationField){
 if(n<192||ctx.n<192||g.effects.some(e=>!['bloom','soften','directional','chromatic','vignette','grain'].includes(e.op)))return null;
 return gpuRun('layerPipeline',gpu=>{
  if(g.layers.some(l=>['filaments','stipple'].includes(l.treatment))&&!gpu.gl.getExtension('EXT_float_blend'))return null;const external=new Set(gpu.targets),resident=!!options.residentBundle,random=rng(g.seed);
  let image=clear(gpu,n),height=(resident||channels&&options.nativeResolution)?clear(gpu,ctx.n):null,total=0;
  for(let i=0;i<g.layers.length;i++){
   const l=g.layers[i];onProgress(`Rendering layer ${i+1} of ${g.layers.length}`);
   const f=textureField(gpu,l.field,ctx,field,getFlow,geometryModel,simulationField),mask=l.mask?textureSymmetry(gpu,textureField(gpu,l.mask,ctx,field,getFlow,geometryModel,simulationField),l.symmetry):null;
   const raw=['filaments','stipple'].includes(l.treatment)?particleLayer(gpu,f,ctx.n,n,l,colors[l.palette],random,l.treatment==='filaments'?getFlow(l.flow,ctx):null,{...options,particleValues:field(l.field,context(192))}):gpuShade(f,ctx.n,n,l,colors[l.palette],i===0,options.nativeResolution,true);
   if(!raw)throw new Error('Resident layer unavailable');
   const layer=textureSymmetry(gpu,raw,l.symmetry,colors[(l.palette+(l.symmetry?.paletteOffset??1))%colors.length]);
   const out=gpu.texture(n),c=g.composition;
   gpu.draw(composite,out,{previous:image,layer,maskMap:mask??f},{size:n,opacity:l.opacity,hasMask:mask?1:0,blendMode:i===0?0:Math.max(0,['normal','screen','multiply','difference','softlight'].indexOf(l.blend)),compositionMode:c?Math.max(0,['island','diagonal','clusters','void'].indexOf(c.mode)):-1,composition:c?[c.x,c.y,c.radius,c.softness]:[0,0,1,1],compositionExtra:c?[c.angle??0,c.strength]:[0,0]});image=out;
   if(height){const h=textureSymmetry(gpu,f,l.symmetry),next=gpu.scalar(ctx.n);gpu.draw(heightAdd,next,{previous:height,field:h},{opacity:l.opacity});height=next;total+=l.opacity;}
   releaseExcept(gpu,[image,height],external);if(options.nativeResolution)ctx.cache.clear();
  }
  onProgress('Applying image-wide effects');
  // Coverage is a geometric channel: image effects must not blur or recolor it.
  let coverage;
  if(resident||channels){coverage=gpu.scalar(n);gpu.draw('uniform sampler2D source;void main(){result=vec4(at(source,ivec2(gl_FragCoord.xy)).a,0,0,0);}',coverage,{source:image});coverage=textureSymmetry(gpu,coverage,g.symmetry);if(!resident)coverage=gpu.read(coverage,1);}

  const post=gpuPostprocess(image,n,g.effects,true,g.seed);if(!post)throw new Error('Resident effects unavailable');
  const final=textureSymmetry(gpu,post,g.symmetry,colors[(g.symmetry?.paletteOffset??1)%colors.length]);
  if(resident){const color=gpu.texture(n,null,true);gpu.draw('uniform sampler2D source;void main(){result=vec4(clamp(at(source,ivec2(gl_FragCoord.xy)).rgb,0.,1.),1.);}',color,{source:final});const h=gpu.scalar(ctx.n);gpu.draw(divide,h,{source:height},{total:total||1});releaseExcept(gpu,[color,h,coverage],external);return {color,height:h,coverage,context:ctx};}
  const out=gpu.readBytes(final);
  if(channels){channels.context=ctx;channels.coverage=coverage;if(height){const h=gpu.texture(n);gpu.draw(divide,h,{source:height},{total:total||1});channels.height=gpu.read(textureSymmetry(gpu,h,g.symmetry),1);}}
  return out;
 });
}
