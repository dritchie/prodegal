// Resolve the old alias with context: hybrid masks used unrotated coordinates
// and literal scale, unlike source fields. Keep that distinction explicitly.
export function migrateNoise(value){
 const caches=[new WeakMap(),new WeakMap()];
 function visit(item,scalar=false){
  if(!item||typeof item!=='object'||ArrayBuffer.isView(item))return item;
  if(item.version===2)scalar=true;else if(item.version===3||item.kind==='hybrid'||item.format===3)scalar=false;
  const seen=caches[Number(scalar)];if(seen.has(item))return seen.get(item);let out=item;seen.set(item,item);
  for(const [key,v] of Object.entries(item)){
   if(['titles','collections','favoriteFolders','descriptors','audit','lineage'].includes(key))continue;
   const next=visit(v,['field','driver','flow','initialContours','initialField','seedField','feedField','pipeline','warps'].includes(key)?true:scalar);
   if(next!==v){if(out===item)out=Array.isArray(item)?item.slice():{...item};out[key]=next;}
  }
  if(['noise','fbm','ridged'].includes(out.op)){
   const mask=out.coordinateSpace==='legacyMask'||(out.op==='noise'&&!scalar);
   const {scale,detail,bias,...rest}=out;
   const defaults={basis:'value',octaves:5,lacunarity:2.03,persistence:.5,frequency:mask?(scale??4):2+(scale??.5)*12};
   if(out.op==='noise'||['scale','detail','bias'].some(k=>k in out)||Object.keys(defaults).some(k=>!(k in out)))out={...defaults,...rest,op:out.op==='noise'?'fbm':out.op,...(mask?{coordinateSpace:'legacyMask'}:{})};
  }
  seen.set(item,out);return out;
 }
 return visit(value);
}
