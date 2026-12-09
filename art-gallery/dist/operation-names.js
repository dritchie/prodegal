// Rename language identifiers without changing artwork identity or user text.
// Copy only changed branches, including nested saved-artwork references and DAGs.
export const canonicalMethod=method=>method==='material'?'shade':method;
export function renameOperations(value){
 const seen=new WeakMap();
 function visit(item){
  if(!item||typeof item!=='object'||ArrayBuffer.isView(item))return item;
  if(seen.has(item))return seen.get(item);
  let result=item;seen.set(item,item);
  for(const key of Object.keys(item)){
   let next=item[key];
   if(key==='treatment'&&item.field&&next==='pigment')next='applyPalette';
   else if(key==='method'&&typeof item.kind==='string'&&item.kind.startsWith('hybrid'))next=canonicalMethod(next);
   else if(key==='controls'&&item.kind?.startsWith('hybrid')&&next?.material){const {material,...rest}=next;next={...rest,shade:rest.shade??material};}
   else if(key==='stack'&&item.kind==='hybrid'&&Array.isArray(next)){
    const methods=next.map(canonicalMethod);if(methods.some((m,i)=>m!==next[i]))next=methods;
   }else if(!['titles','collections','favoriteFolders','descriptors','audit'].includes(key))next=visit(next);
   if(next!==item[key]){if(result===item)result=Array.isArray(item)?item.slice():{...item};result[key]=next;}
  }
  if(['chromatic','chromaticDispersion'].includes(item.op)&&!item.image){const {amount,angle,...rest}=result;result={...rest,op:'chromaticDispersion',channelShift:item.channelShift??Math.max(1,Math.round(420*(item.amount??.5)*.009))/420};}
  if(item.op==='vectorAdd')result={...result,op:'add',inputType:'velocity'};
  if(item.op==='vectorMix')result={...result,op:'mix',inputType:'velocity',amount:item.amount??1};
  if(item.op==='vectorTransform')result={...result,op:'transform',inputType:'velocity'};
  seen.set(item,result);return result;
 }
 return visit(value);
}
