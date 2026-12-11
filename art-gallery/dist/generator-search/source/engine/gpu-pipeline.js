import {retainedBundle,retainBundle} from './gpu-preview-cache.js?v=warp-distance-1';
import {operationSettings,hybridSettings,structuralSettings} from './operation-settings.js';
import {mappedJacobian} from './spatial-transforms.js?v=warp-distance-1';
import {normalized,textureField} from './gpu-resident.js?v=warp-distance-1';
import {textureSymmetry,textureVectors} from './gpu-spatial.js?v=warp-distance-1';
import {mapSpace} from './spatial.js?v=warp-distance-1';
import {gpuPostprocess} from './gpu-rendering.js?v=warp-distance-1';
import {textureDeformationPlan,textureDeform,textureDeformVectors,releaseDeformationPlan} from './gpu-deform.js?v=warp-distance-1';
import {context,field,getFlow,simulationField,bindingKey,deformationMap} from './fields.js?v=warp-distance-1';
import {channel as cpuChannel} from './hybrid-renderer.js?v=warp-distance-1';
const effects=['bloom','soften','directional','chromatic','chromaticDispersion','grain','vignette'];
export function pipelineSupported(stages=[],n=420){return stages.every(s=>['deform','transform','glaze','relief','iridescent',...effects].includes(s.op)&&!(s.op==='bloom'&&n*Math.max(operationSettings(s).blurRadius,operationSettings(s).secondaryRadius)>64)&&!(s.op==='soften'&&n*Math.max(operationSettings(s).blurRadius,operationSettings(s).secondaryRadius)>64));}
export function textureCopy(gpu,t){const out=t.scalar?gpu.scalar(t.n):gpu.texture(t.n);gpu.draw('uniform sampler2D source;void main(){result=at(source,ivec2(gl_FragCoord.xy));}',out,{source:t});return out;}
export function textureComponent(gpu,t,c){const out=gpu.scalar(t.n);gpu.draw(`uniform sampler2D source;void main(){result=vec4(at(source,ivec2(gl_FragCoord.xy)).${c},0,0,0);}`,out,{source:t});return out;}
export function textureResize(gpu,t,n){if(t.n===n)return t;const out=t.scalar?gpu.scalar(n):gpu.texture(n);gpu.draw('uniform sampler2D source;uniform float size;void main(){result=sampleClamped(source,floor(gl_FragCoord.xy)/size*float(textureSize(source,0).x));}',out,{source:t},{size:n});return out;}
function constant(gpu,n,value){const t=gpu.scalar(n);gpu.draw('uniform float value;void main(){result=vec4(value,0,0,0);}',t,{}, {value});return t;}
// Local image-stage defaults match the CPU stageBundle, not physical geometry.
export function textureImageChannel(gpu,b,key){if(b[key])return b[key];b.derived??=new Map();if(b.derived.has(key))return b.derived.get(key);let out;const n=b.n;
 if(key==='height'||key==='density')out=textureImageChannel(gpu,b,'luminance');
 else if(['coverage','chemA','chemB'].includes(key))out=constant(gpu,n,key==='chemB'?0:1);
 else if(key==='luminance'){out=gpu.scalar(n);gpu.draw('uniform sampler2D color;void main(){result=vec4(dot(at(color,ivec2(gl_FragCoord.xy)).rgb,vec3(.2126,.7152,.0722)),0,0,0);}',out,{color:b.color});}
 else if(key==='u'||key==='v'){const h=textureImageChannel(gpu,b,'height');out=gpu.scalar(n);gpu.draw(`uniform sampler2D height;uniform float size;void main(){vec2 p=floor(gl_FragCoord.xy),d=${key==='u'?'vec2(0,size/420.)':'vec2(size/420.,0)'};result=vec4((sampleGrid(height,p+d).r-sampleGrid(height,p-d).r)*${key==='u'?'15.':'-15.'},0,0,0);}`,out,{height:h},{size:n});}
 else if(['edge','normalX','normalY','speed','orientation','vorticity'].includes(key)){
  out=gpu.scalar(n);const vector=['speed','orientation','vorticity'].includes(key),textures=vector?{u:textureImageChannel(gpu,b,'u'),v:textureImageChannel(gpu,b,'v')}:{source:textureImageChannel(gpu,b,key==='edge'?'luminance':'height')};
  const expr=key==='speed'?'length(vec2(at(u,q).r,at(v,q).r))':key==='orientation'?'((at(u,q).r==0.&&at(v,q).r==0.?0.:atan(at(v,q).r,at(u,q).r))+3.141592653589793)/6.283185307179586':key==='vorticity'?'(sampleGrid(v,p+dx).r-sampleGrid(v,p-dx).r-sampleGrid(u,p+dy).r+sampleGrid(u,p-dy).r)*.5':key==='edge'?'length(d)':`.5+d.${key==='normalX'?'x':'y'}*5./sqrt(1.+100.*dot(d,d))`;
  gpu.draw(Object.keys(textures).map(k=>`uniform sampler2D ${k};`).join('')+`uniform float size;void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec2 p=vec2(q),dx=vec2(size/420.,0),dy=dx.yx;${vector?'':'vec2 d=vec2(sampleGrid(source,p+dx).r-sampleGrid(source,p-dx).r,sampleGrid(source,p+dy).r-sampleGrid(source,p-dy).r)*.5;'}result=vec4(${expr},0,0,0);}`,out,textures,{size:n});
  if(['edge','speed','vorticity'].includes(key))out=normalized(gpu,out,420);
 }
 else{const needed=key==='edge'?['color']:['speed','orientation','vorticity'].includes(key)?['u','v']:key==='distance'?['density']:key==='normalX'||key==='normalY'?['height']:[];const cpu={n};for(const k of needed){const t=k==='color'?b.color:textureImageChannel(gpu,b,k);cpu[k]=gpu.read(t,k==='color'?3:1);}out=gpu.upload(cpuChannel(cpu,key),n);}
 b.derived.set(key,out);return out;
}
export function textureImagePipeline(gpu,input,stages=[],seed=0,parentContext=null,selfChannel=null){
 let b=input;
 for(const [index,s] of stages.entries()){
  const cacheKey=parentContext?.previewPipelineKey?JSON.stringify([parentContext.previewPipelineKey,input.n,seed,stages.slice(0,index+1)]):null,hit=cacheKey?retainedBundle(gpu,cacheKey):null;if(hit){b=hit;continue;}
  const n=b.n,ctx={...context(n),...(parentContext??{}),n,cache:new Map(),vectorCache:new Map(),bindingKey:(parentContext?.bindingKey??'')+bindingKey(b)},read=new Map(),parentTexture=ctx.resolveTexture;
  const self=k=>selfChannel?selfChannel(b,k):textureImageChannel(gpu,b,k);
  ctx.resolveTexture=(p,k)=>p==='self'?self(k):parentTexture?.(p,k);
  ctx.resolveChannel=(p,k)=>{const key=p+':'+k;if(!read.has(key))read.set(key,gpu.read(ctx.resolveTexture(p,k),1));return read.get(key);};ctx.resolveBundle=p=>({n,u:ctx.resolveChannel(p,'u'),v:ctx.resolveChannel(p,'v')});
  const scalar=expr=>textureField(gpu,expr,ctx,field,getFlow,null,simulationField);
  if(s.op==='deform'||s.op==='transform'){
   const plan=s.op==='deform'?textureDeformationPlan(gpu,n,s.warps,scalar,f=>getFlow(f,ctx),!!b.u&&!!b.v,()=>{const map=deformationMap(s.warps,ctx),values=new Float32Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const j=mappedJacobian(map,(x+.5)/n-.5,(y+.5)/n-.5),i=(y*n+x)*4;values[i]=j.a;values[i+1]=j.b;values[i+2]=j.c;values[i+3]=j.d;}return values;}):null,out={...b,derived:new Map(),structure:undefined};
   const map=t=>plan?textureDeform(gpu,t,plan,s.boundary??'repeat'):textureSymmetry(gpu,t,s.symmetry);
   out.color=map(b.color);for(const k of ['height','coverage','density','chemA','chemB','age','region','thickness','tangent'])if(b[k])out[k]=map(b[k]);
   if(b.u&&b.v)Object.assign(out,plan?textureDeformVectors(gpu,b.u,b.v,plan,s.boundary??'repeat'):textureVectors(gpu,b.u,b.v,s.symmetry,mapSpace));
   if(plan)releaseDeformationPlan(gpu,plan);b=out;if(cacheKey)retainBundle(gpu,cacheKey,b);continue;
  }
  const mask=s.mask?scalar(s.mask):null,material=['glaze','relief','iridescent'].includes(s.op);let color;
  if(material){const height=s.field?scalar(s.field):self('height');color=gpu.texture(n);
   gpu.draw(`uniform sampler2D source,height;uniform float size,mode,frequency,lightAngle,lineFrequency,lineWidth,lineSharpness,hatchSlope,baseCoverage,slopeStrength,lightElevation,ambient,diffuse,specular,shininess,refractiveIndex,baseThickness,thicknessRange,baseAbsorption,concentrationScale;void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec2 p=vec2(q),step=vec2(size/192.,0);float h=at(height,q).r;vec3 c=at(source,q).rgb;
    if(mode==0.)c=exp(-(1.-c)*(baseAbsorption+h*concentrationScale))*(.65+.35*c);
    else{vec2 d=vec2(sampleGrid(height,p+step).r-sampleGrid(height,p-step).r,sampleGrid(height,p+step.yx).r-sampleGrid(height,p-step.yx).r);
     if(mode==1.){d*=slopeStrength;float light=clamp((dot(d,vec2(cos(lightAngle*6.283),sin(lightAngle*6.283)))+lightElevation)/sqrt(1.+dot(d,d)),0.,1.);c=c*(ambient+light*diffuse)+pow(light,shininess)*specular;}
     else{d*=slopeStrength;float co=1./sqrt(1.+dot(d,d)),inside=sqrt(1.-(1.-co*co)/(refractiveIndex*refractiveIndex)),thickness=baseThickness+h*thicknessRange,fresnel=.04+.96*pow(1.-co,5.);vec3 interference=.5+.5*cos(4.*3.141592653589793*refractiveIndex*thickness*inside/vec3(650,510,440));c=clamp(c*(.35+.45*co)+(.15+.55*interference)*(.35+fresnel*.65),0.,1.);}}
    result=vec4(c,at(source,q).a);}`,color,{source:b.color,height},{...operationSettings(s),size:n,mode:['glaze','relief','iridescent'].indexOf(s.op),frequency:s.frequency??.5,lightAngle:s.light??.25});
  }else color=gpuPostprocess(textureCopy(gpu,b.color),n,[s.guide?{...s,_orientation:scalar(s.guide)}:s],true,seed+index*997);
  const amount=material?s.amount??1:1;if(mask||amount!==1){const mixed=gpu.texture(n);gpu.draw('uniform sampler2D source,effect,maskMap;uniform float amount,hasMask;void main(){ivec2 q=ivec2(gl_FragCoord.xy);float t=clamp((hasMask>.5?at(maskMap,q).r:1.)*amount,0.,1.);result=vec4(at(source,q).rgb*(1.-t)+at(effect,q).rgb*t,at(source,q).a);}',mixed,{source:b.color,effect:color,maskMap:mask??color},{amount,hasMask:mask?1:0});gpu.free(color);color=mixed;}
  b={...b,color,derived:new Map()};if(cacheKey)retainBundle(gpu,cacheKey,b);
 }
 return b;
}
