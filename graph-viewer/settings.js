const key='prodegal.graph-viewer.settings';
export function readSettings(storage){try{const value=JSON.parse(storage.getItem(key));return {renderer:value?.renderer==='cpu'?'cpu':'auto'};}catch{return {renderer:'auto'};}}
export function saveSettings(storage,settings){try{storage.setItem(key,JSON.stringify({renderer:settings.renderer==='cpu'?'cpu':'auto'}));}catch{/* Browsing restrictions should not prevent changing the renderer. */}}
export function backendLabel(result,renderer){
 if(!result)return 'Not rendered yet';
 if(renderer==='cpu')return 'CPU';
 const gpu=result.backend?.render.backend==='webgl2',compute=result.backend?.simulation.backend==='webgpu';
 return gpu?(compute?'GPU · WebGL2 + WebGPU':'GPU · WebGL2'):(compute?'CPU + WebGPU simulation':'CPU · automatic fallback');
}
