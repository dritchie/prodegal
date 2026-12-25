import {usesReference} from './graph-demand.js?v=warp-distance-1';
import {isVectorExpression} from './expression-types.js?v=warp-distance-1';
import {operationSettings,hybridSettings,structuralSettings} from './operation-settings.js';
import {radialToShape} from './field-format.js?v=warp-distance-1';
import {paintNodes} from './image-graph.js';
import {renderPrograms as decodePrograms} from './program-format.js';
import {pipelineDemands,projectBundle,geometryNeedsParents} from './pipeline-demand.js?v=warp-distance-1';
import {auditMetrics,auditScore,auditScoreUpperBound} from './audit-scoring.js?v=warp-distance-1';
import {mixedGraphBoundaries} from './gpu-plan.js?v=warp-distance-1';
import {gpuAvailable} from './gpu.js?v=warp-distance-1';
import {gradient as grad,normalizeGrid} from './resolution.js?v=warp-distance-1';
import {gpuGuided,guidedPositions} from './gpu-guided.js?v=warp-distance-1';
import {residentHybrid} from './gpu-graph.js?v=warp-distance-1';
import {gpuReactionResult,prepareScalarSimulations} from './gpu-prepare.js?v=warp-distance-1';
import {gpuAdvect} from './gpu-hybrid.js?v=warp-distance-1';
import {geometry,rasterizeGeometry,simulateStructure,flame} from './structures.js?v=warp-distance-1';
import {thinFilm} from './materials.js?v=warp-distance-1';
import {pixelColors,preferenceScore} from './preferences.js?v=warp-distance-1';
import {transformScalar,transformVectors,transformImage,recolor} from './spatial.js?v=warp-distance-1';
import {renderPixels as renderSource,blur,postprocess,applyImagePipeline} from './engine.js?v=warp-distance-1';
import {context,field,getFlow,fbm,bindingKey} from './fields.js?v=warp-distance-1';
import {reaction,sample,sampleBoundary} from './simulation.js?v=warp-distance-1';
import {rng,clamp,walk,palettes,VECTOR_OPS} from './genetics.js?v=warp-distance-1';
import {METHODS,validateProgram} from './hybrid-genome.js?v=warp-distance-1';
// Parent bundles retain color, geometry, coverage, velocity and chemistry.
// Derived channels are computed lazily; the bounded LRU also shares unchanged
// parent simulations between speculative offspring in the same worker.
const nodeModels=new WeakMap();
function mergeStructures(models){const valid=models.filter(Boolean);if(!valid.length)return undefined;if(valid.length===1)return valid[0];return {kind:'composite',segments:valid.flatMap(m=>m.segments.map(s=>({...s,referenceResolution:s.referenceResolution??m.referenceResolution??192}))).slice(0,20000)};}

// TypedArray.from materializes an iterator before mapping. These dense fields
// need only one allocation and an indexed pass, preserving Float32 rounding.
function mapFloat32(values,fn){const out=new Float32Array(values.length);for(let i=0;i<out.length;i++)out[i]=fn(values[i],i);return out;}
const bundleCache=new Map();
// Seeds identify saved nodes, but imported/edited programs can reuse a seed.
// Include the complete dependency content so previews cannot reuse stale art.
function graphCacheKeys(graph){const keys=new Map();function key(id){if(keys.has(id))return keys.get(id);const node=graph.nodes[id],value=JSON.stringify(node)+(node.kind==='source'?'':key(node.a)+key(node.b));keys.set(id,value);return value;}key(graph.root);return keys;}
const sourceColorCache=new Map();
// Cache preview parent fields by their sampling size. Simulations retain their own fixed grids.
const sourceContexts=new Map();
function cached(map,key){if(!map.has(key))return;const value=map.get(key);map.delete(key);map.set(key,value);return value;}
function sourceContext(g,n){const key=JSON.stringify([g,n]);let ctx=cached(sourceContexts,key);if(!ctx){ctx=context(n);sourceContexts.set(key,ctx);while(sourceContexts.size>6)sourceContexts.delete(sourceContexts.keys().next().value);}return ctx;}
function remember(k,b){bundleCache.delete(k);bundleCache.set(k,b);while(bundleCache.size>6)bundleCache.delete(bundleCache.keys().next().value);return b}
const array=n=>new Float32Array(n*n);
const constant=(n,v)=>new Float32Array(n*n).fill(v);
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const normalize=a=>normalizeGrid(a,Math.sqrt(a.length),420);
// Preserve the reference chamfer sweep, storing each minimum once and
// normalizing in place instead of allocating through a callback.
function distanceTransform(a,n){const d=new Float32Array(n*n);for(let i=0;i<d.length;i++)d[i]=a[i]>.55?0:n;
for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;let v=d[i];if(x&&d[i-1]+1<v)v=d[i-1]+1;if(y&&d[i-n]+1<v)v=d[i-n]+1;if(x&&y&&d[i-n-1]+1.414<v)v=d[i-n-1]+1.414;d[i]=v;}
for(let y=n-1;y>=0;y--)for(let x=n-1;x>=0;x--){const i=y*n+x;let v=d[i];if(x<n-1&&d[i+1]+1<v)v=d[i+1]+1;if(y<n-1&&d[i+n]+1<v)v=d[i+n]+1;if(x<n-1&&y<n-1&&d[i+n+1]+1.414<v)v=d[i+n+1]+1.414;d[i]=v;}
const scale=n*.13;for(let i=0;i<d.length;i++)d[i]=Math.max(0,Math.min(1,d[i]/scale));return d;}
export function channel(b,key){if(b[key])return b[key];if(['age','region','thickness','tangent'].includes(key)){return b[key]=b.structure?rasterizeGeometry(b.structure,b.n,key==='tangent'?'orientation':key):new Float32Array(b.n*b.n);}const n=b.n;if(key==='luminance'){const a=array(n);for(let i=0;i<a.length;i++)a[i]=b.color[i*3]*.2126+b.color[i*3+1]*.7152+b.color[i*3+2]*.0722;return b[key]=a}if(key==='distance')return b[key]=distanceTransform(b.density,n);if(key==='speed')return b[key]=normalize(mapFloat32(b.u,(v,i)=>Math.hypot(v,b.v[i])));if(key==='vorticity'){const dx=grad(b.v,n).x,dy=grad(b.u,n).y;return b[key]=normalize(mapFloat32(dx,(v,i)=>v-dy[i]))}if(key==='orientation')return b[key]=mapFloat32(b.u,(v,i)=>(Math.atan2(b.v[i],v)+Math.PI)/(2*Math.PI));const g=grad(key==='edge'?channel(b,'luminance'):b.height,n);if(key==='edge')return b[key]=normalize(mapFloat32(g.x,(v,i)=>Math.hypot(v,g.y[i])));if(key==='normalX'||key==='normalY'){return b[key]=mapFloat32(g[key==='normalX'?'x':'y'],(v,i)=>.5+v*10*1/Math.sqrt(1+100*1**2*(g.x[i]**2+g.y[i]**2))*.5)}throw new Error(`Unknown channel ${key}`)}
function scalarResize(a,from,to){const out=array(to);for(let y=0;y<to;y++)for(let x=0;x<to;x++)out[y*to+x]=sample(a,from,x/to*from,y/to*from);return out}
function rgbSample(rgb,n,x,y,c){x=((x%n)+n)%n;y=((y%n)+n)%n;const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;const at=(xx,yy)=>rgb[(yy*n+xx)*3+c];return (at(ix,iy)*(1-fx)+at((ix+1)%n,iy)*fx)*(1-fy)+(at(ix,(iy+1)%n)*(1-fx)+at((ix+1)%n,(iy+1)%n)*fx)*fy}
function baseBundle(g,n,nativeResolution=false,sourceSize=Math.max(192,n)){if(g.pipeline?.length)return processBundle(baseBundle({...g,pipeline:[]},n,nativeResolution,sourceSize),g.pipeline,g.renderSeed??g.seed);if(nativeResolution)return nativeBaseBundle(g,n);const sourceKey=`${JSON.stringify(g)}:${sourceSize}`;let native=cached(sourceColorCache,sourceKey);const ctx=native?.context??sourceContext(g,sourceSize);if(!native){const channels={};const pixels=renderSource(g,sourceSize,()=>{},channels,{context:ctx,referenceSize:420,scaleStrokes:true,needHeight:paintNodes(g).some(l=>l.pipeline?.length)});native=new Float32Array(sourceSize*sourceSize*3);native.coverage=channels.coverage;native.height=channels.height;native.context=ctx;for(let i=0;i<sourceSize*sourceSize;i++)for(let c=0;c<3;c++)native[i*3+c]=pixels[i*4+c]/255;sourceColorCache.set(sourceKey,native);while(sourceColorCache.size>6)sourceColorCache.delete(sourceColorCache.keys().next().value)}const color=new Float32Array(n*n*3);if(n===sourceSize&&n>=200)color.set(native);else for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(let c=0;c<3;c++){let sum=0,count=0;const samples=n<200?Math.ceil(sourceSize/n):1;for(let sy=0;sy<samples;sy++)for(let sx=0;sx<samples;sx++){sum+=rgbSample(native,sourceSize,(x+(samples>1?(sx+.5)/samples:0))/n*sourceSize,(y+(samples>1?(sy+.5)/samples:0))/n*sourceSize,c);count++}color[(y*n+x)*3+c]=sum/count;}const height=array(n);let total=0;if(!native.height){for(const l of paintNodes(g)){const f=scalarResize(transformScalar(field(l.field,ctx),ctx.n,l.symmetry),ctx.n,n);for(let i=0;i<height.length;i++)height[i]+=f[i]*l.opacity;total+=l.opacity}for(let i=0;i<height.length;i++)height[i]/=total;if(g.symmetry)height.set(transformScalar(height,n,g.symmetry));}if(native.height)height.set(scalarResize(native.height,sourceSize,n));
const bundle={n,color,height,coverage:scalarResize(native.coverage,sourceSize,n),chemA:constant(n,1),chemB:constant(n,0)};const lum=normalize(channel(bundle,'luminance'));const edge=channel(bundle,'edge');bundle.density=mapFloat32(lum,(v,i)=>clamp(v*.65+edge[i]*.65));
const nodes=paintNodes(g).flatMap(l=>[...walk(l.field),...(l.treatment==='filaments'?[l.flow]:[])]),flowNode=nodes.find(x=>x.op==='fluid'||isVectorExpression(x));if(flowNode){const f=getFlow(flowNode,ctx),owner=paintNodes(g).find(l=>l.flow===flowNode||walk(l.field).includes(flowNode)),vectors=transformVectors(f.u,f.v,f.n,owner?.symmetry);const finalVectors=transformVectors(vectors.u,vectors.v,f.n,g.symmetry);bundle.u=scalarResize(finalVectors.u,f.n,n);bundle.v=scalarResize(finalVectors.v,f.n,n)}else{const gr=grad(height,n);bundle.u=mapFloat32(gr.y,v=>v*30);bundle.v=mapFloat32(gr.x,v=>-v*30)}const chemistry=[...ctx.simCache.values()].find(x=>x.field&&x.u&&x.v);if(chemistry){bundle.chemA=scalarResize(chemistry.u,96,n);bundle.chemB=scalarResize(chemistry.v,96,n)}if(ctx.structures?.size)bundle.structure=mergeStructures([...ctx.structures.values()]);return bundle}
function nativeBaseBundle(g,n){
 const channels={},pixels=renderSource(g,n,()=>{},channels,{nativeResolution:true,referenceSize:420}),color=new Float32Array(n*n*3);
 for(let i=0;i<n*n;i++)for(let c=0;c<3;c++)color[i*3+c]=pixels[i*4+c]/255;
 const ctx=channels.context,height=channels.height,bundle={n,nativeResolution:true,color,height,coverage:channels.coverage,chemA:constant(n,1),chemB:constant(n,0)};
 const lum=normalize(channel(bundle,'luminance')),edge=channel(bundle,'edge');bundle.density=mapFloat32(lum,(v,i)=>clamp(v*.65+edge[i]*.65));
 const nodes=paintNodes(g).flatMap(l=>[...walk(l.field),...(l.treatment==='filaments'?[l.flow]:[])]),flowNode=nodes.find(x=>x.op==='fluid'||isVectorExpression(x));
 if(flowNode){const f=getFlow(flowNode,ctx),owner=paintNodes(g).find(l=>l.flow===flowNode||walk(l.field).includes(flowNode)),vectors=transformVectors(f.u,f.v,f.n,owner?.symmetry),final=transformVectors(vectors.u,vectors.v,f.n,g.symmetry);bundle.u=scalarResize(final.u,f.n,n);bundle.v=scalarResize(final.v,f.n,n)}else{const gr=grad(height,n);bundle.u=mapFloat32(gr.y,v=>v*30);bundle.v=mapFloat32(gr.x,v=>-v*30)}
 const chemistry=[...ctx.simCache.values()].find(x=>x.field&&x.u&&x.v);if(chemistry){bundle.chemA=scalarResize(chemistry.u,ctx.simN,n);bundle.chemB=scalarResize(chemistry.v,ctx.simN,n)}if(ctx.structures?.size)bundle.structure=mergeStructures([...ctx.structures.values()]);lazyField(bundle,'reference',()=>baseBundle(g,420,false,420));return bundle;
}
export function neutralize(b,lazy=false){const out={n:b.n,color:new Float32Array(b.color.length)};for(let c=0;c<3;c++){let m=0;for(let i=c;i<b.color.length;i+=3)m+=b.color[i];m/=b.n*b.n;for(let i=c;i<b.color.length;i+=3)out.color[i]=m}for(const key of ['height','density','coverage','chemA','chemB']){if(lazy)lazyField(out,key,()=>constant(b.n,mean(b[key])));else out[key]=constant(b.n,mean(b[key]));}for(const key of ['u','v']){if(lazy)lazyField(out,key,()=>array(b.n));else out[key]=array(b.n);}return out}
export function maskField(expr,a,b){const n=a.n,len=n*n;if(expr.op==='radial')return field(radialToShape(expr,false),boundContext(a,b));if(['isocontour','distanceTransform'].includes(expr.op)||expr.op==='shapes'||expr.op==='fbm'&&expr.coordinateSpace!=='legacyMask')return field(expr,boundContext(a,b));if(expr.op==='field')return field(expr.field,boundContext(a,b));if(expr.op==='channel')return channel(expr.parent==='a'?a:b,expr.channel);if(['noise','fbm','cells','waves'].includes(expr.op)){const out=array(n),r=rng(expr.seed),cx=r(),cy=r(),phase=r()*6.28;for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/n,v=y/n;let value;if(['noise','fbm'].includes(expr.op))value=fbm(u*(expr.frequency??expr.scale)+2,v*(expr.frequency??expr.scale)+2,expr.seed,expr);if(expr.op==='waves')value=.5+.5*Math.sin((u*Math.cos(phase)+v*Math.sin(phase))*expr.scale*3);if(expr.op==='cells')value=1-Math.abs(Math.sin(u*expr.scale+Math.sin(v*5))*Math.cos(v*expr.scale));out[y*n+x]=value}return out}
if(expr.op==='normalize')return normalize(maskField(expr.a,a,b));
const x=maskField(expr.a,a,b),y=expr.b?maskField(expr.b,a,b):null,out=array(n),m=expr.amount,cfg=operationSettings(expr);for(let i=0;i<len;i++){switch(expr.op){case'add':out[i]=x[i]+y[i];break;case'mix':out[i]=x[i]*(1-m)+y[i]*m;break;case'multiply':out[i]=x[i]*y[i];break;case'difference':out[i]=Math.abs(x[i]-y[i]);break;case'invert':out[i]=1-x[i];break;case'ridge':out[i]=1-Math.abs(x[i]*2-1);break;case'threshold':out[i]=1/(1+Math.exp(-(x[i]-m)*cfg.sharpness));break;case'warp':out[i]=sampleBoundary(x,n,i%n+(y[i]-.5)*n*m*cfg.maskDisplacementScale,Math.floor(i/n)+(sampleBoundary(y,n,i%n+cfg.maskOffsetX*n,Math.floor(i/n)+cfg.maskOffsetY*n,expr.boundary)-.5)*n*m*cfg.maskDisplacementScale,expr.boundary);break;default:throw new Error(`Unknown expression ${expr.op}`)}}return ['multiply','add'].includes(expr.op)?out:normalize(out)}
// Audit stacks demand fields through normal property access. Cache each exact
// Float32 result on first use; overrides never allocate the unused average.
function lazyField(out,key,compute){const save=value=>Object.defineProperty(out,key,{value,writable:true,enumerable:true,configurable:true});Object.defineProperty(out,key,{enumerable:true,configurable:true,get(){const value=compute();save(value);return value;},set:save});}
function resultBundle(a,b,color,height=null,lazy=false){
 const n=a.n,out={n,nativeResolution:a.nativeResolution,color};
 const field=(key,compute)=>{if(lazy)lazyField(out,key,compute);else out[key]=compute();};
 field('structure',()=>mergeStructures([a.structure,b.structure]));field('height',()=>height??mapFloat32(a.height,(v,i)=>(v+b.height[i])*.5));
 for(const k of ['density','coverage','u','v','chemA','chemB'])field(k,()=>mapFloat32(a[k],(v,i)=>(v+b[k][i])*.5));return out;
}
function scalarBlur(a,n,r){const rgb=new Float32Array(a.length*3);for(let i=0;i<a.length;i++)rgb[i*3]=rgb[i*3+1]=rgb[i*3+2]=a[i];const soft=blur(rgb,n,r);return mapFloat32(a,(_,i)=>soft[i*3])}
function drawStroke(color,density,n,x,y,col,alpha,width){const rad=Math.max(.7*n/420,width);for(let yy=Math.max(0,Math.floor(y-rad));yy<=Math.min(n-1,Math.ceil(y+rad));yy++)for(let xx=Math.max(0,Math.floor(x-rad));xx<=Math.min(n-1,Math.ceil(x+rad));xx++){const weight=clamp(1-Math.hypot(xx-x,yy-y)/rad)*alpha,i=yy*n+xx;density[i]=Math.max(density[i],weight);for(let c=0;c<3;c++)color[i*3+c]=color[i*3+c]*(1-weight)+col[c]*weight}}
function balancedMask(values){let lo=Infinity,hi=-Infinity;for(const v of values){lo=Math.min(lo,v);hi=Math.max(hi,v)}if(hi-lo<1e-6)return mapFloat32(values,()=>.5);const histogram=new Uint32Array(256),cdf=new Float32Array(256);const n=Math.sqrt(values.length),sn=Math.min(n,420);for(let y=0;y<sn;y++)for(let x=0;x<sn;x++)histogram[Math.floor(clamp(sample(values,n,x/sn*n,y/sn*n))*255)]++;let cumulative=0;for(let i=0;i<256;i++){cdf[i]=(cumulative+histogram[i]*.5)/(sn*sn);cumulative+=histogram[i]}return mapFloat32(values,v=>cdf[Math.floor(clamp(v)*255)])}
export function compose(node,inputA,inputB,method=node.method,preparedChemistry=null,colorOnly=false,lazyFields=false){const h=hybridSettings(node,method);let a=node.reverse?inputB:inputA,b=node.reverse?inputA:inputB;const ca=usesReference(method)?a.reference??a:a,cb=usesReference(method)?b.reference??b:b,n=a.n,len=n*n,m=node.amount,color=new Float32Array(len*3),r=rng(node.seed),mask=['mask','effects'].includes(method)?normalize(maskField(node.mask,a,b)):null;let height=null,density=null,chemistry=null;
if(method==='mask'){const spatial=balancedMask(mask);for(let i=0;i<len;i++){let alpha=clamp((spatial[i]-.5)*h.contrast+.5,.03,.97);if(node.variant===1)alpha=clamp(alpha+h.edgeInfluence*(channel(a,'edge')[i]-channel(b,'edge')[i]));if(node.variant===2)alpha= .5+h.bandAmplitude*Math.sin(spatial[i]*h.bandFrequency*Math.PI);for(let c=0;c<3;c++)color[i*3+c]=a.color[i*3+c]*alpha+b.color[i*3+c]*(1-alpha)}if(!colorOnly)height=mapFloat32(a.height,(v,i)=>v*mask[i]+b.height[i]*(1-mask[i]))}
else if(method==='shade'){const geometry=normalize(mapFloat32(channel(a,node.materialChannel),(v,i)=>v*h.geometryWeight+a.density[i]*(1-h.geometryWeight))),broad=blur(b.color,n,n*h.blurRadius);for(let i=0;i<len;i++){const v=geometry[i],light=h.ambient+h.diffuse*Math.pow(v,h.shadingExponent);for(let c=0;c<3;c++){const material=b.color[i*3+c]*(.4+m*.5)+broad[i*3+c]*(.6-m*.5);color[i*3+c]=material*light+a.color[i*3+c]*.12*(1-m)}}if(!colorOnly){height=mapFloat32(a.height,(v,i)=>v*.8+b.height[i]*.2);density=a.density.slice()}}
else if(method==='guided'){const guideValues=channel(cb,node.guideChannel),accelerated=gpuGuided(node,a,b,guideValues);if(accelerated){color.set(accelerated.color);density=accelerated.density;}else{
 for(let i=0;i<color.length;i++)color[i]=b.color[i]*h.backgroundContribution+a.color[i]*.12;density=array(n);
 const guide=grad(guideValues,cb.n),cn=ca.n,drivers=new Float32Array(cn*cn*4);
 for(let y=0;y<cn;y++)for(let x=0;x<cn;x++){const i=y*cn+x;drivers[i*4]=sample(guide.x,cb.n,x/cn*cb.n,y/cn*cb.n);drivers[i*4+1]=sample(guide.y,cb.n,x/cn*cb.n,y/cn*cb.n);drivers[i*4+2]=ca.u[i];drivers[i*4+3]=ca.v[i];}
 const points=guidedPositions(node,cn,false,ca.density,drivers);
 for(let k=0;k<points.length;k+=4){const x=points[k]*n/cn,y=points[k+1]*n/cn,col=[0,1,2].map(c=>clamp(rgbSample(b.color,n,x,y,c)*1.25+rgbSample(a.color,n,x,y,c)*.25+.08));drawStroke(color,density,n,x,y,col,h.strokeOpacity,n/420*h.strokeRadius);}
}}
else if(method==='advect'){const accelerated=gpuAdvect(a,b,m,h);if(accelerated){color.set(accelerated.color);height=accelerated.height;}else{height=array(n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let xx=x,yy=y;for(let t=0;t<h.steps;t++){const u=sample(a.u,n,xx,yy),v=sample(a.v,n,xx,yy),factor=n/96*h.stepSize;xx-=u*factor;yy-=v*factor}const i=y*n+x;for(let c=0;c<3;c++)color[i*3+c]=rgbSample(b.color,n,xx,yy,c)*(1-h.sourceContribution)+a.color[i*3+c]*h.sourceContribution;height[i]=sample(b.height,n,xx,yy)}}}
else if(method==='relief'){const relief=channel(a,node.variant%2?'distance':'density'),sign=node.variant<2?1:-1;height=mapFloat32(b.height,(v,i)=>v+sign*(relief[i]-.5)*m*h.heightScale);const normal=grad(height,n),angle=node.detail*6.283;for(let i=0;i<len;i++){const dx=normal.x[i]*h.slopeStrength,dy=normal.y[i]*h.slopeStrength,light=clamp((dx*Math.cos(angle)+dy*Math.sin(angle)+h.lightElevation)/Math.sqrt(1+dx*dx+dy*dy));for(let c=0;c<3;c++)color[i*3+c]=(b.color[i*3+c]*.88+a.color[i*3+c]*.12)*(h.ambient+light*h.diffuse)+Math.pow(light,h.shininess)*h.specular}}
else if(method==='multiscale'){const radius=n*h.blurRadius,lowA=blur(a.color,n,radius),lowB=blur(b.color,n,radius*h.backgroundRadiusRatio);for(let i=0;i<color.length;i++){const detail=a.color[i]-lowA[i];color[i]=lowB[i]*(.45+m*.2)+b.color[i]*.25+detail*(.8+m*1.3)+a.color[i]*.12}if(!colorOnly){const lowH=scalarBlur(a.height,n,radius);height=mapFloat32(b.height,(v,i)=>v+(a.height[i]-lowH[i])*m)}}
else if(method==='coupled'){const sn=96,seed=scalarResize(ca.density,ca.n,sn),feed=scalarResize(channel(cb,node.guideChannel),cb.n,sn);chemistry=preparedChemistry??reaction(sn,{op:'reaction',seed:node.seed,scale:.5,detail:node.detail,bias:.5,...h},h.iterations,{seed,feed});const growth=scalarResize(chemistry.field,sn,n);if(!colorOnly)height=mapFloat32(b.height,(v,i)=>v*.5+growth[i]*.5);density=growth;for(let i=0;i<len;i++){const t=clamp(growth[i]*1.4);for(let c=0;c<3;c++)color[i*3+c]=b.color[i*3+c]*(.35+t*.5)+a.color[i*3+c]*(1-t)*.55+Math.pow(t,4)*(.12+c*.03)}}
else if(['effects','chromaticDispersion'].includes(method)){const affected=postprocess(b.color,n,[{op:method==='chromaticDispersion'?'chromatic':node.effect,amount:.55+m*.4,channelShift:h.channelShift,angle:node.detail}],node.seed);const orientation=channel(a,'orientation');for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,t=method==='chromaticDispersion'?1:clamp(mask[i]*h.maskGain);for(let c=0;c<3;c++){let fx=affected[i*3+c];if(node.variant%2){const angle=orientation[i]*6.283,dx=Math.cos(angle)*n*h.samplingDistance,dy=Math.sin(angle)*n*h.samplingDistance;fx=(fx+rgbSample(affected,n,x+dx,y+dy,c)+rgbSample(affected,n,x-dx,y-dy,c))/3}color[i*3+c]=method==='chromaticDispersion'?fx:b.color[i*3+c]*(1-t)+fx*t+a.color[i*3+c]*h.guideContribution*t}}}
else if(['grow','fracture','deposit','recursive'].includes(method)){
 const guide=(u,v)=>sample(ca.density,ca.n,u*ca.n,v*ca.n),velocity=(u,v)=>[sample(cb.u,cb.n,u*cb.n,v*cb.n),sample(cb.v,cb.n,u*cb.n,v*cb.n)],spec=structuralSettings(node,method);let pattern,model;
 if(['physarum','deposition'].includes(spec.op))pattern=scalarResize(simulateStructure(spec,guide,velocity),96,n);else if(spec.op==='flame')pattern=scalarResize(flame(spec,420,guide),420,n);else{model=geometry(spec,guide,velocity);model.referenceResolution=420;pattern=rasterizeGeometry(model,n);}
 density=pattern;if(!colorOnly)height=mapFloat32(b.height,(v,i)=>method==='fracture'?v-pattern[i]*m:v*.45+pattern[i]*.55);
 for(let i=0;i<len;i++){const t=clamp(pattern[i]*(1+m));for(let c=0;c<3;c++){const k=i*3+c;color[k]=method==='deposit'?b.color[k]*Math.exp(-(1-a.color[k])*t*3):b.color[k]*(1-t)+a.color[k]*t;}}
 // Retain curves for subsequent structural consumers and native rerasterization.
 if(model){nodeModels.set(color,model);if(method==='fracture'&&node.variant%2){const regions=rasterizeGeometry(model,n,'region');for(let i=0;i<len;i++)for(let c=0;c<3;c++)color[i*3+c]*=.7+regions[i]*.5;}}
}else if(method==='iridescent'){height=a.height.slice();const normal=grad(height,n);for(let i=0;i<len;i++){const col=thinFilm([b.color[i*3],b.color[i*3+1],b.color[i*3+2]],a.density[i],normal.x[i]*h.slopeStrength,normal.y[i]*h.slopeStrength,m,h);for(let c=0;c<3;c++)color[i*3+c]=col[c];}}
else throw new Error(`Unknown combination ${method}`);
for(let i=0;i<color.length;i++)color[i]=clamp(color[i]);if(colorOnly)return {n,nativeResolution:a.nativeResolution,color};const out=method==='chromaticDispersion'?{...withoutReference(b),color}:resultBundle(a,b,color,height,lazyFields);if(method==='chromaticDispersion'){delete out.luminance;delete out.edge;}if(nodeModels.has(color))out.structure=mergeStructures([out.structure,nodeModels.get(color)]);if(density)out.density=density;if(chemistry){out.chemA=scalarResize(chemistry.u,96,n);out.chemB=scalarResize(chemistry.v,96,n)}if('reference' in a&&'reference' in b)lazyField(out,'reference',()=>compose({...node,reverse:false},a.reference,b.reference,method));return out}
function symmetrizeBundle(bundle,s,colorOnly=false){if(!s)return bundle;const n=bundle.n,out={n,nativeResolution:bundle.nativeResolution,color:transformImage(bundle.color,null,n,s,(image,step)=>recolor(image,palettes[(step.paletteOffset??1)%palettes.length])).rgb};if(colorOnly)return out;for(const k of ['height','density','coverage','chemA','chemB'])if(k in bundle)out[k]=transformScalar(bundle[k],n,s);if(bundle.u&&bundle.v)Object.assign(out,transformVectors(bundle.u,bundle.v,n,s));if('reference' in bundle)lazyField(out,'reference',()=>symmetrizeBundle(bundle.reference,s));return out}
export function evaluateGraph(g,n=420,onProgress=()=>{},options={}){g=decodePrograms(g);if(options.nativeResolution)return evaluateNativeGraph(g,n,onProgress);validateProgram(g);const graph=g.graph,keys=graphCacheKeys(graph);const active=new Set();function visit(key){const cacheKey=`${keys.get(key)}:${n}:${options.referencePreview?512:Math.max(192,n)}`;const hit=cached(bundleCache,cacheKey);if(hit)return hit;if(active.has(key))throw new Error('Cyclic program graph');active.add(key);const node=graph.nodes[key];let result;if(node.kind==='source'){onProgress('Reusing parent geometry, material, and simulation fields');result=baseBundle(node.genome,n,false,options.referencePreview?512:Math.max(192,n))}else{const a=visit(node.a),b=visit(node.b);onProgress(`Combining: ${METHODS[node.method]??(node.method==='chromaticDispersion'?'Chromatic Dispersion':node.method)}`);result=compose(node,a,b);for(const method of node.stack)result=compose({...node,reverse:false},result,b,method);result=finishBundle(result,node,a,b)}active.delete(key);return remember(cacheKey,result)}return visit(graph.root)}
// Native bundles live only for this render. Release each DAG parent after its
// final consumer; never retain large export arrays in the thumbnail caches.
function evaluateNativeGraph(g,n,onProgress){
 validateProgram(g);const graph=g.graph,uses=new Map(),seen=new Set(),cache=new Map();
 function count(key){if(seen.has(key))return;seen.add(key);const node=graph.nodes[key];if(node.kind!=='source')for(const parent of [node.a,node.b]){uses.set(parent,(uses.get(parent)??0)+1);count(parent)}}count(graph.root);
 function visit(key){if(cache.has(key))return cache.get(key);const node=graph.nodes[key];let out;
 if(node.kind==='source'){onProgress(`Rendering parent at ${n} × ${n}`);out=baseBundle(node.genome,n,true)}else{const a=visit(node.a),b=visit(node.b);onProgress(`Combining at ${n} × ${n}: ${METHODS[node.method]??(node.method==='chromaticDispersion'?'Chromatic Dispersion':node.method)}`);out=compose(node,a,b);for(const method of node.stack)out=compose({...node,reverse:false},out,b,method);out=finishBundle(out,node,a,b);for(const parent of [node.a,node.b]){uses.set(parent,uses.get(parent)-1);if(!uses.get(parent))cache.delete(parent)}}cache.set(key,out);return out;
 }return visit(graph.root);
}
export function evaluateRoot(g,n=96,neutral=null){g=decodePrograms(g);const root=g.graph.nodes[g.graph.root];const a=evaluateGraph({...g,graph:{...g.graph,root:root.a}},n),b=evaluateGraph({...g,graph:{...g.graph,root:root.b}},n);const aa=neutral==='a'?neutralize(a):a,bb=neutral==='b'?neutralize(b):b;let out=compose(root,aa,bb);for(const method of root.stack)out=compose({...root,reverse:false},out,bb,method);return finishBundle(out,root,aa,bb)}
function rms(a,b){let sum=0;for(let i=0;i<a.length;i++)sum+=(a[i]-b[i])**2;return Math.sqrt(sum/a.length)}
// Scoring can supply its ordinary root render; the two ablations still run independently.
export function auditHybrid(g,out=evaluateRoot(g,96)){const noA=evaluateRoot(g,96,'a'),noB=evaluateRoot(g,96,'b');return auditResult(out,noA,noB);}
function auditResult(out,noA,noB){return auditMetrics(rms(out.color,noA.color),rms(out.color,noB.color));}
function candidateScoreTerms(g,candidate,rejected,model){
 const pixels=new Uint8ClampedArray(96*96*4);for(let i=0;i<96*96;i++){for(let c=0;c<3;c++)pixels[i*4+c]=candidate[i*3+c]*255;pixels[i*4+3]=255;}
 const descriptor=visualDescriptor(pixels,96);let penalty=0;
 for(const other of rejected){const distance=Math.hypot((descriptor[0]-other[0])*2,(descriptor[1]-other[1])*5,(descriptor[2]-other[2])*2);penalty=Math.max(penalty,Math.exp(-distance*8));}
 return {penalty,preference:model?.examples? .04*Math.tanh(preferenceScore(model,g,descriptor)):0};
}
// A group owns its prepared parents and neutralizations. Content keys protect
// edited same-ID graphs; the small local LRU bounds unusually large groups.
function auditPreparation(lazy=false){return {lazy,parents:new Map(),neutral:new WeakMap()};}
function auditPlan(g){validateProgram(g);const root=g.graph.nodes[g.graph.root],keys=graphCacheKeys(g.graph);return {root,keys};}
function auditParent(g,id,keys,state){const key=keys.get(id),hit=cached(state.parents,key);if(hit)return hit;const value=evaluateGraph({...g,graph:{...g.graph,root:id}},96);return retainAuditParent(state,key,value);}
function retainAuditParent(state,key,value){state.parents.set(key,value);while(state.parents.size>12)state.parents.delete(state.parents.keys().next().value);return value;}
function auditNeutral(state,parent){let value=state.neutral.get(parent);if(!value){value=neutralize(parent,state.lazy);state.neutral.set(parent,value);}return value;}
function combineAudit(root,a,b,colorOnly=false){const finalColorOnly=colorOnly;if(root.pipeline?.length)colorOnly=colorOnly&&pipelineDemands(root.pipeline)[0].size===1;let out=compose(root,a,b,root.method,null,colorOnly&&!root.stack.length,finalColorOnly);for(const [i,method] of root.stack.entries())out=compose({...root,reverse:false},out,b,method,null,colorOnly&&i===root.stack.length-1,finalColorOnly);return finishBundle(out,root,a,b,finalColorOnly);}
// The first candidate establishes an incumbent and measured parent-contribution
// hints. Finish the remainder in descending exact upper-bound order, retaining
// original ordinals for ties. Hints affect work order, never the score.
function orderAudits(entries,options){return options.orderCandidates===false?entries:entries.sort((a,b)=>b.bound-a.bound||a.ordinal-b.ordinal);}
function auditHistoryKey(root){return JSON.stringify([root.method,root.reverse,root.stack]);}
function auditSide(root,history,options){if(options.adaptiveSide===false)return false;const hint=history.get(auditHistoryKey(root));return hint?hint.b<hint.a:false;}
function recordAudit(root,audit,history){const key=auditHistoryKey(root),old=history.get(key);history.set(key,{a:old?(old.a+audit.a)*.5:audit.a,b:old?(old.b+audit.b)*.5:audit.b});}
function skipSecondAudit(contribution,terms,bestScore,options,ordinal,bestIndex){
 const bound=auditScoreUpperBound(contribution,terms),skip=options.earlyReject!==false&&Number.isFinite(bestScore)&&(bound<bestScore||bound===bestScore&&ordinal>bestIndex);
 if(options.stats){options.stats.candidates=(options.stats.candidates??0)+1;const key=skip?'secondAblationsSkipped':'fullAudits';options.stats[key]=(options.stats[key]??0)+1;}
 return skip;
}
export function chooseAudited(groups,onProgress=()=>{},rejected=[],model=null,onSelected=()=>{},options={}){
 const history=new Map(),selected=[];
 for(const [index,group] of groups.entries()){
  const state=auditPreparation(options.pruneFields!==false),prepared=[],only=options.pruneFields!==false;let best=null,score=-Infinity,bestIndex=Infinity;
  function prepare(g,ordinal){
   const {root,keys}=auditPlan(g),a=auditParent(g,root.a,keys,state),b=auditParent(g,root.b,keys,state),side=auditSide(root,history,options),out=combineAudit(root,a,b,only),first=combineAudit(root,side?a:auditNeutral(state,a),side?auditNeutral(state,b):b,only),contribution=rms(out.color,first.color),terms=candidateScoreTerms(g,out.color,rejected,model);
   return {g,ordinal,root,a,b,side,out,contribution,terms,bound:auditScoreUpperBound(contribution,terms)};
  }
  function finish(entry){
   const {g,ordinal,root,a,b,side,out,contribution,terms}=entry;
   if(skipSecondAudit(contribution,terms,score,options,ordinal,bestIndex))return;
   const second=combineAudit(root,side?auditNeutral(state,a):a,side?b:auditNeutral(state,b),only),other=rms(out.color,second.color),audit=auditMetrics(side?other:contribution,side?contribution:other),s=auditScore(audit,terms);recordAudit(root,audit,history);
   if(s>score||s===score&&ordinal<bestIndex){score=s;bestIndex=ordinal;best={...g,audit};}
  }
  for(const [ordinal,g] of group.entries()){const entry=prepare(g,ordinal);if(options.orderCandidates===false||ordinal===0)finish(entry);else prepared.push(entry);}
  for(const entry of orderAudits(prepared,options))finish(entry);
  selected.push(best);onSelected(best,index,groups.length);onProgress(`Checking both parents: ${index+1} / ${groups.length}`);
 }return selected;
}
// Keep parent rasters at least 192px for audit antialiasing; graph work follows the requested preview size.
// referencePreview retains a 512px graph/source path for engineering comparisons.
export function renderHybrid(g,size=420,onProgress=()=>{},options={}){const n=options.nativeResolution?size:options.referencePreview?512:Math.min(size,512),bundle=evaluateGraph(g,n,onProgress,options),out=new Uint8ClampedArray(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4;for(let c=0;c<3;c++)out[i+c]=clamp(options.nativeResolution?bundle.color[(y*n+x)*3+c]:rgbSample(bundle.color,n,x/size*n,y/size*n,c))*255;out[i+3]=255}return out}
export function visualDescriptor(pixels,n){let lum=0,edge=0,saturation=0;for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*4,r=pixels[i]/255,g=pixels[i+1]/255,b=pixels[i+2]/255;lum+=(r+g+b)/3;saturation+=Math.max(r,g,b)-Math.min(r,g,b);if(x)edge+=Math.abs(pixels[i]-pixels[i-4])/255;if(y)edge+=Math.abs(pixels[i]-pixels[i-n*4])/255}return [lum/(n*n),edge/(n*n),saturation/(n*n),pixelColors(pixels)]}

// Asynchronous graph execution lets coupled chemistry stay on WebGPU too,
// including both parent ablations. Other operators keep the same implementation.
async function composeAsync(node,a,b,method=node.method,colorOnly=false,lazyFields=false){
 let chemistry=null;
 if(['mask','effects'].includes(method)&&node.mask?.op==='field')await prepareScalarSimulations(node.mask.field,boundContext(node.reverse?b:a,node.reverse?a:b));
 if(method==='coupled'){
  const aa=(node.reverse?b:a).reference??(node.reverse?b:a),bb=(node.reverse?a:b).reference??(node.reverse?a:b),n=aa.n;
  chemistry=await gpuReactionResult(96,{op:'reaction',seed:node.seed,scale:.5,detail:node.detail,bias:.5,...hybridSettings(node,method)},hybridSettings(node,method).iterations,{seed:scalarResize(aa.density,n,96),feed:scalarResize(channel(bb,node.guideChannel),n,96)});
 }
 return compose(node,a,b,method,chemistry,colorOnly,lazyFields);
}
async function combineAsync(node,a,b,colorOnly=false){const finalColorOnly=colorOnly;if(node.pipeline?.length)colorOnly=colorOnly&&pipelineDemands(node.pipeline)[0].size===1;let result=await composeAsync(node,a,b,node.method,colorOnly&&!node.stack.length,finalColorOnly);for(const [i,method] of node.stack.entries())result=await composeAsync({...node,reverse:false},result,b,method,colorOnly&&i===node.stack.length-1,finalColorOnly);return finishBundle(result,node,a,b,finalColorOnly);}
export async function evaluateGraphAsync(g,n=420,onProgress=()=>{},options={}){
 g=decodePrograms(g);
 validateProgram(g);const graph=g.graph,keys=graphCacheKeys(graph),local=new Map(),uses=new Map(),seen=new Set(),native=!!options.nativeResolution;
 function count(key){if(seen.has(key))return;seen.add(key);const node=graph.nodes[key];if(node.kind!=='source')for(const parent of [node.a,node.b]){uses.set(parent,(uses.get(parent)??0)+1);count(parent);}}count(graph.root);
 async function visit(key){
  const sourceSize=options.referencePreview?512:Math.max(192,n),cacheKey=`${keys.get(key)}:${n}:${sourceSize}`;
  const hit=native?local.get(key):cached(bundleCache,cacheKey);if(hit)return hit;
  const node=graph.nodes[key];let result;
  if(node.kind==='source'){onProgress(`Rendering parent at ${n} × ${n}`);result=baseBundle(node.genome,n,native,sourceSize);}
  else{const a=await visit(node.a),b=await visit(node.b);onProgress(`Combining: ${METHODS[node.method]??(node.method==='chromaticDispersion'?'Chromatic Dispersion':node.method)}`);result=await combineAsync(node,a,b);if(native)for(const parent of [node.a,node.b]){uses.set(parent,uses.get(parent)-1);if(!uses.get(parent))local.delete(parent);}}
  if(native)local.set(key,result);else remember(cacheKey,result);return result;
 }
 return visit(graph.root);
}
async function auditParentAsync(g,id,keys,state){const key=keys.get(id),hit=cached(state.parents,key);if(hit)return hit;const value=await evaluateGraphAsync({...g,graph:{...g.graph,root:id}},96);return retainAuditParent(state,key,value);}
export async function chooseAuditedAsync(groups,onProgress=()=>{},rejected=[],model=null,onSelected=()=>{},options={}){
 const history=new Map(),selected=[];
 for(const [index,group] of groups.entries()){
  const state=auditPreparation(options.pruneFields!==false),prepared=[],only=options.pruneFields!==false;let best=null,score=-Infinity,bestIndex=Infinity;
  async function prepare(g,ordinal){
   const {root,keys}=auditPlan(g),a=await auditParentAsync(g,root.a,keys,state),b=await auditParentAsync(g,root.b,keys,state),side=auditSide(root,history,options),out=await combineAsync(root,a,b,only),first=await combineAsync(root,side?a:auditNeutral(state,a),side?auditNeutral(state,b):b,only),contribution=rms(out.color,first.color),terms=candidateScoreTerms(g,out.color,rejected,model);
   return {g,ordinal,root,a,b,side,out,contribution,terms,bound:auditScoreUpperBound(contribution,terms)};
  }
  async function finish(entry){
   const {g,ordinal,root,a,b,side,out,contribution,terms}=entry;
   if(skipSecondAudit(contribution,terms,score,options,ordinal,bestIndex))return;
   const second=await combineAsync(root,side?auditNeutral(state,a):a,side?b:auditNeutral(state,b),only),other=rms(out.color,second.color),audit=auditMetrics(side?other:contribution,side?contribution:other),s=auditScore(audit,terms);recordAudit(root,audit,history);
   if(s>score||s===score&&ordinal<bestIndex){score=s;bestIndex=ordinal;best={...g,audit};}
  }
  for(const [ordinal,g] of group.entries()){const entry=await prepare(g,ordinal);if(options.orderCandidates===false||ordinal===0)await finish(entry);else prepared.push(entry);}
  for(const entry of orderAudits(prepared,options))await finish(entry);
  selected.push(best);onSelected(best,index,groups.length);onProgress(`Checking both parents: ${index+1} / ${groups.length}`);
 }return selected;
}
export async function renderHybridAsync(g,size=420,onProgress=()=>{},options={}){
 g=decodePrograms(g);
 const accelerated=residentHybrid(g,size,onProgress,options,channel);if(accelerated)return accelerated;
 const n=options.nativeResolution?size:options.referencePreview?512:Math.min(size,512);
 if(gpuAvailable()&&options.mixedGpu!==false){
  const cuts=mixedGraphBoundaries(g.graph,n);
  if(cuts){
   const cpuBundles=new Map();
   for(const root of cuts)cpuBundles.set(root,await evaluateGraphAsync({...g,graph:{...g.graph,root}},n,onProgress,options));
   const mixed=residentHybrid(g,size,onProgress,{...options,cpuBundles},channel);if(mixed)return mixed;
  }
 }
 const bundle=await evaluateGraphAsync(g,n,onProgress,options),out=new Uint8ClampedArray(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4;for(let c=0;c<3;c++)out[i+c]=clamp(n===size?bundle.color[(y*n+x)*3+c]:rgbSample(bundle.color,n,x/size*n,y/size*n,c))*255;out[i+3]=255;}return out;
}

export function evaluateArtwork(g,n=420,options={}){g=decodePrograms(g);validateProgram(g);return g.version===3?evaluateGraph(g,n,()=>{},options):baseBundle(g,n,!!options.nativeResolution);}
function boundContext(a,b){return {...context(a.n),bindingKey:bindingKey(a)+bindingKey(b),nativeResolution:!!a.nativeResolution,resolveBundle:p=>p==='a'?a:b,resolveChannel:(p,k)=>channel(p==='a'?a:b,k)};}
function withoutReference(bundle){if(!('reference' in bundle))return bundle;const descriptors=Object.getOwnPropertyDescriptors(bundle);delete descriptors.reference;return Object.defineProperties({},descriptors);}
function processBundle(bundle,stages,seed,a=bundle,b=bundle,requested=null){
 if(!stages?.length)return bundle;
 const original=bundle;bundle=withoutReference(bundle);
 // Structural channels survive a raster deformation even though its original
 // analytic segments no longer describe the deformed geometry.
 if(stages.some(s=>s.op==='deform'||s.op==='transform')&&bundle.structure){bundle={...bundle};for(const k of ['age','region','thickness','tangent'])if(!requested||pipelineDemands(stages,requested)[0].has(k))channel(bundle,k);}
 const out=applyImagePipeline(bundle,stages,seed,boundContext(a,b),requested);
 if(!requested&&'reference' in original)lazyField(out,'reference',()=>processBundle(original.reference,stages,seed,a.reference??a,b.reference??b));
 return out;
}
function finishBundle(bundle,node,a,b,colorOnly=false){const needed=colorOnly?pipelineDemands(node.pipeline)[0]:null;if(needed)bundle=projectBundle(bundle,needed);return processBundle(symmetrizeBundle(bundle,node.symmetry,colorOnly&&needed.size===1),node.pipeline,node.seed,a,b,colorOnly?['color']:null);}

// Resolve geometry-only references without shading, particles, or color effects.
// Dependencies that actually read material fall back to the complete evaluator.
export function evaluateArtworkChannel(g,key,n=420,options={}){g=decodePrograms(g);
 if(!['height','normalX','normalY'].includes(key))return channel(evaluateArtwork(g,n,options),key);
 validateProgram(g);const memo=new Map();
 function sourceHeight(s){if(s.images)return null;const needed=pipelineDemands(s.pipeline,['height'])[0];if(geometryNeedsParents(s.pipeline)||[...needed].some(k=>k!=='height'))return null;const fn=options.nativeResolution?n:Math.max(192,n),ctx=context(fn);ctx.nativeResolution=!!options.nativeResolution;const staged=s.layers.some(l=>l.pipeline?.length),height=array(staged?fn:n);let total=0;
  for(const l of s.layers){if(geometryNeedsParents(l.pipeline)||[...pipelineDemands(l.pipeline,['height'])[0]].some(k=>k!=='height'))return null;let f=field(l.field,ctx);if(l.pipeline?.length)f=applyImagePipeline({n:fn,height:f},l.pipeline,s.renderSeed??s.seed,ctx,['height']).height;f=transformScalar(f,fn,l.symmetry);if(!staged)f=scalarResize(f,fn,n);for(let i=0;i<height.length;i++)height[i]+=f[i]*l.opacity;total+=l.opacity;}
  for(let i=0;i<height.length;i++)height[i]/=total||1;let h=transformScalar(height,staged?fn:n,s.symmetry);if(staged)h=scalarResize(h,fn,n);if(s.pipeline?.length)h=applyImagePipeline({n,height:h},s.pipeline,s.renderSeed??s.seed,context(n),['height']).height;return h;
 }
 function visit(graph,id){if(memo.has(id))return memo.get(id);const node=graph.nodes[id];let h;
  if(node.kind==='source')h=sourceHeight(node.genome);
  else if(!geometryNeedsParents(node.pipeline)&&!node.stack.length&&['shade','guided','effects','iridescent','multiscale'].includes(node.method)&&[...pipelineDemands(node.pipeline,['height'])[0]].every(k=>k==='height')){const a=visit(graph,node.reverse?node.b:node.a),b=visit(graph,node.reverse?node.a:node.b);if(a&&b){if(node.method==='iridescent')h=a.slice();else if(node.method==='shade')h=mapFloat32(a,(v,i)=>v*.8+b[i]*.2);else if(node.method==='multiscale'){const low=scalarBlur(a,n,n*hybridSettings(node).blurRadius);h=mapFloat32(b,(v,i)=>v+(a[i]-low[i])*node.amount);}else h=mapFloat32(a,(v,i)=>(v+b[i])*.5);h=transformScalar(h,n,node.symmetry);if(node.pipeline?.length)h=applyImagePipeline({n,height:h},node.pipeline,node.seed,boundContext({n,height:a},{n,height:b}),['height']).height;}}
  if(!h)h=evaluateGraph({...g,graph:{...graph,root:id}},n,()=>{},options).height;memo.set(id,h);return h;
 }
 const height=g.version===3?visit(g.graph,g.graph.root):sourceHeight(g);return height?channel({n,height},key):channel(evaluateArtwork(g,n,options),key);
}
