import {operationSettings,hybridSettings,structuralSettings} from './operation-settings.js';
import {gradient} from './resolution.js?v=unified-dispersion-1';
import {rng} from './genetics.js?v=unified-dispersion-1';
import {sample} from './simulation.js?v=unified-dispersion-1';
import {sampling,gpuRun,gpuAvailable} from './gpu.js?v=unified-dispersion-1';
// Keep the seeded trajectory order and double-precision integration. The four
// frozen drivers share one bilinear coordinate calculation per step.
export function guidedPositions(node,n,native,density,drivers){
 const h=hybridSettings(node,'guided'),r=rng(node.seed),points=new Float32Array(h.strokeCount*h.steps*4),values=new Float64Array(4),scale=1;let count=0;
 for(let k=0;k<h.strokeCount;k++){let x=r()*n,y=r()*n;if(r()>sample(density,n,x,y)*.8+.2)continue;
  for(let t=0;t<h.steps;t++){
   const xx=((x%n)+n)%n,yy=((y%n)+n)%n,ix=Math.floor(xx),iy=Math.floor(yy),fx=xx-ix,fy=yy-iy,ix1=(ix+1)%n,iy1=(iy+1)%n;
   const a=(iy*n+ix)*4,b=(iy*n+ix1)*4,c=(iy1*n+ix)*4,d=(iy1*n+ix1)*4;
   for(let j=0;j<4;j++)values[j]=(drivers[a+j]*(1-fx)+drivers[b+j]*fx)*(1-fy)+(drivers[c+j]*(1-fx)+drivers[d+j]*fx)*fy;
   const [gx,gy,u,v]=values;let vx=(node.variant%2?-gx:-gy)*h.guideStrength*scale+u*h.flowInfluence,vy=(node.variant%2?-gy:gx)*h.guideStrength*scale+v*h.flowInfluence,speed=Math.hypot(vx,vy)||1;vx/=speed;vy/=speed;
   points[count*4]=x;points[count*4+1]=y;count++;
   x+=vx*n/420*h.stepLength;y+=vy*n/420*h.stepLength;if(x<0||y<0||x>=n||y>=n)break;
  }
 }
 return points.subarray(0,count*4);
}
const vertex=`#version 300 es
precision highp float;precision highp int;uniform sampler2D points,a,b;uniform float size,radius;flat out vec2 center;flat out vec3 ink;
${sampling}
void main(){int n=textureSize(points,0).x;center=texelFetch(points,ivec2(gl_InstanceID%n,gl_InstanceID/n),0).rg;ink=clamp(sampleGrid(b,center).rgb*1.25+sampleGrid(a,center).rgb*.25+.08,0.,1.);vec2 corner=vec2((gl_VertexID==1||gl_VertexID==2||gl_VertexID==4)?1.:0.,(gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)?1.:0.);vec2 lo=floor(center-radius),hi=ceil(center+radius)+1.;gl_Position=vec4(mix(lo,hi,corner)/size*2.-1.,0,1);}`;
export function textureGuided(gpu,node,a,b,guide){
 const n=a.n,control=a.reference??a,cn=control.n,packed=gpu.texture(cn);
 gpu.draw('uniform sampler2D guide,u,v;uniform float size;void main(){vec2 p=floor(gl_FragCoord.xy),d=vec2(size/420.,0);result=vec4((sampleGrid(guide,p+d).r-sampleGrid(guide,p-d).r)*.5,(sampleGrid(guide,p+d.yx).r-sampleGrid(guide,p-d.yx).r)*.5,at(u,ivec2(p)).r,at(v,ivec2(p)).r);}',packed,{guide,u:control.u,v:control.v},{size:cn});
 const positions=guidedPositions(node,cn,false,gpu.read(control.density,1),gpu.read(packed));gpu.free(packed);
 if(cn!==n)for(let i=0;i<positions.length;i+=4){positions[i]*=n/cn;positions[i+1]*=n/cn;}

 return rasterGuided(gpu,node,n,a.color,b.color,positions);
}
function rasterGuided(gpu,node,n,aColor,bColor,positions){
 const h=hybridSettings(node,'guided'),count=positions.length/4,side=Math.max(1,Math.ceil(Math.sqrt(count))),data=new Float32Array(side*side*4);data.set(positions);const points=gpu.texture(side,data),color=gpu.texture(n),density=gpu.scalar(n);
 gpu.draw('uniform sampler2D a,b;uniform float backgroundContribution;void main(){ivec2 p=ivec2(gl_FragCoord.xy);result=vec4(at(b,p).rgb*backgroundContribution+at(a,p).rgb*.12,0);}',color,{a:aColor,b:bColor},{backgroundContribution:h.backgroundContribution});
 const declarations='flat in vec2 center;flat in vec3 ink;uniform float radius,strokeOpacity;',weight='float w=clamp(1.-length(floor(gl_FragCoord.xy)-center)/radius,0.,1.)*strokeOpacity;';
 const textures={points,a:aColor,b:bColor},uniforms={size:n,radius:n/420*Math.max(.7,h.strokeRadius),strokeOpacity:h.strokeOpacity};
 try{
  gpu.draw(declarations+'void main(){'+weight+'result=vec4(ink,w);}',color,textures,uniforms,{vertex,instances:count,blend:'over'});
  gpu.draw(declarations+'void main(){'+weight+'result=vec4(w,0,0,0);}',density,textures,uniforms,{vertex,instances:count,blend:'max',clear:true});
 }finally{gpu.gl.disable(gpu.gl.BLEND);gpu.free(points);}
 return {color,density};
}

// Sensitive guide channels retain the existing CPU parent evaluator. Only the
// driver packing/trajectory loop and raster stage change; input fields are exact.
export function gpuGuided(node,a,b,guide){
 if(a.n<192||!gpuAvailable())return null;
 return gpuRun('guidedRaster',gpu=>{
  if(!gpu.gl.getExtension('EXT_float_blend'))return null;
  const n=a.n,control=a.reference??a,cn=control.n,drivers=new Float32Array(cn*cn*4),grad=gradient(guide,cn);
  for(let i=0;i<cn*cn;i++){drivers[i*4]=grad.x[i];drivers[i*4+1]=grad.y[i];drivers[i*4+2]=control.u[i];drivers[i*4+3]=control.v[i];}
  const points=guidedPositions(node,cn,false,control.density,drivers);
  if(cn!==n)for(let i=0;i<points.length;i+=4){points[i]*=n/cn;points[i+1]*=n/cn;}
  const out=rasterGuided(gpu,node,n,gpu.upload(a.color,n,3),gpu.upload(b.color,n,3),points);

  return {color:gpu.read(out.color,3),density:gpu.read(out.density,1)};
 });
}
