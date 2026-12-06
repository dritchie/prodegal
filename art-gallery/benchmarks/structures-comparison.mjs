// Run separately for each checkout; hashes must match the reference.
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=process.argv[2]??fileURLToPath(new URL('..',import.meta.url)),{geometry,rasterizeGeometry,simulateStructure,flame}=await import(pathToFileURL(root+'/dist/structures.js'));
const guide=(x,y)=>.5+.2*Math.sin(x*10)*Math.cos(y*9),velocity=(x,y)=>[Math.sin(y*5),Math.cos(x*7)],results=[];
for(const op of ['growth','branches','fracture','tiles','physarum','deposition','flame']){const node={op,seed:123,scale:.5,detail:.6,bias:.7},t=performance.now();const out=['physarum','deposition'].includes(op)?simulateStructure(node,guide,velocity):op==='flame'?flame(node,420,guide):geometry(node,guide,velocity);const ms=performance.now()-t;let rasterMs=null,rasterHash=null;if(out.segments){const start=performance.now(),raster=rasterizeGeometry(out,420);rasterMs=performance.now()-start;rasterHash=createHash('sha256').update(new Uint8Array(raster.buffer)).digest('hex');}results.push({op,ms,rasterMs,hash:createHash('sha256').update(out.segments?JSON.stringify(out):new Uint8Array(out.buffer)).digest('hex'),rasterHash});}
console.log(JSON.stringify(results,null,2));
