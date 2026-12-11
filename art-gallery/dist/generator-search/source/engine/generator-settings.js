// Artistic controls shared by CPU/GPU renderers and the inspector. Solver grids and
// numerical quadrature settings intentionally remain implementation details.
export function generatorSettings(n){const s=n.scale??.5,d=n.detail??.5,b=n.bias??.5;
 const defaults={
 shapes:n.profile==='soft'||(n.shape==='circle'&&n.profile==='bands'&&n.frequency!==undefined)?{}:{coordinateScale:.6+s*1.8,bandFrequency:(2+s*12)*5,fillSharpness:35,outlineSharpness:35+d*50,starIndentation:d},
 cells:{siteCount:14+Math.floor(d*24),distanceMode:b>.5?'boundaries':'nearest'},
 waves:{frequency:2+s*12,modulation:d,planeFrequency:5,radialFrequency:6,radialCenterX:-.2,radialCenterY:.15,planeAmplitude:.25,radialAmplitude:.25},
 gyroid:{frequency:2+s*12},
 julia:{real:-.8+d*.5,imaginary:.1+b*.45,iterations:55,escapeRadius:8,viewScale:3},
 tiles:{gridSize:4+Math.floor(s*12),strokeWidth:.002+d*.006,connectionProbability:.5,guideInfluence:.25},
 physarum:{agentCount:700,iterations:150,sensorDistance:4,sensorAngle:.6,turnAngle:.35,randomTurning:.1,speed:1,guideInfluence:.3,flowInfluence:.2,depositAmount:.3,trailRetention:.97,trailDiffusion:.5},
 deposition:{gpuResolution:384,dropCount:8,dropSpreadMin:.025,dropSpreadRange:.09,iterations:80,flowInfluence:.3,baseAbsorption:.008,substrateAbsorption:.025*(.3+d),edgeDeposition:b,waterDiffusion:.3,pigmentDiffusion:.35,minDeposition:.002,maxDeposition:.35,pigmentBase:.5},
 flame:{transformCount:3+Math.floor(d*3),samplesPerPixel:12,burnIn:50,viewScale:3,guideBase:.1,transformScaleMin:.3,transformScaleRange:.45,transformTranslationRange:1.2},
 gabor:{cellFrequency:6+s*35,carrierFrequency:5+d*16,orientation:b*Math.PI*2,flowInfluence:.7,guideInfluence:2,envelopeFalloff:3},
 reaction:{iterations:520,spotCount:Math.ceil(25+s*60),spotRadiusMin:1.5,spotRadiusRange:3,chemicalAMin:.5,chemicalARange:.1,chemicalBMin:.2,chemicalBRange:.15,seedBase:.015,seedStrength:.34,seedDepletion:1.6,diffusionA:1,diffusionB:.5,feedVariation:(b-.5)*.003,feedInfluence:.018},
 fluid:{iterations:32,timeStep:.7,spinMin:1,spinRange:2,vortexRadiusMin:.08,vortexRadiusRange:.16,dyeAmplitudeX:.25,dyeAmplitudeY:.25},
 growth:{iterations:180,subdivisionSpacing:.012+s*.01,neighborSpacing:.025+d*.015,guideInfluence:.012,springStrength:.3,repulsionStrength:.15,repulsionRadius:.025,flowInfluence:.001,strokeWidth:.001+d*.002,retainHistory:b>.5,historyInterval:30,initialPoints:32,initialRadius:.23,initialJitter:.035,subdivisionJitter:.001,outwardForce:.001,maxCurvePoints:420},
 }[n.op]??{};
 return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,n[k]??v]));
}
export function migrateGeneratorSettings(value){const seen=new WeakMap();function visit(v){if(!v||typeof v!=='object'||ArrayBuffer.isView(v))return v;if(seen.has(v))return seen.get(v);let out=v;seen.set(v,v);for(const [k,x]of Object.entries(v)){if(['titles','collections','favoriteFolders','descriptors','audit','lineage'].includes(k))continue;const y=visit(x);if(y!==x){if(out===v)out=Array.isArray(v)?v.slice():{...v};out[k]=y;}}
 // Legacy masks have a distinct coordinate convention and are handled separately.
 if(out.op&&out.coordinateSpace!=='legacyMask'){const settings=generatorSettings(out);if(Object.keys(settings).some(k=>out[k]===undefined))out={...out,...settings};}seen.set(v,out);return out;}return visit(value);}

export const integerControls={gpuResolution:[16,2048],siteCount:[2,4096],iterations:[1,4096],gridSize:[1,64],agentCount:[1,10000],dropCount:[1,100],transformCount:[1,32],samplesPerPixel:[1,128],burnIn:[0,10000],spotCount:[0,10000],initialPoints:[3,420],maxCurvePoints:[3,4000],historyInterval:[1,4096]};
export const unitControls=new Set(['connectionProbability','trailDiffusion','trailRetention','waterDiffusion','pigmentDiffusion','minDeposition','maxDeposition','baseAbsorption','substrateAbsorption','diffusionA','diffusionB']);
export const signedControls=new Set(['real','imaginary','orientation','radialCenterX','radialCenterY','feedVariation','guideInfluence','flowInfluence','outwardForce']);
export function validateGeneratorSettings(n,need){for(const [key,value]of Object.entries(generatorSettings(n))){if(n[key]===undefined)continue;need(typeof value===typeof generatorSettings({op:n.op})[key],'invalid '+n.op+' '+key+' type');if(typeof value==='number'){need(Number.isFinite(value),'invalid '+n.op+' '+key);if(integerControls[key]){const [lo,hi]=integerControls[key];need(Number.isInteger(value)&&value>=lo&&value<=hi,'invalid '+n.op+' '+key);}else if(unitControls.has(key))need(value>=0&&value<=1,'invalid '+n.op+' '+key);else if(!signedControls.has(key))need(value>=0,'invalid '+n.op+' '+key);if(['viewScale','escapeRadius','subdivisionSpacing','coordinateScale','repulsionRadius'].includes(key))need(value>0,'invalid '+n.op+' '+key);}else if(typeof value==='boolean')need(typeof n[key]==='boolean','invalid '+n.op+' '+key);}
 if(n.op==='growth'&&n.repulsionRadius!==undefined)need(n.repulsionRadius>=.005&&n.repulsionRadius<=.07,'repulsion radius must be .005–.07');
 if(n.op==='cells'&&n.distanceMode!==undefined)need(['nearest','boundaries'].includes(n.distanceMode),'unknown cell distance mode');
 if(n.op==='growth')need(generatorSettings(n).initialPoints<=generatorSettings(n).maxCurvePoints,'initial curve exceeds vertex budget');
 if(n.op==='deposition'&&n.minDeposition!==undefined&&n.maxDeposition!==undefined)need(n.minDeposition<=n.maxDeposition,'reversed deposition bounds');}
