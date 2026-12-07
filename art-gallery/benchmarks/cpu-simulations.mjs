// Run separately for each checkout. Timings exclude output hashing.
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {measureSimulations} from './cpu-workload.js';
const root=process.argv[2],structures=await import(pathToFileURL(root+'/dist/structures.js')),simulation=await import(pathToFileURL(root+'/dist/simulation.js')),guided=await import(pathToFileURL(root+'/dist/gpu-guided.js'));
console.log(JSON.stringify(await measureSimulations({...structures,...simulation,...guided},out=>createHash('sha256').update(out.segments?JSON.stringify(out):new Uint8Array(out.buffer)).digest('hex')),null,2));
