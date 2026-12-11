import {textureCoordinateMaps} from './gpu-deform.js?v=warp-distance-1';
import {activeCoordinateWarps} from './coordinate-warps.js?v=warp-distance-1';
import {generatorSettings} from './generator-settings.js?v=warp-distance-1';
import {gpuRun} from './gpu.js?v=warp-distance-1';
import {rng} from './genetics.js?v=warp-distance-1';
const shader=`uniform sampler2D points;uniform float size,shape,pointCount,profile,scale,detail;uniform vec2 rotation;uniform float coordinateScale,bandFrequency,fillSharpness,outlineSharpness,starIndentation;

float segment(vec2 p,vec2 a,vec2 b){vec2 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);return length(p-a-d*t);}
float box(vec2 p,vec2 extent){vec2 d=abs(p)-extent;return length(max(d,0.))+min(max(d.x,d.y),0.);}
void main(){vec2 p=floor(gl_FragCoord.xy)/size-.5;p=vec2(p.x*rotation.x-p.y*rotation.y,p.x*rotation.y+p.y*rotation.x);p=mapped(p);
float d=0.,v=0.;if(shape==8.){vec2 q=(p+.5)*3.;q=q-trunc(q)-.5;d=min(length(q)-.2,max(abs(p.x)-.22,abs(p.y)-.3));v=.5+sin(d*bandFrequency)*.5;}
else{p*=coordinateScale;
if(shape==0.)d=length(p)-.24;else if(shape==1.)d=box(p,vec2(.26,.17));else if(shape==2.)d=box(p,vec2(.22,.14))-.04;
else if(shape==3.)d=segment(p,vec2(-.2,0),vec2(.2,0))-.09;else if(shape==4.)d=abs(length(p)-.22)-.035;
else if(shape==5.)d=min(box(p,vec2(.08,.28)),box(p,vec2(.28,.08)));else if(shape==6.)d=max(length(p)-.27,-(length(p-vec2(.12,-.02))-.24));
else{d=100.;bool inside=false;for(int i=0;i<40;i++){if(i>=int(pointCount))break;int j=(i+int(pointCount)-1)%int(pointCount);vec2 a=texelFetch(points,ivec2(i%8,i/8),0).rg,b=texelFetch(points,ivec2(j%8,j/8),0).rg;d=min(d,segment(p,a,b));if((a.y>p.y)!=(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;}if(inside)d=-d;}
v=profile==0.?1./(1.+exp(d*fillSharpness)):profile==1.?exp(-abs(d)*outlineSharpness):.5+.5*sin(d*bandFrequency);}
result=vec4(v,0,0,0);}`;
export function gpuShape(node,n,resident=false,inputs={}){if(node.op!=='shapes'||(!resident&&n<384))return null;const warps=activeCoordinateWarps(node.warps??[]);if(warps.some(w=>['displace','curl'].includes(w.type)&&!inputs.scalar||w.type==='flow'&&!inputs.flow))return null;return gpuRun('shape',gpu=>{
 const cfg=generatorSettings(node),r=rng(node.seed);r();const angle=r()*6.283,points=[];
 let shape=['circle','box','roundedBox','capsule','ring','cross','crescent'].indexOf(node.shape);if(shape<0)shape=node.shape?7:8;
 if(node.shape==='diamond')points.push([0,-.32],[.22,0],[0,.32],[-.22,0]);
 else if(node.shape==='heart')for(let i=0;i<40;i++){const t=i/40*Math.PI*2;points.push([.018*16*Math.sin(t)**3,-.018*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))]);}
 else if(shape===7){const sides={triangle:3,pentagon:5,hexagon:6,octagon:8,star:5}[node.shape]??6,count=node.shape==='star'?sides*2:sides;for(let i=0;i<count;i++){const a=i/count*2*Math.PI-Math.PI/2,rad=node.shape==='star'&&i%2?.24*(.3+cfg.starIndentation*.4):.24;points.push([Math.cos(a)*rad,Math.sin(a)*rad]);}}
 const data=new Float32Array(8*8*4);points.forEach((p,i)=>{data[i*4]=p[0];data[i*4+1]=p[1];});
 const uniforms={...cfg,size:n,shape,pointCount:points.length,profile:node.profile==='fill'?0:node.profile==='outline'?1:2,scale:node.scale,detail:node.detail,rotation:[Math.cos(angle),Math.sin(angle)]};
 const maps=textureCoordinateMaps(gpu,n,warps,d=>inputs.scalar(d,gpu),f=>inputs.flow(f));
 const pt=gpu.texture(8,data),out=gpu.scalar(n);gpu.draw(maps.code+shader,out,{points:pt,...maps.textures},{...uniforms,...maps.uniforms});for(const t of [pt,...maps.owned])gpu.free(t);if(resident)return out;return gpu.read(out,1);
});}
