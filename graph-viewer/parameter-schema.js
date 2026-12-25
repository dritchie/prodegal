import {integerControls,unitControls,signedControls} from '../art-gallery/dist/generator-settings.js?v=warp-distance-1';
import {displayParameter} from './inspector.js';
const enums={basis:['value','perlin'],distanceMode:['nearest','boundaries'],blend:['normal','screen','multiply','difference','softlight'],boundary:['mirror','repeat','clamp'],type:['twist','bend','taper','pinch','ripple','wave','noise','displace','curl','flow'],shape:['circle','ring','box','roundedBox','triangle','pentagon','hexagon','octagon','diamond','star','heart','crescent','cross','capsule','band','spots'],profile:['bands','fill','outline','soft'],mode:['mirrorX','mirrorY','mirrorXY','rotate','dihedral','tile','brick','glide','kelvin','mobius','logPolar','wallpaper','hyperbolic','joukowski'],variation:['none','alternate'],material:['none','invert','ink','glow'],view:['disk','halfPlane','strip'],group:['p4g','p3m1','p6m'],structure:['growth','branches','tiles','physarum'],effect:['bloom','soften','directional','chromatic'],channel:['density','age','region','thickness','orientation'],materialChannel:['density','height','luminance','distance'],guideChannel:['height','edge','distance','density']};
const counts={...integerControls,seed:[0,2147483647],octaves:[1,12],levels:[1,4096],sectors:[1,64],count:[1,64],rows:[1,64],p:[3,32],q:[3,32],paletteOffset:[0,64],vortexCount:[1,64],steps:[1,4096],integrationSteps:[1,4096],strokeCount:[1,100000],dotCount:[1,100000],attractorCount:[0,10000],maxChildren:[0,10000],maxPoints:[1,10000],initialCracks:[0,4096],maxTips:[0,4096]};
const unit=new Set([...unitControls,'opacity','alpha','branchProbability','persistence','baseCoverage','strokeOpacity','dotOpacity','blendAmount','strength','attractorDensity','fractureBias']);
const signed=new Set([...signedControls,'value','isoLevel','inputMin','inputMax','outputMin','outputMax','cx','cy','x','y','startX','startY','offsetX','offsetY','maskOffsetX','maskOffsetY','hatchSlope','phase','spiral','upwardBias','growthBias','turns','direction']);
const degrees=new Set(['orientation','sensorAngle','turnAngle','randomTurning','turnRange','branchAngleMin','branchAngleMax','initialAngleMin','initialAngleMax']);
const fractions=new Set(['opacity','alpha','branchProbability','connectionProbability','strokeOpacity','dotOpacity','baseCoverage','blendAmount']);
const logKeys=new Set(['frequency','coordinateScale','viewScale','blurRadius','secondaryRadius','blurLength','channelShift','samplingDistance','strokeWidth','crackWidth','strokeRadius','width','viscosity','sharpness','fillSharpness','outlineSharpness','lineSharpness','shininess','lacunarity','radius','repulsionRadius']);
export function parameterSchema(node,row){
 const e=row.edit;if(!e||!node.edit||row.disabled||row.edge!==undefined||e.path.includes('transforms'))return null;
 const {key,value}=e,context=e.context??node,p=context.params,op=context.op;
 if(node.edit.kind==='patternComposite'||node.edit.kind==='composite'&&key==='mask')return null;
 if(node.edit.kind==='patternDirection'&&!['amount'].includes(key))return null;
 if(node.edit.kind==='coverage'&&key==='profile')return null;
 if(key==='palette')return {...e,type:'palette',colors:node.params.colors};
 if(Array.isArray(value)&&value.length===2&&value.every(Number.isFinite))return {...e,type:'vector',step:.01};
 if(typeof value==='boolean')return {...e,type:'boolean'};
 let options=enums[key];
 if(key==='shape'&&node.edit.kind==='coverage')options=['circle','band','spots'];
 if(key==='variant')options=node.hybrid?[0,1,2,3]:['disk','plane'];
 if(key==='direction'&&p.mode==='joukowski')options=['forward','inverse'];
 if(key==='symmetry'&&typeof value==='string')options=['none','mirror','radial'];
 if(options){
  options=[...options];if(!options.includes(value))options.unshift(value);
  return {...e,type:'enum',options:options.map(v=>({value:v,label:displayParameter(context,key,v).value,disabled:key==='type'&&(['displace','curl'].includes(v)?!p.driver:v==='flow'?!p.flow:false)||key==='profile'&&(v==='soft'&&!['circle','band','spots'].includes(p.shape)||v!=='soft'&&['band','spots'].includes(p.shape))||key==='shape'&&p.profile==='soft'&&!['circle','band','spots'].includes(v)}))};
 }
 if(typeof value!=='number'&&key!=='seed')return null;
 let min=signed.has(key)?-Infinity:0,max=Infinity,integer=false,scale=1,step=.01,unitLabel='';
 if(counts[key]){[min,max]=counts[key];integer=true;step=1;}
 if(key==='iterations'&&['fracture','branches'].includes(op)){min=0;max=2000;}
 if(op==='solidColor'||unit.has(key)||key==='amount'&&['mix','composite'].includes(op)){min=0;max=1;}
 if(key==='amount'&&['threshold','gradient','curl','vector','directionField'].includes(op))min=-Infinity;
 if(key==='amount'&&context.pipeline)max=1;
 if(['feedRate','killRate'].includes(key)){max=1;step=.0001;}
 if(['feedVariation','feedInfluence','baseAbsorption','viscosity'].includes(key))step=.0001;
 if(['viewScale','escapeRadius','subdivisionSpacing','coordinateScale','gradientStep','width','zoom','lacunarity'].includes(key))min=.000001;
 if(key==='lacunarity')max=8;
 if(key==='refractiveIndex'){min=1;max=4;}
 if(key==='repulsionRadius'&&op==='growth'){min=.005;max=.07;}
 if(['blurRadius','secondaryRadius','blurLength'].includes(key))max=1;
 if(['startMinX','startMaxX','startMinY','startMaxY'].includes(key)){min=0;max=1;}
 if(degrees.has(key)||key==='angle'||key==='direction'&&p.mode==='mobius'||key==='light'||key==='detail'&&op==='relief'){
  scale=key==='light'||key==='detail'||key==='angle'&&['deform','directional'].includes(op)?360:180/Math.PI;unitLabel='°';step=1;if(['angle','orientation','direction','light','detail'].includes(key))min=-Infinity;
 }else if(fractions.has(key)){scale=100;unitLabel='%';step=1;}
 else if(typeof value==='number'&&value!==0&&Math.abs(value)<.01)step=.0001;
 else if(logKeys.has(key)&&Math.abs(value??0)<.1)step=.001;
 return {...e,type:key==='seed'?'seed':key==='gpuResolution'?'resolution':'number',integer,min,max,scale,step,unit:unitLabel,log:logKeys.has(key),unlimited:key==='maxChildren',inherited:typeof value==='string'};
}
export function parseParameter(schema,text){
 if(schema.type==='boolean')return !!text;
 if(schema.type==='enum'){const option=schema.options.find(o=>String(o.value)===String(text));if(!option||option.disabled)throw Error('This choice requires different inputs or settings.');return option.value;}
 if(String(text).trim()==='')throw Error('Enter a value.');
 const displayed=Number(text);if(!Number.isFinite(displayed))throw Error('Enter a finite number.');const v=displayed/(schema.scale??1);
 if(schema.integer&&!Number.isInteger(v))throw Error('Enter a whole number.');
 if(v<schema.min||v>schema.max)throw Error(`Value must be ${Number.isFinite(schema.min)?'at least '+schema.min*(schema.scale??1):''}${Number.isFinite(schema.min)&&Number.isFinite(schema.max)?' and ':''}${Number.isFinite(schema.max)?'at most '+schema.max*(schema.scale??1):''}.`);
 return v;
}
export const displayNumber=(schema,value)=>typeof value==='number'?String(Number((value*(schema.scale??1)).toPrecision(12))):'';
