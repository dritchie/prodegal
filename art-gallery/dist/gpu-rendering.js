import {retainedTexture,retainTexture,previewRetentionEnabled} from './gpu-preview-cache.js?v=warp-distance-1';
import {operationSettings,hybridSettings,structuralSettings} from './operation-settings.js';
import {grainValues} from './resolution.js?v=warp-distance-1';
import {rng} from './genetics.js?v=warp-distance-1';
import {gpuRun} from './gpu.js?v=warp-distance-1';
// Share edge behavior with materialSlope and with pipeline lighting.
export const normalShader=`
uniform float frameNormals;
vec2 materialSlope(sampler2D src,vec2 p,float delta){
 vec2 d=vec2(delta,0.);
 if(frameNormals<.5 || (all(greaterThanEqual(p,vec2(delta))) && all(lessThanEqual(p,vec2(textureSize(src,0))-1.-delta))))
  return vec2(sampleGrid(src,p+d).r-sampleGrid(src,p-d).r,sampleGrid(src,p+d.yx).r-sampleGrid(src,p-d.yx).r);
 vec2 lo=max(vec2(0),p-delta),hi=min(vec2(textureSize(src,0))-1.,p+delta);
 vec2 diff=vec2(sampleGrid(src,vec2(hi.x,p.y)).r-sampleGrid(src,vec2(lo.x,p.y)).r,
                sampleGrid(src,vec2(p.x,hi.y)).r-sampleGrid(src,vec2(p.x,lo.y)).r);
 return diff*(2.*delta/max(hi-lo,vec2(1e-6)));
}`;
const shade=normalShader+`uniform float lineFrequency,lineWidth,lineSharpness,hatchSlope,baseCoverage,slopeStrength,lightElevation,ambient,diffuse,specular,shininess,refractiveIndex,baseThickness,thicknessRange,baseAbsorption,concentrationScale;uniform sampler2D field;uniform vec3 c0,c1,c2,c3,c4;uniform float size,frequency,lightAngle,treatment,firstLayer,nativeScale;
vec3 color(float v){float t=clamp(v,0.,1.)*3.999;int i=int(floor(t));vec3 a=i==0?c0:i==1?c1:i==2?c2:c3,b=i==0?c1:i==1?c2:i==2?c3:c4;return mix(a,b,fract(t));}
void main(){vec2 xy=floor(gl_FragCoord.xy),p=xy/size*float(textureSize(field,0).x);float fn=float(textureSize(field,0).x),v=sampleClamped(field,p).r,a=1.,freq=lineFrequency;vec3 col=color(v);
if(treatment==1.){float wave=abs(sin(v*freq*3.141592653589793)),edge=clamp((lineWidth-wave)*lineSharpness,0.,1.);a=edge;col=color(.3+v*.7);if(firstLayer>.5){a=1.;col=c0*(1.-edge)+col*edge;}}
if(treatment==2.){float edge=clamp((lineWidth-abs(sin((v*freq+xy.x/size*hatchSlope)*3.141592653589793)))*lineSharpness,0.,1.);col=color(.1+edge*.85);a=baseCoverage+edge*(1.-baseCoverage);}
float step=(treatment==3.||treatment==4.)?fn/192.:1.;vec2 grad=materialSlope(field,p,step);
if(treatment==3.){vec2 d=grad*slopeStrength;float light=clamp((dot(d,vec2(cos(lightAngle*6.283),sin(lightAngle*6.283)))+lightElevation)/sqrt(dot(d,d)+1.),0.,1.);col=col*(ambient+light*diffuse)+pow(light,shininess)*specular;}
if(treatment==4.){vec2 d=grad*slopeStrength;float co=1./sqrt(1.+dot(d,d)),inside=sqrt(1.-(1.-co*co)/(refractiveIndex*refractiveIndex)),thickness=baseThickness+v*thicknessRange,fresnel=.04+.96*pow(1.-co,5.);vec3 interference=.5+.5*cos(4.*3.141592653589793*refractiveIndex*thickness*inside/vec3(650,510,440));col=clamp(col*(.35+.45*co)+(.15+.55*interference)*(.35+fresnel*.65),0.,1.);}
if(treatment==5.)col=exp(-(1.-col)*(baseAbsorption+v*concentrationScale))*(.65+.35*col);
result=vec4(col,a);}`;
export function gpuShade(f,fn,n,l,p,first,nativeResolution,resident=false){if(n<192||['filaments','stipple'].includes(l.treatment))return null;return gpuRun('shade',gpu=>{
 const key=previewRetentionEnabled()?JSON.stringify(['shade',fn,n,l.field,l.treatment,l.normalBoundary,operationSettings(l),l.frequency,l.light,p,l.treatment==='contours'?first:false,!!nativeResolution]):null,cacheable=previewRetentionEnabled()&&resident&&l.field&&!/"op":"(?:channel|vectorChannel)"/.test(JSON.stringify(l.field)),hit=cacheable?retainedTexture(gpu,key):null;if(hit)return hit;const input=gpu.upload(f,fn),out=gpu.texture(n);gpu.draw(shade,out,{field:input},{...operationSettings(l),frameNormals:l.normalBoundary==='frame'?1:0,size:n,frequency:l.frequency,lightAngle:l.light,treatment:Math.max(0,['wash','contours','ink','relief','iridescent','glaze'].indexOf(l.treatment)),firstLayer:first?1:0,nativeScale:nativeResolution?fn/192:1,c0:p[0],c1:p[1],c2:p[2],c3:p[3],c4:p[4]});
 if(resident){if(cacheable)retainTexture(gpu,key,out);return out;}const data=gpu.read(out),rgb=new Float32Array(n*n*3),alpha=new Float32Array(n*n);for(let i=0;i<n*n;i++){for(let c=0;c<3;c++)rgb[i*3+c]=data[i*4+c];alpha[i]=data[i*4+3];}return {rgb,alpha};
});}
const blurShader=`uniform sampler2D inputMap;uniform vec2 direction;uniform float radius;void main(){ivec2 p=ivec2(gl_FragCoord.xy),n=textureSize(inputMap,0);vec4 sum=vec4(0);for(int k=-64;k<=64;k++){if(abs(k)>int(radius))continue;sum+=texelFetch(inputMap,clamp(p+ivec2(direction)*k,ivec2(0),n-1),0);}result=sum/(radius*2.+1.);}`;
function blur(gpu,input,n,radius){const r=Math.max(1,Math.floor(radius));if(r>64)throw new Error('Unsupported blur radius');const temp=gpu.texture(n),out=gpu.texture(n);gpu.draw(blurShader,temp,{inputMap:input},{direction:[1,0],radius:r});gpu.draw(blurShader,out,{inputMap:temp},{direction:[0,1],radius:r});gpu.free(temp);return out;}
export function gpuBlur(src,n,radius){if(n<192||Math.floor(radius)>64)return null;return gpuRun('blur',gpu=>gpu.read(blur(gpu,gpu.upload(src,n,3),n,radius),3));}
const bright=`uniform float threshold,highlightGain;uniform sampler2D inputMap;void main(){result=max(vec4(0),at(inputMap,ivec2(gl_FragCoord.xy))-threshold)*highlightGain;}`;
const effectShader=`uniform sampler2D inputMap,soft,grainMap;uniform float mode,amount,angle,size,intensity,blendAmount,blurLength,channelShift,centerX,centerY,falloff;void main(){ivec2 p=ivec2(gl_FragCoord.xy),nn=textureSize(inputMap,0);vec3 c=at(inputMap,p).rgb;
if(mode==0.)c=1.-(1.-clamp(c,0.,1.))*exp(-at(soft,p).rgb*intensity);
else if(mode==1.)c=c*(1.-blendAmount)+at(soft,p).rgb*blendAmount;
else if(mode==2.){vec2 d=vec2(cos(angle*6.283),sin(angle*6.283));float len=size*blurLength;vec3 sum=vec3(0);for(int k=-4;k<=4;k++){vec2 q=clamp(vec2(p)+d*float(k)*len/4.,vec2(0),vec2(nn-1));sum+=sampleGrid(inputMap,q).rgb;}c=c*(1.-blendAmount)+sum/9.*blendAmount;}
else if(mode==3.){float shift=size*channelShift;c.r=sampleGrid(inputMap,vec2(min(float(nn.x-1),float(p.x)+shift),p.y)).r;c.b=sampleGrid(inputMap,vec2(max(0.,float(p.x)-shift),p.y)).b;}
else if(mode==4.){vec2 d=vec2(p)/size-vec2(centerX,centerY);c*=1.-dot(d,d)*amount*falloff;}
else if(mode==5.)c+=at(grainMap,p).rrr;
result=vec4(c,at(inputMap,p).a);}`;
export function gpuPostprocess(input,n,effects,resident=false,seed=0,cacheIdentity=null){effects=effects.map(e=>e.op==='chromaticDispersion'?{...e,op:'chromatic'}:e);if(effects.some(e=>e.guide&&!e._orientation))return null;if(effects.some(e=>['bloom','soften'].includes(e.op)&&n*Math.max(operationSettings(e).blurRadius,operationSettings(e).secondaryRadius)>64))return null;if((n<192&&!resident)||(!resident&&!effects.some(e=>['bloom','soften','directional'].includes(e.op)))||effects.some(e=>!['bloom','soften','directional','chromatic','vignette',...(resident?['grain']:[])].includes(e.op)))return null;return gpuRun('postprocess',gpu=>{
 const random=rng(seed+873);let a=gpu.upload(input,n,3);for(const [index,e] of effects.entries()){const cacheKey=cacheIdentity&&!effects.slice(0,index+1).some(x=>x.op==='grain'||x._orientation)?JSON.stringify([cacheIdentity,effects.slice(0,index+1)]):null,hit=cacheKey?retainedTexture(gpu,cacheKey):null;if(hit){a=hit;continue;}const cfg=operationSettings(e);let soft=a;if(e.op==='bloom'){const b=gpu.texture(n);gpu.draw(bright,b,{inputMap:a},cfg);const first=blur(gpu,b,n,n*cfg.blurRadius);gpu.free(b);soft=blur(gpu,first,n,n*cfg.secondaryRadius);gpu.free(first);}else if(e.op==='soften'){const first=blur(gpu,a,n,n*cfg.blurRadius);soft=blur(gpu,first,n,n*cfg.secondaryRadius);gpu.free(first);}
 let grainMap=a;if(e.op==='grain'){const noise=grainValues(n,e.seed===undefined?random:rng(e.seed+873),e.amount);grainMap=gpu.upload(noise,n);}
 let out=gpu.texture(n);gpu.draw(effectShader,out,{inputMap:a,soft,grainMap},{...cfg,mode:['bloom','soften','directional','chromatic','vignette','grain'].indexOf(e.op),amount:e.amount,angle:e.angle??0,size:n});if(e._orientation){const guide=gpu.upload(e._orientation,n),next=gpu.texture(n);gpu.draw('uniform sampler2D source,guide;uniform float size,distance;void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec2 p=vec2(q);float angle=at(guide,q).r*6.283;vec2 d=vec2(cos(angle),sin(angle))*size*distance;result=vec4((at(source,q).rgb+sampleGrid(source,p+d).rgb+sampleGrid(source,p-d).rgb)/3.,at(source,q).a);}',next,{source:out,guide},{size:n,distance:e.samplingDistance??.0125});gpu.free(out);out=next;}if(grainMap!==a)gpu.free(grainMap);if(soft!==a)gpu.free(soft);gpu.free(a);a=out;if(cacheKey)retainTexture(gpu,cacheKey,a);}
 return resident?a:gpu.read(a,3);
});}

export {blur as textureBlur};
