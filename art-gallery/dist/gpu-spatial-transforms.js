import {SPATIAL_TRANSFORMS} from './spatial-transforms.js?v=unified-dispersion-1';
// All maps, footprint filtering, and vector transport stay in GPU textures.
// A manually reduced pyramid supports R32F without float-linear extensions.
const mapping=`
uniform float kind,boundary,size,zoom,radius,strength,direction,variant,ratio,sectors,spiral,frequency,wallgroup,view,triangleAngle,triangleCenter,triangleRadius2,triangleX,triangleY;
uniform vec2 center,rotation;
const float TAU=6.283185307179586;
struct Mapping {vec2 p;mat2 j;mat2 projection;bool valid;};
mat2 cm(vec2 z){return mat2(z.x,z.y,-z.y,z.x);}
vec2 cdiv(vec2 a,vec2 b){return vec2(dot(a,b),a.y*b.x-a.x*b.y)/dot(b,b);}
mat2 invCircle(vec2 p,float k){return k*(mat2(1.)-2.*outerProduct(p,p)/dot(p,p));}
Mapping mapped(vec2 uv){
 vec2 z=vec2(rotation.x*(uv.x-center.x)+rotation.y*(uv.y-center.y),-rotation.y*(uv.x-center.x)+rotation.x*(uv.y-center.y))/zoom;
 mat2 j=mat2(rotation.x,-rotation.y,rotation.y,rotation.x)/zoom,projection=mat2(1.);
 if(kind==0.){float r2=dot(z,z);if(r2<1.e-20)return Mapping(vec2(0),mat2(0),mat2(1.),false);float k=radius*radius/r2;mat2 rot=mat2(rotation.x,rotation.y,-rotation.y,rotation.x);j=rot*invCircle(z,k)*j;z=center+rot*z*k;}
 else if(kind==1.){vec2 a=strength*vec2(cos(direction),sin(direction)),den;float factor;
  if(variant>.5){den=vec2(1.+a.x*z.x-a.y*z.y,a.x*z.y+a.y*z.x);factor=1.;if(dot(den,den)<1.e-20)return Mapping(vec2(0),mat2(0),mat2(1.),false);vec2 deriv=cdiv(vec2(1,0),vec2(den.x*den.x-den.y*den.y,2.*den.x*den.y));j=cm(deriv)*j;z=cdiv(z,den);}
  else{den=vec2(1.-2.*dot(a,z),2.*(a.y*z.x-a.x*z.y));factor=1.-dot(a,a);if(dot(den,den)<1.e-20)return Mapping(vec2(0),mat2(0),mat2(1.),false);vec2 deriv=cdiv(vec2(factor,0),vec2(den.x*den.x-den.y*den.y,2.*den.x*den.y));j=cm(deriv)*j;z=.5*cdiv(2.*z-a,den);}
 }
 else if(kind==2.){float r2=dot(z,z);if(r2<1.e-24)return Mapping(vec2(0),mat2(0),mat2(1.),false);vec2 radial=z/(r2*log(ratio)),angular=sectors*vec2(-z.y,z.x)/(TAU*r2)-spiral*radial;float t=log(sqrt(r2)/radius)/log(ratio);j=mat2(radial.x,angular.x,radial.y,angular.y)*j;z=vec2(t,(z.y==0.?(z.x<0.?TAU*.5:0.):atan(z.y,z.x))/TAU*sectors-spiral*t);}
 else if(kind==3.){z*=frequency;j*=frequency;int order=wallgroup==1.?3:wallgroup==2.?6:4;vec2 best=vec2(2);mat2 bestJ=mat2(1.),sumInverse=mat2(0);float copies=0.;for(int flip=0;flip<2;flip++)for(int k=0;k<6;k++){if(k>=order)break;vec2 a=z;mat2 f=mat2(1.);if(flip==1){if(wallgroup==1.){a.x=-a.x;f[0][0]=-1.;}else{a.y=-a.y;f[1][1]=-1.;}if(wallgroup==0.)a+=.5;}
  // Exact quarter turns avoid artificial branches along square-lattice seams.
  float t=float(k)*TAU/float(order);vec2 cs=order==4?(k==0?vec2(1,0):k==1?vec2(0,1):k==2?vec2(-1,0):vec2(0,-1)):(order==3?(k==0?vec2(1,0):k==1?vec2(-.5,.866025403784439):vec2(-.5,-.866025403784439)):(k==0?vec2(1,0):k==1?vec2(.5,.866025403784439):k==2?vec2(-.5,.866025403784439):k==3?vec2(-1,0):k==4?vec2(-.5,-.866025403784439):vec2(.5,-.866025403784439)));mat2 rot=cm(cs),lattice=wallgroup==0.?mat2(1.):mat2(1,0,-.577350269189626,1.154700538379252);vec2 lp=lattice*rot*a,p=fract(lp);if(abs(lp.x-round(lp.x))<1.e-6)p.x=0.;if(abs(lp.y-round(lp.y))<1.e-6)p.y=0.;
  mat2 candidate=lattice*rot*f;if(p.x<best.x-1.e-6||(abs(p.x-best.x)<1.e-6&&p.y<best.y-1.e-6)){best=p;bestJ=candidate;sumInverse=mat2(0);copies=0.;}
  if(all(lessThan(abs(p-best),vec2(1.e-6)))){sumInverse+=inverse(candidate);copies++;}
 }z=best-.5;projection=bestJ*(sumInverse/copies);j=bestJ*j;}
 else if(kind==4.){
  if(triangleRadius2<=0.)return Mapping(vec2(0),mat2(0),mat2(1.),false);
  if(view==1.){vec2 w=vec2(z.x*3.,(z.y+.52)*3.);if(w.y<=0.)return Mapping(vec2(0),mat2(0),mat2(1.),false);vec2 den=w+vec2(0,1);j=cm(cdiv(vec2(0,6),vec2(den.x*den.x-den.y*den.y,2.*den.x*den.y)))*j;z=cdiv(w-vec2(0,1),den);}
  else if(view==2.){if(abs(z.y)>=.5)return Mapping(vec2(0),mat2(0),mat2(1.),false);float a=exp(clamp(z.x*4.,-30.,30.)),t=3.141592653589793*(z.y+.5);vec2 w=a*vec2(cos(t),sin(t)),den=w+vec2(0,1),deriv=cdiv(vec2(0,2),vec2(den.x*den.x-den.y*den.y,2.*den.x*den.y));j=cm(deriv)*cm(w)*mat2(abs(z.x*4.)<30.?4.:0.,0,0,3.141592653589793)*j;z=cdiv(w-vec2(0,1),den);}
  else{z/=.49;j/=.49;}
  if(dot(z,z)>=1.-2.e-9)return Mapping(vec2(0),mat2(0),mat2(1.),false);bool settled=false;
  for(int i=0;i<80;i++){float theta=dot(z,z)==0.?0.:atan(z.y,z.x),t=mod(theta,2.*triangleAngle);if(min(t,2.*triangleAngle-t)<1.e-6)t=0.;else if(abs(t-triangleAngle)<1.e-6)t=triangleAngle;float folded=t>triangleAngle?2.*triangleAngle-t:t;bool reflected=t>triangleAngle;float angle=reflected?folded+theta:folded-theta;mat2 rot=cm(vec2(cos(angle),sin(angle)));if(reflected)rot=rot*mat2(1,0,0,-1);j=rot*j;z=length(z)*vec2(cos(folded),sin(folded));vec2 delta=z-vec2(triangleCenter,0);float dist=dot(delta,delta);if(dist>=triangleRadius2-1.e-7){settled=true;break;}float k=triangleRadius2/dist;j=invCircle(delta,k)*j;z=vec2(triangleCenter,0)+delta*k;}
  if(!settled)return Mapping(vec2(0),mat2(0),mat2(1.),false);mat2 fit=mat2(1./triangleX,0,0,1./triangleY);int seams=0;
  if(abs(z.y)<2.e-5){projection=mat2(1,0,0,0)*projection;seams++;}
  vec2 normal=vec2(-sin(triangleAngle),cos(triangleAngle));if(abs(dot(z,normal))<2.e-5){projection=(mat2(1.)-outerProduct(normal,normal))*projection;seams++;}
  vec2 delta=z-vec2(triangleCenter,0);float distance=length(delta);if(abs(distance-sqrt(triangleRadius2))<2.e-5){normal=delta/distance;projection=(mat2(1.)-outerProduct(normal,normal))*projection;seams++;}
  projection=seams>1?mat2(0):fit*projection*mat2(triangleX,0,0,triangleY);z=fit*z-.5;j=fit*j;
 }
 else{float a=radius*radius;if(variant>.5){float r2=dot(z,z);if(r2<1.e-20)return Mapping(vec2(0),mat2(0),mat2(1.),false);vec2 deriv=vec2(1,0)-cdiv(vec2(a,0),vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y));j=cm(deriv)*j;z+=a*vec2(z.x,-z.y)/r2;}
  else{vec2 square=vec2(z.x*z.x-z.y*z.y-4.*a,2.*z.x*z.y);float r=length(square);float rootSize=sqrt(max(0.,(r+abs(square.x))*.5));vec2 root=square.x>=0.?vec2(rootSize,rootSize>0.?square.y/(2.*rootSize):0.):vec2(rootSize>0.?abs(square.y)/(2.*rootSize):0.,square.y<0.?-rootSize:rootSize),z1=(z+root)*.5,z2=(z-root)*.5;z=dot(z1,z1)>=dot(z2,z2)?z1:z2;vec2 deriv=vec2(1,0)-cdiv(vec2(a,0),vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y));j=dot(deriv,deriv)>1.e-20?cm(cdiv(vec2(1,0),deriv))*j:mat2(0);}
 }
 return Mapping(z,j,projection,!any(isnan(z))&&!any(isinf(z)));
}
vec4 transported(vec4 value,Mapping m){
 if(!m.valid)return vec4(0);mat2 j=m.j;vec2 inputVector=m.projection*value.rg;
 if(boundary==2.&&any(greaterThan(abs(m.p),vec2(.5))))return vec4(0);
 if(boundary==0.){vec2 t=mod(m.p+.5,2.),signs=vec2(t.x<1.?1.:-1.,t.y<1.?1.:-1.);j=mat2(signs.x,0,0,signs.y)*j;vec2 seam=abs(m.p+.5-round(m.p+.5));if(seam.x<2.e-6)inputVector.x=0.;if(seam.y<2.e-6)inputVector.y=0.;}
 float det=determinant(j);if(abs(det)<1.e-10||isnan(det)||isinf(det))return vec4(0);vec2 velocity=inverse(j)*inputVector;return vec4(clamp(velocity,vec2(-1.e4),vec2(1.e4)),0,0);
}
vec4 boundaryAt(sampler2D src,ivec2 q){int n=textureSize(src,0).x;if(boundary==2.){if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,ivec2(n))))return vec4(0);}else if(boundary==1.)q=ivec2(mod(vec2(q),float(n)));else{q=ivec2(mod(vec2(q),float(n*2)));q=ivec2(q.x<n?q.x:2*n-1-q.x,q.y<n?q.y:2*n-1-q.y);}return texelFetch(src,q,0);}
vec4 readLevel(sampler2D src,vec2 uv){float n=float(textureSize(src,0).x);if(boundary<2.){uv=mod(uv+.5,boundary==1.?1.:2.)-.5;}else if(any(greaterThan(abs(uv),vec2(1.5))))return vec4(0);vec2 p=(uv+.5)*n-.5;ivec2 q=ivec2(floor(p));vec2 f=fract(p);return mix(mix(boundaryAt(src,q),boundaryAt(src,q+ivec2(1,0)),f.x),mix(boundaryAt(src,q+ivec2(0,1)),boundaryAt(src,q+ivec2(1,1)),f.x),f.y);}
`;
const downsample=`uniform sampler2D source;uniform float outputSize;void main(){float scale=float(textureSize(source,0).x)/outputSize;vec2 low=floor(gl_FragCoord.xy)*scale,high=low+scale;ivec2 start=ivec2(floor(low)),end=ivec2(ceil(high)),n=textureSize(source,0);vec4 sum=vec4(0);for(int y=0;y<3;y++)for(int x=0;x<3;x++){ivec2 q=start+ivec2(x,y);if(any(greaterThanEqual(q,end))||any(greaterThanEqual(q,n)))continue;vec2 weight=min(high,vec2(q)+1.)-max(low,vec2(q));sum+=texelFetch(source,q,0)*weight.x*weight.y/(scale*scale);}result=sum;}`;
const number=(s,k,d,a=-Infinity,b=Infinity)=>Math.max(a,Math.min(b,Number.isFinite(s[k])?s[k]:d));
function uniforms(s,n){const angle=number(s,'angle',0),p=Math.round(number(s,'p',5,3,12)),q=Math.round(number(s,'q',4,3,12)),a=Math.PI/p,cb=Math.cos(Math.PI/q),valid=1/p+1/q<.5,d=valid?cb/Math.sqrt(cb*cb-Math.sin(a)**2):2,v=d*Math.cos(a)-Math.sqrt(Math.max(0,d*d*Math.cos(a)**2-1));return {kind:SPATIAL_TRANSFORMS.indexOf(s.mode),boundary:['mirror','repeat','transparent'].indexOf(s.boundary??(s.mode==='logPolar'?'repeat':'mirror')),size:n,zoom:number(s,'zoom',1,.1,10),center:[number(s,'cx',0),number(s,'cy',0)],rotation:[Math.cos(angle),Math.sin(angle)],radius:number(s,'radius',s.mode==='kelvin'?.3:s.mode==='logPolar'?.22:.2,.01,s.mode==='joukowski'?1:2),strength:number(s,'strength',.35,0,.85),direction:number(s,'direction',0),variant:s.mode==='mobius'?(s.variant==='plane'?1:0):(s.direction==='forward'?1:0),ratio:number(s,'ratio',2,1.1,10),sectors:Math.round(number(s,'sectors',1,1,12)),spiral:number(s,'spiral',0,-3,3),frequency:number(s,'frequency',3,.5,12),wallgroup:Math.max(0,['p4g','p3m1','p6m'].indexOf(s.group??'p6m')),view:Math.max(0,['disk','halfPlane','strip'].indexOf(s.view??'disk')),triangleAngle:a,triangleCenter:d,triangleRadius2:valid?d*d-1:0,triangleX:v*Math.cos(a),triangleY:v*Math.sin(a)};}
function shader(levels,vectors){const declarations=Array.from({length:levels},(_,i)=>`uniform sampler2D level${i};`).join(''),select=Array.from({length:levels},(_,i)=>`${i?'else ':''}if(level==${i})return readLevel(level${i},uv);`).join('');return mapping+declarations+`vec4 sampleMip(int level,vec2 uv){${select}return vec4(0);}void main(){vec2 uv=(gl_FragCoord.xy-size*.5)/size;Mapping m=mapped(uv);if(!m.valid){result=${vectors?'vec4(0)':`kind==4.||boundary==2.?vec4(0):texelFetch(level${levels-1},ivec2(0),0)`};return;}float step=.25/size;Mapping mx=mapped(uv+vec2(step,0)),my=mapped(uv+vec2(0,step));float footprint=mx.valid&&my.valid?max(length(mx.p-m.p),length(my.p-m.p))/step:exp2(float(${levels}));float lod=clamp(log2(max(1.,footprint)),0.,float(${levels-1}));int lo=int(floor(lod)),hi=min(lo+1,${levels-1});vec4 value=mix(sampleMip(lo,m.p),sampleMip(hi,m.p),fract(lod));result=${vectors?'transported(value,m)':'value'};}`;}
export function textureSpatial(gpu,source,s,vectors=false){
 const levels=[source];while(levels.at(-1).n>1){const prev=levels.at(-1),n=Math.max(1,Math.floor(prev.n/2)),out=source.scalar?gpu.scalar(n):gpu.texture(n);gpu.draw(downsample,out,{source:prev},{outputSize:n});levels.push(out);}
 const out=source.scalar?gpu.scalar(source.n):gpu.texture(source.n),textures=Object.fromEntries(levels.map((t,i)=>['level'+i,t]));gpu.draw(shader(levels.length,vectors),out,textures,uniforms(s,source.n));for(const t of levels.slice(1))gpu.free(t);return out;
}
export function textureSpatialVectors(gpu,u,v,s){const packed=gpu.texture(u.n);gpu.draw('uniform sampler2D u,v;void main(){ivec2 q=ivec2(gl_FragCoord.xy);result=vec4(texelFetch(u,q,0).r,texelFetch(v,q,0).r,0,0);}',packed,{u,v});const result=textureSpatial(gpu,packed,s,true),outU=gpu.scalar(u.n),outV=gpu.scalar(u.n);for(const [out,c] of [[outU,'r'],[outV,'g']])gpu.draw(`uniform sampler2D source;void main(){result=vec4(texelFetch(source,ivec2(gl_FragCoord.xy),0).${c},0,0,0);}`,out,{source:result});gpu.free(packed);gpu.free(result);return {u:outU,v:outV};}

export const spatialSampling=mapping.slice(mapping.indexOf('vec4 boundaryAt'));
export function texturePyramid(gpu,source){const levels=[source];while(levels.at(-1).n>1){const prev=levels.at(-1),n=Math.max(1,Math.floor(prev.n/2)),out=source.scalar?gpu.scalar(n):gpu.texture(n);gpu.draw(downsample,out,{source:prev},{outputSize:n});levels.push(out);}return levels;}
