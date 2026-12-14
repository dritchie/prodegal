// A fragment is a closed expression, or a template whose one open port
// is specified by its role. Never copy parent-relative channel reads alone.
import {assertDistinctBlends} from '../guided-blends.js';
import {graphDepth,id,validateProgram} from '../hybrid-genome.js';
import {seededRandom} from '../guided-generation.js';

const roles={
 geometry:['Geometry',.22,'Reuse the exact scalar layout and its seeds.'],
 transform:['Field transformation',.12,'Apply a saved coordinate or tone operation to this layout.'],
 ink:['Line treatment',.16,'Draw this field with the saved line settings.'],
 mask:['Mask',.15,'Keep the exact coverage pattern and recolor it.'],
 material:['Material',.16,'Apply the saved surface settings to this field.'],
 palette:['Palette',.22,'Use the saved color ramp and its compatible ground.'],
 image:['Image input',.12,'Use the entire artwork to shade this surface or supply fine detail.']
};
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
 Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function fingerprint(s){
 let a=2166136261,b=5381;
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b,33)^s.charCodeAt(i);}
 return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
function inspect(x){
 let bound=false,cost=0;
 const ops=[],seen=new Set();
 function visit(v){
  if(!v||typeof v!=='object')return;
  if(v.op||v.treatment||v.kind==='hybrid'){
   if(['channel','vectorChannel','previousComposite','artworkChannel'].includes(v.op))bound=true;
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
function bare(g){
 return JSON.parse(JSON.stringify(g,(k,v)=>['generationTrace','lineage','audit','title'].includes(k)?undefined:v));
}
function substrate(g){
 if(g.version===2)return g;
 let node=g.graph.nodes[g.graph.root];
 while(node.kind!=='source')node=g.graph.nodes[node.b];
 return node.genome;
}
function surface(g){
 const source=substrate(g);
 const paints=source.layers.filter(l=>l.field?.op&&l.field.op!=='constant'&&l.colors?.length);
 const layer=paints.find(l=>l.mask?.op==='patternChannel'&&['hatching','contourBands'].includes(l.mask.source?.op))??paints[0];
 if(!layer)return null;
 const pattern=layer.mask?.op==='patternChannel'&&['hatching','contourBands'].includes(layer.mask.source?.op)?layer.mask.source:null;
 const ground=source.layers[0];
 const paper=ground!==layer&&ground.field.op==='constant'&&ground.treatment==='applyPalette'&&!ground.mask&&new Set(ground.colors).size===1?ground:null;
 const atmosphere=JSON.stringify(source.layers).includes('"op":"flame"');
 const kind=atmosphere?'flame':pattern?'line':paints.length>1?'layered':layer.mask?'masked':'tone';
 return {layer,kind,pattern,paper,field:pattern?.field??layer.field};
}
const layerPorts=new Set(['field','colors','mask','palette','symmetry','blend','opacity','alpha','pipeline','effects']);
const materialOf=l=>Object.fromEntries(Object.entries(l).filter(([k,v])=>!layerPorts.has(k)&&typeof v!=='object'));
const materialOK=l=>['applyPalette','relief','glaze','iridescent'].includes(l.treatment);
const transforms=new Set(['deform','transform','terrace','ridge','invert','remap']);
function extract(g){
 const parts=[];
 function add(role,value,kind='any'){
  const {bound,cost,family}=inspect(value);
  if((bound&&role!=='image')||cost> (role==='image'?32:16))return;
  const code=canonical(value);
  if(code.length>24000)return;
  const key='fragment:'+role+':'+fingerprint(kind+code);
  parts.push({key,role,kind,cost,family:kind+'/'+family,code});
 }
 const s=surface(g);
 if(s){
  const {layer,kind,field,pattern,paper}=s;
  if(!['flame','layered'].includes(kind)&&field?.op&&field.op!=='constant'){
   add('geometry',field,kind);
   if(transforms.has(field.op)&&field.a?.op){
    const {a,...template}=field;
    add('transform',template,kind);
   }
  }
  if(pattern&&kind==='line'){
   const {field:input,...template}=pattern;
   add('ink',template,'line');
  }
  if(layer.mask&&['line','masked'].includes(kind)&&substrate(g).layers.length===(paper?2:1))add('mask',layer.mask,kind);
  if(kind==='tone'&&materialOK(layer)&&layer.treatment!=='applyPalette')add('material',materialOf(layer),kind);
  if(new Set(layer.colors).size>1)add('palette',{colors:layer.colors,ground:paper?.colors??null},kind);
 }
 if(s&&['tone','masked'].includes(s.kind)&&(g.version===2||graphDepth(g.graph)<4))add('image',bare(g),s.kind);
 return parts;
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
 return availableParts(g).map(({role})=>({role,label:roles[role][0],help:roles[role][2]}));
}
// Pool identical contributions only after applying each source's controls.
export function fragmentLibrary(state){
 const result=new Map();
 for(const {g,active,enabled} of state.mixingBoard??[]){
  if(!active)continue;
  const source=id(g);
  for(const part of availableParts(g)){
   if(!enabled.includes(part.role))continue;
   const {key,role}=part;
   if(result.has(key)){result.get(key).sources.push(source);continue;}
   const name=state.titles?.[source]?.text||'Seed '+g.seed;
   result.set(key,{...part,source,sources:[source],name,
    semantics:semanticFeatures(g.generationTrace?.features,role)});
  }
 }
 return [...result.values()];
}
const prefixes={geometry:['field:','rewrite:','deformation:','sourceScale:'],palette:['color:'],
 ink:['marks:','markScale:','density:'],material:['surface:'],mask:['wash:','marks:']};
function semanticFeatures(features,role){
 return Object.fromEntries(Object.entries(features??{}).filter(([k])=>prefixes[role]?.some(p=>k.startsWith(p))));
}
export function fragmentTerms(library){
 return library.map(f=>({id:f.key,category:'Learned · '+roles[f.role][0],name:f.name,
  label:roles[f.role][0]+' from '+f.name,description:roles[f.role][2]+' Source '+f.source,penalty:4,active:true}));
}
function compatible(f,s,g,used){
 const {kind,layer,pattern,field,paper}=s;
 if(f.role==='image'){
  if(g.version!==2||g.layers.length!==1||kind!=='tone'||layer.pipeline?.length||
    used.has(f.source)||f.cost+inspect(g).cost>46)return false;
  // Don't composite the same layout twice, including a displaced copy.
  const other=surface(JSON.parse(f.code))?.field;
  if(!other)return false;
  const core=x=>['warp','deform','transform'].includes(x?.op)&&x.a?core(x.a):x;
  return canonical(core(other))!==canonical(core(field));
 }
 if(f.kind!==kind)return false;
 switch(f.role){
  case 'geometry':return field?.op&&field.op!=='constant'&&canonical(field)!==f.code;
  case 'transform':return field?.op&&field.op!==JSON.parse(f.code).op;
  case 'ink':return !!pattern&&canonical({...pattern,field:undefined})!==f.code;
  case 'mask':return !used.has('geometry')&&!used.has('transform')&&!used.has('ink')&&
   layer.field.op!=='flame'&&canonical(layer.mask)!==f.code;
  case 'material':return materialOK(layer)&&!layer.pipeline?.length&&canonical(materialOf(layer))!==f.code;
  // Keep at least the palette free when the same donor already supplied
  // the drawing. Reusing both can reproduce the complete original.
  case 'palette':return !(used.has(f.source)&&(used.has('geometry')||used.has('mask')))&&!!paper===!!JSON.parse(f.code).ground&&canonical({colors:layer.colors,ground:paper?.colors??null})!==f.code;
 }
}
function distribution(role,items,run){
 const [label,mass,effect]=roles[role],groups=new Map();
 for(const f of items)groups.set(f.family,(groups.get(f.family)??0)+1);
 const options=[{id:'fresh',label:'Keep current '+label.toLowerCase(),prior:1-mass}];
 for(const f of items)options.push({id:f.key,label:f.name,prior:mass/groups.size/groups.get(f.family)*Math.exp(-.035*f.cost)});
 const total=options.reduce((s,o)=>s+o.prior,0);
 const logits=options.map(o=>{
  o.prior/=total;
  return Math.log(o.prior)+run.beta*(run.weights[o.id]??0);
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
 const key=canonical(field);
 function visit(v){
  if(!v||typeof v!=='object')return;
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
 const value=JSON.parse(f.code),{layer,field,pattern,paper}=s;
 switch(f.role){
  case 'geometry':replaceField(substrate(g),field,value);break;
  case 'transform':replaceField(substrate(g),field,{...value,a:field});break;
  case 'ink':layer.mask.source={...value,field:pattern.field};break;
  case 'mask':layer.mask=value;break;
  case 'material':
   for(const k of Object.keys(materialOf(layer)))delete layer[k];
   Object.assign(layer,value);break;
  case 'palette':layer.colors=value.colors;if(paper)paper.colors=value.ground;break;
  case 'image':return combine(g,value);
 }
 return g;
}

export function composeFragments(genome,run){
 const recorded=run.choices.reuse;
 if(!recorded&&(!run.library?.length||run.prior||!run.beta))return genome;
 const trace=genome.generationTrace,used=new Set(),parents=new Set();
 const decisions=[],reuse=[];
 let g=genome;
 for(const role of Object.keys(roles)){
  const s=surface(g);
  if(!s)break;
  let f;
  if(recorded)f=recorded.find(part=>part.role===role);
  else{
   const items=run.library.filter(p=>p.role===role&&compatible(p,s,g,used));
   if(!items.length)continue;
   const decision=distribution(role,items,run);
   decisions.push(decision);
   f=items.find(p=>p.key===decision.selected);
  }
  if(!f)continue;
  // A shared expression can also feed an incompatible blend elsewhere.
  // Validate the edit in isolation and keep the incoming graph if unsafe.
  // The compiler owns the graph. Share the immutable trace while
  // validating a detached edit so its decision tables aren't cloned.
  const {generationTrace,...program}=g;
  const next=structuredClone(program);
  const edited=bind(next,surface(next),f);
  try{
   assertDistinctBlends(edited);
   validateProgram(edited);
  }catch{
   if(recorded)throw Error('Invalid saved fragment '+f.key);
   decisions.at(-1).selected='fresh';
   decisions.at(-1).rejected=f.key;
   continue;
  }
  g={...edited,generationTrace};
  parents.add(f.source);used.add(role);used.add(f.source);
  const {key,source,name,code,semantics}=f;
  reuse.push({role,key,source,name,code,semantics});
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
 for(const part of reuse){
  for(const k of Object.keys(semanticFeatures(f,part.role)))delete f[k];
  Object.assign(f,part.semantics);
  f[part.key]=1;
 }
 return f;
}
