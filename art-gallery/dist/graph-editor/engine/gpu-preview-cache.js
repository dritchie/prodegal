import {GpuBundleCache} from './gpu-cache.js?v=gallery-reuse-1';
// Editor retention plus bounded, scoped field reuse for gallery pruning.
let enabled=false,fieldsOnly=false,last;
export function configurePreviewRetention(value){enabled=value;if(!value){last?.previewCache?.clear();last?.auditFieldCache?.clear();}}
export const previewRetentionEnabled=(scope)=>enabled&&(!fieldsOnly||scope==='field');
// Scope reuse to a single gallery audit; never retain unrelated collections.
export async function withRetainedFields(compute){
 const previous={enabled,fieldsOnly};if(!enabled){enabled=true;fieldsOnly=true;}
 try{return await compute();}finally{if(!previous.enabled)last?.auditFieldCache?.clear();enabled=previous.enabled;fieldsOnly=previous.fieldsOnly;}
}
export function previewCache(gpu){if(!enabled)return null;last=gpu;return fieldsOnly?(gpu.auditFieldCache??=new GpuBundleCache(gpu,48*1024*1024,128)):(gpu.previewCache??=new GpuBundleCache(gpu,128*1024*1024,256));}
export function retainedTexture(gpu,key){const cache=key?previewCache(gpu):null,t=cache?.get(key);if(t)lease(gpu,t);return t;}
function lease(gpu,t){gpu.previewLeases??=new Set();if(!gpu.previewLeases.has(t)){gpu.pin(t);gpu.previewLeases.add(t);}}
export function retainTexture(gpu,key,t){const cache=key?previewCache(gpu):null;if(!cache)return t;lease(gpu,t);cache.commit([[key,t,[t]]]);return t;}
export function finishPreviewTransaction(gpu){if(!gpu)return;for(const t of gpu.previewLeases??[])gpu.unpin(t);gpu.previewLeases?.clear();}
export function clearRetainedPreviews(gpu=last){gpu?.previewCache?.clear();gpu?.auditFieldCache?.clear();}
export const retainedPreviewDiagnostics=()=> (fieldsOnly?last?.auditFieldCache:last?.previewCache)?.diagnostics()??null;
export const retainedAuditDiagnostics=()=>last?.auditFieldCache?.diagnostics()??null;
export function retainedBundle(gpu,key){if(!previewRetentionEnabled())return;const value=previewCache(gpu)?.get(key);if(!value)return;for(const t of Object.values(value))if(t?.texture)lease(gpu,t);return {...value,derived:new Map()};}
export function retainBundle(gpu,key,value){if(!previewRetentionEnabled())return;const cache=previewCache(gpu);if(!cache)return;const targets=Object.values(value).filter(t=>t?.texture);for(const t of targets)lease(gpu,t);cache.commit([[key,{...value,derived:undefined},targets]]);}
