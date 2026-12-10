import {hybridSettings} from './operation-settings.js';
// Explicit effect/composite operations lower to the existing fused CPU/GPU kernel.
// A hybrid operation sequence uses A=current result (after the first operation),
// B=the original second input; reverse applies only to the first operation.
const skipped=new Set(['titles','collections','favoriteFolders','descriptors','audit','lineage']);
export function guidedCompositeFormat(value,encode){
 const seen=new WeakMap();
 function visit(item){
  if(!item||typeof item!=='object'||ArrayBuffer.isView(item))return item;
  if(seen.has(item))return seen.get(item);
  let out=item;seen.set(item,item);
  for(const [key,v] of Object.entries(item)){if(skipped.has(key))continue;const next=visit(v);if(next!==v){if(out===item)out=Array.isArray(item)?item.slice():{...item};out[key]=next;}}
  if(out.kind==='hybrid'){
   if(encode&&out.effect==='chromatic'&&[out.method,...(out.stack??[])].includes('effects')){
    const {method,stack,effect,...rest}=out,settings=hybridSettings(out,'chromaticDispersion');
    out={...rest,operations:[method,...stack].flatMap(op=>op==='effects'?[
     {op:'chromaticDispersion',image:'b',guide:out.variant%2?'a':null,channelShift:settings.channelShift,samplingDistance:settings.samplingDistance},
     {op:'legacyGuidedComposite',foreground:'previous',background:'b',guide:'a',maskGain:1.5,guideContribution:.18}
    ]:[{op}])};
   }else if(!encode&&out.operations){
    const methods=[];let legacy=false;
    if(out.method!==undefined||out.stack!==undefined||!Array.isArray(out.operations))throw new Error('Invalid hybrid operation sequence');
    for(let i=0;i<out.operations.length;i++){
     const s=out.operations[i],c=out.operations[i+1];
     if(s.op==='chromaticDispersion'&&c?.op==='legacyGuidedComposite'){
      if(s.image!=='b'||(s.guide!=='a'&&s.guide!==null)||c.foreground!=='previous'||c.background!=='b'||c.guide!=='a'||c.maskGain!==1.5||c.guideContribution!==.18)throw new Error('Invalid Legacy Guided Composite');
      if(s.guide===null&&out.variant%2)throw new Error('Missing dispersion guide');
      const controls={...out.controls?.effects};for(const key of ['channelShift','samplingDistance'])if(s[key]!==undefined)controls[key]=s[key];
      if(Object.keys(controls).length)out={...out,controls:{...out.controls,effects:controls}};
      methods.push('effects');legacy=true;i++;
     }else{if(s.op==='legacyGuidedComposite')throw new Error('Legacy Guided Composite requires a preceding dispersion');methods.push(s.op);}
    }
    if(!legacy||!methods.length)throw new Error('Invalid compatibility operation sequence');
    const {operations,...rest}=out;out={...rest,method:methods[0],stack:methods.slice(1),effect:'chromatic'};
   }
  }
  seen.set(item,out);return out;
 }
 return visit(value);
}
export const encodeGuidedComposites=value=>guidedCompositeFormat(value,true);
export const decodeGuidedComposites=value=>guidedCompositeFormat(value,false);
