import {junction,finePattern} from './board-structure.js';
import {combineStructures} from './hybridize.js';
import {decodePrograms} from '../program-format.js';
import {scanBoardGraph,spatialOps,opName,isStipple,applyStages,stageTarget,outputOf,flowPort,detailPort,applyCombination} from './board-graph.js';
// A fragment is a closed expression, or a template whose one open port
// is specified by its role. Never copy parent-relative channel reads alone.
import {assertDistinctBlends} from '../guided-blends.js';
import {id,validateProgram} from '../hybrid-genome.js';
import {seededRandom} from '../guided-generation.js';

// Keep the original internal names for stored selections and trace replay.
const roles={
 geometry:['Shape',.22,'Reuse the underlying form and its mask. Group with Transform to retain the original deformations.'],
 transform:['Transform',.12,'Apply the saved transformations to another form.'],
 ink:['Lines',.16,'Draw the new layout with these stroke or contour settings.'],
 palette:['Color',.22,'Reuse a palette and ground, tone mapping or color effect.'],
 material:['Texture',.16,'Reuse background fields, interior fills, surface detail, dot patterns, lighting or finishing effects.']
};
const legacyOrder=['geometry','transform','ink','mask','material','palette','image'];
export const roleLabel=role=>roles[role]?.[0]??role;
export function boardUnits(item,available){
 // Old boards stored a standalone pigment field under Shape.
 const pigment=!available.includes('geometry')&&available.includes('material')&&item.g&&pigmentField(surface(item.g));
 const current=r=>pigment&&r==='geometry'?'material':r==='mask'?'geometry':r;
 const enabled=new Set(item.enabled.map(current));
 const remaining=new Set(available);
 const units=[];
 for(const group of item.groups??[]){
  const members=available.filter(r=>remaining.has(r)&&group.map(current).includes(r));
  if(members.length<2)continue;
  for(const r of members)remaining.delete(r);
  units.push(members);
 }
 for(const r of remaining)units.push([r]);
 return units.map(members=>({members,on:members.every(r=>enabled.has(r))}));
}
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
 Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function fingerprint(s){
 let a=2166136261,b=5381;
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b,33)^s.charCodeAt(i);}
 return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
function inspect(x,local=false,allowGuide=false){
 let bound=false,cost=0;
 const ops=[],seen=new Set();
 function visit(v){
  if(!v||typeof v!=='object')return;
  if(v.op||v.treatment||v.kind==='hybrid'){
   if(['channel','vectorChannel','previousComposite','artworkChannel'].includes(v.op)&&!(allowGuide&&v.op==='artworkChannel'&&v.artwork?.version===2)&&!(local&&v.op==="channel"&&v.parent==="self"))bound=true;
   const key=canonical(v);
   if(seen.has(key))return;
   seen.add(key);
   ops.push(v.op??v.treatment??v.method);
   cost++;
  }
  for(const [k,t] of Object.entries(v))if(k!=='generationTrace'&&k!=='lineage')visit(t);
 }
 visit(x);
 return {bound,cost,family:ops.slice(0,4).join('/')};
}
function substrate(g){
 if(g.version===2)return g;
 let node=g.graph.nodes[g.graph.root];
 while(node.kind!=='source')node=g.graph.nodes[node.b];
 return node.genome;
}
// Follow the structure of the drawing, not auxiliary noise or paint.
// The same producer may be represented by separate but equal JSON trees.
function* spine(field){
 for(let n=field;n?.op;n=n.a)yield n;
}
function findFlame(node){
 if(!node||typeof node!=='object')return;
 if(node.op==='flame')return node;
 for(const v of Object.values(node)){
  const found=findFlame(v);
  if(found)return found;
 }
}
function traceSettings(pattern){
 const {field,flow,...settings}=pattern;
 return flow?.field?{...settings,flow:{op:flow.op,amount:flow.amount}}:settings;
}
function surface(g,indexed=false){
 const source=substrate(g);
 const paints=source.layers.filter(l=>l.field?.op&&(l.field.op!=='constant'||l.mask?.op==='patternChannel')&&(l.colors?.length||indexed&&Number.isInteger(l.palette)));
 const layer=paints.find(l=>l.mask?.op==='patternChannel'&&['hatching','contourBands'].includes(l.mask.source?.op))??paints[0];
 if(!layer)return null;
 const pattern=layer.mask?.op==='patternChannel'&&['hatching','contourBands'].includes(layer.mask.source?.op)?layer.mask.source:null;
 const ground=source.layers[0];
 const paper=ground!==layer&&ground.field.op==='constant'&&ground.treatment==='applyPalette'&&!ground.mask&&new Set(ground.colors).size===1?ground:null;
 const atmosphere=findFlame(source.layers);
 const kind=atmosphere?'flame':pattern?'line':paints.length>1?'layered':layer.mask?'masked':'tone';
 const field=pattern?.field??layer.field;
 // Lighting often lives under a transparent line layer.
 const supports=l=>materialOK(l)&&!l.pipeline?.length;
 const texture=paints.find(l=>supports(l)&&l.treatment!=='applyPalette')??
  paints.find(l=>supports(l)&&!l.mask)??paints.find(supports);
 const result={program:source,root:outputOf(g),layer,kind,pattern,paper,field,texture,layout:field,layoutKind:kind};
 if(kind==='masked'&&layer.mask?.source?.op==='traceFlow'){
  result.trace=layer.mask.source;
  result.layoutKind='flow';
 }else if(kind==='flame'){
  // Leave feathering, background, and distance envelopes attached.
  result.layout=atmosphere;
 }else if(kind==='layered'){
  const trace=paints.map(l=>l.mask?.op==='patternChannel'&&l.mask.source)
   .find(p=>p?.op==='traceFlow'&&['gradient','curl'].includes(p.flow?.op)&&p.flow.field?.op);
  if(trace){
   result.trace=trace;
   result.layout=trace.flow.field;
   result.layoutKind='flow';
  }else{
   const ancestors=new Set([...spine(field)].map(canonical));
   const shared=paints.find(l=>l.mask?.op&&ancestors.has(canonical(l.mask)));
   if(shared){
    result.layout=shared.mask;
    result.layoutKind='silhouette';
   }
  }
 }
 return result;
}
const layerPorts=new Set(['visualRole','field','colors','mask','palette','symmetry','blend','opacity','alpha','pipeline','effects']);
const materialOf=l=>Object.fromEntries(Object.entries(l).filter(([k,v])=>!layerPorts.has(k)&&typeof v!=='object'));
const materialOK=l=>['applyPalette','relief','glaze','iridescent'].includes(l.treatment);
const transforms=spatialOps;

// Factor the main scalar path. Strip matching copies of each operation
// everywhere in the shape, including masks. Leave auxiliary drivers intact.
function factor(layout,mask,paint=false){
 const value=structuredClone({layout,mask});
 const steps=[];
 for(const n of spine(layout)){
  if(!transforms.has(n.op)||!n.a?.op)continue;
  const {a,...settings}=n;
  // A displacement can read its own input. Preserve that relationship
  // when transferring the mapping to a different texture.
  if(paint&&n.op==='warp'&&canonical(n.b)===canonical(a)){
   delete settings.b;
   settings.useInput=true;
  }
  if(inspect(settings).bound||canonical(settings).includes(canonical(a)))continue;
  steps.unshift(settings);
  replaceField(value,n,structuredClone(a));
 }
 return {value,steps};
}
// A terminal tone curve changes how the palette is sampled. Curves
// upstream of a silhouette or a simulation still define its geometry.
function withoutTone(field){
 while(['linearRemap','invert','normalize'].includes(field.op)&&field.a?.op&&field.a.op!=='distanceTransform')field=field.a;
 return field;
}
// Roles describe what a field paints, independently of its node type.
// Validate even explicit hints, since an editor may have changed the layer.
function textureSlot(s){
 if(!s||s.program.layers.length!==2)return;
 const [subject,paint]=s.program.layers;
 if(!paint.opacity||paint.field?.op==='constant'||paint.treatment!=='applyPalette'||
    !paint.mask?.op||paint.mask.op==='patternChannel'||findFlame(paint))return;
 const field=subject.field;
 if(s.kind==='flame'&&findFlame(field)&&paint.mask.op==='threshold'){
  const tagged=subject.visualRole==='subject'&&paint.visualRole==='background';
  // A legacy flame is multiplied by a fade derived from its own outline.
  const fade=field.b?.a;
  const feathered=field.op==='multiply'&&field.b?.op==='threshold'&&
   fade?.op==='distanceTransform'&&fade.a?.op==='distanceTransform'&&
   canonical(fade.a.a)===canonical(field.a);
  if(tagged||feathered)return {name:'background',layer:paint};
 }
 // The silhouette drives both the distance bands and the coverage of
 // a separate paint field. Keep its mask with Shape, never with the fill.
 if(s.layoutKind==='silhouette'&&canonical(s.layout)===canonical(paint.mask)&&
    !canonical(paint.field).includes(canonical(paint.mask)))
  return {name:'fill',layer:paint};
}
function fineModulation(layout){
 const node=[...spine(layout)].find(n=>n.op==='multiply'&&junction(n));
 return node&&finePattern(node.b.a)?node:null;
}
// A terraced surface contains several equal copies of its input. Install
// the new texture before terracing and update its masks and pens together.
function underTone(layout){
 return layout.op==='mix'&&layout.b?.op==='terrace'&&canonical(layout.a)===canonical(layout.b.a)
  ?layout.a:layout;
}
// A noise-driven deposition painted directly is the texture itself.
// Keep structural uses (masks, contours and composite layouts) intact.
function pigmentField(s){
 if(s?.kind!=='tone'||s.layer.treatment!=='applyPalette')return;
 if(![...spine(s.layout)].some(n=>n.op==='deposition'))return;
 const {value,steps}=factor(s.layout,undefined,true);
 const field=value.layout;
 if(field.op==='deposition'&&['fbm','ridged'].includes(field.driver?.op))
  return {field,steps};
}
function extract(g){
 let s=surface(g);
 const detail=s&&fineModulation(s.layout);
 if(detail){
  // Factor a detached copy only. A linked Shape + Transform must not
  // smuggle the same modulation back through the exact-layout shortcut.
  g=structuredClone(g);
  replaceField(substrate(g),detail,detail.a);
  s=surface(g);
 }
 const parts=[],slot=textureSlot(s),pigment=pigmentField(s);
 let texturePlace;

 const {layer,kind,layoutKind,pattern,trace,paper}=s??{};
 function add(role,value,type,extra={}){
  const {bound,cost,family}=inspect(value,type==='stages',type==='paintField');
  const code=canonical(value);
  if(bound||cost>16||code.length>24000)return false;
  // Storage fills in default settings. Hash the same values before and after reload.
  const key='fragment:'+role+':'+fingerprint(type+canonical(decodePrograms(value)));
  const existing=parts.find(p=>p.key===key);
  if(existing){
   if(extra.place&&!existing.place)existing.place=extra.place;
   return true;
  }
  const title=Array.isArray(value)?value.map(n=>opName(n.op)).join(' + '):opName(value.layout?.op??value.op??value.treatment) || 'Palette';
  parts.push({title,role,key,kind:type,cost,family:type+'/'+family,code,...extra});
  return true;
 }
 // Line masks retain their drawing operator on the Lines port. Their input
 // field is the shape. Plain coverage masks travel with the shape itself.
 if(s){
 const mask=kind==='masked'&&!trace&&!isStipple(layer)?layer.mask:undefined;
 if(pigment&&add('material',{slot:'pigment',layout:pigment.field},'paintField',
    {title:opName(pigment.field.driver.op)+' + Deposition'})){
  if(pigment.steps.length)add('transform',{slot:'pigment',steps:pigment.steps},'paintMapping',
   {exact:canonical({layout:s.layout}),title:pigment.steps.map(n=>opName(n.op)).join(' + ')});
 }else for(const layout of spine(s.layout)){
  if(layout.op==='constant')continue;
  const {value,steps}=factor(layout,mask);
  if(kind==='tone')value.layout=withoutTone(value.layout);
  if(!add('geometry',value,isStipple(layer)?'dotShape':layoutKind,{partial:layout!==s.layout}))continue;
  if(steps.length){
   const paired=parts.at(-1).key;
   // A linked pair restores the exact graph, even when a transform was
   // nested inside a distance field rather than applied at the output.
   const exact=canonical({layout:kind==='tone'?withoutTone(layout):layout,mask});
   if(exact.length<=24000)add('transform',steps,layoutKind,{exact,paired});
  }
  break;
 }
 if(kind==='flame'){
  const deform=[...spine(s.field)].find(n=>n.op==='deform'&&findFlame(n.a)&&!findFlame(n.warps));
  if(deform){const {a,...settings}=deform;add('transform',[settings],layoutKind);}
 }
 if(trace)add('ink',traceSettings(trace),trace.flow?.field?'flow':'vectorFlow');
 if(pattern&&kind==='line'){
  const {field,...settings}=pattern;
  add('ink',settings,'line');
 }
 const colors=layer.field.op==='constant'&&pattern?s.texture?.colors:layer.colors;
 if(new Set(colors).size>1){
  add('palette',{colors,ground:paper?.colors??null},kind);
 }
 if(s.texture&&s.texture.treatment!=='applyPalette'){
  add('material',materialOf(s.texture),'surface');
 }
 }
 if(detail)add('material',detail.b,'modulation',{title:'Fine surface pattern'});
 scanBoardGraph(g,{materialOf,
  layout(program,l,place){
   if(l.field?.op==='constant'||texturePlace&&place.startsWith(texturePlace+' guide'))return;
   if(l!==layer&&l.field&&!(s&&program===s.program&&canonical(l.field)===canonical(s.field))){
    const mask=l.mask?.op==='patternChannel'?undefined:l.mask;
    const {value,steps}=factor(l.field,mask,slot?.layer===l);
    const type=mask?'masked':'tone';
    if(slot?.layer===l){
     const payload={slot:slot.name,layout:value.layout};
     if(slot.name==='background')payload.mask=value.mask;
     const exact=canonical({...payload,layout:l.field,...(slot.name==='background'?{mask}:{})});
     if(exact.length<=24000&&add('material',payload,'paintField',{place,
      title:slot.name==='background'?'Background':'Interior fill'})){
      texturePlace=place;
      if(steps.length)add('transform',{slot:slot.name,steps},'paintMapping',
       {place,exact,title:steps.map(n=>opName(n.op)).join(' + ')});
     }
    }
    if(!mask)value.layout=withoutTone(value.layout);
    if(texturePlace!==place&&add('geometry',value,type,{place})&&steps.length){
     const exact=canonical({layout:mask?l.field:withoutTone(l.field),mask});
     const paired=parts.find(p=>p.kind===type&&p.code===canonical(value)).key;
     add('transform',steps,type,{place,paired,...(exact.length<=24000?{exact}:{})});
    }
   }
   if(l!==layer&&new Set(l.colors).size>1&&!parts.some(p=>p.role==='palette'&&canonical(JSON.parse(p.code).colors)===canonical(l.colors)))
    add('palette',{colors:l.colors,ground:null},'tone',{place});
  },
  offer(role,value,type,title,place,port){
   // These inputs are already carried by the field or its mapping.
   if(texturePlace&&place.startsWith(texturePlace+' guide'))return;
   if(place===texturePlace&&['detail','spatial','velocity','toneMap'].includes(type))return;
   const match=parts.find(p=>p.role===role&&p.code===canonical(value));
   if(match){
    // A shared scalar expression is rebound everywhere by replaceField.
    // Image operations on separate layers still need separate destinations.
    if(['surface','stages','combine'].includes(type)&&match.place&&!place.includes('guide')&&
       !parts.some(p=>p.key===match.key&&p.place===place))
     parts.push({...match,place});
    else match.place||=place;
    return;
   }
   if(type==='spatial'&&pigment&&parts.some(p=>p.kind==='paintMapping')&&
      pigment.steps.some(({useInput,...step})=>{
       const {b,...rest}=value[0];
       return canonical(step)===canonical(useInput?rest:value[0]);
      }))return;
   if(type==='spatial'&&parts.some(p=>p.role===role&&p.paired&&
    JSON.parse(p.code).some(step=>canonical(step)===canonical(value[0]))))return;
   add(role,value,type,{title,place,port});
  }
 });
 // One choice and one learned weight per chip. Store the individual
 // operations inside the choice for atomic transfer and offline replay.
 return Object.keys(roles).flatMap(role=>{
  const list=parts.filter(p=>p.role===role);
  if(!list.length)return [];
  const first=list[0];
  const shapes=parts.filter(p=>p.role==='geometry');
  const recipes=list.map(({kind,code,place,port,paired,exact})=>{
   const recipe={kind,code,place,port};
   // Recipe order is local to a chip. The first transform can belong
   // to the second (or later) shape in the original artwork.
   const index=paired?shapes.findIndex(shape=>shape.key===paired):-1;
   if(index>0)Object.assign(recipe,{shapeIndex:index,exact});
   if(kind==='paintMapping')recipe.exact=exact;
   return recipe;
  });
  const key=list.length===1&&!first.port?first.key:'fragment:'+role+':'+fingerprint(canonical(
   list.map(p=>[p.key,p.place,p.port])));
  return [{...first,key,recipes,primaryKey:first.key,choice:list.map(p=>p.title).join(' + '),
   cost:list.reduce((sum,p)=>sum+p.cost,0),family:list.map(p=>p.family).join('+')}];
 });
}

export function availableParts(g){
 if(![2,3].includes(g.version))return [];
 try{
  validateProgram(g);
  assertDistinctBlends(g);
  return extract(g);
 }catch{return [];}
}
export function aspects(g){
 const parts=availableParts(g);
 if(!parts.length)return [];
 const joint=[...spine(surface(g)?.layout)].find(junction);
 if(!joint)return parts.map(({role,choice})=>({
  role,label:roleLabel(role),help:roles[role][2]+' Includes '+choice+'.'
 }));
 const fine=parts.some(p=>p.recipes.some(r=>r.kind==='modulation'));
 const help={
  geometry:joint.op==='advect'?'Keep the main forms before they bend. Link with Transform to keep the bends.':
   fine?'Keep the main forms. Link with Texture to keep the fine pattern too.':
   'Keep the forms together with the broad bands and boundaries that define them.',
  transform:'Keep the way the forms bend, flow or repeat.',
  palette:'Keep the colors and their progression from dark to light.',
  ink:'Keep the spacing and character of the drawn marks.',
  material:fine?'Keep the fine pattern and surface finish on a new form.':
   'Keep the surface finish and lighting.'
 };
 return parts.map(({role})=>({role,label:roleLabel(role),help:help[role]}));
}
export function fragmentLibrary(state){
 const result=new Map();
 for(const item of state.mixingBoard??[]){
  if(!item.active)continue;
  const {g}=item,source=id(g),title=state.titles?.[source]?.text||'Seed '+g.seed;
  const parts=availableParts(g);
  const template=JSON.stringify(g,(k,v)=>['generationTrace','lineage','audit'].includes(k)?undefined:v);
  for(const {members,on} of boardUnits(item,Object.keys(roles).filter(r=>parts.some(p=>p.role===r)))){
   if(!on)continue;
   const selection=members.map(role=>parts.find(p=>p.role===role));
   const components=selection.map(p=>({
    ...p,semantics:p.partial?{}:semanticFeatures(g.generationTrace?.features,p.role)
   }));
   const first=components[0],group=components.length>1;
   const exact=components.find(p=>p.role==='transform'&&p.paired===first.primaryKey)?.exact;
   const identity=[components.map(p=>p.key),exact&&decodePrograms(JSON.parse(exact))];
   if(members.includes('geometry')&&members.includes('transform')){
    const transforms=components.find(p=>p.role==='transform');
    for(const r of transforms.recipes)if(r.shapeIndex&&r.exact)
     identity.push([r.shapeIndex,decodePrograms(JSON.parse(r.exact))]);
   }
   if(members.includes('material')&&members.includes('transform')){
    for(const r of components.find(p=>p.role==='transform').recipes)
     if(r.kind==='paintMapping')identity.push(decodePrograms(JSON.parse(r.exact)));
   }
   const key=group?'fragment:group:'+fingerprint(canonical(identity)):first.key;
   if(result.has(key)){result.get(key).sources.push(source);continue;}
   const label=members.map(roleLabel).join(' + ');
   result.set(key,{key,template,flame:parts.some(p=>p.kind==='flame'),whole:group&&members.length===parts.length,role:first.role,components,exact,source,sources:[source],name:title,label,
    family:components.map(p=>p.family).join('+'),cost:components.reduce((n,p)=>n+p.cost,0)});
  }
 }
 return [...result.values()];
}
const prefixes={geometry:['field:','rewrite:','sourceScale:'],transform:['deformation:'],palette:['color:'],
 ink:['marks:','markScale:','density:'],material:['surface:'],mask:['wash:','marks:']};
function semanticFeatures(features,role){
 return Object.fromEntries(Object.entries(features??{}).filter(([k])=>prefixes[role]?.some(p=>k.startsWith(p))));
}
// One joint comparison. Main effects explain transferable preferences,
// and a separate interaction can explain the combination alone.
export function fragmentTerms(library){
 const terms=new Map();
 for(const f of library){
  function add(id,label,description,penalty){
   if(!terms.has(id))terms.set(id,{id,category:'Learned · '+label,name:f.name,
    label:label+' from '+f.name,description:description+' Source '+f.source,penalty,active:true});
  }
  for(const p of f.components)add(p.key,roleLabel(p.role),roles[p.role][2],4);
  if(f.components.length>1)add(f.key,f.label,'Extra preference for using these parts together.',2);
 }
 return [...terms.values()];
}
function compatible(p,s){
 const value=JSON.parse(p.code);
 switch(p.kind){
  case 'stages':{
   const target=stageTarget(s.root,s,value);
   if(!target)return false;
   if(value.slot==='symmetry')return !target.symmetry;
   return !value.steps.some(step=>target[value.slot]?.some(old=>canonical(old)===canonical(step)));
  }
  case 'velocity':return !!flowPort(s)?.flow;
  case 'combine':return s.root.kind==='hybrid'&&!s.root.stack?.includes(value.method);
  case 'detail':return !!detailPort(s)&&canonical(detailPort(s).b)!==p.code;
  case 'frame':return canonical(s.program.composition)!==p.code;
  case 'toneMap':return s.layer.field.op!=='constant'&&s.kind!=='flame';
  case 'outline':return s.kind==='tone'&&!s.layer.pipeline?.length;
  case 'dotShape':return s.kind==='tone'||isStipple(s.layer);
  case 'dots':return (s.kind==='tone'||isStipple(s.layer))&&s.layer.field.op!=='constant';
  case 'spatial':return s.layout?.op&&s.layout.op!=='constant'&&!p.code.includes(canonical(s.layout));
 }
 switch(p.role){
  case 'geometry':return s.layoutKind===p.kind&&s.layout?.op&&s.layout.op!=='constant';
  case 'transform':return s.layoutKind===p.kind&&s.layout?.op&&s.layout.op!=='constant'&&
    !(p.kind==='flame'&&s.field.op==='deform')&&!p.code.includes(canonical(s.layout));
  case 'ink':
   // A second fine pattern on an advected or high-frequency carrier
   // tends to obscure both. Keep existing line layers editable.
   if(s.kind==='tone')return p.kind==='line'&&!s.layer.pipeline?.length&&
    ![...spine(s.field)].some(n=>n.op==='advect'||n.op==='gabor');
   return s.trace?p.kind===(s.trace.flow?.field?'flow':'vectorFlow'):p.kind==='line'&&!!s.pattern;
  case 'palette':return (p.kind==='masked'&&s.kind==='tone'&&!s.paper)||(p.kind===s.kind||p.kind==='line'&&s.kind==='tone')&&!!s.paper===!!value.ground;
  case 'material':return !!s.texture&&s.kind!=='flame'&&canonical(materialOf(s.texture))!==p.code;
 }
}
export function scoreKeys(unit){
 return unit.components.length===1?[unit.key]:[unit.key,...unit.components.map(p=>p.key)];
}
function distribution(role,items,run){
 const [label,mass,effect]=roles[role],groups=new Map();
 for(const f of items)groups.set(f.family,(groups.get(f.family)??0)+1);
 const options=[{id:'fresh',label:'Keep current '+label.toLowerCase(),prior:1-mass}];
 for(const f of items)options.push({id:f.key,label:f.label+' · '+f.name,prior:mass/groups.size/groups.get(f.family)*Math.exp(-.035*f.cost)});
 const total=options.reduce((s,o)=>s+o.prior,0);
 const logits=options.map((o,i)=>{
  o.prior/=total;
  return Math.log(o.prior)+run.beta*(i?scoreKeys(items[i-1]).reduce((v,k)=>v+(run.weights[k]??0),0):0);
 });
 const peak=Math.max(...logits),z=logits.reduce((s,v)=>s+Math.exp(v-peak),0);
 options.forEach((o,i)=>o.probability=Math.exp(logits[i]-peak)/z);
 const draw=seededRandom(run.seed^parseInt(fingerprint(role).slice(0,8),16))();
 let remain=draw;
 const forced=run.fragmentOverrides?.[role];
 const selected=options.find(o=>o.id===forced)??options.find(o=>(remain-=o.probability)<0)??options.at(-1);
 return {id:role,label,effect,options,draw,selected:selected.id,forced:!!forced};
}
function replaceField(source,field,next){
 const key=canonical(field),seen=new WeakSet();
 function visit(v){
  // Several masks can reference the same object. Never descend into
  // the replacement through another path and insert it into itself.
  if(!v||typeof v!=='object'||v===next||seen.has(v))return;
  seen.add(v);
  for(const [k,x] of Object.entries(v)){
   if(k==='generationTrace'||k==='lineage')continue;
   if(x?.op===field.op&&canonical(x)===key)v[k]=next;
   else visit(x);
  }
 }
 visit(source);
}
// Import a closed program as the detail input. Namespace every node so
// edited descendants cannot overwrite a saved ancestor in packed storage.
function combine(g,donor){
 const {seed,generationTrace,lineage,...rest}=g;
 const root='v3-'+seed,b=root+'-surface',nodes={[b]:{kind:'source',genome:{...rest,seed}}};
 let a=root+'-input';
 if(donor.version===2)nodes[a]={kind:'source',genome:donor};
 else{
  const keys=new Map(Object.keys(donor.graph.nodes).map((key,i)=>[key,root+'-input-'+i]));
  for(const [key,n] of Object.entries(donor.graph.nodes))nodes[keys.get(key)]=n.kind==='source'?n:{...n,a:keys.get(n.a),b:keys.get(n.b)};
  a=keys.get(donor.graph.root);
 }
 const method=seededRandom(seed^0x71bb)()<.5?'shade':'multiscale';
 nodes[root]={kind:'hybrid',a,b,seed,method,stack:[],amount:method==='shade'?.8:.18,variant:0,detail:.4,
  materialChannel:'height',guideChannel:'height',mask:{op:'constant',value:.5},
  controls:{shade:{geometryWeight:.7,blurRadius:.004,ambient:.55,diffuse:.76,shadingExponent:.85},
   multiscale:{blurRadius:.006,backgroundRadiusRatio:1.2}}};
 return {version:3,fieldFormat:'literal-v1',seed,lineage,generationTrace,graph:{root,nodes}};
}
function bind(g,s,f){
 const value=JSON.parse(f.code),{layer,pattern,paper}=s;
 switch(f.role){
  case 'geometry':replaceField(substrate(g),s.layout,value);break;
  case 'transform':replaceField(substrate(g),s.layout,{...value,a:s.layout});break;
  case 'ink':
   if(value.op==='traceFlow'){
    const {field,flow}=s.trace;
    Object.assign(s.trace,value,{field,flow:value.flow?{...value.flow,field:flow.field}:flow});
   }else layer.mask.source={...value,field:pattern.field};
   break;
  case 'mask':layer.mask=value;break;
  case 'material':
   for(const k of Object.keys(materialOf(layer)))delete layer[k];
   Object.assign(layer,value);break;
  case 'palette':layer.colors=value.colors;if(paper)paper.colors=value.ground;break;
  case 'image':return combine(g,value);
 }
 return g;
}

// Let a line template create its own drawing layer on a continuous field.
// Use one solid ink from the ramp, preserving the recipient's underlying
// field and texture. Avoid a second differently parameterized field.
function strokeColors(colors){
 const luminance=c=>.2126*parseInt(c.slice(1,3),16)+.7152*parseInt(c.slice(3,5),16)+.0722*parseInt(c.slice(5,7),16);
 const mean=colors.reduce((v,c)=>v+luminance(c),0)/colors.length;
 const ink=colors.reduce((a,b)=>Math.abs(luminance(a)-mean)>Math.abs(luminance(b)-mean)?a:b);
 return colors.map(()=>ink);
}
function drawLines(g,s,settings){
 substrate(g).layers.push({field:{op:'constant',value:1},treatment:'applyPalette',colors:strokeColors(s.layer.colors),
  palette:0,opacity:1,blend:'normal',light:.5,mask:settings.op==='isocontour'?{...settings,a:s.layer.field}:{op:'patternChannel',channel:'coverage',
   source:{...settings,field:s.layer.field}}});
}
function applyLegacyUnit(g,s,unit){
 const shape=unit.parts.find(p=>p.role==='geometry'&&p.kind!=='frame');
 const transform=unit.parts.find(p=>p.role==='transform'&&p.kind!=='stages');
 if(shape||transform){
  const base=shape?JSON.parse(unit.exact??shape.code):{layout:s.layout};
  let next=base.layout;
  if(transform&&!unit.exact){
   for(const step of JSON.parse(transform.code))next={...step,a:next};
  }
  replaceField(substrate(g),s.layout,next);
  if(base.mask)s.layer.mask=base.mask;
 }
 for(const p of unit.parts){
  const value=JSON.parse(p.code);
  switch(p.kind){
   case 'stages':applyStages(g,s,value);continue;
   case 'velocity':{const owner=flowPort(s);owner.flow={...value,a:owner.flow};continue;}
   case 'combine':applyCombination(g,value);continue;
   case 'detail':detailPort(s).b=value;continue;
   case 'frame':s.program.composition=value;continue;
   case 'toneMap':s.layer.field={...value,a:withoutTone(s.layer.field)};continue;
   case 'dots':{
    const {cutoff,...settings}=value;
    const field=cutoff?{op:'threshold',...cutoff,a:s.layer.field}:s.layer.field;
    s.layer.mask={op:'patternChannel',channel:'coverage',source:{...settings,field}};
    if(!s.paper){
     const bright=s.layer.colors.some(c=>parseInt(c.slice(3,5),16)>130);
     const colors=s.layer.colors.map(()=>bright?'#18181a':'#eeeae1');
     s.paper={field:{op:'constant',value:0},colors,treatment:'applyPalette',palette:0,light:.5,opacity:1,blend:'normal'};
     s.program.layers.unshift(s.paper);
    }
    continue;
   }
  }
  if(p.role==='ink'&&(s.trace||s.pattern))bind(g,s,p);
  if(p.role==='material')bind(g,{...s,layer:s.texture},p);
  if(p.role==='palette'){
   const {material}=value;
   if(!s.paper&&value.ground&&p.kind==='masked'&&unit.parts.some(x=>x.kind==='dots')){
    s.paper={field:{op:'constant',value:0},colors:value.ground,treatment:'applyPalette',palette:0,light:.5,opacity:1,blend:'normal'};
    s.program.layers.unshift(s.paper);
   }
   if(unit.version===2&&s.pattern&&s.layer.field.op==='constant'&&s.texture!==s.layer&&s.texture){
    bind(g,{...s,layer:s.texture},p);
    s.layer.colors=strokeColors(s.texture.colors);
    continue;
   }
   const shared=unit.version===2?substrate(g).layers.filter(l=>canonical(l.colors)===canonical(s.layer.colors)):[];
   bind(g,s,p);
   for(const l of shared)l.colors=s.layer.colors;
   if(material)bind(g,s,{role:'material',code:JSON.stringify(material)});
  }
 }
 const lines=unit.parts.find(p=>p.role==='ink');
 if(lines&&!s.trace&&!s.pattern)drawLines(g,s,JSON.parse(lines.code));
 return g;
}
// Resolve all destinations before changing the recipient. A missing path
// rules out the entire chip, including any other chips linked to it.
function destinations(g,s,parts,modern=true,editing=false){
 const main=[],extras=[],lit=new Set(),ramps=new Set();
 for(const {role,recipes} of parts){
  for(const [i,r] of recipes.entries()){
   const p={...r,role},value=JSON.parse(r.code);
   const path=r.place?.trim().split(' ')??[];
   let target=g;
   while(['base','detail'].includes(path[0])||(modern&&path[2]==='guide')){
    if(path[0]==='layer'){
     const owner=substrate(target),guideLayer=owner.layers[Number(path[1])-1];
     if(!guideLayer)return null;
     const guides=new Map();
     function collect(node){
      if(!node||typeof node!=='object')return;
      if(node.artwork){
       const key=canonical(node.artwork);
       if(!guides.has(key))guides.set(key,node.artwork);
       return;
      }
      for(const v of Object.values(node))collect(v);
     }
     collect(guideLayer);
     if(guides.size!==1)return null;
     target=guides.values().next().value;
     if(editing){
      // Saving a graph expands shared guide objects into equal copies.
      // Reconnect those references only in the detached working graph.
      function reconnect(node){
       if(!node||typeof node!=='object')return;
       if(node.artwork){
        if(guides.has(canonical(node.artwork)))node.artwork=target;
        return;
       }
       for(const child of Object.values(node))reconnect(child);
      }
      reconnect(owner.layers);
     }
     path.splice(0,3);
     continue;
    }
    const next=path.shift();
    if(target.version!==3){
     if(next==='detail')return null;
     continue;
    }
    const node=outputOf(target);
    if(node.kind!=='hybrid')return null;
    const key=next==='base'?node.b:node.a;
    const child=target.graph.nodes[key];
    target=child.kind==='source'?child.genome:{version:3,graph:{root:key,nodes:target.graph.nodes}};
   }
   const view=target===g?s:surface(target,modern);
   if(!view)return null;
   const program=view.program;
   const layer=path[0]==='layer'?program.layers[Number(path[1])-1]:view.layer;
   if(p.kind==='paintField'||p.kind==='paintMapping'){
    const slot=value.slot==='pigment'&&view.kind==='tone'
     ?{name:'pigment',layer:view.layer}:textureSlot(view);
    if(slot?.name!==value.slot)return null;
    extras.push({p,value,layer:slot.layer});
    continue;
   }
   const secondary=i>0||view.program!==s.program||!!r.shapeIndex;
   if(modern&&role==='ink'&&(i===0||extras.some(e=>e.inline))){
    // A pen inside a field modulates that field. A pen on a mask
    // controls coverage. Neither requires adding a new drawing layer.
    if(p.port?.mode==='mix'&&['line','outline'].includes(p.kind)){
     const carrier=layer??(view.kind==='tone'?view.layer:null);
     if(!carrier||carrier.field.op==='constant')return null;
     extras.push({p,value,layer:carrier,program,inline:true});
     continue;
    }
    if(p.kind==='outline'&&view.layoutKind==='silhouette'){
     extras.push({p,value,view,program,silhouette:true});
     continue;
    }
    if(['flow','vectorFlow'].includes(p.kind)&&!view.trace){
     const trace=layer?.mask?.source;
     if(trace?.op!=='traceFlow'||!!trace.flow?.field!==(p.kind==='flow'))return null;
     extras.push({p,value,trace,target,view});
     continue;
    }
   }
   if(modern&&p.kind==='dots'&&view.kind==='layered'){
    if(!layer||layer.field.op==='constant'||(layer.mask&&!isStipple(layer)))return null;
    extras.push({p,value,view,layer,target,dotted:true});
    continue;
   }
   if(r.shapeIndex&&r.exact&&parts.some(c=>c.role==='geometry')){
    const shape=extras.find(e=>e.p.role==='geometry'&&e.index===r.shapeIndex);
    if(!shape||shape.layer!==layer)return null;
    // Restore the transform where it occurred, including any matching
    // mask references, instead of wrapping the main shape a second time.
    shape.value=JSON.parse(r.exact);
    continue;
   }
   const entry={p,value,view,program,layer,target,index:i};
   switch(p.kind){
    case 'stages':
     if(value.scope==='layer'&&!layer)return null;
     break;
    case 'combine':
     if(!compatible(p,view))return null;
     break;
    case 'modulation':
     if(!view.layout?.op||view.layout.op==='constant'||view.kind==='flame')return null;
     break;
    case 'detail':
     if(!layer||layer.field.op==='constant')return null;
     break;
    case 'toneMap':
     if(!layer||layer.field.op==='constant')return null;
     break;
    case 'velocity':
     if(!flowPort(view))return null;
     break;
    case 'frame':break;
    case 'surface':{
     const destination=secondary?layer:view.texture??layer;
     if(!destination||!materialOK(destination)||lit.has(destination))return null;
     lit.add(destination);
     entry.layer=destination;
     break;
    }
    case 'dots':
     if(view.program!==s.program||!compatible(p,s)||main.some(m=>m.kind==='dots'))return null;
     main.push(p);
     continue;
    default:
     if(role==='palette'){
      const paint=secondary?layer:s.pattern&&s.layer.field.op==='constant'?s.texture:s.layer;
      if(!paint||ramps.has(paint))return null;
      ramps.add(paint);
     }
     if(!secondary){
      if(!compatible(p,s)&&!(modern&&role==='transform'&&p.kind==='masked'&&(s.kind==='tone'||isStipple(s.layer))))return null;
      main.push(p);
      continue;
     }
     if(role==='ink'){
      if(!['line','outline'].includes(p.kind)||!main.some(m=>m.role==='ink'&&['line','flow','vectorFlow'].includes(m.kind)))return null;
     }else if(role==='material'||!layer)return null;
   }
   extras.push(entry);
  }
 }
 // A flame may exist only in a mask on the second layer. Replacing
 // that whole layer would erase the very shape the group promised.
 if(main.some(p=>p.kind==='flame'&&p.role==='geometry')){
  const replaced=new Set(extras.filter(e=>e.p.role==='geometry').map(e=>e.layer));
  if(replaced.size&&!s.program.layers.some(l=>!replaced.has(l)&&findFlame(l)))return null;
 }
 if(main.some(p=>p.kind==='dots')&&main.some(p=>p.role==='ink'))return null;
 return {main,extras};
}
function canTransfer(g,s,parts){
 return !!destinations(g,s,parts);
}
function containsStep(node,step){
 if(!node||typeof node!=='object')return false;
 if(node.op===step.op){
  const {a,...settings}=node;
  if(canonical(settings)===canonical(step))return true;
 }
 return Object.values(node).some(child=>containsStep(child,step));
}
function applyUnit(g,s,unit){
 if(unit.version<3||!unit.version)return applyLegacyUnit(g,s,unit);
 const plan=destinations(g,s,unit.parts,unit.version>=4,true);
 if(!plan)throw Error('Missing destination for a linked treatment');
 const {main,extras}=plan,details=new Set(),pens=new Set();
 applyLegacyUnit(g,s,{version:2,parts:main,exact:unit.exact});
 // Install the field before any inline strokes. A linked pair restores
 // the original nesting. Alone, the field retains the recipient mapping.
 const paint=extras.find(e=>e.p.kind==='paintField');
 const mapping=extras.find(e=>e.p.kind==='paintMapping');
 if(paint||mapping){
  const {layer}=paint??mapping;
  if(paint&&mapping){
   const original=JSON.parse(mapping.p.exact);
   layer.field=original.layout;
   if(original.mask)layer.mask=original.mask;
  }else{
   const steps=mapping?mapping.value.steps:factor(layer.field,undefined,true).steps;
   if(paint?.value.mask)layer.mask=paint.value.mask;
   layer.field=steps.reduce((a,{useInput,...step})=>useInput?{...step,a,b:a}:{...step,a},paint?.value.layout??layer.field);
  }
 }
 for(const {p,value,view,program,layer,target,inline,silhouette,trace,dotted} of extras){
  if(p.kind==='paintField'||p.kind==='paintMapping')continue;
  if(inline){
   const field=layer.field;
   const existing=[...spine(field)].find(n=>!pens.has(n)&&n.op==='mix'&&
    [...spine(n.b)].some(b=>b.op===value.op||b.source?.op===value.op));
   if(existing){
    const node=[...spine(existing.b)].find(b=>b.op===value.op||b.source?.op===value.op);
    Object.assign(node.source??node,value);
    existing.amount=p.port.amount;
    pens.add(existing);
   }else{
    const marks=p.kind==='outline'?{...value,a:field}:
     {op:'patternChannel',channel:'coverage',source:{...value,field}};
    layer.field={op:'mix',a:field,b:marks,amount:p.port.amount};
    pens.add(layer.field);
   }
   continue;
  }
  if(silhouette){
   const shape=surface(program).layout;
   replaceField(program,shape,{...value,a:shape.op==='isocontour'?shape.a:shape});
   continue;
  }
  if(trace){bind(target,{...view,trace},p);continue;}
  if(dotted){
   const {cutoff,...settings}=value;
   const field=cutoff?{op:'threshold',...cutoff,a:layer.field}:layer.field;
   layer.mask={op:'patternChannel',channel:'coverage',source:{...settings,field}};
   continue;
  }
  switch(p.kind){
   case 'stages':applyStages(target,{...view,layer},value);continue;
   case 'combine':applyCombination(target,value);continue;
   case 'frame':program.composition=value;continue;
   case 'velocity':{
    const owner=flowPort(view);
    owner.flow={...value,a:owner.flow};
    continue;
   }
   case 'surface':bind(target,{...view,layer},p);continue;
   case 'modulation':{
    const layout=surface(program,true).layout;
    const prior=fineModulation(layout);
    const a=prior?.a??underTone(layout);
    // Retain the entire remap, never a generic mix with its raw source.
    const next=combineStructures(a,value.a,'modulate');
    replaceField(program,prior??a,{...next,b:value});
    continue;
   }
   case 'detail':{
    const port=detailPort({layer});
    if(port&&!details.has(layer))port.b=value;
    else layer.field={op:p.port?.mode??'mix',amount:p.port?.amount??.2,a:layer.field,b:value};
    details.add(layer);
    continue;
   }
   case 'toneMap':
    if(canonical({...layer.field,a:undefined})!==p.code)
     layer.field={...value,a:layer.field};
    continue;
  }
  switch(p.role){
   case 'geometry':
    layer.field=value.layout;
    if(value.mask)layer.mask=value.mask;
    break;
   case 'palette':layer.colors=value.colors;break;
   case 'transform':{
    // A linked exact shape already contains any off-axis warps in it.
    for(const step of value){
     if(unit.exact&&containsStep(JSON.parse(unit.exact),step))continue;
     const field=layer.field;
     replaceField(program,field,{...step,a:field});
    }
    break;
   }
   case 'ink':{
    // Feed additional contours into the outer pen serially. Do not
    // composite parallel copies of the same stroke with different settings.
    const pen=s.trace??s.pattern??s.program.layers.at(-1).mask.source;
    const field=pen.field;
    const marks=p.kind==='outline'?{...value,a:field}:
     {op:'patternChannel',channel:'coverage',source:{...value,field}};
    pen.field=p.port?.mode==='mix'?{op:'mix',a:field,b:marks,amount:p.port.amount}:marks;
    break;
   }
   default:throw Error('Unsupported treatment');
  }
 }
 return g;
}
function record(f){
 const {role,key,source,name,label,exact}=f;
 const linkedShape=f.components.some(p=>p.role==='geometry');
 const linkedTexture=f.components.some(p=>p.role==='material');
 const parts=f.components.map(({role,key,recipes,semantics})=>({role,key,semantics,
  recipes:recipes.map(({exact,...recipe})=>exact&&(recipe.kind==='paintMapping'?linkedTexture:linkedShape)?{...recipe,exact}:recipe)}));
 return {version:4,role,key,source,name,label,parts,...(exact?{exact}:{})};
}
export function composeFragments(genome,run){
 const recorded=run.choices.reuse;
 if(!recorded&&(!run.library?.length||run.prior||!run.beta))return genome;
 const trace=genome.generationTrace,used=new Set(run.reserved),parents=new Set();
 const decisions=[],reuse=[];
 let g=genome;
 // New traces replay in the order that actually succeeded. Pre-v4
 // traces retain the original migration order for saved artworks.
 const order=recorded?(recorded.some(p=>p.version>=4)?recorded.map(p=>p.role):legacyOrder):Object.keys(roles);
 for(const role of order){
  let unit=recorded?.find(part=>part.role===role);
  if(!recorded){
   if(used.has(role))continue;
   const candidates=run.library.filter(f=>f.role===role&&(!f.whole||run.fragmentOverrides?.[role]===f.key));
   if(!candidates.length)continue;
   const s=surface(g);
   if(!s)break;
   // A standalone paint source occupies the same field as a chosen Shape.
   const items=candidates.filter(f=>{
    if(f.components.some(p=>used.has(p.role)))return false;
    if(used.has('geometry')&&f.components.some(p=>p.recipes.some(r=>
     r.kind==='paintField'&&JSON.parse(r.code).slot==='pigment')))return false;
    return canTransfer(g,s,f.components);
   });
   if(!items.length)continue;
   const decision=distribution(role,items,run);
   decisions.push(decision);
   const picked=items.find(p=>p.key===decision.selected);
   if(picked)unit=record(picked);
  }
  if(!unit)continue;
  const {generationTrace,...program}=g;
  const next=structuredClone(program);
  try{
   const edited=unit.parts?applyUnit(next,surface(next),unit):bind(next,surface(next),unit);
   assertDistinctBlends(edited);
   validateProgram(edited);
   g={...edited,generationTrace};
  }catch{
   if(recorded)throw Error('Invalid saved fragment '+unit.key);
   decisions.at(-1).selected='fresh';
   decisions.at(-1).rejected=unit.key;
   continue;
  }
  for(const p of unit.parts??[unit])used.add(p.role);
  parents.add(unit.source);
  reuse.push(unit);
 }
 const t=g.generationTrace;
 t.fragmentSteps=recorded?run.fragmentSteps??[]:decisions;
 t.choices.reuse=reuse;
 t.features=fragmentFeatures(trace.features,reuse);
 g.lineage.parents=[...parents];
 return g;
}
export function fragmentFeatures(features,reuse=[]){
 const f={...features};
 for(const unit of reuse){
  f[unit.key]=1;
  for(const part of unit.parts??[unit]){
   const replaced=part.role==='geometry'?['geometry','transform']:[part.role];
   for(const role of replaced)for(const k of Object.keys(semanticFeatures(f,role)))delete f[k];
   Object.assign(f,part.semantics);
   f[part.key]=1;
  }
 }
 return f;
}

// Choose the receiving structure from the required ports, before drawing
// its free field and colors. More complex multi-layer arrangements need
// the original wiring (including shared mask and guide connections).
export function buildAround(unit,run,compile){
 const roles=new Set(unit.components.map(p=>p.role));
 const kinds=new Set(unit.components.flatMap(p=>p.recipes.filter(r=>
  p.role!=='palette'||JSON.parse(r.code).ground).map(r=>r.kind)));
 const marks=kinds.has('line')?'hatch':kinds.has('flow')?'flow':undefined;
 const {field='terrain',palette,surface:finish}=run.choices;
 const carrier=compile({...run,choices:{field,palette,marks,surface:finish,velocity:'gradient'}},{keepGround:true});
 const s=surface(carrier);
 if(marks&&finish&&s?.layer){
  const plain=compile({...run,choices:{field,surface:finish}},{keepGround:true});
  Object.assign(s.layer,materialOf(plain.layers.at(-1)));
 }
 if(s&&canTransfer(carrier,s,unit.components)){
  const trial=structuredClone(carrier);
  try{
   const result=applyUnit(trial,surface(trial),record(unit));
   assertDistinctBlends(result);
   validateProgram(result);
   return result;
  }catch{
   // A combination can be invalid even when its individual ports fit.
  }
 }
 const g=JSON.parse(unit.template),view=surface(g);
 if(!view)return g;
 const pattern=fineModulation(view.layout);
 if(pattern&&!roles.has('material')){
  replaceField(view.program,pattern,pattern.a);
  Object.assign(view,surface(g));
 }
 const slot=textureSlot(view);
 const pigment=pigmentField(view);
 if(kinds.has('paintField')&&pigment){
  if(!roles.has('transform'))view.layer.field=pigment.field;
 }else if(slot?.name==='background'){
  // Resample the subject, retaining the distance fade and every reference
  // to it. Feeding an arbitrary scalar into a flame envelope flattens it.
  if(!roles.has('geometry'))replaceField(view.program,view.layout,{...view.layout,seed:run.seed});
  const paint=slot.layer;
  if(!roles.has('material')&&!roles.has('ink')){
   const fresh={op:'fbm',seed:run.seed+19,frequency:2.3,basis:'perlin',octaves:4,lacunarity:2.03,persistence:.45};
   const steps=roles.has('transform')?factor(paint.field,undefined,true).steps:[];
   paint.field=steps.reduce((a,{useInput,...step})=>useInput?{...step,a,b:a}:{...step,a},fresh);
  }else if(!roles.has('transform'))paint.field=factor(paint.field,undefined,true).value.layout;
 }else{
  // Reconnect every occurrence of the underlying field, including pen
  // inputs. Keep the enclosing operations that implement selected chips.
  const leaf=[...spine(view.layout)].at(-1);
  if(!roles.has('geometry')&&leaf?.op&&leaf.op!=='constant'){
   replaceField(view.program,leaf,s.layout);
  }else if(!roles.has('transform'))replaceField(view.program,view.layout,factor(view.layout).value.layout);
  if(!roles.has('material')&&view.texture&&materialOK(view.texture)){
   for(const k of Object.keys(materialOf(view.texture)))delete view.texture[k];
   Object.assign(view.texture,materialOf(carrier.layers.at(-1)));
  }
 }
 if(!roles.has('palette')&&palette){
  for(const layer of view.program.layers){
   if(layer.colors)layer.colors=layer===view.paper?layer.colors.map(()=>palette.ground):
    layer===view.layer&&view.paper?palette.inkColors??palette.colors:palette.colors;
  }
 }
 // Unlit ink and paper with identical color ramps erase the strokes.
 if(view.pattern&&view.texture&&view.texture!==view.layer&&view.texture.treatment==='applyPalette'&&
    canonical(view.layer.colors)===canonical(view.texture.colors))view.layer.colors=strokeColors(view.texture.colors);
 try{
  assertDistinctBlends(g);
  validateProgram(g);
 }catch{
  // A new field can coincide with a sibling in a saved mix. Keep the
  // known-safe layout and don't learn a preference for the rejected field.
  run.choices.keptLayout=true;
  const original=JSON.parse(unit.template);
  if(palette)surface(original).program.layers.forEach((l,i)=>{if(l.colors)l.colors=view.program.layers[i].colors;});
  return original;
 }
 return g;
}
