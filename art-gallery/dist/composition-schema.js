import {isVectorExpression,acceptsVelocity} from './expression-types.js?v=unified-dispersion-1';
import {validateOperationSettings} from './operation-settings.js';
import {validateGeneratorSettings} from './generator-settings.js?v=unified-dispersion-1';
// Additive schema checks. Old v2/v3 recipes retain their existing interpretation.
const stages=new Set(['deform','transform','glaze','relief','iridescent','bloom','soften','directional','chromatic','chromaticDispersion','grain','vignette']);
const warps=new Set(['twist','bend','taper','pinch','ripple','wave','noise','displace','curl','flow']);
const vectors=new Set(['fluid','gradient','curl','vector','vectorMix','vectorTransform','vectorChannel']);
const channels=new Set(['height','density','coverage','edge','distance','speed','vorticity','chemA','chemB','luminance','normalX','normalY','orientation','age','region','thickness','tangent']);
export function validateComposition(program){
 let count=0;const active=new Set();
 const need=(test,message)=>{if(!test)throw new Error('Invalid composition: '+message);};
 function visit(value,depth=0,artworkDepth=0){
  if(!value||typeof value!=='object')return;
  need(!active.has(value),'cyclic input');need(++count<=8192&&depth<=64&&artworkDepth<=8,'input budget exceeded');active.add(value);
  validateGeneratorSettings(value,need);validateOperationSettings(value,need);
  if(['fbm','ridged'].includes(value.op)&&value.octaves!==undefined){need(['value','perlin'].includes(value.basis),'unknown noise basis');need(Number.isInteger(value.octaves)&&value.octaves>=1&&value.octaves<=12,'noise octaves must be 1–12');need(Number.isFinite(value.frequency)&&value.frequency>=0,'invalid noise frequency');need(Number.isFinite(value.lacunarity)&&value.lacunarity>0&&value.lacunarity<=8,'noise lacunarity must be greater than zero and at most 8');need(Number.isFinite(value.persistence)&&value.persistence>=0&&value.persistence<=1,'noise persistence must be 0–1');}
  if(value.op==='fracture'){
   for(const [key,min,max]of [['initialCracks',0,4096],['maxTips',0,4096],['iterations',0,2000]])if(value[key]!==undefined)need(Number.isInteger(value[key])&&value[key]>=min&&value[key]<=max,'invalid fracture '+key);
   for(const key of ['crackWidth','stepLength','turnRange','branchAngleMin','branchAngleMax'])if(value[key]!==undefined)need(Number.isFinite(value[key])&&value[key]>=0,'invalid fracture '+key);
   if(value.gradientStep!==undefined)need(Number.isFinite(value.gradientStep)&&value.gradientStep>0,'invalid fracture sampling distance');
   if(value.branchProbability!==undefined)need(value.branchProbability>=0&&value.branchProbability<=1,'invalid fracture branch probability');
   for(const key of ['startMinX','startMaxX','startMinY','startMaxY'])if(value[key]!==undefined)need(value[key]>=0&&value[key]<=1,'invalid fracture '+key);
   for(const [lo,hi]of [['startMinX','startMaxX'],['startMinY','startMaxY'],['initialAngleMin','initialAngleMax'],['branchAngleMin','branchAngleMax']])if(value[lo]!==undefined&&value[hi]!==undefined)need(value[lo]<=value[hi],'reversed fracture '+lo+' range');
  }
  if(value.op==='branches'){
   for(const [key,min,max] of [['attractorCount',0,10000],['iterations',0,2000],['maxPoints',1,10000],['maxChildren',0,10000]])if(value[key]!==undefined)need(Number.isInteger(value[key])&&value[key]>=min&&value[key]<=max,'invalid Branches '+key);
   for(const key of ['attractionRadius','removalDistance','stepLength','baseWidth','thicknessScale','minForkSpacing'])if(value[key]!==undefined)need(Number.isFinite(value[key])&&value[key]>=0,'invalid Branches '+key);
   for(const key of ['startX','startY','attractorDensity'])if(value[key]!==undefined)need(Number.isFinite(value[key])&&value[key]>=0&&value[key]<=1,'invalid Branches '+key);
   for(const key of ['upwardBias','flowInfluence'])if(value[key]!==undefined)need(Number.isFinite(value[key]),'invalid Branches '+key);
   if(value.branchVelocity!==undefined)need(Array.isArray(value.branchVelocity)&&value.branchVelocity.length===2&&value.branchVelocity.every(Number.isFinite),'invalid Branches velocity');
  }
  if(['isocontour','distanceTransform'].includes(value.op))need(value.a&&typeof value.a.op==='string','missing scalar input');
  if(value.op==='isocontour'&&value.width!==undefined)need(Number.isFinite(value.width)&&value.width>0,'invalid contour width');
  if(value.op==='distanceTransform'){if(value.threshold!==undefined)need(Number.isFinite(value.threshold)&&value.threshold>=0&&value.threshold<=1,'invalid contour threshold');}
  if(value.op==='growth'){if(value.initialContours)need(typeof value.initialContours.op==='string','invalid initial contours');if(value.isoLevel!==undefined)need(Number.isFinite(value.isoLevel),'invalid iso-level');if(value.initialField)need(typeof value.initialField.op==='string'&&!acceptsVelocity(value.initialField),'initial curve field must be scalar');if(value.growthBias!==undefined)need(Number.isFinite(value.growthBias),'invalid Growth bias');if(value.growthVelocity!==undefined)need(Array.isArray(value.growthVelocity)&&value.growthVelocity.length===2&&value.growthVelocity.every(Number.isFinite),'invalid Growth velocity');}
  if(value.op==='reaction')for(const key of ['feedRate','killRate'])if(value[key]!==undefined)need(Number.isFinite(value[key])&&value[key]>=0&&value[key]<=1,'invalid reaction '+key);
  if(value.op==='fluid'&&value.viscosity!==undefined){need(Number.isInteger(value.vortexCount)&&value.vortexCount>=1&&value.vortexCount<=64,'Fluid vortex count must be 1–64');for(const key of ['dyeFrequencyX','dyeFrequencyY','viscosity'])need(Number.isFinite(value[key])&&value[key]>=0,'invalid Fluid '+key);need(['dye','vorticity','speed'].includes(value.output),'unknown Fluid output');}
  if(value.pipeline){need(Array.isArray(value.pipeline)&&value.pipeline.length<=8,'at most eight image stages');for(const s of value.pipeline){need(s&&stages.has(s.op),'unknown image stage');if(s.op==='transform')need(s.symmetry,'missing transform');if(s.op==='deform')need(s.warps?.length,'missing deformation');}}
  if(value.op==='warp'&&value.boundary!==undefined)need(['mirror','repeat','clamp'].includes(value.boundary),'invalid Warp boundary');
  if(value.warps){need(Array.isArray(value.warps)&&value.warps.length<=3,'at most three coordinate maps');for(const w of value.warps){need(warps.has(w.type),'unknown coordinate map');if(['displace','curl'].includes(w.type))need(w.driver,'missing warp driver');if(w.type==='flow')need(w.flow&&acceptsVelocity(w.flow),'invalid warp velocity');}}
  if(value.flow)need(acceptsVelocity(value.flow),'invalid velocity input');
  if(value.op==='chromaticDispersion'&&!value.image){if(value.guide)need(typeof value.guide.op==='string'&&!acceptsVelocity(value.guide),'invalid dispersion sampling guide');for(const key of ['channelShift','samplingDistance'])if(value[key]!==undefined)need(Number.isFinite(value[key])&&value[key]>=0,'invalid dispersion '+key);}
  if(value.alpha!==undefined&&(value.op==='applyPalette'||value.treatment==='applyPalette'))need(typeof value.alpha==='number'?Number.isFinite(value.alpha)&&value.alpha>=0&&value.alpha<=1:value.alpha&&typeof value.alpha.op==='string'&&!acceptsVelocity(value.alpha),'invalid palette alpha');
  if(['gradient','curl'].includes(value.op))need(value.field,'missing scalar vector driver');
  if(value.op==='vector')need(value.x&&value.y,'missing vector components');
  if(value.op==='directionField')need(value.field&&typeof value.field.op==='string','missing direction field');
  if(['contourBands','hatching','stipplePattern','traceFlow'].includes(value.op)){need(value.field&&typeof value.field.op==='string','missing pattern field');if(value.op==='traceFlow')need(value.flow&&acceptsVelocity(value.flow),'missing tracing velocity');for(const key of ['strokeCount','steps','dotCount'])if(value[key]!==undefined)need(Number.isInteger(value[key])&&value[key]>=0&&value[key]<=100000,'invalid pattern '+key);for(const key of ['lineWidth','lineSharpness','lineFrequency','strokeRadius','speedScale','radiusMin','radiusRange'])if(value[key]!==undefined)need(Number.isFinite(value[key])&&value[key]>=0,'invalid pattern '+key);for(const key of ['baseCoverage','dotOpacity','strokeOpacity'])if(value[key]!==undefined)need(value[key]>=0&&value[key]<=1,'invalid pattern '+key);}
  if(value.op==='patternChannel')need(['coverage','value'].includes(value.channel)&&['contourBands','hatching','stipplePattern','traceFlow'].includes(value.source?.op),'invalid pattern channel');
  if(['add','mix'].includes(value.op)){need(value.a&&value.b,'missing arithmetic input');if(isVectorExpression(value)||isVectorExpression(value.a)||isVectorExpression(value.b))need(acceptsVelocity(value.a)&&acceptsVelocity(value.b),'arithmetic inputs must have matching types');}
  if(['vectorMix','vectorAdd'].includes(value.op))need(acceptsVelocity(value.a)&&acceptsVelocity(value.b),'invalid vector mix');
  if(value.op==='vectorTransform'||value.op==='transform'&&isVectorExpression(value))need(acceptsVelocity(value.a)&&value.symmetry,'invalid vector transform');
  if(value.op==='field')need(value.field,'missing shared scalar expression');
  if(value.op==='channel'||value.op==='artworkChannel')need(channels.has(value.channel),'unknown artwork channel');
  if(value.op==='artworkChannel')need(value.artwork,'missing artwork reference');
  if(value.artwork)need([2,3].includes(value.artwork.version),'invalid referenced artwork');
  for(const [k,v] of Object.entries(value)){if(typeof v==='number')need(Number.isFinite(v),'non-finite number');visit(v,depth+1,artworkDepth+(k==='artwork'?1:0));}
  active.delete(value);
 }
 visit(program);return true;
}

// Bindings only affect subtrees that actually read parent/self channels. Pure
// simulation drivers keep sharing their canonical cache across audit candidates.
export function expressionKey(node,ctx){const key=JSON.stringify(node);return (ctx.bindingKey&&/"op":"(?:channel|vectorChannel)"/.test(key)?ctx.bindingKey:'')+key;}
