import {isVectorExpression} from './expression-types.js?v=unified-dispersion-1';
// Legacy Bias coupled three independent controls. Resolve it only on import;
// explicit values always win, including zero viscosity and zero dye frequency.
export function fluidSettings(node){const bias=node.bias??.5;return {
 dyeFrequencyX:node.dyeFrequencyX??(12+(node.scale??.5)*30),
 dyeFrequencyY:node.dyeFrequencyY??(8+bias*20),
 vortexCount:node.vortexCount??(5+Math.floor((node.detail??.5)*8)),
 viscosity:node.viscosity??(.015+bias*.06),
 output:node.output??(node.bias===undefined?'dye':bias<.34?'dye':bias<.67?'vorticity':'speed')
};}
export const fluidOutputKey=node=>({dye:'dye',vorticity:'curl',speed:'speed'}[fluidSettings(node).output]);
// Channel selectors belong to consuming expressions. They are references to a
// Fluid output, not additional visual graph nodes. Runtime lowering retains the
// established scalar-field evaluator and GPU kernels.
export function fluidFormat(value,encode=false){
 const caches={scalar:new WeakMap(),vector:new WeakMap(),source:new WeakMap()};
 function visit(item,role='scalar'){
  if(!item||typeof item!=='object'||ArrayBuffer.isView(item))return item;
  const seen=caches[role];if(seen.has(item))return seen.get(item);let out=item;seen.set(item,item);
  for(const [key,v] of Object.entries(item)){
   if(['titles','collections','favoriteFolders','descriptors','audit','lineage'].includes(key))continue;
   const childRole=key==='source'&&item.op==='fluidChannel'?'source':key==='flow'||((['vectorMix','vectorAdd'].includes(item.op)||(isVectorExpression(item)||role==='vector')&&['transform','vectorTransform','add','mix'].includes(item.op))&&['a','b'].includes(key))?'vector':'scalar';
   const next=visit(v,childRole);if(next!==v){if(out===item)out=Array.isArray(item)?item.slice():{...item};out[key]=next;}
  }
  if(['transform','add','mix'].includes(out.op)&&role==='vector'&&out.inputType!=='velocity')out={...out,inputType:'velocity'};
  if(out.op==='fluidChannel'){
   if(out.source?.op!=='fluid'||!['dye','vorticity','speed','velocity'].includes(out.channel))throw new Error('Invalid Fluid channel reference');
   if((role==='vector')!==(out.channel==='velocity'))throw new Error('Fluid channel type does not match its consuming input');
   if(!encode)out={...out.source,output:out.channel==='velocity'?'dye':out.channel};
  }else if(out.op==='fluid'){
   const {output,...settings}=fluidSettings(out);
   const {scale,detail,bias,output:oldOutput,...rest}=out;
   const physical=['scale','detail','bias','output'].some(k=>k in out)||Object.keys(settings).some(k=>!(k in out))?{...rest,...settings}:out;
   if(encode)out=role==='source'?physical:{op:'fluidChannel',channel:role==='vector'?'velocity':output,source:physical};
   else{
    const selected=role==='vector'?'dye':output;
    const unchanged=out===item&&!['scale','detail','bias'].some(k=>k in item)&&Object.keys(settings).every(k=>k in item)&&item.output===selected;
    out=unchanged?item:{...physical,output:selected};
   }
  }
  seen.set(item,out);return out;
 }
 return visit(value);
}
export const migrateFluid=value=>fluidFormat(value,false);
export const encodeFluid=value=>fluidFormat(value,true);
