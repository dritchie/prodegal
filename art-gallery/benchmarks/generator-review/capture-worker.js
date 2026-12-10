import {configureGpu,gpuDiagnostics} from '../../dist/gpu.js?v=warp-distance-1';
import {prepareGpuSimulations} from '../../dist/gpu-prepare.js?v=warp-distance-1';
import {renderPixels} from '../../dist/engine.js';
let entries=[],index=0;
async function png(pixels,n){const canvas=new OffscreenCanvas(n,n);canvas.getContext('2d').putImageData(new ImageData(pixels,n,n),0,0);const blob=await canvas.convertToBlob({type:'image/png'});return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)})}
self.onmessage=async({data})=>{try{if(data.entries){entries=data.entries;index=0;configureGpu(true)}if(index>=entries.length){self.postMessage({done:true,diagnostics:gpuDiagnostics()});return}const {seed,g,skeleton}=entries[index++],n=420;await prepareGpuSimulations([g,skeleton]);const structure=await png(renderPixels(skeleton,n),n),image=await png(renderPixels(g,n),n);self.postMessage({seed,image,structure,diagnostics:gpuDiagnostics()});}catch(e){self.postMessage({error:e.stack})}};
