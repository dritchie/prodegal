import {paintNodes} from './image-graph.js';
import {graphDemands,referenceNodes,GRAPH_CHANNELS,STORED_CHANNELS,addChannel,usesReference} from './graph-demand.js?v=warp-distance-1';
import {isVectorExpression} from './expression-types.js?v=warp-distance-1';
import {operationSettings,hybridSettings,structuralSettings} from './operation-settings.js';
import {noiseGLSL,noiseUniforms} from './noise.js';
import {radialToShape} from './field-format.js?v=warp-distance-1';
import {pipelineDemands,projectBundle} from './pipeline-demand.js?v=warp-distance-1';
import {textureImagePipeline} from './gpu-pipeline.js?v=warp-distance-1';
import {textureField} from './gpu-resident.js?v=warp-distance-1';
import {residentNodeSupported} from './gpu-plan.js?v=warp-distance-1';
// A render-scoped GPU graph. Only CPU consumers cross the texture boundary;
// transient targets release after rendering; bounded preview bundles may be pinned.
import {GPU_CACHE_BYTES,GPU_CACHE_ENTRIES,textureBytes} from './gpu-cache.js?v=warp-distance-1';
import {gpuRun,gpuAvailable} from './gpu.js?v=warp-distance-1';
import {geometry,rasterizeGeometry,simulateStructure,flame} from './structures.js?v=warp-distance-1';
import {sample} from './simulation.js?v=warp-distance-1';
import {textureGuided} from './gpu-guided.js?v=warp-distance-1';
import {textureCoupled} from './gpu-chemistry.js?v=warp-distance-1';
import {textureDeposition} from './gpu-deposition.js?v=warp-distance-1';
import {gpuGeometry} from './gpu-raster.js?v=warp-distance-1';
import {gpuLayers} from './gpu-layers.js?v=warp-distance-1';
import {normalized} from './gpu-resident.js?v=warp-distance-1';
import {textureSymmetry,textureVectors} from './gpu-spatial.js?v=warp-distance-1';
import {textureBlur,gpuPostprocess} from './gpu-rendering.js?v=warp-distance-1';
import {context,field,getFlow,geometryModel,simulationField} from './fields.js?v=warp-distance-1';
import {transformVectors,mapSpace} from './spatial.js?v=warp-distance-1';
import {rng,walk,palettes,VECTOR_OPS} from './genetics.js?v=warp-distance-1';
import {validateProgram} from './hybrid-genome.js?v=warp-distance-1';
const colors=palettes.map(p=>p.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)));
// Finished pixels and reusable preview bundles have separate bounded caches.
const previews=new Map();let previewBytes=0;
const core=['color','height','density','coverage','u','v','chemA','chemB','age','region','thickness','tangent'];
function draw(gpu,n,body,textures={},uniforms={},scalar=true){const declarations=Object.keys(textures).map(k=>`uniform sampler2D ${k};`).join('')+Object.keys(uniforms).map(k=>`uniform float ${k};`).join('');const out=scalar?gpu.scalar(n):gpu.texture(n);gpu.draw(declarations+`uniform float size;void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec2 p=vec2(q);${body}}`,out,textures,{size:n,...uniforms});return out;}
function copy(gpu,t,scalar=true){return draw(gpu,t.n,'result=at(source,q);',{source:t},{},scalar);}
function norm(gpu,t){return normalized(gpu,copy(gpu,t),420);}
function constant(gpu,n,v){return draw(gpu,n,'result=vec4(value,0,0,0);',{}, {value:v});}
function resize(gpu,t,n,offset=0,scalar=true){if(t.n===n&&!offset)return t;return draw(gpu,n,'result=sampleGrid(source,(p+offset)/size*float(textureSize(source,0).x));',{source:t},{offset},scalar);}
function gradient(gpu,t,axis){return draw(gpu,t.n,`result=vec4((sampleGrid(source,p+${axis==='x'?'vec2(size/420.,0)':'vec2(0,size/420.)'}).r-sampleGrid(source,p-${axis==='x'?'vec2(size/420.,0)':'vec2(0,size/420.)'}).r)*.5,0,0,0);`,{source:t});}
function scaled(gpu,t,factor){return draw(gpu,t.n,'result=vec4(at(source,q).r*factor,0,0,0);',{source:t},{factor});}
function average(gpu,a,b){return a===b?a:draw(gpu,a.n,'result=(at(a,q)+at(b,q))*.5;',{a,b});}
function mergeStructures(a,b){if(!a)return b;if(!b)return a;return {kind:'composite',segments:[...a.segments.map(s=>({...s,referenceResolution:s.referenceResolution??a.referenceResolution??192})),...b.segments.map(s=>({...s,referenceResolution:s.referenceResolution??b.referenceResolution??192}))].slice(0,20000)};}
function sourceBundle(gpu,g,n,native,onProgress,cpuChannel,requested=new Set(GRAPH_CHANNELS)){
 const needed=new Set();for(const k of pipelineDemands(g.pipeline,[...requested])[0])addChannel(needed,k);
 const ctx=context(native?n:Math.max(192,n));ctx.nativeResolution=native;
 const source=gpuLayers(g.pipeline?.length?{...g,pipeline:[]}:g,n,onProgress,null,{nativeResolution:native,residentBundle:true,referenceSize:420,scaleStrokes:true,requestedFields:needed},ctx,field,getFlow,colors,geometryModel,simulationField);
 if(!source)return null;
 const b={n,nativeResolution:native,color:resize(gpu,source.color,n,0,false),height:textureSymmetry(gpu,resize(gpu,source.height,n),g.symmetry),coverage:source.coverage,derived:new Map()};
 const nodes=paintNodes(g).flatMap(l=>[...walk(l.field),...(l.treatment==='filaments'?[l.flow]:[])]),flowNode=nodes.find(x=>x.op==='fluid'||isVectorExpression(x));
 if(needed.has('u')||needed.has('v')){if(flowNode){const f=getFlow(flowNode,ctx),owner=paintNodes(g).find(l=>l.flow===flowNode||walk(l.field).includes(flowNode)),v=transformVectors(f.u,f.v,f.n,owner?.symmetry),final=transformVectors(v.u,v.v,f.n,g.symmetry);b.u=resize(gpu,gpu.upload(final.u,f.n),n);b.v=resize(gpu,gpu.upload(final.v,f.n),n);}
 else{b.u=scaled(gpu,gradient(gpu,b.height,'y'),30);b.v=scaled(gpu,gradient(gpu,b.height,'x'),-30);}}
 const chemistry=[...ctx.simCache.values()].find(x=>x.field&&x.u&&x.v);if(needed.has('chemA'))b.chemA=chemistry?resize(gpu,gpu.upload(chemistry.u,ctx.simN),n):constant(gpu,n,1);if(needed.has('chemB'))b.chemB=chemistry?resize(gpu,gpu.upload(chemistry.v,ctx.simN),n):constant(gpu,n,0);
 for(const model of ctx.structures.values())b.structure=mergeStructures(b.structure,model);
 if(needed.has('density'))density(gpu,b,cpuChannel);
 if(g.pipeline?.length){if(b.structure&&g.pipeline.some(s=>['transform','deform'].includes(s.op)))for(const k of ['age','region','thickness','tangent'])if(needed.has(k))b[k]=channel(gpu,b,k,cpuChannel);return textureImagePipeline(gpu,b,g.pipeline,g.renderSeed??g.seed,{...ctx,resolveTexture:(p,k)=>channel(gpu,b,k,cpuChannel)},(out,k)=>channel(gpu,out,k,cpuChannel));}return b;
}
function channel(gpu,b,key,cpuChannel){if(b[key])return b[key];if(b.derived.has(key))return b.derived.get(key);let out;const n=b.n;
 if(['age','region','thickness','tangent'].includes(key))out=gpu.upload(cpuChannel({n,structure:b.structure},key),n);
 else if(key==='distance')out=gpu.upload(cpuChannel({n,density:gpu.read(b.density,1)},key),n);
 else if(key==='luminance')out=draw(gpu,n,'result=vec4(dot(at(color,q).rgb,vec3(.2126,.7152,.0722)),0,0,0);',{color:b.color});
 else if(key==='speed')out=norm(gpu,draw(gpu,n,'result=vec4(length(vec2(at(u,q).r,at(v,q).r)),0,0,0);',{u:b.u,v:b.v}));
 else if(key==='orientation')out=draw(gpu,n,'vec2 v=vec2(at(u,q).r,at(velocity,q).r);result=vec4(((dot(v,v)==0.?0.:atan(v.y,v.x))+3.141592653589793)/6.283185307179586,0,0,0);',{u:b.u,velocity:b.v});
 else if(key==='vorticity')out=norm(gpu,draw(gpu,n,'result=vec4((sampleGrid(v,p+vec2(size/420.,0)).r-sampleGrid(v,p-vec2(size/420.,0)).r-sampleGrid(u,p+vec2(0,size/420.)).r+sampleGrid(u,p-vec2(0,size/420.)).r)*.5,0,0,0);',{u:b.u,v:b.v}));
 else{const t=key==='edge'?channel(gpu,b,'luminance',cpuChannel):b.height;out=draw(gpu,n,`vec2 d=vec2(sampleGrid(source,p+vec2(size/420.,0)).r-sampleGrid(source,p-vec2(size/420.,0)).r,sampleGrid(source,p+vec2(0,size/420.)).r-sampleGrid(source,p-vec2(0,size/420.)).r)*.5;result=vec4(${key==='edge'?'length(d)':`.5+d.${key==='normalX'?'x':'y'}*10.*factor/sqrt(1.+100.*factor*factor*dot(d,d))*.5`},0,0,0);`,{source:t},{factor:1});if(key==='edge')out=norm(gpu,out);}
 b.derived.set(key,out);return out;
}
function density(gpu,b,cpuChannel){if(b.density)return;const lum=norm(gpu,channel(gpu,b,'luminance',cpuChannel)),edge=channel(gpu,b,'edge',cpuChannel);b.density=draw(gpu,b.n,'result=vec4(clamp((at(lum,q).r+at(edge,q).r)*.65,0.,1.),0,0,0);',{lum,edge});}
const noiseCode=`uint hashSeed(){return uint(seedLow)+uint(seedHigh)*65536u;}float hash(ivec2 p,uint s){uint h=uint(p.x)*374761393u+uint(p.y)*668265263u+s;h=(h^(h>>13u))*1274126177u;return float(h^(h>>16u))/4294967295.;}float noise(vec2 p,uint s){ivec2 q=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(q,s),hash(q+ivec2(1,0),s),f.x),mix(hash(q+ivec2(0,1),s),hash(q+ivec2(1,1),s),f.x),f.y);}${noiseGLSL}float fbm(vec2 p){return fractalNoise(p,hashSeed());}`;
function maskField(gpu,e,a,b,cpuChannel){const n=a.n;if(['isocontour','distanceTransform'].includes(e.op)||e.op==='radial'||e.op==='shapes'||e.op==='fbm'&&e.coordinateSpace!=='legacyMask')return textureField(gpu,e.op==='radial'?radialToShape(e,false):e,scalarContext(gpu,a,b,cpuChannel),field,getFlow,geometryModel,simulationField);if(e.op==='field')return textureField(gpu,e.field,scalarContext(gpu,a,b,cpuChannel),field,getFlow,geometryModel,simulationField);if(e.op==='channel')return channel(gpu,e.parent==='a'?a:b,e.channel,cpuChannel);
 if(['noise','fbm','cells','waves'].includes(e.op)){const r=rng(e.seed),cx=r(),cy=r(),phase=r()*6.28,out=gpu.scalar(n),mode=['noise','cells','waves'].indexOf(e.op==='fbm'?'noise':e.op);gpu.draw(`uniform float seedLow,seedHigh,size,scale,cx,cy,phase,mode;${noiseCode}void main(){vec2 p=floor(gl_FragCoord.xy)/size;float v=mode==0.?fbm(p*scale+2.):mode==1.?1.-abs(sin(p.x*scale+sin(p.y*5.))*cos(p.y*scale)):mode==2.?.5+.5*sin(dot(p,vec2(cos(phase),sin(phase)))*scale*3.):.5+.5*sin(length(p-vec2(cx,cy))*scale*8.);result=vec4(v,0,0,0);}`,out,{}, {size:n,...noiseUniforms(e),scale:e.frequency??e.scale,cx,cy,phase,mode,seedLow:(e.seed>>>0)&65535,seedHigh:(e.seed>>>0)>>>16});return out;}
 if(e.op==='normalize')return normalized(gpu,copy(gpu,maskField(gpu,e.a,a,b,cpuChannel)),e.reference===0?n:e.reference??192);
 const x=maskField(gpu,e.a,a,b,cpuChannel),y=e.b?maskField(gpu,e.b,a,b,cpuChannel):x,expressions={add:'xx+yy',mix:'xx*(1.-amount)+yy*amount',multiply:'xx*yy',difference:'abs(xx-yy)',invert:'1.-xx',ridge:'1.-abs(xx*2.-1.)',threshold:'1./(1.+exp(-(xx-amount)*sharpness))',warp:`sampleBoundary(x,p+vec2(yy-.5,(sampleBoundary(y,p+vec2(maskOffsetX,maskOffsetY)*size,boundaryMode).r-.5))*size*amount*maskDisplacementScale,boundaryMode).r`};
 const result=draw(gpu,n,`float xx=at(x,q).r,yy=at(y,q).r;result=vec4(${expressions[e.op]},0,0,0);`,{x,y},{...operationSettings(e),boundaryMode:e.boundary==='repeat'?0:e.boundary==='clamp'?2:1,amount:e.amount??0});return ['multiply','add'].includes(e.op)?result:norm(gpu,result);
}
function balanced(gpu,mask){
 // Only 256 histogram counts cross to CPU; parent images never do.
 const histogramSource=mask.n>420?resize(gpu,mask,420):mask,bins=gpu.texture(128),vertex=`#version 300 es\nprecision highp float;precision highp int;uniform sampler2D source;void main(){int n=textureSize(source,0).x;float v=texelFetch(source,ivec2(gl_VertexID%n,gl_VertexID/n),0).r;int k=int(floor(clamp(v,0.,1.)*255.));int tile=gl_VertexID%64;gl_Position=vec4((vec2(k%16+(tile%8)*16,k/16+(tile/8)*16)+.5)/128.*2.-1.,0,1);gl_PointSize=1.;}`;
 gpu.draw('void main(){result=vec4(1,0,0,0);}',bins,{source:histogramSource},{},{vertex,vertices:histogramSource.n*histogramSource.n,points:true,blend:'add',clear:true});
 const totals=draw(gpu,16,'float count=0.;for(int y=0;y<8;y++)for(int x=0;x<8;x++)count+=texelFetch(bins,q+ivec2(x,y)*16,0).r;result=vec4(count,0,0,0);',{bins});const counts=gpu.read(totals,1),cdf=new Float32Array(256);let sum=0;for(let i=0;i<256;i++){cdf[i]=(sum+counts[i]*.5)/(histogramSource.n*histogramSource.n);sum+=counts[i];}const table=gpu.upload(cdf,16);
 return draw(gpu,mask.n,'int k=int(floor(clamp(at(source,q).r,0.,1.)*255.));result=vec4(texelFetch(cdf,ivec2(k%16,k/16),0).r,0,0,0);',{source:mask,cdf:table});
}
function resultBundle(gpu,a,b,color,height=null,override={},requested=new Set(GRAPH_CHANNELS)){const out={n:a.n,nativeResolution:a.nativeResolution,structure:mergeStructures(a.structure,b.structure),derived:new Map(),color,height:height??average(gpu,a.height,b.height)};for(const k of ['density','coverage','u','v','chemA','chemB'])if(requested.has(k)&&!(k in override))out[k]=average(gpu,a[k],b[k]);for(const [k,v] of Object.entries(override))if(k==='structure'||requested.has(k))out[k]=v;return out;}
function compose(gpu,node,inputA,inputB,method,cpuChannel,requested=new Set(GRAPH_CHANNELS),keepReference=true){const a=node.reverse?inputB:inputA,b=node.reverse?inputA:inputB,n=a.n,m=node.amount,ca=usesReference(method)?a.reference??a:a,cb=usesReference(method)?b.reference??b:b;const h=hybridSettings(node,method),drawSettings=(g,n,body,textures={},uniforms={},scalar=true)=>draw(g,n,body,textures,{...Object.fromEntries(Object.entries(h).filter(([,v])=>typeof v==='number')),...uniforms},scalar);let color,height=null,override={};
 if(method==='advect'){const result=drawSettings(gpu,n,'vec2 pos=p;for(int i=0;i<int(steps);i++)pos-=vec2(sampleGrid(u,pos).r,sampleGrid(v,pos).r)*size/96.*stepSize;result=vec4(clamp(sampleGrid(material,pos).rgb*(1.-sourceContribution)+at(source,q).rgb*sourceContribution,0.,1.),sampleGrid(height,pos).r);',{u:a.u,v:a.v,material:b.color,source:a.color,height:b.height},{amount:m},false);color=result;height=drawSettings(gpu,n,'result=vec4(at(source,q).a,0,0,0);',{source:result});}
 else if(method==='guided'){const result=textureGuided(gpu,node,a,b,channel(gpu,cb,node.guideChannel,cpuChannel));color=result.color;override.density=result.density;}
 else if(method==='coupled'){
  const chemistry=textureCoupled(gpu,node,ca.density,channel(gpu,cb,node.guideChannel,cpuChannel)),growth=resize(gpu,chemistry.field,n);
  override={density:growth,chemA:resize(gpu,chemistry.u,n),chemB:resize(gpu,chemistry.v,n)};
  height=drawSettings(gpu,n,'result=vec4(at(b,q).r*.5+at(growth,q).r*.5,0,0,0);',{b:b.height,growth});
  color=drawSettings(gpu,n,'float t=clamp(at(growth,q).r*1.4,0.,1.);result=vec4(clamp(at(b,q).rgb*(.35+t*.5)+at(a,q).rgb*(1.-t)*.55+pow(t,4.)*vec3(.12,.15,.18),0.,1.),0);',{a:a.color,b:b.color,growth},{},false);
 }
 else if(['grow','fracture','deposit','recursive'].includes(method)){
  // Read only inputs actually sampled by the sequential structural algorithm.
  // Parent color, height, chemistry and intermediate composites stay resident.
  const spec=structuralSettings(node,method);
  const density=spec.op==='deposition'?null:gpu.read(ca.density,1),guide=(u,v)=>sample(density,ca.n,u*ca.n,v*ca.n);
  let velocity=()=>[0,0];if(['growth','branches','physarum'].includes(spec.op)){const u=gpu.read(cb.u,1),v=gpu.read(cb.v,1);velocity=(x,y)=>[sample(u,cb.n,x*cb.n,y*cb.n),sample(v,cb.n,x*cb.n,y*cb.n)];}
  let pattern,model;if(spec.op==='deposition')pattern=resize(gpu,textureDeposition(gpu,spec,ca.density,cb.u,cb.v),n);
  else if(spec.op==='physarum')pattern=resize(gpu,gpu.upload(simulateStructure(spec,guide,velocity),96),n);
  else if(spec.op==='flame')pattern=resize(gpu,gpu.upload(flame(spec,420,guide),420),n);
  else{model=geometry(spec,guide,velocity);model.referenceResolution=420;pattern=gpuGeometry(model,n,'density',true)??gpu.upload(rasterizeGeometry(model,n),n);}
  override.density=pattern;if(model)override.structure=mergeStructures(mergeStructures(a.structure,b.structure),model);
  height=drawSettings(gpu,n,`result=vec4(${method==='fracture'?'at(b,q).r-at(pattern,q).r*amount':'at(b,q).r*.45+at(pattern,q).r*.55'},0,0,0);`,{b:b.height,pattern},{amount:m});
  const regions=model&&method==='fracture'&&node.variant%2?gpu.upload(rasterizeGeometry(model,n,'region'),n):null;
  color=drawSettings(gpu,n,`float t=clamp(at(pattern,q).r*(1.+amount),0.,1.);vec3 c=${method==='deposit'?'at(b,q).rgb*exp(-(1.-at(a,q).rgb)*t*3.)':'at(b,q).rgb*(1.-t)+at(a,q).rgb*t'};${regions?'c*=.7+at(regions,q).r*.5;':''}result=vec4(clamp(c,0.,1.),0);`,{a:a.color,b:b.color,pattern,...(regions?{regions}:{})},{amount:m},false);
 }
 else if(method==='shade'){const geometry=norm(gpu,drawSettings(gpu,n,'result=vec4(at(material,q).r*geometryWeight+at(density,q).r*(1.-geometryWeight),0,0,0);',{material:channel(gpu,a,node.materialChannel,cpuChannel),density:a.density})),broad=textureBlur(gpu,b.color,n,n*h.blurRadius);color=drawSettings(gpu,n,'float light=ambient+diffuse*pow(at(geometry,q).r,shadingExponent);result=vec4(clamp((at(b,q).rgb*(.4+amount*.5)+at(broad,q).rgb*(.6-amount*.5))*light+at(a,q).rgb*.12*(1.-amount),0.,1.),0);',{geometry,broad,a:a.color,b:b.color},{amount:m,detail:node.detail},false);height=drawSettings(gpu,n,'result=at(a,q)*.8+at(b,q)*.2;',{a:a.height,b:b.height});override.density=a.density;}
 else if(method==='relief'){height=drawSettings(gpu,n,'result=vec4(at(b,q).r+sign*(at(relief,q).r-.5)*amount*heightScale,0,0,0);',{b:b.height,relief:channel(gpu,a,node.variant%2?'distance':'density',cpuChannel)},{sign:node.variant<2?1:-1,amount:m});color=drawSettings(gpu,n,'vec2 d=vec2(sampleGrid(height,p+vec2(size/420.,0)).r-sampleGrid(height,p-vec2(size/420.,0)).r,sampleGrid(height,p+vec2(0,size/420.)).r-sampleGrid(height,p-vec2(0,size/420.)).r)*.5*slopeStrength;float light=clamp((dot(d,vec2(cos(angle),sin(angle)))+lightElevation)/sqrt(1.+dot(d,d)),0.,1.);result=vec4(clamp((at(b,q).rgb*.88+at(a,q).rgb*.12)*(ambient+light*diffuse)+pow(light,shininess)*specular,0.,1.),0);',{height,a:a.color,b:b.color},{angle:node.detail*6.283},false);}
 else if(method==='multiscale'){const radius=n*h.blurRadius,lowA=textureBlur(gpu,a.color,n,radius),lowB=textureBlur(gpu,b.color,n,radius*h.backgroundRadiusRatio),lowH=textureBlur(gpu,a.height,n,radius);color=drawSettings(gpu,n,'result=vec4(clamp(at(lowB,q).rgb*(.45+amount*.2)+at(b,q).rgb*.25+(at(a,q).rgb-at(lowA,q).rgb)*(.8+amount*1.3)+at(a,q).rgb*.12,0.,1.),0);',{lowA,lowB,a:a.color,b:b.color},{amount:m},false);height=drawSettings(gpu,n,'result=vec4(at(b,q).r+(at(a,q).r-at(low,q).r)*amount,0,0,0);',{a:a.height,b:b.height,low:lowH},{amount:m});}
 else if(method==='iridescent'){height=a.height;color=drawSettings(gpu,n,'vec2 d=vec2(sampleGrid(height,p+vec2(size/420.,0)).r-sampleGrid(height,p-vec2(size/420.,0)).r,sampleGrid(height,p+vec2(0,size/420.)).r-sampleGrid(height,p-vec2(0,size/420.)).r)*.5*slopeStrength;float co=1./sqrt(1.+dot(d,d)),inside=sqrt(1.-(1.-co*co)/(refractiveIndex*refractiveIndex)),thickness=baseThickness+at(density,q).r*thicknessRange,fresnel=.04+.96*pow(1.-co,5.);vec3 interference=.5+.5*cos(4.*3.141592653589793*refractiveIndex*thickness*inside/vec3(650,510,440));result=vec4(clamp(at(b,q).rgb*(.35+.45*co)+(.15+.55*interference)*(.35+fresnel*.65),0.,1.),0);',{height,density:a.density,b:b.color},{amount:m},false);}
 else if(method==='chromaticDispersion'){
  const effect=gpuPostprocess(copy(gpu,b.color,false),n,[{op:'chromatic',amount:.55+m*.4,channelShift:h.channelShift,angle:node.detail}],true,node.seed);
  color=drawSettings(gpu,n,'vec3 fx=at(effect,q).rgb;if(variant>.5){float angle=at(orientation,q).r*6.283;vec2 d=vec2(cos(angle),sin(angle))*size*samplingDistance;fx=(fx+sampleGrid(effect,p+d).rgb+sampleGrid(effect,p-d).rgb)/3.;}result=vec4(clamp(fx,0.,1.),0);',{effect,orientation:channel(gpu,a,'orientation',cpuChannel)},{amount:m,variant:node.variant%2},false);
 }
 else {const mask=norm(gpu,maskField(gpu,node.mask,a,b,cpuChannel));if(method==='mask'){const spatial=balanced(gpu,mask);color=drawSettings(gpu,n,'float s=at(spatial,q).r,alpha=clamp((s-.5)*contrast+.5,.03,.97);if(variant==1.)alpha=clamp(alpha+edgeInfluence*(at(edgeA,q).r-at(edgeB,q).r),0.,1.);if(variant==2.)alpha=.5+bandAmplitude*sin(s*bandFrequency*3.141592653589793);result=vec4(clamp(at(a,q).rgb*alpha+at(b,q).rgb*(1.-alpha),0.,1.),0);',{spatial,a:a.color,b:b.color,edgeA:channel(gpu,a,'edge',cpuChannel),edgeB:channel(gpu,b,'edge',cpuChannel)},{detail:node.detail,variant:node.variant},false);height=drawSettings(gpu,n,'float m=at(mask,q).r;result=at(a,q)*m+at(b,q)*(1.-m);',{mask,a:a.height,b:b.height});}
 else{const effect=gpuPostprocess(copy(gpu,b.color,false),n,[{op:node.effect,amount:.55+m*.4,channelShift:h.channelShift,angle:node.detail}],true,node.seed);color=drawSettings(gpu,n,'float t=clamp(at(mask,q).r*maskGain,0.,1.);vec3 fx=at(effect,q).rgb;if(variant>.5){float angle=at(orientation,q).r*6.283;vec2 d=vec2(cos(angle),sin(angle))*size*samplingDistance;fx=(fx+sampleGrid(effect,p+d).rgb+sampleGrid(effect,p-d).rgb)/3.;}result=vec4(clamp(at(b,q).rgb*(1.-t)+fx*t+at(a,q).rgb*guideContribution*t,0.,1.),0);',{effect,mask,orientation:channel(gpu,a,'orientation',cpuChannel),a:a.color,b:b.color},{amount:m,variant:node.variant%2},false);}}
 const out=method==='chromaticDispersion'?{...b,color,derived:new Map()}:resultBundle(gpu,a,b,color,height,override,requested);if(keepReference&&a.reference&&b.reference)out.reference=compose(gpu,{...node,reverse:false},a.reference,b.reference,method,cpuChannel);return out;
}
function symmetrical(gpu,b,s){if(!s)return b;const out={...b,derived:new Map(),structure:undefined,color:textureSymmetry(gpu,b.color,s,step=>colors[(step.paletteOffset??1)%colors.length])};for(const k of ['height','density','coverage','chemA','chemB'])if(b[k])out[k]=textureSymmetry(gpu,b[k],s);
 if(b.u&&b.v)Object.assign(out,textureVectors(gpu,b.u,b.v,s,mapSpace));if(b.reference)out.reference=symmetrical(gpu,b.reference,s);return out;
}
function retained(bundles){const keep=new Set();for(const b of bundles){for(const k of core)if(b[k])keep.add(b[k]);for(const t of b.derived.values())keep.add(t);if(b.reference)for(const t of retained([b.reference]))keep.add(t);}return keep;}
// Canonical postorder DAG content excludes incidental node IDs. Reusing an ID
// after editing a source/operator cannot produce a stale hit.
function bundleKey(graph,root,n,referencePreview){const nodes=[],ids=new Map();function visit(key){if(ids.has(key))return ids.get(key);const node=graph.nodes[key];let content=node;if(node.kind!=='source'){const {a,b,...own}=node;content={...own,a:visit(a),b:visit(b)};}const id=nodes.length;nodes.push(content);ids.set(key,id);return id;}visit(root);return JSON.stringify([n,!!referencePreview,nodes]);}
// Mixed boundaries are already simulated. Their canonical reference is not
// consumed by downstream image operations, so only output-resolution fields upload.
function uploadBundle(gpu,b){const out={n:b.n,nativeResolution:b.nativeResolution,structure:b.structure,derived:new Map()};for(const k of core)if(b[k])out[k]=gpu.upload(b[k],b.n,k==='color'?3:1);return out;}
function snapshot(b){const out={n:b.n,nativeResolution:b.nativeResolution,structure:b.structure,derived:new Map()};for(const k of core)if(b[k])out[k]=b[k];return out;}
export function residentHybrid(g,size,onProgress,options,cpuChannel){
 if(!gpuAvailable())return null;validateProgram(g);const n=options.nativeResolution?size:options.referencePreview?512:Math.min(size,512);if(n<192)return null;
 const cacheable=!options.nativeResolution&&options.gpuCache!==false;const cacheKey=!cacheable?null:JSON.stringify([g,size,!!options.referencePreview,!!options.cpuBundles]);if(cacheKey&&previews.has(cacheKey)){const pixels=previews.get(cacheKey);previews.delete(cacheKey);previews.set(cacheKey,pixels);onProgress('Reusing rendered hybrid preview');return pixels.slice();}
 const graph=g.graph,demands=graphDemands(graph,{full:options.fullChannels===true}),references=referenceNodes(graph),seen=new Set(),uses=new Map();let eligible=true;
 function count(key){if(seen.has(key))return;seen.add(key);if(options.cpuBundles?.has(key))return;const node=graph.nodes[key];if(!residentNodeSupported(node,n))eligible=false;if(node.kind!=='source')for(const parent of [node.a,node.b]){uses.set(parent,(uses.get(parent)??0)+1);count(parent);}}
 count(graph.root);if(!eligible)return null;
 const pixels=gpuRun('residentHybrid',gpu=>{if(!gpu.gl.getExtension('EXT_float_blend'))return null;const local=new Map(),pending=new Map();let pendingBytes=0;
 function stage(key,b){const value=snapshot(b),targets=retained([value]),bytes=[...targets].reduce((sum,t)=>sum+textureBytes(t),0);if(bytes>GPU_CACHE_BYTES)return;pending.set(key,{value,targets,bytes});pendingBytes+=bytes;while(pending.size>GPU_CACHE_ENTRIES||pendingBytes>GPU_CACHE_BYTES){const k=pending.keys().next().value;pendingBytes-=pending.get(k).bytes;pending.delete(k);}}
 function visit(key){if(local.has(key))return local.get(key);const node=graph.nodes[key],keyValue=cacheable?JSON.stringify([!!options.cpuBundles,[...demands.get(key)].sort(),bundleKey(graph,key,n,options.referencePreview)]):null,hit=keyValue?(pending.get(keyValue)?.value??gpu.cache.get(keyValue)):null;let b;if(hit){b=snapshot(hit);local.set(key,b);return b;}if(options.cpuBundles?.has(key)){b=uploadBundle(gpu,options.cpuBundles.get(key));}else if(node.kind==='source'){onProgress('Rendering parent fields on GPU');b=sourceBundle(gpu,node.genome,n,!!options.nativeResolution,onProgress,cpuChannel,demands.get(key));if(!b)throw new Error('Resident source unavailable');if(options.nativeResolution&&!options.cpuBundles&&(references.has(key)||options.fullReferences)){b.reference=sourceBundle(gpu,node.genome,420,false,onProgress,cpuChannel);density(gpu,b.reference,cpuChannel);}}else{const a=visit(node.a),bb=visit(node.b);onProgress('Combining parent textures on GPU');const needed=new Set();for(const k of pipelineDemands(node.pipeline,[...demands.get(key)])[0])addChannel(needed,k);const keepReference=references.has(key)||options.fullReferences===true;
 // Intermediate stack outputs can feed a different method; retain their full
 // channels, with the planner retaining the corresponding parent inputs.
 b=compose(gpu,node,a,bb,node.method,cpuChannel,node.stack.length?new Set([...STORED_CHANNELS,...needed]):needed,keepReference);for(const [index,method] of node.stack.entries())b=compose(gpu,{...node,reverse:false},b,bb,method,cpuChannel,index<node.stack.length-1?new Set([...STORED_CHANNELS,...needed]):needed,keepReference);b=finishPipeline(gpu,symmetrical(gpu,b,node.symmetry),node,a,bb,cpuChannel,demands.get(key));for(const p of [node.a,node.b]){uses.set(p,uses.get(p)-1);if(!uses.get(p))local.delete(p);}}
 b={...projectBundle(b,demands.get(key)),structure:b.structure,derived:new Map(),...(b.reference?{reference:b.reference}:{})};local.set(key,b);if(keyValue&&key!==graph.root)stage(keyValue,b);const keep=retained(local.values());for(const entry of pending.values())for(const t of entry.targets)keep.add(t);for(const t of [...gpu.targets])if(!keep.has(t))gpu.free(t);return b;}
 const out=visit(graph.root),color=resize(gpu,out.color,size,0,false);const pixels=gpu.readBytes(color);gpu.cache.commit([...pending].map(([key,e])=>[key,e.value,e.targets]));return pixels;
 });
 if(pixels&&cacheKey){previews.set(cacheKey,pixels.slice());previewBytes+=pixels.byteLength;while(previews.size>12||previewBytes>16*1024*1024){const key=previews.keys().next().value;previewBytes-=previews.get(key).byteLength;previews.delete(key);}}return pixels;
}

function scalarContext(gpu,a,b,cpuChannel){const read=new Map(),ctx={...context(a.n),nativeResolution:!!a.nativeResolution,bindingKey:'gpu:'+bundleIds(a)+bundleIds(b)};ctx.resolveTexture=(p,k)=>channel(gpu,p==='a'?a:b,k,cpuChannel);ctx.resolveChannel=(p,k)=>{const key=p+':'+k;if(!read.has(key))read.set(key,gpu.read(ctx.resolveTexture(p,k),1));return read.get(key);};ctx.resolveBundle=p=>({n:a.n,u:ctx.resolveChannel(p,'u'),v:ctx.resolveChannel(p,'v')});return ctx;}
const ids=new WeakMap();let serial=0;function bundleIds(b){if(!ids.has(b))ids.set(b,++serial);return ids.get(b)+':';}
function finishPipeline(gpu,b,node,a,bb,cpuChannel,requested=null){if(!node.pipeline?.length)return b;const needed=requested?pipelineDemands(node.pipeline,[...requested])[0]:null;if(needed){for(const k of needed)if(!b[k])b[k]=channel(gpu,b,k,cpuChannel);b={...projectBundle(b,needed),derived:new Map(),...(b.reference?{reference:b.reference}:{})};}if(b.structure&&node.pipeline.some(s=>['transform','deform'].includes(s.op)))for(const k of ['age','region','thickness','tangent'])if(!needed||needed.has(k))b[k]=channel(gpu,b,k,cpuChannel);const out=textureImagePipeline(gpu,b,node.pipeline,node.seed,scalarContext(gpu,a,bb,cpuChannel),(self,k)=>channel(gpu,self,k,cpuChannel));if(b.reference)out.reference=finishPipeline(gpu,b.reference,node,a.reference??a,bb.reference??bb,cpuChannel);return out;}
