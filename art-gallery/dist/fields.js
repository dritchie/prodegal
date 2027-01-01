import {rasterPattern} from './patterns.js';
import {patternOps} from './pattern-format.js';
import {operationSettings,hybridSettings,structuralSettings} from './operation-settings.js';
import {generatorSettings} from './generator-settings.js?v=warp-distance-1';
import {segmentContours,contourSegments,imageContours,distanceTransform} from './contour-ops.js';
import {extractContours,growContours} from './curve-growth.js?v=warp-distance-1';
import {fluidOutputKey} from './fluid-format.js';
import {noise,fbm} from './noise.js';
import {softShape,circleBands,radialToShape} from './field-format.js?v=warp-distance-1';
import {expressionKey} from './composition-schema.js?v=warp-distance-1';
import {evaluateArtwork,evaluateArtworkChannel,channel as artworkChannel} from './hybrid-renderer.js?v=warp-distance-1';
import {resampleSpatial} from './spatial-transforms.js?v=warp-distance-1';
import {normalizeGrid,resizeScalar,gridRange,terraceRange,sampleClamped} from './resolution.js?v=warp-distance-1';
import {residentField,residentShade} from './gpu-resident.js?v=warp-distance-1';
import {gpuShape} from './gpu-shapes.js?v=warp-distance-1';
import {gpuLeaf,gpuOperator,gpuGabor} from './gpu-fields.js?v=warp-distance-1';
import {STRUCTURES,geometry,rasterizeGeometry,simulateStructure,flame,gabor} from './structures.js?v=warp-distance-1';
import {coordinateMapper} from './coordinate-warps.js?v=warp-distance-1';
import {sdf,transformScalar,transformVectors} from './spatial.js?v=warp-distance-1';
import {rng,clamp} from './genetics.js?v=warp-distance-1';
import {reaction,fluid,sample,sampleBoundary,normalize} from './simulation.js?v=warp-distance-1';
export {noise,fbm} from './noise.js';
// Per-worker cache of immutable, resolution-independent simulation results.
// Local contexts still record only their own dependencies, in traversal order.
const simulationCache=new Map();
function simulation(key,compute){
 if(simulationCache.has(key)){const value=simulationCache.get(key);simulationCache.delete(key);simulationCache.set(key,value);return value;}
 const value=compute();simulationCache.set(key,value);
 while(simulationCache.size>32)simulationCache.delete(simulationCache.keys().next().value);
 return value;
}
export function installSimulation(key,value){simulation(key,()=>value);}
export function hasSimulation(key){return simulationCache.has(key);}
export function context(n=192){return {n,cache:new Map(),simCache:new Map(),simN:96,structures:new Map()}}
// Reuse fixed-resolution particle sampling across variants in one audit.
// Keep its legacy non-native evaluation separate from output-size contexts.
export function particleField(node,ctx,shareSimulations=false){
 const sampling=ctx.particleContext??={...context(192),...(shareSimulations?{simCache:ctx.simCache}:{})};
 return field(node,sampling);
}
export function getFlow(node,ctx){if(node.op!=='fluid')return vectorField(node,ctx);const key=`fluid:${JSON.stringify(node)}`;if(!ctx.simCache.has(key)){const f=simulation(`${ctx.simN}:${key}`,()=>{const f=fluid(ctx.simN,node);if(node.symmetry){Object.assign(f,transformVectors(f.u,f.v,f.n,node.symmetry));for(const k of ['dye','curl','speed'])f[k]=transformScalar(f[k],f.n,node.symmetry)}return f;});ctx.simCache.set(key,f)};return ctx.simCache.get(key)}
export function field(node,ctx){const key=expressionKey(node,ctx);if(ctx.cache.has(key))return ctx.cache.get(key);const resident=residentField(node,ctx,field,getFlow,simulationField);if(resident){ctx.cache.set(key,resident);return resident;}const n=ctx.n;const special=extendedField(node,ctx);if(special){ctx.cache.set(key,special);return special;}const leaf=gpuLeaf(node,n)??gpuShape(node,n,false,{scalar:(d,gpu)=>gpu.upload(field(d,ctx),n),flow:f=>getFlow(f,ctx)});if(leaf){const normalized=normalizeGrid(leaf,n);ctx.cache.set(key,normalized);return normalized;}const out=new Float32Array(n*n);if(STRUCTURES.includes(node.op)){const driverCtx={...ctx,n:96,cache:new Map()},driver=node.driver?field(node.driver,driverCtx):null,flow=node.flow?getFlow(node.flow,ctx):null,guide=(u,v)=>driver?sample(driver,96,u*96,v*96):(node.op==='fracture'?node.fractureBias??.5:node.op==='branches'?node.attractorDensity??.5:node.op==='growth'?node.growthBias??.5:.5),velocity=(u,v)=>flow?[sample(flow.u,flow.n,u*flow.n,v*flow.n),sample(flow.v,flow.n,u*flow.n,v*flow.n)]:(node.op==='branches'?node.branchVelocity??[0,0]:node.op==='growth'?node.growthVelocity??[0,0]:[0,0]);if(['growth','branches','fracture','tiles'].includes(node.op)){const model=geometryModel(node,ctx,guide,velocity);ctx.structures??=new Map();ctx.structures.set(key,model);if(node.op==='growth'&&(node.initialContours||node.initialField)&&!model.segments.length){ctx.cache.set(key,out);return out;}out.set(rasterizeGeometry(model,n,node.channel));}else if(node.op==='flame'){
 // Keep the orbit histogram fixed across preview and export. Previously
 // saved nodes use 192. A graph can request the gallery's full grid.
 const grid=node.orbitGrid===900?900:192;
 const frozen=simulation('flame:'+key,()=>flame(node,grid,guide));
 out.set(resizeScalar(frozen,grid,n));
}else if(node.op==='gabor'){const cfg=generatorSettings(node),accelerated=gpuGabor(node,n,driver,flow);if(accelerated)out.set(accelerated);else{
 // A finite guide must not turn the last stripe toward the opposite edge.
 const angleGuide=driver&&node.guideBoundary==='clamp'?(u,v)=>sample(driver,96,Math.min(95,u*96),Math.min(95,v*96)):guide;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)out[y*n+x]=gabor(x/n,y/n,node,angleGuide,velocity,cfg);
}}else{const sk='structure:'+key;if(!ctx.simCache.has(sk))ctx.simCache.set(sk,simulation(`${ctx.simN}:${ctx.nativeResolution?1:0}:${sk}`,()=>simulateStructure(node,guide,velocity)));const sim=ctx.simCache.get(sk);for(let y=0;y<n;y++)for(let x=0;x<n;x++)out[y*n+x]=sample(sim,96,x/n*96,y/n*96);}}else if(node.a){const a=field(node.a,ctx),b=node.b?field(node.b,ctx):null,m=node.amount,cfg=operationSettings(node);
const accelerated=gpuOperator(node,n,a,b,node.op==='advect'?getFlow(node.flow,ctx):null,ctx.nativeResolution);if(accelerated){out.set(accelerated)}else if(node.op==='symmetry'||node.op==='transform'){out.set(transformScalar(a,n,node.symmetry))}else if(node.op==='advect'){const flow=getFlow(node.flow,ctx);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let xx=x/n*flow.n,yy=y/n*flow.n;for(let k=0;k<cfg.steps;k++){const u=sample(flow.u,flow.n,xx,yy),v=sample(flow.v,flow.n,xx,yy);xx-=u*cfg.stepSize;yy-=v*cfg.stepSize}out[y*n+x]=sample(a,n,xx/flow.n*n,yy/flow.n*n)}}else for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,av=a[i],bv=b?.[i]??0;switch(node.op){case'mix':out[i]=av*(1-m)+bv*m;break;case'multiply':out[i]=av*bv;break;case'difference':out[i]=Math.abs(av-bv);break;case'warp':{const dx=(bv-.5)*n*m*cfg.displacementScale,dy=(sampleBoundary(b,n,x+cfg.offsetX*n,y+cfg.offsetY*n,node.boundary)-.5)*n*m*cfg.displacementScale;out[i]=sampleBoundary(a,n,x+dx,y+dy,node.boundary);break}case'fold':{const xx=x-n/2,yy=y-n/2,rad=Math.hypot(xx,yy),sectors=cfg.sectors,angle=Math.abs(((Math.atan2(yy,xx)+Math.PI*2)%(Math.PI*2/sectors))-Math.PI/sectors);out[i]=sample(a,n,n/2+Math.cos(angle)*rad,n/2+Math.sin(angle)*rad);break}case'terrace':{const levels=cfg.levels;out[i]=Math.floor(av*levels+1e-6)/levels;break}}}
}else if(node.op==='reaction'||node.op==='fluid'){let a,sn=ctx.simN;if(node.op==='reaction'){const k=`reaction:${key}`;if(!ctx.simCache.has(k))ctx.simCache.set(k,simulation(`${sn}:${k}`,()=>reaction(sn,node,generatorSettings(node).iterations,reactionInputs(node,ctx))));a=ctx.simCache.get(k).field}else{const f=getFlow(node,ctx);a=f[fluidOutputKey(node)]}for(let y=0;y<n;y++)for(let x=0;x<n;x++)out[y*n+x]=sample(a,sn,x/n*sn,y/n*sn)
}else{const cfg=generatorSettings(node),r=rng(node.seed),phase=r()*6.283,scale=['fbm','ridged'].includes(node.op)?node.frequency??(2+node.scale*12):cfg.frequency??2+node.scale*12,angle=r()*6.283,ca=Math.cos(angle),sa=Math.sin(angle),sites=Array.from({length:cfg.siteCount??14+Math.floor(node.detail*24)},()=>[r(),r()]);const map=node.warps?.length?coordinateMapper(node.warps,{noise:fbm,scalar:driver=>{const values=field(driver,ctx);return (u,v)=>sample(values,n,(u+.5)*n,(v+.5)*n)},velocity:driver=>{const flow=getFlow(driver,ctx);return (u,v)=>[sample(flow.u,flow.n,(u+.5)*flow.n+.5,(v+.5)*flow.n)/flow.n,sample(flow.v,flow.n,(u+.5)*flow.n,(v+.5)*flow.n+.5)/flow.n]}}):null;for(let y=0;y<n;y++)for(let x=0;x<n;x++){let u=(x/n-.5),v=(y/n-.5);const rot=u*ca-v*sa;v=u*sa+v*ca;u=rot;let val=0;switch(node.op){case'fbm':val=fbm(u*scale+20,v*scale+20,node.seed,node);break;case'ridged':val=1-Math.abs(fbm(u*scale+20,v*scale+20,node.seed,node)*2-1);break;case'cells':{let d1=10,d2=10;for(const p of sites){const d=Math.hypot(x/n-p[0],y/n-p[1]);if(d<d1){d2=d1;d1=d}else if(d<d2)d2=d}val=cfg.distanceMode==='boundaries'?(d2-d1)*8:d1*5;break}case'waves':val=.5+cfg.planeAmplitude*Math.sin(u*scale*cfg.planeFrequency+phase+Math.sin(v*scale)*cfg.modulation*3)+cfg.radialAmplitude*Math.cos(Math.hypot(u-cfg.radialCenterX,v-cfg.radialCenterY)*scale*cfg.radialFrequency);break;case'gyroid':{const z=phase;val=.5+.2*(Math.sin(u*scale)*Math.cos(v*scale)+Math.sin(v*scale)*Math.cos(z)+Math.sin(z)*Math.cos(u*scale));break}case'shapes':{if(map)[u,v]=map(u,v);if(node.shape){const d=sdf(node.shape,u*cfg.coordinateScale,v*cfg.coordinateScale,cfg.starIndentation);val=node.profile==='fill'?1/(1+Math.exp(d*cfg.fillSharpness)):node.profile==='outline'?Math.exp(-Math.abs(d)*cfg.outlineSharpness):.5+.5*Math.sin(d*cfg.bandFrequency);break}const tx=((u+.5)*3)%1-.5,ty=((v+.5)*3)%1-.5;const circle=Math.hypot(tx,ty)-.2;const box=Math.max(Math.abs(u)-.22,Math.abs(v)-.3);val=.5+Math.sin(Math.min(circle,box)*cfg.bandFrequency)*.5;break}case'julia':{let zx=u*cfg.viewScale,zy=v*cfg.viewScale,cx=cfg.real,cy=cfg.imaginary,k=0;while(k<cfg.iterations&&zx*zx+zy*zy<cfg.escapeRadius**2){const t=zx*zx-zy*zy+cx;zy=2*zx*zy+cy;zx=t;k++}val=k/cfg.iterations;break}}out[y*n+x]=val}}
let bounds;if(node.op==='terrace'){if(ctx.referenceTerraces){bounds=gridRange(out,n);ctx.terraceRanges.set(key,bounds);}else bounds=terraceRange(node,ctx,field);}
const normalized=normalizeGrid(out,n,192,bounds);ctx.cache.set(key,normalized);return normalized}

export function shadeField(node,ctx,n,layer,palette,first,nativeResolution,needField){return residentShade(node,ctx,n,layer,palette,first,nativeResolution,needField,field,getFlow,simulationField);}

export function geometryModel(node,ctx,guide=null,velocity=null){
 if(!guide){const driver=node.driver?field(node.driver,{...ctx,n:96,cache:new Map()}):null,flow=node.flow?getFlow(node.flow,ctx):null;guide=(u,v)=>driver?sample(driver,96,u*96,v*96):(node.op==='fracture'?node.fractureBias??.5:node.op==='branches'?node.attractorDensity??.5:node.op==='growth'?node.growthBias??.5:.5);velocity=(u,v)=>flow?[sample(flow.u,flow.n,u*flow.n,v*flow.n),sample(flow.v,flow.n,u*flow.n,v*flow.n)]:(node.op==='branches'?node.branchVelocity??[0,0]:node.op==='growth'?node.growthVelocity??[0,0]:[0,0]);}
 const key=expressionKey(node,ctx),model=simulation(`geometry:${ctx.nativeResolution?1:0}:${key}`,()=>{if(node.op==='growth'&&(node.initialContours||node.initialField)){const curves=node.initialContours?contourCurves(node.initialContours,ctx):extractContours(field(node.initialField,{...ctx,n:128,cache:new Map()}),128,node.isoLevel??.5);return growContours(curves,node,guide,velocity);}return geometry(node,guide,velocity);});ctx.structures.set(key,model);return model;
}

// Fetch the frozen simulation without expanding it to the output resolution.
export function simulationField(node,ctx){
 if(node.op==='fluid'){const f=getFlow(node,ctx);return {values:f[fluidOutputKey(node)],n:f.n};}
 if(node.op==='reaction'){const key=`reaction:${expressionKey(node,ctx)}`;if(!ctx.simCache.has(key))ctx.simCache.set(key,simulation(`${ctx.simN}:${key}`,()=>reaction(ctx.simN,node,generatorSettings(node).iterations,reactionInputs(node,ctx))));return {values:ctx.simCache.get(key).field,n:ctx.simN};}
 return null;
}

// Shared scalar inputs use scoped parent bindings, or an immutable saved artwork.
export function resolveArtwork(node,ctx){
 ctx.artworks??=new Map();const key=JSON.stringify([node.artwork,ctx.n,!!ctx.nativeResolution]);
 if(!ctx.artworks.has(key)){ctx.artworks.set(key,evaluateArtwork(node.artwork,ctx.n,{nativeResolution:!!ctx.nativeResolution}));while(ctx.artworks.size>2)ctx.artworks.delete(ctx.artworks.keys().next().value);}
 return ctx.artworks.get(key);
}
export function deformationMap(warps,ctx){return coordinateMapper(warps,{
 noise:fbm,scalar:driver=>{const a=field(driver,ctx);return (u,v)=>sample(a,ctx.n,(u+.5)*ctx.n,(v+.5)*ctx.n);},
 velocity:driver=>{const f=getFlow(driver,ctx);return (u,v)=>[sample(f.u,f.n,(u+.5)*f.n+.5,(v+.5)*f.n)/f.n,sample(f.v,f.n,(u+.5)*f.n,(v+.5)*f.n+.5)/f.n];}
});}
export function contourCurves(node,ctx){
 const key='contours:'+expressionKey(node,ctx);return simulation(key,()=>{
  if(node.op==='isocontour')return extractContours(field(node.a,{...ctx,n:128,cache:new Map()}),128,node.isoLevel??.5);
  if(['growth','branches','fracture','tiles'].includes(node.op)&&!node.channel)return segmentContours(geometryModel(node,ctx).segments);
  return imageContours(field(node,{...ctx,n:128,cache:new Map()}),128);
 });
}
export function patternBundle(node,ctx){
 const key='pattern:'+ctx.n+':'+expressionKey(node,ctx);ctx.patternCache??=new Map();if(ctx.patternCache.has(key))return ctx.patternCache.get(key);
 const random=rng(node.seed??0),run=(spec,random)=>{
  const size=['traceFlow','stipplePattern'].includes(spec.op)?192:Math.max(192,ctx.n),c={...ctx,n:size,cache:new Map()},f=field(spec.field,c);
  return rasterPattern(spec,ctx.n,{field:f,n:size,velocity:spec.flow?velocitySampler(spec.flow,c):null},random);
 };
 // Legacy layers shared a random stream; advance it through preceding patterns.
 for(const prior of node.randomBefore??[])run(prior,random);
 const result=run(node,random);ctx.patternCache.set(key,result);return result;
}
// Finite drawings stop at the frame. Periodic gradients and all existing
// graphs keep their original stencil and velocity interpolation.
function finiteFlow(node){
 return node.flowBoundary==='frame'&&(node.op==='gradient'||node.op==='curl');
}
export function velocitySampler(node,ctx){
 if(['vectorAdd','add'].includes(node.op)){const a=velocitySampler(node.a,ctx),b=velocitySampler(node.b,ctx);return(u,v)=>{const x=a(u,v),y=b(u,v);return [x[0]+y[0],x[1]+y[1]];};}
 if(node.op==='directionField'){const c={...ctx,n:192,cache:new Map()},f=field(node.field,c);return(u,v)=>{const angle=sample(f,192,u*192,v*192)*(node.turns??1)*Math.PI*2;return [Math.cos(angle)*(node.amount??1),Math.sin(angle)*(node.amount??1)];};}
 const f=getFlow(node,ctx);const read=finiteFlow(node)?sampleClamped:sample;return(u,v)=>[read(f.u,f.n,u*f.n,v*f.n),read(f.v,f.n,u*f.n,v*f.n)];
}
export function velocityAt(node,ctx,u,v){
 if(['vectorAdd','add'].includes(node.op)){const a=velocityAt(node.a,ctx,u,v),b=velocityAt(node.b,ctx,u,v);return [a[0]+b[0],a[1]+b[1]];}
 if(node.op==='directionField'){const c={...ctx,n:192},f=field(node.field,c),angle=sample(f,192,u*192,v*192)*(node.turns??1)*Math.PI*2;return [Math.cos(angle)*(node.amount??1),Math.sin(angle)*(node.amount??1)];}
 const f=getFlow(node,ctx);const read=finiteFlow(node)?sampleClamped:sample;return [read(f.u,f.n,u*f.n,v*f.n),read(f.v,f.n,u*f.n,v*f.n)];
}
function extendedField(node,ctx){
 if(patternOps.includes(node.op))return patternBundle(node,ctx).coverage;
 if(node.op==='patternChannel')return patternBundle(node.source,ctx)[node.channel];
 const n=ctx.n;
 if(node.op==='isocontour')return rasterizeGeometry({kind:'isocontour',segments:contourSegments(contourCurves(node,ctx),node.width??.002)},n);
 if(node.op==='distanceTransform')return distanceTransform(field(node.a,ctx),n,node.threshold??.5);
 if(node.op==='shapes'&&node.shape==='circle'&&node.profile==='bands'&&node.frequency!==undefined){const out=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)out[y*n+x]=circleBands(node,x/n,y/n);return out;}
 if(node.op==='shapes'&&node.profile==='soft'){const out=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)out[y*n+x]=softShape(node,x/n,y/n);return out;}
 if(node.op==='linearRemap'){const a=field(node.a,ctx),lo=node.inputMin??0,hi=node.inputMax??1;if(hi===lo)throw new Error('Linear Remap input range must be nonzero');return Float32Array.from(a,v=>(node.outputMin??0)+(v-lo)*((node.outputMax??1)-(node.outputMin??0))/(hi-lo));}
 if(node.op==='normalize')return normalizeGrid(field(node.a,ctx),n,node.reference===0?n:node.reference??192);
 if(node.op==='add'){const a=field(node.a,ctx),b=field(node.b,ctx);return Float32Array.from(a,(v,i)=>v+b[i]);}
 if(node.op==='multiply'){const a=field(node.a,ctx),b=field(node.b,ctx);return Float32Array.from(a,(v,i)=>v*b[i]);}
 if(node.op==='field')return field(node.field,ctx);
 if(node.op==='constant')return new Float32Array(n*n).fill(node.value??.5);
 if(node.op==='channel'||node.op==='artworkChannel'){
  const a=node.artwork?evaluateArtworkChannel(node.artwork,node.channel,n,{nativeResolution:!!ctx.nativeResolution}):ctx.resolveChannel?.(node.parent??'self',node.channel);
  if(!a)throw new Error('Artwork channel requires an artwork or a bound parent');return resizeScalar(a,Math.sqrt(a.length),n);
 }
 if(node.op==='deform')return resampleSpatial(field(node.a,ctx),n,{boundary:node.boundary??'repeat'},1,deformationMap(node.warps,ctx));
 if(['invert','ridge','threshold'].includes(node.op)){const a=field(node.a,ctx),out=new Float32Array(a.length),sharpness=operationSettings(node).sharpness;for(let i=0;i<a.length;i++)out[i]=node.op==='invert'?1-a[i]:node.op==='ridge'?1-Math.abs(a[i]*2-1):1/(1+Math.exp(-(a[i]-(node.amount??.5))*sharpness));return out;}
 if(node.op==='noise')return field({...node,op:'fbm'},ctx);
 if(node.op==='radial')return field(radialToShape(node),ctx);
 return null;
}
export function reactionInputs(node,ctx){
 if(!node.seedField&&!node.feedField)return null;
 const c={...ctx,n:ctx.simN,cache:new Map()};
 return {seed:node.seedField?field(node.seedField,c):null,feed:node.feedField?field(node.feedField,c):null};
}
// Velocities use simulation-grid units, matching legacy fluid consumers. Gradient
// derivatives are measured in normalized artwork coordinates, independent of n.
export function vectorField(node,ctx){
 const n=ctx.simN,key='vector:'+JSON.stringify(node);ctx.vectorCache??=new Map();if(ctx.vectorCache.has(key))return ctx.vectorCache.get(key);
 const c={...ctx,n,cache:new Map()},u=new Float32Array(n*n),v=new Float32Array(n*n),amount=node.amount??(node.op==='mix'?.5:1);
 if(['vectorAdd','add','directionField'].includes(node.op)){const sampler=velocitySampler(node,c);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=sampler(x/n,y/n),i=y*n+x;u[i]=a[0];v[i]=a[1];}}
 else if(node.op==='vectorChannel'){const b=node.artwork?resolveArtwork(node,c):ctx.resolveBundle?.(node.parent??'self');if(!b)throw new Error('Vector channel requires an artwork or a bound parent');u.set(resizeScalar(b.u,b.n,n));v.set(resizeScalar(b.v,b.n,n));}
 else if(node.op==='vectorTransform'||node.op==='transform'){const f=getFlow(node.a,c);const t=transformVectors(f.u,f.v,n,node.symmetry);u.set(t.u);v.set(t.v);}
 else if(['vectorMix','mix'].includes(node.op)){const a=getFlow(node.a,c),b=getFlow(node.b,c);for(let i=0;i<u.length;i++){u[i]=a.u[i]*(1-amount)+b.u[i]*amount;v[i]=a.v[i]*(1-amount)+b.v[i]*amount;}}
 else if(node.op==='vector'){const x=field(node.x,c),y=field(node.y,c);for(let i=0;i<u.length;i++){u[i]=(x[i]-.5)*2*amount;v[i]=(y[i]-.5)*2*amount;}}
 else if(finiteFlow(node)){
  const a=field(node.field,c);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const i=y*n+x,left=x?i-1:i,right=x<n-1?i+1:i,up=y?i-n:i,down=y<n-1?i+n:i;
   const dx=(a[right]-a[left])*n/(right-left||1),dy=(a[down]-a[up])*n/((down-up)/n||1);
   const scale=amount/Math.max(1,Math.hypot(dx,dy));
   u[i]=(node.op==='curl'?dy:dx)*scale;v[i]=(node.op==='curl'?-dx:dy)*scale;
  }
 }
 else if(['gradient','curl'].includes(node.op)){const a=field(node.field,c);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,dx=(sample(a,n,x+1,y)-sample(a,n,x-1,y))*.5*n,dy=(sample(a,n,x,y+1)-sample(a,n,x,y-1))*.5*n,scale=amount/Math.max(1,Math.hypot(dx,dy));u[i]=(node.op==='curl'?dy:dx)*scale;v[i]=(node.op==='curl'?-dx:dy)*scale;}}
 else throw new Error('Unknown vector operation '+node.op);
 const out={n,u,v};ctx.vectorCache.set(key,out);return out;
}

const bindingIds=new WeakMap();let nextBindingId=0;
export function bindingKey(value){if(!bindingIds.has(value))bindingIds.set(value,++nextBindingId);return `bound-${bindingIds.get(value)}:`;}
