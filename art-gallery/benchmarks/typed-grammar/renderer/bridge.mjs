import {createInterface} from 'node:readline';
import {legacyPlan,maskInputs} from '../../../dist/image-graph.js';
import {renderPrograms as decodePrograms} from '../../../dist/program-format.js';
import {fluidSettings} from '../../../dist/fluid-format.js';
import {reactionRates} from '../../../dist/reaction-format.js';
import {operationSettings,deformationSettings,hybridSettings,structuralSettings} from '../../../dist/operation-settings.js';
import {generatorSettings} from '../../../dist/generator-settings.js';
import {rng,palettes,SOURCES,OPERATORS,TREATMENTS,EFFECTS} from '../../../dist/genetics.js';
import {patternOps} from '../../../dist/pattern-format.js';
import {ACTIVE_HYBRID_METHODS} from '../../../dist/hybrid-methods.js';
import {WARP_TYPES} from '../../../dist/coordinate-warps.js';

const inventory={
 scalar:[...SOURCES,...OPERATORS,'constant','field','artworkChannel'],
 velocity:['directionField','gradient','curl','vector','fluid','add','mix','transform','vectorChannel'],
 treatment:TREATMENTS, stage:[...EFFECTS,'glaze','relief','iridescent','transform','deform'],
 pattern:patternOps, hybrid:ACTIVE_HYBRID_METHODS, warp:WARP_TYPES
};

function prepare(program){
 const g=decodePrograms(program);
 function visit(n){
  if(!n || typeof n!=='object')return;
  if(n.version===2&&(n.images||n.layers)){
   n.images??=legacyPlan(n);
   delete n.layers;
   for(const op of n.images)if(op.kind==='composite')Object.assign(op,maskInputs(op));
  }
  for(const child of Object.values(n))visit(child);
  if(n.op || n.treatment)Object.assign(n,operationSettings(n),generatorSettings(n));
  if(n.op==='fluid')Object.assign(n,fluidSettings(n));
  if(n.op==='reaction')Object.assign(n,reactionRates(n));
  if(n.type)Object.assign(n,deformationSettings(n));
  if(n.kind==='hybrid'){
   function settings(method){
    const h=hybridSettings(n,method);
    if(['grow','deposit','fracture','recursive'].includes(method))h.simulation=structuralSettings(n,method);
    if(['effects','chromaticDispersion'].includes(method)){
     const spec={op:method==='chromaticDispersion'?'chromatic':n.effect,amount:.55+n.amount*.4,angle:n.detail,channelShift:h.channelShift};
     h.effectSpec={...spec,...operationSettings(spec)};
    }
    return h;
   }
   n.settings=settings(n.method);
   n.stackSettings=n.stack.map(settings);
  }
  if(n.symmetry){
   function colors(step){
    if(step.mode==='sequence')step.steps.forEach(colors);
    else if(step.variation==='alternate' && !step.colors)
     step.colors=palettes[((n.palette??0)+(step.paletteOffset??1))%palettes.length];
   }
   if(n.treatment || n.version || n.kind)colors(n.symmetry);
  }
  if(n.treatment)n.rgb=(n.colors??palettes[n.palette]).map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255));
  if(['waves','gyroid','cells'].includes(n.op)){
   const r=rng(n.seed);
   n.phase=r()*6.283;
   n.angle=r()*6.283;
   if(n.op==='cells')n.sites=Array.from({length:n.siteCount},()=>[r(),r()]);
  }
 }
 visit(g);
 return g;
}

for await(const line of createInterface({input:process.stdin})){
 try{
  const {action,graphs}=JSON.parse(line);
  if(action==='inventory')console.log(JSON.stringify(inventory));
  else if(action==='prepare')console.log(JSON.stringify(graphs.map(prepare)));
  else if(process.argv.includes('--oracle'))(await import('./oracle.mjs')).reference(action,graphs);
  else throw Error('unknown request');
 }catch(e){console.log(JSON.stringify({error:String(e)}));}
}
