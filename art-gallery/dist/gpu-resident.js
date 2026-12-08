import {textureDeformationPlan,textureDeform,releaseDeformationPlan} from './gpu-deform.js?v=operation-names-1';
import {isStructured} from './spatial-transforms.js?v=operation-names-1';
import {textureSymmetry} from './gpu-spatial.js?v=operation-names-1';
import {terraceRange} from './resolution.js?v=operation-names-1';
import {gpuGeometry} from './gpu-raster.js?v=operation-names-1';
// Textures are scoped to one synchronous field/shading transaction. Never put
// them in CPU caches: a fallback, cancellation, or worker replacement owns none.
import {gpuRun} from './gpu.js?v=operation-names-1';
import {gpuLeaf,gpuOperator} from './gpu-fields.js?v=operation-names-1';
import {gpuShape} from './gpu-shapes.js?v=operation-names-1';
import {gpuShade} from './gpu-rendering.js?v=operation-names-1';
const operators=new Set(['mix','multiply','difference','warp','fold','terrace','advect','symmetry','transform']);
const residentOperator=n=>operators.has(n.op)&&(n.op!=='symmetry'||isStructured(n.symmetry));
const reduce=`uniform sampler2D inputMap;uniform float first;void main(){ivec2 q=ivec2(gl_FragCoord.xy)*2,n=textureSize(inputMap,0);vec2 range=vec2(3.402823e38,-3.402823e38);for(int y=0;y<2;y++)for(int x=0;x<2;x++){ivec2 p=q+ivec2(x,y);if(any(greaterThanEqual(p,n)))continue;vec2 v=texelFetch(inputMap,p,0).rg;if(first>.5)v=vec2(v.r);range=vec2(min(range.x,v.x),max(range.y,v.y));}result=vec4(range,0,0);}`;
const normalize=`uniform sampler2D inputMap,rangeMap;void main(){vec2 r=texelFetch(rangeMap,ivec2(0),0).rg;float d=r.y-r.x,v=texelFetch(inputMap,ivec2(gl_FragCoord.xy),0).r;result=vec4(d<1e-8?.5:clamp((v-r.x)/d,0.,1.),0,0,0);}`;
export function normalized(gpu,input,reference=192,bounds=null){
 if(bounds){const range=gpu.texture(1,new Float32Array([bounds[0],bounds[1],0,0])),out=gpu.scalar(input.n);gpu.draw(normalize,out,{inputMap:input,rangeMap:range});gpu.free(range);gpu.free(input);return out;}
 let level=input,first=true;
 if(input.n>reference){level=gpu.scalar(reference);gpu.draw('uniform sampler2D source;uniform float size;void main(){result=sampleGrid(source,floor(gl_FragCoord.xy)/size*float(textureSize(source,0).x));}',level,{source:input},{size:reference});}
 const sampled=level!==input?level:null;do{const next=gpu.texture(Math.ceil(level.n/2));gpu.draw(reduce,next,{inputMap:level},{first:first?1:0});if(!first)gpu.free(level);level=next;first=false;}while(level.n>1);if(sampled)gpu.free(sampled);const out=gpu.scalar(input.n);gpu.draw(normalize,out,{inputMap:input,rangeMap:level});gpu.free(level);gpu.free(input);return out;}
export function textureField(gpu,node,ctx,cpuField,getFlow,geometryModel=null,simulationField=null){
 // A reference count for each structurally identical subtree releases fields
 // after their final consumer, while shared children are evaluated only once.
 const cache=new Map(),uses=new Map();
 function count(n){const key=JSON.stringify(n);uses.set(key,(uses.get(key)??0)+1);if(uses.get(key)>1)return;if(n.op==='field')count(n.field);if(n.a&&(residentOperator(n)||['deform','invert','ridge','threshold'].includes(n.op))){count(n.a);if(n.b)count(n.b);}if(n.op==='deform')for(const w of n.warps??[])if(w.driver)count(w.driver);}
 count(node);
 function consume(n){const k=JSON.stringify(n);uses.set(k,uses.get(k)-1);if(!uses.get(k)){gpu.free(cache.get(k));cache.delete(k);}}
 function visit(n){const key=JSON.stringify(n);if(cache.has(key))return cache.get(key);let out;
  if(ctx.cache.has(key))out=gpu.upload(ctx.cache.get(key),ctx.n);
  else if(n.op==='channel'&&ctx.resolveTexture){const t=ctx.resolveTexture(n.parent??'self',n.channel);out=gpu.scalar(ctx.n);gpu.draw('uniform sampler2D source;void main(){result=at(source,ivec2(gl_FragCoord.xy));}',out,{source:t});}
  else if(n.op==='field'){const t=visit(n.field);out=gpu.scalar(ctx.n);gpu.draw('uniform sampler2D source;void main(){result=at(source,ivec2(gl_FragCoord.xy));}',out,{source:t});consume(n.field);}
  else if(n.op==='constant'){out=gpu.scalar(ctx.n);gpu.draw('uniform float value;void main(){result=vec4(value,0,0,0);}',out,{}, {value:n.value??.5});}
  else if(['invert','ridge','threshold'].includes(n.op)){const a=visit(n.a);out=gpu.scalar(ctx.n);gpu.draw(`uniform sampler2D source;uniform float amount;void main(){float v=at(source,ivec2(gl_FragCoord.xy)).r;result=vec4(${n.op==='invert'?'1.-v':n.op==='ridge'?'1.-abs(v*2.-1.)':'1./(1.+exp(-(v-amount)*16.))'},0,0,0);}`,out,{source:a},{amount:n.amount??.5});consume(n.a);}
  else if(n.op==='radial'){out=gpu.scalar(ctx.n);gpu.draw('uniform float size,scale;uniform vec2 center;void main(){result=vec4(.5+.5*sin(length(floor(gl_FragCoord.xy)/size-center)*scale*8.),0,0,0);}',out,{}, {size:ctx.n,scale:n.scale??4,center:[n.cx??.5,n.cy??.5]});}
  else if(n.op==='noise'){out=normalized(gpu,gpuLeaf({...n,op:'fbm'},ctx.n,true));}
  else if(n.op==='deform'){const a=visit(n.a),plan=textureDeformationPlan(gpu,ctx.n,n.warps,visit,f=>getFlow(f,ctx));out=textureDeform(gpu,a,plan,n.boundary??'repeat');releaseDeformationPlan(gpu,plan);consume(n.a);for(const w of n.warps??[])if(w.driver)consume(w.driver);}
  else if(n.a&&residentOperator(n)){const a=visit(n.a),b=n.b?visit(n.b):null;out=['symmetry','transform'].includes(n.op)?textureSymmetry(gpu,a,n.symmetry):gpuOperator(n,ctx.n,a,b,n.op==='advect'?getFlow(n.flow,ctx):null,ctx.nativeResolution,true);if(!out)throw new Error('Resident operator unavailable');out=normalized(gpu,out,192,n.op==='terrace'?terraceRange(n,ctx,cpuField):null);consume(n.a);if(n.b)consume(n.b);}
  else if(simulationField&&['reaction','fluid'].includes(n.op)){const sim=simulationField(n,ctx),input=gpu.upload(sim.values,sim.n);out=gpu.scalar(ctx.n);gpu.draw('uniform sampler2D source;uniform float size;void main(){result=sampleGrid(source,floor(gl_FragCoord.xy)/size*float(textureSize(source,0).x));}',out,{source:input},{size:ctx.n});gpu.free(input);out=normalized(gpu,out);}
  else{out=gpuLeaf(n,ctx.n,true)??gpuShape(n,ctx.n,true);if(!out&&geometryModel&&ctx.n>=768&&['growth','branches','fracture','tiles'].includes(n.op)&&n.channel!=='orientation'&&!(n.op==='fracture'&&n.channel==='region'))out=gpuGeometry(geometryModel(n,ctx),ctx.n,n.channel,true);if(out)out=normalized(gpu,out);else out=gpu.upload(cpuField(n,{...ctx,residentDisabled:true}),ctx.n);}
  cache.set(key,out);return out;
 }
 return visit(node);
}
export function residentField(node,ctx,cpuField,getFlow,simulationField){if(ctx.residentDisabled||ctx.n<192)return null;return gpuRun('residentField',gpu=>gpu.read(textureField(gpu,node,ctx,cpuField,getFlow,null,simulationField),1));}
export function residentShade(node,ctx,n,layer,palette,first,nativeResolution,needField,cpuField,getFlow,simulationField){if(ctx.residentDisabled||ctx.n<192||n<192||['filaments','stipple'].includes(layer.treatment))return null;return gpuRun('residentShade',gpu=>{const t=textureField(gpu,node,ctx,cpuField,getFlow,null,simulationField),shaded=gpuShade(t,ctx.n,n,layer,palette,first,nativeResolution);if(!shaded)throw new Error('Resident shading unavailable');return {...shaded,field:needField?gpu.read(t,1):null};});}
