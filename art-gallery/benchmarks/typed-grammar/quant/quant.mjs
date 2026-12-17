// Apply the quantizer to the positional arguments of compact-v2. The graph
// topology, operation overloads and indices do not change. No decoder RNG.
import {existsSync} from 'node:fs';
import {quantCodec} from './quantized.mjs';
const local=existsSync(new URL('../../../dist/node-sampling.js',import.meta.url));
const {priorsFor}=await import(local?'../../../dist/node-sampling.js':'../type-only-v1/dist/node-sampling.js');
const L=(min,max,log=false)=>({min,max,log});
const U=L(0,1),tau=2*Math.PI;
const aliases={settings2:'ink',settings3:'contours',settings4:'stipple',settings5:'filaments'};
const manual={
 settings:{angle:L(0,tau),scale:L(.05,1,true),x:L(-1,1),y:L(-1,1)},
 settings7:{geometryWeight:U,blurRadius:L(.001,.1,true),ambient:U,diffuse:L(0,2),shadingExponent:L(.1,4,true)},
 settings9:{blurRadius:L(.001,.1,true),backgroundRadiusRatio:L(1,4)},
 settings11:{heightScale:U,slopeStrength:L(1,100,true),lightElevation:L(0,2),ambient:U,diffuse:L(0,2),shininess:L(1,64,true),specular:U},
 reaction:{feedRate:L(0,.1),killRate:L(0,.1)},gradient:{turns:L(0,4)},curl:{turns:L(0,4)},
 directionField2:{amount:U},velocity_mix:{amount:U},
};
const sensitive=new Set(['reaction','fluid','growth','branches','fracture','deposition','physarum','flame','julia','settings']);
const unitKeys=new Set(['amount','light','frequency','detail','opacity']);
function domains(op,f,type){
 const n={...f.fixed,op:aliases[op]??f.fixed.op};
 if(op==='shapes2')n.frequency=1;
 if(type)n.type=type;
 const p={...priorsFor(n),...manual[f.base],...manual[op]};
 if(n.mode){Object.assign(p,{angle:L(-Math.PI,Math.PI),cx:L(-.25,.25),cy:L(-.25,.25),contrast:L(.5,1.5)});}
 if(f.base==='linearRemap'&&op==='linearRemap')delete p.outputMin; // exact .3 in contour expansion
 if(f.base==='shapes'&&n.profile==='soft')p.angle=L(-Math.PI,Math.PI);
 for(const k of f.keys)if(!p[k]&&unitKeys.has(k))p[k]=U;
 return p;
}
export function buildRules(table,mode){
 const specs=new Map();
 function spec(op,args){
  const f=table[op];
  if(!f)throw Error('Missing signature '+op);
  const keys=f.keys.filter(k=>!Object.hasOwn(f.fixed,k));
  const type=args[keys.indexOf('type')];
  const cacheKey=op+':'+type;
  if(specs.has(cacheKey))return specs.get(cacheKey);
  const p=domains(op,f,type);
  const result=keys.map(k=>{
   if(k==='seed')return 'seed';
   if(k==='branchVelocity'||k==='growthVelocity')return 'pair';
   const range=p[k];
   if(!range||range.integer||range.values)return null;
   const {min,max,log}=range;
   const levels=mode==='adaptive'?(sensitive.has(f.base)?65536:
     (log||['threshold','frequency','angle','phase','isoLevel','x','y','cx','cy'].includes(k)?1000:256)):Number(mode);
   if(!Number.isInteger(levels)||levels<2||!(max>min)||log&&!(min>0))throw Error(op+'.'+k);
   return {min,max,log,levels};
  });
  specs.set(cacheKey,result);return result;
 }
 const rules={};
 for(const [op,f] of Object.entries(table)){
  const index=f.keys.filter(k=>!Object.hasOwn(f.fixed,k)).indexOf('type');
  if(index<0)rules[op]=spec(op,[]);
  else{
   const types={};
   for(const type of ['twist','bend','taper','pinch','ripple','wave','noise','displace','curl','flow']){
    const args=[];args[index]=type;
    types[type]=spec(op,args);
   }
   rules[op]={index,types};
  }
 }
 return {mode,rules};
}
export const setup=(table,mode)=>quantCodec(table,buildRules(table,mode));
