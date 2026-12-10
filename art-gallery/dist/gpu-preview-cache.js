import {GpuBundleCache} from './gpu-cache.js?v=sparse-growth-1';
// Opt-in editor retention. Gallery/export workers keep their existing lifetime.
let enabled=false,last;
export function configurePreviewRetention(value){enabled=value;if(!value)last?.previewCache?.clear();}
export const previewRetentionEnabled=()=>enabled;
export function previewCache(gpu){if(!enabled)return null;last=gpu;return gpu.previewCache??=new GpuBundleCache(gpu,128*1024*1024,256);}
export function retainedTexture(gpu,key){const cache=previewCache(gpu),t=cache?.get(key);if(t)lease(gpu,t);return t;}
function lease(gpu,t){gpu.previewLeases??=new Set();if(!gpu.previewLeases.has(t)){gpu.pin(t);gpu.previewLeases.add(t);}}
export function retainTexture(gpu,key,t){const cache=previewCache(gpu);if(!cache)return t;lease(gpu,t);cache.commit([[key,t,[t]]]);return t;}
export function finishPreviewTransaction(gpu){if(!gpu)return;for(const t of gpu.previewLeases??[])gpu.unpin(t);gpu.previewLeases?.clear();}
export function clearRetainedPreviews(gpu=last){gpu?.previewCache?.clear();}
export const retainedPreviewDiagnostics=()=>last?.previewCache?.diagnostics()??null;
export function retainedBundle(gpu,key){const value=previewCache(gpu)?.get(key);if(!value)return;for(const t of Object.values(value))if(t?.texture)lease(gpu,t);return {...value,derived:new Map()};}
export function retainBundle(gpu,key,value){const cache=previewCache(gpu);if(!cache)return;const targets=Object.values(value).filter(t=>t?.texture);for(const t of targets)lease(gpu,t);cache.commit([[key,{...value,derived:undefined},targets]]);}
