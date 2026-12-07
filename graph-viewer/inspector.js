import {title,outputLabel} from './graph.js';
export function inputLabel(node,port){
 const channelPort=port.match(/^(a|b|input)\.(.+)$/);if(channelPort)return `${channelPort[1]==='input'?'Input':'Input '+channelPort[1].toUpperCase()} · ${outputLabel(channelPort[2])}`;
 const warp=port.match(/^warps\.(\d+)\.(driver|flow)$/);if(warp)return `Warp ${Number(warp[1])+1} ${warp[2]==='driver'?'field':'flow'}`;
 if(port==='a')return node.inputs.some(([p])=>p==='b')?'Input A':'Input';
 if(port==='b')return node.op==='warp'?'Warp field':'Input B';
 return {input:'Input',field:'Field',flow:'Flow',driver:'Driver field',seedField:'Seed field',feedField:'Feed field',mask:'Mask',base:'Base image',layer:'Layer image',artwork:'Artwork',x:'X component',y:'Y component'}[port]??title(port);
}
export function parameterRows(node,model,palettes){
 const rows=model.edges.flatMap((edge,index)=>edge.target===node.id?[{label:inputLabel(node,edge.port),source:model.nodes.find(n=>n.id===edge.source).label+(edge.output?' · '+outputLabel(edge.output):''),edge:index}]:[]);
 const driven=new Set(node.inputs.map(([port])=>port));
 for(const [key,value] of Object.entries(node.params)){
  if(['op','kind','a','b','stack','colors'].includes(key)||driven.has(key)||value==null)continue;
  if(key==='palette'){
   const colors=node.params.colors??palettes[value];
   rows.push(colors?{label:'Palette',colors}:{label:'Palette',value:'Unknown palette'});continue;
  }
  if(typeof value==='object')continue;
  rows.push({label:title(key),value:typeof value==='number'?Number(value.toFixed(4)).toString():String(value)});
 }
 if(node.params.colors&&!('palette' in node.params))rows.push({label:'Palette',colors:node.params.colors});
 return rows;
}
