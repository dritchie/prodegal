import {junction} from './board-structure.js';
// Walk the executable graph. The UI's node list hides channel reads and
// the saved object can also contain disconnected edits and old traces.
import {ACTIVE_HYBRID_METHODS,hybridMethodLabel} from '../hybrid-methods.js';
import {hybridSettings,operationSettings} from '../operation-settings.js';
import {isVectorExpression} from '../expression-types.js';

import {splitPattern} from '../pattern-format.js';

export const spatialOps=new Set(['warp','advect','deform','transform','symmetry']);
const finishes=new Set(['relief','glaze','iridescent','bloom','soften','grain','directional']);
const tones=new Set(['normalize','linearRemap','invert']);
const fine=new Set(['gabor','fbm','ridged','deposition','cells','gyroid','physarum','reaction']);
const lines=new Set(['hatching','contourBands','traceFlow','isocontour']);
const names={fbm:'Fractal Noise',ridged:'Ridged Noise',stipplePattern:'Stipple',traceFlow:'Trace Flow',
 relief:'Relief Lighting',isocontour:'Isocontour',contourBands:'Contour Bands',chromaticDispersion:'Chromatic Dispersion',
 linearRemap:'Linear Remap',directional:'Directional Blur',advect:'Advect',transform:'Transform'};
export const opName=op=>names[op]??(op?op[0].toUpperCase()+op.slice(1):'');
export const isStipple=l=>l.mask?.source?.op==='stipplePattern'||l.treatment==='stipple';

function stippleSettings(n){
 const settings={op:'stipplePattern',...operationSettings(n),seed:n.seed??0};
 if(n.field?.op==='threshold'){
  const {amount,sharpness}=n.field;
  settings.cutoff={amount:amount??.5,sharpness:sharpness??16};
 }
 return settings;
}

// Image operations are templates. Replace absolute references to a donor
// with local channel reads at the point where this stage will be inserted.
function localStage(n){
 const step={...n};
 for(const key of ['mask','field','guide']){
  const input=n[key];
  if(!input)continue;
  const port={op:'channel',parent:'self',channel:input.op==='channel'?input.channel:'height'};
  if(input.op==='threshold'){
   const {amount,sharpness}=input;
   step[key]={op:'threshold',a:port,amount,sharpness};
  }else step[key]=port;
 }
 return step;
}
function stages(node,place,scope,offer){
 const runs=[];
 for(const [slot,steps] of [['effects',node.effects],['symmetry',node.symmetry?[{op:'symmetry',symmetry:node.symmetry}]:[]],['pipeline',node.pipeline]]){
  for(const n of steps??[]){
   const role=spatialOps.has(n.op)?'transform':finishes.has(n.op)?'material':
    ['chromaticDispersion','chromatic','vignette'].includes(n.op)?'palette':null;
   if(!role)continue;
   const step=localStage(n);
   if(step.op==='chromatic')step.op='chromaticDispersion';
   const prev=runs.at(-1);
   if(prev?.role===role&&prev.slot===slot)prev.steps.push(step);
   else runs.push({role,slot,steps:[step]});
  }
 }
 for(const {role,slot,steps} of runs){
  offer(role,{scope,slot,steps},'stages',steps.map(s=>opName(s.op)).join(' + '),place);
 }
}

export function scanBoardGraph(g,{offer,layout,materialOf}){
 const visited=new WeakSet();
 function expression(n,use,place,port){
  if(!n?.op)return;
  // The main path is already factored by Shape and Transform. A
  // nested inversion, mapping or noise source is not a separate finish.
  if(junction(n))return;
  if(n.artwork)artwork(n.artwork,place+' guide');
  if(n.op==='stipplePattern'&&use!=='driver')offer('material',stippleSettings(n),'dots','Stipple',place);
  if(lines.has(n.op)&&use!=='structure'&&use!=='driver'){
   const {field,a,flow,randomBefore,...settings}=n;
   if(n.op==='isocontour')offer('ink',settings,'outline','Isocontour',place,port);
   else if(n.op==='traceFlow'){
    const local=flow?.field&&['gradient','curl'].includes(flow.op);
    if(local)settings.flow={op:flow.op,amount:flow.amount};
    offer('ink',settings,local?'flow':'vectorFlow','Trace Flow',place);
   }else offer('ink',settings,'line',opName(n.op),place,port);
  }
  if(['transform','vectorTransform'].includes(n.op)&&n.symmetry&&isVectorExpression(n))
   offer('transform',{op:'transform',inputType:'velocity',symmetry:n.symmetry},'velocity','Flow transform',place);
  if(spatialOps.has(n.op)&&n.a&&!isVectorExpression(n)&&use!=='driver'){
   const {a,...step}=n;
   offer('transform',[step],'spatial',opName(n.op),place);
  }
  if(tones.has(n.op)&&use==='paint'&&n.a&&n.a.op!=='distanceTransform'){
   const {a,...step}=n;
   offer('palette',step,'toneMap',opName(n.op),place);
  }
  if(fine.has(n.op)&&use==='detail')offer('material',n,'detail',opName(n.op),place,port);
  // Driver expressions stay with their consumer. Contours used as seeds
  // or distance sources describe structure, not a drawing style.
  const structural=use==='structure'||['growth','distanceTransform','threshold'].includes(n.op);
  for(const key of ['a','b','source','field','driver','flow','x','y','initialContours','initialField','seedField','feedField']){
   if(!n[key]?.op)continue;
   const driver=use==='driver'||['driver','flow','x','y'].includes(key)||key==='b'&&n.op==='warp';
   const detail=key==='b'&&['mix','multiply'].includes(n.op)&&use==='paint';
   expression(n[key],driver?'driver':structural?'structure':detail?'detail':use,place,key==='b'&&n.op==='mix'?{mode:n.op,amount:n.amount}:port);
  }
  for(const w of n.warps??[])for(const key of ['driver','flow'])expression(w[key],'driver',place);
 }
 function stageInputs(owner,place){
  for(const n of [...owner.effects??[],...owner.pipeline??[]]){
   for(const k of ['field','mask','guide','driver','flow'])expression(n[k],k==='mask'?'mask':'driver',place);
   for(const w of n.warps??[])for(const key of ['driver','flow'])expression(w[key],'driver',place);
  }
 }
 function artwork(program,path){
  if(!program||visited.has(program))return;
  visited.add(program);
  if(program.version===3){
   const seen=new Set();
   function visit(key,where){
    if(seen.has(key))return;
    seen.add(key);
    const node=program.graph.nodes[key];
    if(node.kind==='source'){artwork(node.genome,where);return;}
    visit(node.b,where+' base');visit(node.a,where+' detail');
    for(const method of [node.method,...node.stack??[]]){
     if(ACTIVE_HYBRID_METHODS.includes(method)){
      const {amount,variant,detail,materialChannel}=node;
      offer('material',{method,amount,variant,detail,materialChannel,settings:hybridSettings(node,method)},'combine',hybridMethodLabel(method),where);
     }
     if(['mask','effects'].includes(method))expression(node.mask,'mask',where);
    }
    stages(node,where,'output',offer);stageInputs(node,where);
   }
   visit(program.graph.root,path);
   return;
  }
  if(program.version!==2)return;
  if(program.composition)offer('geometry',program.composition,'frame','Composition',path);
  for(const [i,l] of program.layers.entries()){
   const place=(path+' layer '+(i+1)).trim();
   if(l.opacity===0)continue;
   layout(program,l,place);
   if(['relief','glaze','iridescent'].includes(l.treatment))
    offer('material',materialOf(l),'surface',opName(l.treatment),place);
   const pattern=splitPattern(l,program.renderSeed??program.seed);
   if(pattern)expression(pattern,'mask',place);
   expression(l.field,'paint',place);
   expression(l.mask,'mask',place);
   expression(l.alpha,'mask',place);
   expression(l.flow,'driver',place);
   stages(l,place,'layer',offer);stageInputs(l,place);
  }
  stages(program,path,'image',offer);stageInputs(program,path);
 }
 artwork(g,'');
}

export function outputOf(g){
 return g.version===3?g.graph.nodes[g.graph.root]:g;
}
export function stageTarget(g,s,recipe){
 return recipe.scope==='layer'?s.layer:recipe.scope==='output'?outputOf(g):s.program;
}
export function applyStages(g,s,recipe){
 const target=stageTarget(g,s,recipe);
 if(recipe.slot==='symmetry'){
  const incoming=recipe.steps[0].symmetry;
  target.symmetry=incoming;
 }else{
  const list=target[recipe.slot]??=[];
  list.push(...recipe.steps);
 }
}
function* flowOwners(field){
 for(let n=field;n?.op;n=n.a)if(n.op==='advect'&&n.flow)yield n;
}
export function flowPort(s){
 return s.trace??(s.layer.flow?s.layer:null)??[...flowOwners(s.layer.field)][0];
}
export function detailPort(s){
 for(let n=s.layer.field;n?.op;n=n.a)
  if(['mix','multiply'].includes(n.op)&&fine.has(n.b?.op))return n;
}
export function applyCombination(g,value){
 const root=outputOf(g);
 const {method,settings,amount,detail,variant,materialChannel}=value;
 root.method=method;
 Object.assign(root,{amount,detail,variant,materialChannel});
 root.controls={...root.controls,[method]:settings};
}
