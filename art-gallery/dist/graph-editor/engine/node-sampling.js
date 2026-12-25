// Discovery priors, deliberately narrower than the editor's legal ranges.
// These are generation policy, never rendering defaults or import migrations.
import {generatorSettings} from './generator-settings.js';
import {operationSettings,deformationSettings,hybridSettings,structuralSettings} from './operation-settings.js';
import {branchSettings} from './branches-format.js';
import {fractureSettings} from './fracture-format.js';
import {fluidSettings} from './fluid-format.js';
import {reactionRates} from './reaction-format.js';

const number=(min,max,log=false)=>({min,max,log});
const N=number,L=(a,b)=>number(a,b,true),I=(min,max)=>({min,max,integer:true});
const E=(...values)=>({values});
const unit=N(0,1),angle=N(-Math.PI,Math.PI),width=L(.0007,.006);
const noise={basis:E('value','perlin'),frequency:L(1.5,18),octaves:I(1,7),lacunarity:N(1.5,3.2),persistence:N(.2,.75)};
export const nodePriors={
 fbm:noise,ridged:noise,constant:{value:unit},
 shapes:{coordinateScale:L(.65,2.8),bandFrequency:L(8,90),fillSharpness:L(12,80),outlineSharpness:L(18,100),starIndentation:N(.1,.85)},
 cells:{siteCount:I(6,70),distanceMode:E('nearest','boundaries')},
 waves:{frequency:L(1,13),modulation:N(0,1.5),planeFrequency:L(1.5,9),radialFrequency:L(1.5,9),radialCenterX:N(-.5,.5),radialCenterY:N(-.5,.5),planeAmplitude:N(.08,.4),radialAmplitude:N(.08,.4)},
 gyroid:{frequency:L(1.5,18)},
 julia:{real:N(-.85,-.25),imaginary:N(.08,.6),iterations:I(35,100),escapeRadius:L(3,12),viewScale:N(2.2,4)},
 branches:{attractorCount:I(140,520),startX:N(.12,.88),startY:N(.12,.88),attractionRadius:N(.22,.48),removalDistance:L(.012,.045),stepLength:L(.01,.028),upwardBias:N(-.3,.3),flowInfluence:N(0,1.2),iterations:I(65,160),maxPoints:I(350,900),baseWidth:width,thicknessScale:L(.00025,.0015),attractorDensity:N(.25,.9),minForkSpacing:E(0,.025,.05,.08),maxChildren:E(0,2,3,4)},
 fracture:{initialCracks:I(3,22),iterations:I(65,170),stepLength:L(.006,.016),turnRange:N(.08,.65),branchProbability:L(.008,.065),branchAngleMin:N(.25,.9),branchAngleMax:N(1,2.2),maxTips:I(30,100),gradientStep:L(.005,.025),crackWidth:width,guideInfluence:N(0,1),fractureBias:unit,startMinX:N(0,.45),startMaxX:N(.55,1),startMinY:N(0,.45),startMaxY:N(.55,1),initialAngleMin:N(-Math.PI,Math.PI),initialAngleMax:N(Math.PI,3*Math.PI)},
 growth:{iterations:I(90,240),subdivisionSpacing:L(.012,.028),neighborSpacing:L(.02,.045),guideInfluence:N(0,.022),springStrength:N(.18,.4),repulsionStrength:N(.08,.24),repulsionRadius:N(.015,.04),flowInfluence:L(.0002,.002),strokeWidth:width,retainHistory:E(false,true),historyInterval:I(18,60),initialPoints:I(16,64),initialRadius:N(.12,.34),initialJitter:N(.005,.065),subdivisionJitter:N(0,.002),outwardForce:N(0,.002),maxCurvePoints:I(240,650),growthBias:N(.2,.8)},
 tiles:{gridSize:I(3,18),strokeWidth:L(.0015,.008),connectionProbability:N(.25,.8),guideInfluence:N(0,.4)},
 physarum:{agentCount:I(350,1100),iterations:I(90,200),sensorDistance:N(2,9),sensorAngle:N(.25,1.2),turnAngle:N(.15,.65),randomTurning:N(.02,.3),speed:N(.6,1.5),guideInfluence:N(0,.6),flowInfluence:N(0,.4),depositAmount:N(.15,.5),trailRetention:N(.93,.99),trailDiffusion:N(.25,.7)},
 deposition:{dropCount:I(3,16),dropSpreadMin:L(.008,.05),dropSpreadRange:L(.03,.14),iterations:I(50,110),flowInfluence:N(0,.6),baseAbsorption:L(.004,.018),substrateAbsorption:L(.008,.045),edgeDeposition:unit,waterDiffusion:N(.15,.5),pigmentDiffusion:N(.15,.5),minDeposition:L(.001,.008),maxDeposition:N(.18,.5),pigmentBase:N(.25,.8)},
 flame:{transformCount:I(3,6),viewScale:N(2.3,3.8),guideBase:N(.05,.25),transformScaleMin:N(.25,.4),transformScaleRange:N(.2,.4),transformTranslationRange:N(.6,1.6)},
 gabor:{cellFrequency:L(6,45),carrierFrequency:L(4,24),orientation:angle,flowInfluence:N(.2,1),guideInfluence:N(0,3),envelopeFalloff:L(1.5,6)},
 reaction:{iterations:I(350,650),spotCount:I(15,85),spotRadiusMin:N(1,2.5),spotRadiusRange:N(1,4),chemicalAMin:N(.4,.6),chemicalARange:N(.02,.15),chemicalBMin:N(.15,.3),chemicalBRange:N(.05,.2),seedBase:L(.008,.025),seedStrength:N(.25,.4),seedDepletion:N(1.2,1.8),diffusionA:N(.8,1),diffusionB:N(.35,.55),feedVariation:N(-.002,.002),feedInfluence:N(.004,.022)},
 fluid:{vortexCount:I(3,16),dyeFrequencyX:L(8,45),dyeFrequencyY:L(6,35),viscosity:L(.012,.09),output:E('dye','vorticity','speed'),iterations:I(22,48),timeStep:N(.4,.9),spinMin:N(.5,1.5),spinRange:N(1,3),vortexRadiusMin:N(.05,.12),vortexRadiusRange:N(.08,.2),dyeAmplitudeX:N(.1,.35),dyeAmplitudeY:N(.1,.35)},
 threshold:{amount:N(.25,.75),sharpness:L(5,35)},terrace:{levels:I(3,18)},
 mix:{amount:N(.15,.85)},warp:{amount:N(.1,.7),displacementScale:N(.2,.8),offsetX:N(-.15,.15),offsetY:N(-.15,.15),maskDisplacementScale:N(.1,.5),maskOffsetX:N(-.1,.1),maskOffsetY:N(-.1,.1),boundary:E('mirror','repeat','clamp')},
 advect:{amount:N(.15,.7),steps:I(5,18),stepSize:N(.25,1.5)},
 linearRemap:{outputMin:N(0,.35),outputMax:N(.65,1)},
 isocontour:{isoLevel:N(.3,.7),width:width},distanceTransform:{threshold:N(.3,.7)},
 gradient:{amount:N(.2,1.1)},curl:{amount:N(.2,1.1)},vector:{amount:N(.2,1)},directionField:{amount:N(.2,1),turns:N(.25,2)},
 contours:{lineFrequency:L(4,26),lineWidth:N(.08,.3),lineSharpness:L(6,22)},
 ink:{lineFrequency:L(4,26),lineWidth:N(.15,.45),lineSharpness:N(3,10),hatchSlope:N(-3,3),baseCoverage:N(.1,.55)},
 relief:{slopeStrength:L(3,18),lightElevation:N(.35,1.2),ambient:N(.15,.45),diffuse:N(.6,1.2),specular:N(.1,.65),shininess:L(4,35)},
 iridescent:{slopeStrength:L(5,22),refractiveIndex:N(1.15,2),baseThickness:N(70,250),thicknessRange:N(300,1200)},
 glaze:{baseAbsorption:N(.2,.8),concentrationScale:N(1,5)},
 filaments:{strokeCount:I(450,1600),steps:I(40,110),fieldInfluence:N(0,.5),strokeOpacity:N(.12,.4),strokeRadius:N(.5,1.5),speedScale:N(.5,1.5)},
 stipple:{dotCount:I(6000,22000),dotOpacity:N(.5,1),radiusMin:N(.3,.9),radiusRange:N(.6,1.8)},
 bloom:{threshold:N(.4,.75),highlightGain:N(1.2,3),blurRadius:L(.003,.018),secondaryRadius:L(.004,.018),intensity:N(.3,1.6)},
 soften:{blurRadius:L(.002,.01),secondaryRadius:L(.001,.007),blendAmount:N(.12,.5)},
 directional:{blurLength:L(.004,.025),blendAmount:N(.3,.75)},
 chromaticDispersion:{channelShift:L(.001,.008),samplingDistance:L(.004,.025)},
 chromatic:{channelShift:L(.001,.008)},grain:{amount:N(.08,.45)},
 vignette:{amount:N(.15,.65),centerX:N(.3,.7),centerY:N(.3,.7),falloff:N(.8,2.4)},
};
const warpPriors={twist:{falloff:L(1.5,7)},pinch:{falloff:L(5,24)},displace:{offsetX:N(-.35,.35),offsetY:N(-.35,.35)},curl:{integrationSteps:I(3,9),integrationDistance:L(.015,.07)},flow:{integrationSteps:I(6,16),integrationDistance:N(8,30)},noise:{octaves:I(2,6),lacunarity:N(1.6,2.8),persistence:N(.25,.65)}};
const warpCommon={amount:N(.08,.7),frequency:unit,phase:unit,angle:unit,cx:N(-.3,.3),cy:N(-.3,.3),reverse:E(false,true)};
const softShape={x:N(.2,.8),y:N(.2,.8),radius:N(.15,.4),softness:L(.025,.16),strength:N(.5,1),invert:E(false,true),angle};
const ringShape={x:N(.2,.8),y:N(.2,.8),frequency:L(1.5,6),phase:N(0,Math.PI*2)};
const patternAliases={contourBands:'contours',hatching:'ink',stipplePattern:'stipple',traceFlow:'filaments'};
const spatialPriors={
 kelvin:{radius:N(.12,.42)},mobius:{variant:E('disk','plane'),strength:N(.1,.7),direction:N(0,Math.PI*2)},
 logPolar:{ratio:N(1.4,4),radius:N(.12,.35),sectors:I(1,7),spiral:N(-.8,.8)},
 wallpaper:{group:E('p4g','p3m1','p6m'),frequency:N(1.5,6)},
 hyperbolic:{view:E('disk','halfPlane','strip'),p:E(5,6,7,8),q:E(4,5,6)},
 joukowski:{radius:N(.1,.3),direction:E('forward','inverse')},
};
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const round=(x,p)=>p.integer?Math.round(x):Number(x.toPrecision(8));

export function priorsFor(n){
 if(n.mode)return {...(spatialPriors[n.mode]??{count:I(2,10),rows:I(2,8)}),angle,zoom:N(.75,1.4),cx:N(-.2,.2),cy:N(-.2,.2)};
 if(n.type)return {...warpCommon,...warpPriors[n.type]};
 if(n.op==='shapes'&&n.profile==='soft')return softShape;
 if(n.op==='shapes'&&n.shape==='circle'&&n.frequency!==undefined)return ringShape;
 const op=patternAliases[n.op]??n.treatment??n.op;
 return {...nodePriors[op],...(['relief','iridescent'].includes(op)?{light:unit}:{}),...(['directional'].includes(op)?{angle:unit}:{})};
}
export function sampleSpatial(n,r){
 if(n.mode==='sequence'){n.steps=n.steps.map(s=>sampleSpatial(s,r));return n;}
 for(const [key,p]of Object.entries(priorsFor(n)))if(key in n&&r()<.6)n[key]=sampleValue(p,n[key],r,r()<.2);
 if(n.boundary&&r()<.2)n.boundary=pick(r,['mirror','repeat','clamp']);
 return n;
}
export function settingsFor(n){
 if(n.type)return {...deformationSettings(n)};
 return {...generatorSettings(n),...operationSettings(n),...(n.op==='branches'?branchSettings(n):n.op==='fracture'?fractureSettings(n):n.op==='fluid'?fluidSettings(n):n.op==='reaction'?reactionRates(n):{})};
}
// Most nodes make modest changes around a working configuration. One in five
// explores the full curated envelope. Never sample the editor's extreme limits.
export function sampleParameters(n,r){
 Object.assign(n,settingsFor(n));
 const broad=r()<.2;
 for(const [key,p]of Object.entries(priorsFor(n))){
  if(r()<(broad?.85:.55)||n[key]===undefined)n[key]=sampleValue(p,n[key],r,broad);
 }
 if(n.op==='reaction'){
  // Gray–Scott rates are correlated: choose a known regime, then a small jitter.
  const rates=pick(r,[[.0367,.0649],[.026,.055],[.042,.061],[.022,.051],[.03,.062],[.0545,.062]]);
  n.feedRate=rates[0]+(r()-.5)*.0015;n.killRate=rates[1]+(r()-.5)*.001;
 }
 if(['branches','growth'].includes(n.op))n[n.op==='branches'?'branchVelocity':'growthVelocity']=r()<.35?[(r()-.5)*.5,(r()-.5)*.5]:[0,0];
 constrain(n);return n;
}
function sampleValue(p,center,r,broad){
 if(p.values)return structuredClone(pick(r,p.values));
 const lo=p.log?Math.log(p.min):p.min,hi=p.log?Math.log(p.max):p.max;
 const c=typeof center==='number'?clamp(p.log?Math.log(Math.max(p.min,center)):center,lo,hi):(lo+hi)/2;
 const x=broad?lo+r()*(hi-lo):clamp(c+(r()+r()-1)*(hi-lo)*.35,lo,hi);
 return round(p.log?Math.exp(x):x,p);
}
export function mutateParameters(n,r,strength=.5){
 const priors=priorsFor(n),keys=Object.keys(priors);if(!keys.length)return n;
 const defaults=settingsFor(n);
 // A few coordinates of ONE selected node, instead of drifting every numeric
 // property in the entire artwork on every mutation.
 for(let i=0,count=1+Math.floor(r()*3);i<count&&keys.length;i++){
  const at=Math.floor(r()*keys.length),key=keys.splice(at,1)[0],p=priors[key],value=n[key]??defaults[key];
  if(p.values||typeof value!=='number'||r()<.12)n[key]=sampleValue(p,value,r,true);
  else {const lo=p.log?Math.log(p.min):p.min,hi=p.log?Math.log(p.max):p.max,c=p.log?Math.log(Math.max(p.min,value)):value;
   const delta=(r()<.5?-1:1)*(.04+r()*.16)*(hi-lo)*(.4+strength);
   n[key]=round(p.log?Math.exp(clamp(c+delta,lo,hi)):clamp(c+delta,lo,hi),p);
  }
 }
 if(n.op==='reaction'&&r()<.3){const rates=reactionRates(n);n.feedRate=clamp(rates.feedRate+(r()-.5)*.002*strength,.015,.065);n.killRate=clamp(rates.killRate+(r()-.5)*.001*strength,.045,.07);}
 if(['branches','growth'].includes(n.op)&&r()<.2){const key=n.op==='branches'?'branchVelocity':'growthVelocity';n[key]=(n[key]??[0,0]).map(v=>clamp(v+(r()-.5)*.25*strength,-.4,.4));}
 constrain(n);return n;
}
function constrain(n){
 if(n.op==='growth'){
  n.initialPoints=Math.min(n.initialPoints??32,n.maxCurvePoints??420);
  n.neighborSpacing=Math.max(n.neighborSpacing??.03,(n.subdivisionSpacing??.017)*1.1);
 }
 if(n.op==='branches')n.removalDistance=Math.max(n.removalDistance??.025,(n.stepLength??.018)*.8);
 if(n.op==='fracture')for(const [lo,hi]of [['startMinX','startMaxX'],['startMinY','startMaxY'],['initialAngleMin','initialAngleMax'],['branchAngleMin','branchAngleMax']])if(n[lo]>n[hi])[n[lo],n[hi]]=[n[hi],n[lo]];
 if(n.op==='deposition')n.maxDeposition=Math.max(n.maxDeposition??.35,n.minDeposition??.002);
 if(n.op==='waves'){const sum=n.planeAmplitude+n.radialAmplitude;if(sum>.8){n.planeAmplitude*=.8/sum;n.radialAmplitude*=.8/sum;}}
}

export const hybridPriors={
 mask:{contrast:N(2,10),edgeInfluence:N(0,.5),bandFrequency:L(3,18),bandAmplitude:N(.2,.48)},
 shade:{geometryWeight:N(.1,.5),blurRadius:L(.006,.025),ambient:N(.1,.3),diffuse:N(.7,1.3),shadingExponent:N(.5,2.2)},
 guided:{strokeCount:I(600,1500),steps:I(40,95),guideStrength:N(15,38),stepLength:N(.7,1.7),strokeOpacity:N(.18,.45),strokeRadius:N(.6,1.6),backgroundContribution:N(.15,.4),flowInfluence:N(.15,.8)},
 advect:{steps:I(7,18),stepSize:N(.35,1.4),sourceContribution:N(.05,.25)},
 relief:{heightScale:N(.35,.85),slopeStrength:L(25,70),lightElevation:N(.4,1.2),ambient:N(.15,.4),diffuse:N(.7,1.3),shininess:L(5,30),specular:N(.1,.6)},
 multiscale:{blurRadius:L(.005,.03),backgroundRadiusRatio:N(1.2,2.2)},
 coupled:{...nodePriors.reaction,iterations:I(280,480)},
 effects:{samplingDistance:L(.003,.025),maskGain:N(.8,2),guideContribution:N(.08,.35)},
 chromaticDispersion:nodePriors.chromaticDispersion,iridescent:nodePriors.iridescent,
};
export function sampleHybridControls(node,r,mutation=false){
 node.controls??={};
 const methods=[...new Set([node.method,...node.stack??[]])];
 for(const method of mutation?[pick(r,methods)]:methods){
  const values={...hybridSettings(node,method)};
  const priors=hybridPriors[method]??{};
  for(const [key,p]of Object.entries(priors))if(!mutation||r()<.2){if(values[key]!==undefined)values[key]=sampleValue(p,values[key],r,!mutation&&r()<.2);}
  if(['grow','fracture','deposit','recursive'].includes(method)){
   const spec=structuralSettings(node,method);
   // Hybrid growth's renderer consumes a guide, not initialContours. Contour
   // initialization is generated on ordinary Growth nodes, where it is supported.
   if(mutation)mutateParameters(spec,r);else sampleParameters(spec,r);
   const {op,seed,scale,detail,bias,controls,...simulation}=spec;values.simulation=simulation;
  }
  node.controls[method]=values;
 }
 return node;
}
