// Public Deform nodes contain one deformation. The compiler retains sampling
// boundaries so importing a coordinate chain never adds extra raster filtering.
const metadata=new Set(['titles','collections','favoriteFolders','descriptors','audit','lineage']);
export function deformationFormat(value,encode){
 const seen=new WeakMap();
 function visit(item,stage=false){
  if(!item||typeof item!=='object'||ArrayBuffer.isView(item))return item;
  if(seen.has(item))return seen.get(item);
  if(item.op==='deform'&&item.type&&item.warps)throw new Error('Deform accepts one deformation, not both type and warps');
  let out=item;seen.set(item,item);
  if(!encode&&item.op==='deform'&&item.type){
   const key=stage?'input':'a',warps=[];let node=item,base;
   while(node?.op==='deform'&&node.type){
    const {op,a,input,boundary,coordinateSpace,_compose,...warp}=node;warps.unshift(visit(warp));base=node[key];
    if(!base?._compose)break;node=base;
   }
   const source=visit(base);
   out=item.coordinateSpace==='shape'?{...source,warps}:{op:'deform',...(source?{[key]:source}:{}),...(item.boundary!==undefined?{boundary:item.boundary}:{}),warps};
   // Image-stage chains have an implicit preceding image, not a scalar input.
   seen.set(item,out);return out;
  }
  for(const [key,v] of Object.entries(item)){
   if(metadata.has(key))continue;
   let next;
   if(key==='pipeline'&&Array.isArray(v)){
    next=[];
    if(encode){
     for(const s of v){
      if(s.op==='deform'&&Array.isArray(s.warps)){
       const warps=s.warps;
       for(const [i,w] of warps.entries())next.push({op:'deform',...(s.boundary!==undefined?{boundary:s.boundary}:{}),...visit(w),...(i<warps.length-1?{_compose:true}:{})});
      }else next.push(visit(s,true));
     }
    }else{
     for(let i=0;i<v.length;i++){
      const s=v[i];
      if(s.op!=='deform'||!s.type){next.push(visit(s,true));continue;}
      const warps=[];let part=s;
      while(true){
       if(part.warps)throw new Error('Deform accepts one deformation, not both type and warps');
       const {op,boundary,_compose,...warp}=part;warps.push(visit(warp));
       // Composition can only fuse adjacent coordinate maps. The end of
       // the list and a different stage both end the current sampling pass.
       if(!part._compose||i+1===v.length||v[i+1]?.op!=='deform')break;
       part=v[++i];
       if(!part.type)throw new Error('Invalid deformation chain');
      }
      next.push({op:'deform',...(s.boundary!==undefined?{boundary:s.boundary}:{}),warps});
     }
    }
   }else next=visit(v);
   if(Array.isArray(v)&&next!==v&&next.length===v.length&&next.every((x,i)=>x===v[i]))next=v;
   if(next!==v){if(out===item)out=Array.isArray(item)?item.slice():{...item};out[key]=next;}
  }
  if(encode&&Array.isArray(out.warps)){
   const {warps,...rest}=out;
   if(out.op==='deform'||out.op==='shapes'){
    const key=stage?'input':'a',shape=out.op==='shapes';let current=shape?rest:rest[key];
    const common={...(rest.boundary!==undefined?{boundary:rest.boundary}:{}),...(shape?{coordinateSpace:'shape'}:{})};
    for(const warp of warps){
     if(current?.op==='deform'&&current!==rest[key])current={...current,_compose:true};
     current={op:'deform',...common,...warp,...(current?{[key]:current}:{})};
    }
    out=current??rest;
   }
  }
  seen.set(item,out);return out;
 }
 return visit(value);
}
export const encodeDeformations=value=>deformationFormat(value,true);
export const decodeDeformations=value=>deformationFormat(value,false);
