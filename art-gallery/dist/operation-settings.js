import {reactionRates} from './reaction-format.js';
import {generatorSettings} from './generator-settings.js?v=unified-dispersion-1';
import {branchSettings} from './branches-format.js';
import {fractureSettings} from './fracture-format.js';
export function operationSettings(n){const raw=n.treatment??n.op,op=({contourBands:'contours',hatching:'ink',stipplePattern:'stipple',traceFlow:'filaments'})[raw]??raw,m=n.amount??.5;const defaults={
 threshold:{sharpness:16},terrace:{levels:3+Math.floor(m*12)},fold:{sectors:3+Math.floor(m*9)},advect:{steps:12,stepSize:.3+m*2},warp:{displacementScale:.65,offsetX:13/192,offsetY:7/192,maskDisplacementScale:.3,maskOffsetX:0,maskOffsetY:11/420},
 contours:{lineFrequency:3+(n.frequency??.5)*24,lineWidth:.17,lineSharpness:12},ink:{lineFrequency:3+(n.frequency??.5)*24,lineWidth:.3,lineSharpness:5,hatchSlope:2,baseCoverage:.35},
 relief:{slopeStrength:9,lightElevation:.7,ambient:.3,diffuse:.95,specular:.45,shininess:12},
 iridescent:{slopeStrength:192*.07,refractiveIndex:1.4,baseThickness:120,thicknessRange:350+(n.frequency??.5)*800},
 glaze:{baseAbsorption:.5,concentrationScale:3},
 filaments:{strokeCount:1100,steps:85,fieldInfluence:.25,strokeOpacity:.25,strokeRadius:.85,speedScale:1},
 stipple:{dotCount:17000,dotOpacity:.9,radiusMin:.5,radiusRange:1.3},
 bloom:{threshold:.52,highlightGain:2.1,blurRadius:.004+m*.012,secondaryRadius:.008,intensity:.4+m*1.8},
 soften:{blurRadius:.002+m*.006,secondaryRadius:.003,blendAmount:m*.6},
 directional:{blurLength:Math.max(1.5,420*(.002+m*.016))/420,blendAmount:.65},
 chromaticDispersion:{channelShift:Math.max(1,Math.round(420*m*.009))/420,samplingDistance:.0125},
 chromatic:{channelShift:Math.max(1,Math.round(420*m*.009))/420},
 vignette:{centerX:.5,centerY:.5,falloff:1.5},
 }[op]??{};if(raw==='traceFlow')delete defaults.fieldInfluence;return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,n[k]??v]));}
export function hybridSettings(n,method=n.method){const m=n.amount??.5,d=n.detail??.5;const defaults={
 mask:{contrast:2+d*8,edgeInfluence:.25,bandFrequency:3+d*15,bandAmplitude:.47},
 shade:{geometryWeight:.25,blurRadius:.015,ambient:.16,diffuse:1.15,shadingExponent:.5+d*1.7},
 guided:{strokeCount:1200,steps:70,guideStrength:28,stepLength:1.3,strokeOpacity:.35,strokeRadius:.8+d,backgroundContribution:.18+d*.2,flowInfluence:1-m},
 advect:{steps:14,stepSize:.3+m*1.3,sourceContribution:.13},
 relief:{heightScale:.65,slopeStrength:420*.13,lightElevation:.8,ambient:.25,diffuse:1.1,shininess:14,specular:.3},
 multiscale:{blurRadius:.004+d*.025,backgroundRadiusRatio:1.5},
 coupled:{...reactionRates(n),iterations:380,diffusionA:1,diffusionB:.5,seedBase:.015,seedStrength:.34,seedDepletion:1.6,feedInfluence:.018},
 effects:{samplingDistance:m*.025,maskGain:1.5,guideContribution:.18,...(['chromatic','chromaticDispersion'].includes(n.effect)?{channelShift:Math.max(1,Math.round(420*(.55+m*.4)*.009))/420}:{})},chromaticDispersion:{channelShift:n.controls?.effects?.channelShift??Math.max(1,Math.round(420*(.55+m*.4)*.009))/420,samplingDistance:n.controls?.effects?.samplingDistance??m*.025},
 iridescent:{slopeStrength:420*.1,refractiveIndex:1.4,baseThickness:120,thicknessRange:350+m*800},
 }[method]??{};return {...defaults,...n.controls?.[method]};}
export function structuralSettings(n,method=n.method){const op=method==='fracture'?'fracture':method==='deposit'?'deposition':method==='recursive'?'flame':n.structure??'branches';const spec={op,seed:n.seed,detail:n.detail,bias:n.amount,scale:n.amount,...n.controls?.[method]?.simulation};return {...spec,...generatorSettings(spec),...(op==='branches'?branchSettings(spec):op==='fracture'?fractureSettings(spec):{})};}
export function migrateOperationSettings(value){const seen=new WeakMap();function visit(v){if(!v||typeof v!=='object'||ArrayBuffer.isView(v))return v;if(seen.has(v))return seen.get(v);let out=v;seen.set(v,v);for(const [k,x]of Object.entries(v)){if(['titles','collections','favoriteFolders','descriptors','audit','lineage'].includes(k))continue;const y=visit(x);if(y!==x){if(out===v)out=Array.isArray(v)?v.slice():{...v};out[k]=y;}}
 if(out.kind==='hybrid'){for(const method of new Set([out.method,...out.stack??[]].filter(method=>typeof method==="string"&&method))){const settings=hybridSettings(out,method);if(['grow','fracture','deposit','recursive'].includes(method)){const {op,seed,scale,detail,bias,...simulation}=structuralSettings(out,method);settings.simulation=simulation;}if(JSON.stringify(out.controls?.[method])!==JSON.stringify(settings))out={...out,controls:{...out.controls,[method]:settings}};}}
 else{const settings={...operationSettings(out),...(out.type?deformationSettings(out):{})};if(Object.keys(settings).some(k=>out[k]===undefined))out={...out,...settings};}seen.set(v,out);return out;}return visit(value);}

export function deformationSettings(w){const d={twist:{falloff:3},pinch:{falloff:12},displace:{offsetX:.193,offsetY:-.271},curl:{integrationSteps:6,integrationDistance:.045},flow:{integrationSteps:12,integrationDistance:24},noise:{octaves:5,lacunarity:2.03,persistence:.5}}[w.type]??{};return Object.fromEntries(Object.entries(d).map(([k,v])=>[k,w[k]??v]));}
export function validateOperationSettings(n,need){const check=settings=>{for(const [key,value]of Object.entries(settings)){if(key==='simulation'){check(value);continue;}if(typeof value==='boolean'||typeof value==='string'||Array.isArray(value))continue;need(typeof value==='number'&&Number.isFinite(value),'invalid operation '+key);if(['steps','integrationSteps','levels','sectors','strokeCount','dotCount','iterations'].includes(key))need(Number.isInteger(value)&&value>=1&&value<=(['dotCount','strokeCount'].includes(key)?100000:4096),'invalid operation '+key);if(key==='gpuResolution')need(Number.isInteger(value)&&value>=16&&value<=2048,'invalid GPU simulation resolution');if(['blurRadius','secondaryRadius','blurLength'].includes(key))need(value>=0&&value<=1,'invalid blur size');if(key==='refractiveIndex')need(value>=1&&value<=4,'refractive index must be 1–4');}};check(operationSettings(n));if(n.type)check(deformationSettings(n));if(n.kind==='hybrid')for(const method of new Set([n.method,...n.stack??[]]))check(hybridSettings(n,method));}
