import {fieldDescription} from './help.js';
import {title,outputLabel} from './graph.js';
const hybridRoles={
 mask:['Foreground','Background'],shade:['Geometry','Material'],guided:['Particles','Guide'],
 advect:['Velocity driver','Advected image'],relief:['Relief pattern','Surface'],
 multiscale:['Fine detail','Base image'],coupled:['Growth seed','Feed guide'],
 effects:['Effect guide','Image to process'],grow:['Growth guide','Substrate'],
 fracture:['Fracture guide','Surface'],deposit:['Pigment','Substrate'],
 recursive:['Pattern guide','Carrier'],iridescent:['Film geometry','Base material']
};
const fieldRoles={
 mix:['Base field','Blended field'],multiply:['Values to modulate','Modulation factor'],
 difference:['Reference field','Comparison field'],warp:['Field to warp','Displacement field'],
 advect:['Field to advect'],fold:['Field to fold'],invert:['Values to invert'],
 ridge:['Values to ridge'],terrace:['Values to terrace'],threshold:['Values to threshold'],
 symmetry:['Field to repeat'],transform:['Field to transform'],deform:['Field to deform'],
 vectorMix:['Base velocity','Blended velocity'],vectorTransform:['Velocity to transform']
};
const artworkRoles={
 output:'Final image',composition:'Image to frame',deform:'Image to deform',
 transform:'Image to transform',symmetry:'Image to repeat',
 bloom:'Image to bloom',soften:'Image to soften',directional:'Image to blur',
 chromatic:'Image to disperse',grain:'Image to texture',vignette:'Image to vignette',
 relief:'Surface to light',iridescent:'Surface to coat',glaze:'Surface to glaze'
};
const materialFields={applyPalette:'Field to colorize',contours:'Contour levels',relief:'Surface height',
 ink:'Hatch pattern',filaments:'Color and path variation',stipple:'Dot density',
 iridescent:'Film thickness',glaze:'Pigment concentration'};
const structureGuides={growth:'Growth bias',branches:'Attractor density',fracture:'Fracture bias',
 tiles:'Tile curvature',flame:'Visit intensity',gabor:'Fiber orientation',
 physarum:'Attraction field',deposition:'Wetting pattern'};
const structureFlows={growth:'Growth velocity',branches:'Branch direction',fracture:'Fracture flow',
 tiles:'Tile flow',flame:'Flame flow',gabor:'Fiber direction',physarum:'Agent velocity',deposition:'Transport velocity'};
function sourceRole(node,port){
 if(port==='input')return node.preview?.type==='program'||node.op==='output'
  ?artworkRoles[node.op]??`${title(node.op)} source`
  :fieldRoles[node.op]?.[0]??`${title(node.op)} source`;
 const roles=node.hybrid?hybridRoles[node.op]:fieldRoles[node.op];
 return roles?.[port==='a'?0:1]??`${title(node.op)} ${port==='a'?'source':'modulation'}`;
}
function warpRole(type,port){
 if(port==='flow')return 'Advection velocity';
 return type==='curl'?'Curl potential':'Displacement field';
}
export function inputLabel(node,port){
 const channelPort=port.match(/^(a|b|input)\.(.+)$/);if(channelPort)return `${sourceRole(node,channelPort[1])} · ${outputLabel(channelPort[2])}`;
 const warp=port.match(/^warps\.(\d+)\.(driver|flow)$/);if(warp)return `Warp ${Number(warp[1])+1} · ${warpRole(node.params?.warps?.[Number(warp[1])]?.type,warp[2])}`;
 if(['a','b','input'].includes(port))return sourceRole(node,port);
 if(port==='field')return materialFields[node.op]??({gradient:'Gradient potential',curl:'Curl potential',field:'Expression values'}[node.op])??`${title(node.op)} values`;
 if(port==='driver')return node.op==='deform'?warpRole(node.params?.type,port):structureGuides[node.op]??`${title(node.op)} bias`;
 if(port==='flow')return node.op==='deform'?warpRole(node.params?.type,port):structureFlows[node.op]??({filaments:'Stroke direction',advect:'Advection velocity'}[node.op])??`${title(node.op)} velocity`;
 if(port==='mask')return node.hybrid?(node.op==='mask'?'Blend weights':'Effect mask'):node.layerEnd?'Layer visibility':'Effect mask';
 return {seedField:'Initial chemical pattern',feedField:'Chemical feed modulation',base:'Underlying layers',layer:'Overlaid layer',artwork:'Channel source',x:'Horizontal velocity',y:'Vertical velocity'}[port]??`${title(node.op)} · ${title(port)}`;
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
  groups.get(edge.source).push({description:fieldDescription(node,edge.port,inputLabel(node,edge.port),true),label:inputLabel(node,edge.port),source:model.nodes.find(n=>n.id===edge.source).label+(edge.output?' · '+outputLabel(edge.output):''),edge:edge.connection??index});
 }
 const rows=[...groups.values()].flat();
 const driven=new Set(node.inputs.map(([port])=>port));
 for(const [key,value] of Object.entries(node.params)){
  if(['op','kind','treatment','a','b','stack','colors'].includes(key)||driven.has(key)||value==null)continue;
  if(key==='palette'){
   const colors=node.params.colors??palettes[value];
   rows.push(colors?{label:'Palette',colors,description:fieldDescription(node,key,'Palette')}:{label:'Palette',value:'Unknown palette',description:fieldDescription(node,key,'Palette')});continue;
  }
  if(typeof value==='object')continue;
  const row=displayParameter(node,key,value);rows.push({...row,description:fieldDescription(node,key,row.label)});
 }
 if(node.params.colors&&!('palette' in node.params))rows.push({label:'Palette',colors:node.params.colors,description:fieldDescription(node,'palette','Palette')});
 return rows;
}
