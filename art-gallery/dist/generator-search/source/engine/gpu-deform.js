import {activeCoordinateWarps} from './coordinate-warps.js?v=warp-distance-1';
import {deformationSettings} from './operation-settings.js';
import {spatialSampling,texturePyramid} from './gpu-spatial-transforms.js?v=warp-distance-1';
const types=['twist','bend','taper','pinch','ripple','wave','noise','displace','curl','flow'];
const noise=`
float whash(ivec2 p,uint s){uint h=uint(p.x)*374761393u+uint(p.y)*668265263u+s;h=(h^(h>>13u))*1274126177u;return float(h^(h>>16u))/4294967295.;}
float wnoise(vec2 p,uint s){ivec2 q=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(whash(q,s),whash(q+ivec2(1,0),s),f.x),mix(whash(q+ivec2(0,1),s),whash(q+ivec2(1,1),s),f.x),f.y);}
float wfbm(vec2 p,uint s,vec4 opts){float a=.5,v=0.;for(int k=0;k<int(opts.x);k++){v+=wnoise(p,s+uint(k)*37u)*a;p=p*opts.y+vec2(5.2,1.7);a*=opts.z;}return v;}
vec2 velocity(sampler2D flow,vec2 p){float n=float(textureSize(flow,0).x);return vec2(sampleGrid(flow,(p+.5)*n+vec2(.5,0)).r,sampleGrid(flow,(p+.5)*n+vec2(0,.5)).g)/n;}
float driverAt(sampler2D driver,vec2 p){return sampleGrid(driver,(p+.5)*float(textureSize(driver,0).x)).r;}
vec2 warpPoint(vec2 p,vec4 a,vec4 b,vec4 c,vec4 opts,sampler2D driver,sampler2D flow){
 if(a.x<0.||a.y==0.)return p;float co=cos(b.y),si=sin(b.y);p-=b.zw;vec2 q=vec2(co*p.x+si*p.y,-si*p.x+co*p.y),v=q;float radius=length(q);uint seed=uint(c.x)+uint(c.y)*65536u;
 if(a.x==0.){float t=a.y*8.*exp(-radius*radius*c.z);v=vec2(cos(t)*q.x-sin(t)*q.y,sin(t)*q.x+cos(t)*q.y);}
 else if(a.x==1.)v.x=q.x+a.y*2.*q.y*q.y;
 else if(a.x==2.)v.x=q.x*exp(clamp(a.y*2.*q.y,-2.,2.));
 else if(a.x==3.)v=q*exp(a.y*1.6*exp(-radius*radius*c.z));
 else if(a.x==4.)v=q*(1.+a.y*.55*sin(radius*a.z*6.+b.x));
 else if(a.x==5.)v=q+a.y*.17*vec2(sin(q.y*a.z*6.+b.x),sin(q.x*a.z*6.-b.x));
 else if(a.x==6.)v=q+a.y*.5*(vec2(wfbm(q*a.z+vec2(17,31),seed,opts),wfbm(q*a.z+vec2(53,7),seed+83u,opts))-.5);
 else if(a.x==7.)v=q+a.y*.45*(vec2(driverAt(driver,q),driverAt(driver,q+c.zw))-.5);
 else if(a.x==8.)for(int k=0;k<int(c.z);k++){vec2 d=vec2(driverAt(driver,v+vec2(.008,0))-driverAt(driver,v-vec2(.008,0)),driverAt(driver,v+vec2(0,.008))-driverAt(driver,v-vec2(0,.008)))/.016;v+=a.y*c.w*vec2(d.y,-d.x)/max(1.,length(d));}
 else if(a.x==9.){float dt=a.y*c.w/c.z;for(int k=0;k<int(c.z);k++){vec2 v0=velocity(flow,v),mid=velocity(flow,v-dt*v0*.5);v-=dt*mid;}}
 return clamp(vec2(co*v.x-si*v.y,si*v.x+co*v.y)+b.zw,-8.,8.);
}
`;
function mapShader(count){return noise+Array.from({length:count},(_,i)=>`uniform vec4 wa${i},wb${i},wc${i},wd${i};uniform sampler2D driver${i},flow${i};`).join('')+`vec2 mapped(vec2 p){${Array.from({length:count},(_,i)=>`p=warpPoint(p,wa${i},wb${i},wc${i},wd${i},driver${i},flow${i});`).join('')}return p;}`;}
export function textureCoordinateMaps(gpu,n,warps=[],resolveScalar,resolveFlow){
 const maps=activeCoordinateWarps(warps),uniforms={size:n},textures={},owned=[];
 if(!maps.length)return {code:mapShader(0),textures,uniforms,owned};
 const empty=gpu.scalar(1);gpu.draw('void main(){result=vec4(0);}',empty);owned.push(empty);
 for(const [i,w] of maps.entries()){const cfg=deformationSettings(w);uniforms['wd'+i]=[cfg.octaves??5,cfg.lacunarity??2.03,cfg.persistence??.5,0];
  uniforms['wa'+i]=[types.indexOf(w.type),Math.max(0,Math.min(1,w.amount??.5))*(w.reverse?-1:1),1+Math.max(0,Math.min(1,w.frequency??.5))*7,0];uniforms['wb'+i]=[(w.phase??0)*Math.PI*2,(w.angle??0)*Math.PI*2,w.cx??0,w.cy??0];uniforms['wc'+i]=[(w.seed??0)>>>0&65535,((w.seed??0)>>>0)>>>16,cfg.falloff??cfg.integrationSteps??cfg.offsetX??0,cfg.integrationDistance??cfg.offsetY??0];
  textures['driver'+i]=['displace','curl'].includes(w.type)?resolveScalar(w.driver):empty;
  if(w.type==='flow'){const f=resolveFlow(w.flow),data=new Float32Array(f.n*f.n*4);for(let k=0;k<f.u.length;k++){data[k*4]=f.u[k];data[k*4+1]=f.v[k];}textures['flow'+i]=gpu.texture(f.n,data);owned.push(textures['flow'+i]);}else textures['flow'+i]=empty;
 }
 return {code:mapShader(maps.length),textures,uniforms,owned};
}
export function textureDeformationPlan(gpu,n,warps,resolveScalar,resolveFlow,vectors=false,inverseValues=null){
 const {code,textures,uniforms,owned}=textureCoordinateMaps(gpu,n,warps,resolveScalar,resolveFlow),lookup=gpu.texture(n);gpu.draw(code+`uniform float size;void main(){vec2 uv=gl_FragCoord.xy/size-.5,p=mapped(uv);float e=.25/size,foot=max(length(mapped(uv+vec2(e,0))-p),length(mapped(uv+vec2(0,e))-p))/e;result=vec4(p,log2(max(1.,foot)),1);}`,lookup,textures,uniforms);
 // Near folds, float finite differences can invert the wrong side of a
 // singularity. The shared double-precision Jacobian is supplied only when
 // velocity channels are actually transported.
 let inverse=null;if(vectors){if(!inverseValues)throw new Error('Vector deformation requires a precise Jacobian');inverse=gpu.texture(n,inverseValues());}

 for(const t of owned)gpu.free(t);return {lookup,inverse,n};
}
export function textureDeform(gpu,source,plan,boundary='repeat'){
 const levels=texturePyramid(gpu,source),declarations=levels.map((_,i)=>`uniform sampler2D level${i};`).join(''),branches=levels.map((_,i)=>`${i?'else ':''}if(level==${i})return readLevel(level${i},uv);`).join(''),out=source.scalar?gpu.scalar(source.n):gpu.texture(source.n);
 gpu.draw(`uniform float boundary;${spatialSampling}${declarations}uniform sampler2D lookup;vec4 sampleMip(int level,vec2 uv){${branches}return vec4(0);}void main(){vec4 p=at(lookup,ivec2(gl_FragCoord.xy));float lod=clamp(p.z,0.,float(${levels.length-1}));int lo=int(floor(lod)),hi=min(lo+1,${levels.length-1});result=mix(sampleMip(lo,p.xy),sampleMip(hi,p.xy),fract(lod));}`,out,{lookup:plan.lookup,...Object.fromEntries(levels.map((t,i)=>['level'+i,t]))},{boundary:['mirror','repeat','transparent'].indexOf(boundary)});
 for(const t of levels.slice(1))gpu.free(t);return out;
}
export function textureDeformVectors(gpu,u,v,plan,boundary='repeat'){
 const uu=textureDeform(gpu,u,plan,boundary),vv=textureDeform(gpu,v,plan,boundary),out={u:gpu.scalar(u.n),v:gpu.scalar(u.n)};
 for(const k of ['u','v'])gpu.draw(`uniform sampler2D u,v,lookup,inverseMap;uniform float mirror;void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec2 vel=vec2(at(u,q).r,at(v,q).r);if(mirror>.5){vec2 t=mod(at(lookup,q).xy+.5,2.);vel*=vec2(t.x<1.?1.:-1.,t.y<1.?1.:-1.);}vec4 j=at(inverseMap,q);result=vec4(clamp(dot(j.${k==='u'?'xy':'zw'},vel),-1.e4,1.e4),0,0,0);}`,out[k],{u:uu,v:vv,lookup:plan.lookup,inverseMap:plan.inverse},{mirror:boundary==='mirror'?1:0});gpu.free(uu);gpu.free(vv);return out;
}
export function releaseDeformationPlan(gpu,plan){gpu.free(plan.lookup);if(plan.inverse)gpu.free(plan.inverse);}
