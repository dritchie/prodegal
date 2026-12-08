import {title,outputLabel} from './graph.js';
const hybridRoles={
 mask:['Foreground','Background'],shade:['Geometry','Material'],guided:['Particles','Guide'],
 advect:['Velocity driver','Advected image'],relief:['Relief pattern','Surface'],
 multiscale:['Fine detail','Base image'],coupled:['Growth seed','Feed guide'],
 effects:['Effect guide','Image'],grow:['Growth guide','Substrate'],
 fracture:['Fracture guide','Surface'],deposit:['Pigment','Substrate'],
 recursive:['Pattern guide','Carrier'],iridescent:['Film geometry','Base material']
};
const fieldRoles={mix:['Base field','Blended field'],multiply:['Field','Modulation'],difference:['Reference field','Comparison field'],warp:['Source field','Warp field'],vectorMix:['Base flow','Blended flow'],vectorTransform:['Source flow']};
function sourceRole(node,port){
 if(port==='input')return node.op==='output'?'Image':node.preview?.type==='program'?'Image':'Source field';
 const roles=node.hybrid?hybridRoles[node.op]:fieldRoles[node.op];
 return roles?.[port==='a'?0:1]??(port==='a'?'Source field':'Modulating field');
}
export function inputLabel(node,port){
 const channelPort=port.match(/^(a|b|input)\.(.+)$/);if(channelPort)return `${sourceRole(node,channelPort[1])} · ${outputLabel(channelPort[2])}`;
 const warp=port.match(/^warps\.(\d+)\.(driver|flow)$/);if(warp)return `Warp ${Number(warp[1])+1} ${warp[2]==='driver'?'field':'flow'}`;
 if(['a','b','input'].includes(port))return sourceRole(node,port);
 return {field:node.op==='gradient'||node.op==='curl'?'Potential field':'Field',flow:'Velocity field',driver:'Guide field',seedField:'Initial pattern',feedField:'Feed modulation',mask:'Mask',base:'Base image',layer:'Layer image',artwork:'Source artwork',x:'X component',y:'Y component'}[port]??title(port);
}
const variantLabels={
 mask:{label:'Blend mode',values:['Standard','Edge-aware','Banded','Standard']},
 relief:{label:'Relief mode',values:['Raised density','Raised distance','Recessed density','Recessed distance']},
 effects:{label:'Effect sampling',values:['Direct','Along guide orientation','Direct','Along guide orientation']},
 fracture:{label:'Fragment shading',values:['Uniform','Varied by region','Uniform','Varied by region']}
};
const enumKeys=new Set(['blend','treatment','effect','channel','materialChannel','guideChannel','shape','profile','mode','type','structure','boundary','variation','variant','view','direction','material','parent']);
const enumNames={normal:'Normal',mirrorX:'Horizontal mirror',mirrorY:'Vertical mirror',mirrorXY:'Horizontal and vertical mirror',rotate:'Rotational symmetry',dihedral:'Dihedral symmetry',kelvin:'Circle inversion',mobius:'Möbius mapping',logPolar:'Log-polar mapping',wallpaper:'Wallpaper symmetry',hyperbolic:'Hyperbolic symmetry',joukowski:'Joukowski mapping',sequence:'Transform sequence',disk:'Disk',plane:'Plane',halfPlane:'Half-plane',strip:'Strip',chemA:'Chemical A',chemB:'Chemical B',edge:'Edges',chromatic:'Chromatic dispersion',directional:'Directional blur',soften:'Soft diffusion',fbm:'Fractal noise',growth:'Differential growth',branches:'Branching veins',physarum:'Chemotactic networks',tiles:'Tile grammar',deposition:'Pigment deposition',flame:'Fractal flame',gabor:'Gabor fibers',alternate:'Alternating',none:'None',self:'Current result',a:'Primary source',b:'Secondary source'};
export function displayParameter(node,key,value){
 if(key==='variant'&&typeof value==='number'&&node.hybrid&&variantLabels[node.op]){
  const spec=variantLabels[node.op];return {label:spec.label,value:spec.values[value]??`Unknown (${value})`};
 }
 if(key==='variation'&&typeof value==='number'&&node.op==='flame')return {label:'Variation',value:['Linear','Sinusoidal','Swirl','Spherical'][value]??`Unknown (${value})`};
 if(enumKeys.has(key)&&typeof value==='string')return {label:title(key),value:enumNames[value]??title(value.replace(/[_-]/g,' '))};
 return {label:title(key),value:typeof value==='number'?Number(value.toFixed(4)).toString():typeof value==='boolean'?(value?'Yes':'No'):String(value)};
}
export function parameterRows(node,model,palettes){
 const groups=new Map();
 for(const [index,edge] of model.edges.entries())if(edge.target===node.id){
  if(!groups.has(edge.source))groups.set(edge.source,[]);
  groups.get(edge.source).push({label:inputLabel(node,edge.port),source:model.nodes.find(n=>n.id===edge.source).label+(edge.output?' · '+outputLabel(edge.output):''),edge:edge.connection??index});
 }
 const rows=[...groups.values()].flat();
 const driven=new Set(node.inputs.map(([port])=>port));
 for(const [key,value] of Object.entries(node.params)){
  if(['op','kind','a','b','stack','colors'].includes(key)||driven.has(key)||value==null)continue;
  if(key==='palette'){
   const colors=node.params.colors??palettes[value];
   rows.push(colors?{label:'Palette',colors}:{label:'Palette',value:'Unknown palette'});continue;
  }
  if(typeof value==='object')continue;
  rows.push(displayParameter(node,key,value));
 }
 if(node.params.colors&&!('palette' in node.params))rows.push({label:'Palette',colors:node.params.colors});
 return rows;
}
