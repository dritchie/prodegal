export function migrateGrowth(value){
 const seen=new WeakMap();
 function visit(item){
  if(!item||typeof item!=='object'||ArrayBuffer.isView(item))return item;
  if(seen.has(item))return seen.get(item);let out=item;seen.set(item,item);
  for(const [key,v] of Object.entries(item)){if(['titles','collections','favoriteFolders','descriptors','audit','lineage'].includes(key))continue;const next=visit(v);if(next!==v){if(out===item)out=Array.isArray(item)?item.slice():{...item};out[key]=next;}}
  if(out.op==='growth'){
   if(out.initialField){const {initialField,isoLevel,...rest}=out;out={...rest,initialContours:out.initialContours??{op:'isocontour',a:initialField,isoLevel:isoLevel??.5}};}
   else if('isoLevel'in out){const {isoLevel,...rest}=out;out=rest;}
   if(out.growthBias===undefined||out.growthVelocity===undefined)out={...out,growthBias:out.growthBias??.5,growthVelocity:out.growthVelocity??[0,0]};
  }
  seen.set(item,out);return out;
 }
 return visit(value);
}
