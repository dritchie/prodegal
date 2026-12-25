import {isVectorExpression} from '../art-gallery/dist/expression-types.js?v=warp-distance-1';
import {operationSpec} from './operation-help.js';
import {generatorSpec,generatorDisabled,generatorInputs} from './generator-controls.js';
import {inspectorControls,warpControls,mappingControls,operationDisabled} from './inspector-controls.js?v=warp-distance-1';
import {fieldDescription} from './help.js?v=warp-distance-1';
import {title,outputLabel} from './graph.js';
const hybridRoles={
 chromaticDispersion:['Sampling guide','Image to disperse'],legacyGuidedComposite:['Color guide','Background'],
 mask:['Foreground','Background'],shade:['Geometry','Material'],guided:['Particles','Guide'],
 advect:['Velocity driver','Advected image'],relief:['Relief pattern','Surface'],
 multiscale:['Fine detail','Base image'],coupled:['Growth seed','Feed guide'],
 effects:['Effect guide','Image to process'],grow:['Growth guide','Substrate'],
 fracture:['Fracture guide','Surface'],deposit:['Pigment','Substrate'],
 recursive:['Pattern guide','Carrier'],iridescent:['Film geometry','Base material']
};
const fieldRoles={
 isocontour:['Field to contour'],distanceTransform:['Contour image'],linearRemap:['Values to remap'],normalize:['Values to normalize'],
 add:['Base field','Added field'],mix:['Base field','Blended field'],multiply:['Values to modulate','Modulation factor'],
 difference:['Reference field','Comparison field'],warp:['Field to warp','Displacement field'],
 advect:['Field to advect'],fold:['Field to fold'],invert:['Values to invert'],
 ridge:['Values to ridge'],terrace:['Values to terrace'],threshold:['Values to threshold'],
 symmetry:['Field to repeat'],transform:['Field to transform'],deform:['Field to deform'],
 vectorAdd:['Base velocity','Added velocity'],vectorMix:['Base velocity','Blended velocity'],vectorTransform:['Velocity to transform']
};
const artworkRoles={
 output:'Final image',composition:'Image to frame',deform:'Image to deform',
 transform:'Image to transform',symmetry:'Image to repeat',
 bloom:'Image to bloom',soften:'Image to soften',directional:'Image to blur',
 chromaticDispersion:'Image to disperse',chromatic:'Image to disperse',grain:'Image to texture',vignette:'Image to vignette',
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
 if(['add','mix'].includes(node.op)&&isVectorExpression({...node.params,op:node.op}))return port==='a'?'Base velocity':node.op==='add'?'Added velocity':'Blended velocity';
 if(['transform','vectorTransform'].includes(node.op)&&isVectorExpression({...node.params,op:node.op}))return 'Velocity to transform';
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
 if(port==='guide')return 'Sampling guide';
 if(port==='alpha')return 'Alpha';
 if(node.op==='legacyGuidedComposite'&&port==='foreground')return 'Foreground';
 if(['composite','legacyGuidedComposite'].includes(node.op)&&port==='mask')return 'Mask';
 const channelPort=port.match(/^(a|b|input)\.(.+)$/);if(channelPort)return `${sourceRole(node,channelPort[1])} · ${outputLabel(channelPort[2])}`;
 const warp=port.match(/^warps\.(\d+)\.(driver|flow)$/);if(warp)return `Warp ${Number(warp[1])+1} · ${warpRole(node.params?.warps?.[Number(warp[1])]?.type,warp[2])}`;
 if(['a','b','input'].includes(port))return sourceRole(node,port);
 if(port==='layer.coverage')return 'Foreground · Coverage';
 if(port==='field')return ({contourBands:'Contour levels',hatching:'Hatch guide',stipplePattern:'Dot density',traceFlow:'Color field',directionField:'Direction field'})[node.op]??materialFields[node.op]??({gradient:'Gradient potential',curl:'Curl potential',field:'Expression values'}[node.op])??`${title(node.op)} values`;
 if(port==='driver')return node.op==='deform'?warpRole(node.params?.type,port):structureGuides[node.op]??`${title(node.op)} bias`;
 if(port==='flow')return node.op==='deform'?warpRole(node.params?.type,port):structureFlows[node.op]??({traceFlow:'Tracing velocity',filaments:'Stroke direction',advect:'Advection velocity'}[node.op])??`${title(node.op)} velocity`;
 if(port==='mask')return node.hybrid?(node.op==='mask'?'Blend weights':'Effect mask'):node.layerEnd?'Layer visibility':'Effect mask';
 return {initialContours:'Initial contours',seedField:'Initial chemical pattern',feedField:'Chemical feed modulation',base:'Background',layer:'Foreground',coverage:'Coverage mask',artwork:'Channel source',x:'Horizontal velocity',y:'Vertical velocity'}[port]??`${title(node.op)} · ${title(port)}`;
}
const variantLabels={
 guided:{label:'Guide direction',values:['Along contours','Downhill','Along contours','Downhill']},
 chromaticDispersion:{label:'Sampling',values:['Direct','Along guide orientation','Direct','Along guide orientation']},
 mask:{label:'Blend mode',values:['Standard','Edge-aware','Banded','Standard']},
 relief:{label:'Relief mode',values:['Raised density','Raised distance','Recessed density','Recessed distance']},
 effects:{label:'Effect sampling',values:['Direct','Along guide orientation','Direct','Along guide orientation']},
 fracture:{label:'Fragment shading',values:['Uniform','Varied by region','Uniform','Varied by region']}
};
const enumKeys=new Set(['blend','treatment','effect','channel','materialChannel','guideChannel','shape','profile','mode','type','structure','boundary','variation','variant','view','direction','material','parent']);
const enumNames={radialFade:'Radial Fade',radialCutout:'Radial Cutout',angledBand:'Angled Band',multipleSpots:'Multiple Spots',normal:'Normal',mirrorX:'Horizontal mirror',mirrorY:'Vertical mirror',mirrorXY:'Horizontal and vertical mirror',rotate:'Rotational symmetry',dihedral:'Dihedral symmetry',kelvin:'Kelvin transform',mobius:'Möbius mapping',logPolar:'Log-polar mapping',wallpaper:'Wallpaper symmetry',hyperbolic:'Hyperbolic symmetry',joukowski:'Joukowski mapping',sequence:'Transform sequence',disk:'Disk',plane:'Plane',halfPlane:'Half-plane',strip:'Strip',chemA:'Chemical A',chemB:'Chemical B',edge:'Edges',chromatic:'Chromatic dispersion',directional:'Directional blur',soften:'Soft diffusion',fbm:'Fractal noise',growth:'Differential Curve Growth',branches:'Branching veins',physarum:'Chemotactic networks',tiles:'Tile grammar',deposition:'Pigment deposition',flame:'Fractal flame',gabor:'Gabor fibers',alternate:'Alternating',none:'None',self:'Current result',a:'Primary source',b:'Secondary source'};
export function displayParameter(node,key,value){
 if(node.op==='isocontour'&&key==='isoLevel')return {label:'Iso-level',value:String(value)};
 const spec=generatorSpec(node,key)??operationSpec(node,key);if(spec){const v=spec.value(value);return {label:spec.label,value:typeof v==='number'?Number(v.toFixed(6)).toString():String(v)};}
 if(node.op==='legacyGuidedComposite'&&['maskGain','guideContribution'].includes(key))return {label:key==='maskGain'?'Mask gain':'Guide contribution',value:String(value)};
 if(['deform','transform','symmetry','vectorTransform'].includes(node.op)&&['cx','cy'].includes(key))return {label:key==='cx'?'Center X':'Center Y',value:String(value)};
 if(node.op==='relief'&&key==='light')return {label:'Light direction',value:`${Number((value*360).toFixed(2))}°`};
 if(node.op==='relief'&&node.hybrid&&key==='detail')return {label:'Light direction',value:`${Number((value*360).toFixed(2))}°`};
 if(node.op==='normalize'&&key==='reference')return {label:'Sampling',value:value===0?'Full grid':`${value} × ${value} reference grid`};
 if(node.op==='composite'&&key==='blend')return {label:'Blend Mode',value:enumNames[value]??title(value)};
 if(key==='materialChannel')return {label:'Shading Channel',value:enumNames[value]??title(String(value))};
 if(key==='variant'&&typeof value==='number'&&node.hybrid&&variantLabels[node.op]){
  const spec=variantLabels[node.op];return {label:spec.label,value:spec.values[value]??`Unknown (${value})`};
 }
 if(key==='variation'&&typeof value==='number'&&node.op==='flame')return {label:'Variation',value:['Linear','Sinusoidal','Swirl','Spherical'][value]??`Unknown (${value})`};
 if(enumKeys.has(key)&&typeof value==='string')return {label:title(key),value:enumNames[value]??title(value.replace(/[_-]/g,' '))};
 return {label:title(key),value:typeof value==='number'?Number(value.toFixed(4)).toString():typeof value==='boolean'?(value?'Yes':'No'):String(value)};
}
export function primaryInputPort(node){
 if(node.hybrid)return ({chromaticDispersion:'b',legacyGuidedComposite:'b',advect:'b',relief:'b',multiscale:'b',effects:'b',grow:'b',fracture:'b',deposit:'b',recursive:'b',iridescent:'b'})[node.op]??'a';
 if(node.pipeline||node.op==='output'||node.inputs.some(([port])=>port==='input'))return 'input';
 if(node.op==='composite')return 'layer';
 if(node.op==='traceFlow')return 'flow';
 if(['contourBands','hatching','stipplePattern','directionField'].includes(node.op))return 'field';
 if(node.op==='growth')return 'initialContours';
 if(node.op==='reaction')return 'seedField';
 if(materialFields[node.op]||['gradient','curl','field'].includes(node.op))return 'field';
 if(fieldRoles[node.op])return 'a';
 return node.inputs.find(([port])=>port==='driver')?'driver':node.inputs[0]?.[0];
}
export function parameterRows(node,model,palettes){
 const groups=new Map();
 // Present the image being processed before its guides and masks. Sort before
 // grouping so all channels from the same connection remain adjacent.
 const primary=primaryInputPort(node),priority=edge=>edge.port.split('.')[0]===primary?0:1;
 const incoming=[...model.edges.entries()].filter(([,edge])=>edge.target===node.id)
  .sort(([,a],[,b])=>priority(a)-priority(b));
 for(const [index,edge] of incoming){
  if(!groups.has(edge.source))groups.set(edge.source,[]);
  groups.get(edge.source).push({description:fieldDescription(node,edge.port,inputLabel(node,edge.port),true),label:inputLabel(node,edge.port),source:model.nodes.find(n=>n.id===edge.source).label+(edge.output?' · '+outputLabel(edge.output):''),edge:edge.connection??index});
 }
 const rows=[...groups.values()].flat();
 if(node.op==='chromaticDispersion'&&!rows.some(row=>row.label.startsWith('Sampling guide')))rows.push({label:'Sampling guide',value:'None',description:'Without a guide, only the color channels are shifted. A guide supplies the sampling orientation in turns.'});
 if(node.op==='growth'){
  const defaults=[['initialContours','Random circle','Uses the original randomized circle when no contour image is connected.'],['driver',String(node.params.growthBias??.5),node.params.initialContours?'Uniform bias controlling preferred point spacing.':'Uniform bias controlling preferred point spacing and outward growth.'],['flow',`(${(node.params.growthVelocity??[0,0]).join(', ')})`,'Uniform external velocity added to growth motion. (0, 0) adds no external motion.']];
  const ordered=defaults.map(([port,value,description])=>{const label=inputLabel(node,port),index=rows.findIndex(row=>row.label===label);return index>=0?rows.splice(index,1)[0]:{label,value,description};});rows.unshift(...ordered);
 }
 if(node.op==='fracture'&&!node.hybrid&&!rows.some(r=>r.label==='Fracture bias'))rows.unshift({label:'Fracture bias',value:String(node.params.fractureBias??.5),description:'Uniform guide value. Its gradient is zero, so it adds no steering.'});
 if(node.op==='branches'){
  const defaults=[['driver',String(node.params.attractorDensity??.5),'Uniform attractor density. Candidate retention probability is 0.15 + 0.85 × density.'],['flow',`(${(node.params.branchVelocity??[0,0]).join(', ')})`,'Uniform branch-direction velocity, scaled by Flow influence.']];
  const ordered=defaults.map(([port,value,description])=>{const label=inputLabel(node,port),index=rows.findIndex(row=>row.label===label);return index>=0?rows.splice(index,1)[0]:{label,value,description};});rows.unshift(...ordered);
 }
 if(node.op==='reaction'){
  // Optional inputs have explicit fallback values, rather than disappearing.
  const inputs=[['seedField','Random spots'],['feedField','None']];
  const ordered=inputs.map(([port,value])=>{
   const label=inputLabel(node,port),index=rows.findIndex(row=>row.label===label);
   return index>=0?rows.splice(index,1)[0]:{label,value,description:port==='seedField'
    ?'Uses randomly seeded spots when no field is connected. A connected field replaces them; Seed and Initial spots then have no effect.'
    :'No external feed modulation. A connected field adds a spatial adjustment to the feed rate, in addition to Feed variation.'};
  });
  rows.unshift(...ordered);
 }
 for(const port of (generatorInputs(node.op)??[])){if(node.hybrid||!['driver','flow'].includes(port))continue;const label=inputLabel(node,port);if(!rows.some(r=>r.label===label))rows.unshift({label,value:port==='flow'?'(0, 0)':'0.5',description:port==='flow'?'No external velocity; the default is zero.':'Uniform scalar guide used when no field is connected.'});}
 const driven=new Set(node.inputs.map(([port])=>port));
 for(const [key,value] of Object.entries(inspectorControls(node))){
  if(['op','kind','treatment','a','b','stack','colors','_compose','coordinateSpace','inputType'].includes(key)||driven.has(key)||value==null)continue;
  if(key==='palette'){
   const colors=node.params.colors??palettes[value];
   rows.push(colors?{edit:{key:'palette',path:['palette'],value,context:node},label:'Palette',colors,description:fieldDescription(node,key,'Palette')}:{label:'Palette',value:'Unknown palette',description:fieldDescription(node,key,'Palette')});continue;
  }
  if(typeof value==='object'){
   const append=(params,group,prefix=[])=>{for(const [k,v] of Object.entries(params)){if(v==null||['op','kind','a','b','field','driver','flow','steps','colors'].includes(k))continue;if(typeof v==='object')continue;const context={...node,...(params.mode?{op:'transform'}:{}),params};const row=displayParameter(context,k,v);rows.push({...row,edit:{key:k,path:[...prefix,k],value:v,context},group,...(operationDisabled(context,k)?{disabled:true,value:'---'}:{}),description:fieldDescription(context,k,row.label)});}};
   const mapping=(spec,group,prefix=[])=>{if(spec.mode==='sequence'){for(const [i,step] of (spec.steps??[]).entries())mapping(step,`${group} ${i+1}`,[...prefix,'steps',i]);}else append(mappingControls(spec),group,prefix);};
   if(node.op==='solidColor'&&key==='color')value.forEach((v,i)=>{
    const label=['Red','Green','Blue'][i];
    rows.push({label,value:String(v),edit:{key:label.toLowerCase(),path:['color',i],value:v,context:node},description:label+' channel intensity.'});
   });
   if(key==='simulation'){const op=node.op==='fracture'?'fracture':node.op==='deposit'?'deposition':node.op==='recursive'?'flame':node.params.structure??'branches';const context={...node,op,hybrid:false,params:value};for(const [k,v]of Object.entries(inspectorControls(context))){if(typeof v==='object'||k==='seed')continue;const row=displayParameter(context,k,v);const disabled=generatorDisabled(context,k)||operationDisabled(context,k);rows.push({...row,edit:{key:k,path:['simulation',k],value:v,context},...(disabled?{disabled:true,value:'---'}:{}),group:'Simulation',description:fieldDescription(context,k,row.label)});}}
   if(key==='symmetry')mapping(value,node.sequenceStep?'Mapping '+(node.sequenceIndex+1):'Mapping',['symmetry']);
   if(key==='transforms'&&node.op==='flame')for(const [i,t] of value.entries())append(t,`Transform ${i+1}`,['transforms',i]);
   if(key==='warps')for(const [i,w] of value.slice(0,3).entries())append(warpControls(w),`Warp ${i+1}`,['warps',i]);
   if(key==='steps'&&node.params.mode==='sequence')for(const [i,step] of value.entries())mapping(step,`Mapping ${i+1}`,['steps',i]);
   continue;
  }
  const row=displayParameter(node,key,value);
  const disabled=operationDisabled(node,key)||generatorDisabled(node,key)||(node.op==='fracture'&&!node.hybrid&&!node.params.driver&&['guideInfluence','gradientStep'].includes(key))||(node.op==='reaction'&&!!node.params.seedField&&['seed','scale'].includes(key))||(node.op==='growth'&&(key==='seed'&&!!node.params.initialContours));
  rows.push({...row,edit:{key,path:[key],value,context:node},...(disabled?{value:'---',disabled:true}:{}),description:disabled?'Unused with the current inputs or mode. '+fieldDescription(node,key,row.label):fieldDescription(node,key,row.label)});
 }
 if(node.params.colors&&!('palette' in node.params))rows.push({edit:{key:'palette',path:['palette'],value:node.params.palette??0,context:node},label:'Palette',colors:node.params.colors,description:fieldDescription(node,'palette','Palette')});
 const fallback={growth:[['driver','growthBias',.5],['flow','growthVelocity',[0,0]]],branches:[['driver','attractorDensity',.5],['flow','branchVelocity',[0,0]]],fracture:[['driver','fractureBias',.5]]}[node.op]??[];
 for(const [port,key,value]of fallback){const row=rows.find(r=>r.edge===undefined&&r.label===inputLabel(node,port));if(row)row.edit={key,path:[key],value:node.params[key]??value,context:node};}
 const label=primary?inputLabel(node,primary):null;
 return label?rows.sort((a,b)=>Number(!(a.label===label||a.label.startsWith(label+' · ')))-Number(!(b.label===label||b.label.startsWith(label+' · ')))):rows;
}

export function parameterSections(node,model,palettes){
 const sections=new Map(),ordered=[];
 const group=(label)=>{if(!sections.has(label)){const section={label,rows:[]};sections.set(label,section);ordered.push(section);}return sections.get(label);};
 for(const row of parameterRows(node,model,palettes)){
  if(row.group){group(row.group).rows.push(row);continue;}
  const split=row.edge!==undefined?row.label.indexOf(' · '):-1;
  if(split<0){const last=ordered.at(-1);if(last&&last.label===null)last.rows.push(row);else ordered.push({label:null,rows:[row]});continue;}
  const label=row.label.slice(0,split);
  group(label).rows.push({...row,label:row.label.slice(split+3)});
 }
 return ordered.map(section=>section.label&&section.rows.length===1
  ?{label:null,rows:[{...section.rows[0],label:section.label}]}
  :section);
}
