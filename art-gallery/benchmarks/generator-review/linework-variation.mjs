// Controlled experiment: modify existing mark parameters, never topology,
// palettes, material selection, scalar sources, or saved-artwork references.
import {operationSettings} from '../../dist/operation-settings.js';
import {generatorSettings} from '../../dist/generator-settings.js';
export const LINEWORK_KEYS=['lineFrequency','lineWidth','hatchSlope','strokeCount','strokeRadius','strokeOpacity','width','strokeWidth','historyInterval'];
function fraction(text){let h=2166136261;for(const c of text)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)/4294967296;}
export function varyLinework(original){
 const changes=[];
 function visit(node,path=[]){
  if(!node||typeof node!=='object')return node;
  if(Array.isArray(node))return node.map((v,i)=>visit(v,[...path,i]));
  const out={};for(const [k,v]of Object.entries(node))out[k]=['lineage','colorPalette','artwork'].includes(k)?structuredClone(v):visit(v,[...path,k]);
  const kind=node.treatment??node.op,u=fraction(JSON.stringify(node)),settings=operationSettings(node),params={};
  if(['contourBands','hatching','contours','ink'].includes(kind)){
   params.lineFrequency=(node.lineFrequency??settings.lineFrequency)*(.5+.25*u);
   params.lineWidth=(node.lineWidth??settings.lineWidth)*(.72+.18*u);
   if(['hatching','ink'].includes(kind))params.hatchSlope=(node.hatchSlope??settings.hatchSlope)*(.65+.2*u);
  }
  if(['traceFlow','filaments'].includes(kind)){
   params.strokeCount=Math.max(40,Math.round((node.strokeCount??settings.strokeCount)*(.4+.25*u)));
   params.strokeRadius=(node.strokeRadius??settings.strokeRadius)*(1.25+.4*u);
   params.strokeOpacity=Math.min(1,(node.strokeOpacity??settings.strokeOpacity)*(.85+.25*u));
  }
  if(kind==='isocontour')params.width=Math.min(.006,(node.width??.002)*(1.2+.6*u));
  if(kind==='growth'){
   const cfg=generatorSettings(node);params.strokeWidth=(node.strokeWidth??cfg.strokeWidth)*(1.2+.4*u);
   if(node.retainHistory??cfg.retainHistory)params.historyInterval=Math.round((node.historyInterval??cfg.historyInterval)*(1.5+.5*u));
  }
  if(Object.keys(params).length){for(const v of Object.values(params))if(!Number.isFinite(v))throw Error('Invalid line parameter: '+kind);changes.push({path:path.join('.'),kind,before:Object.fromEntries(Object.keys(params).map(k=>[k,node[k]??null])),after:params});Object.assign(out,params);}
  return out;
 }
 return {genome:visit(original),changes};
}
