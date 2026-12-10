// Keep the deployed editor synchronized with the standalone editor and engine.
import './build.mjs';
import {cp,rm} from 'node:fs/promises';
const destination=new URL('../art-gallery/dist/graph-editor/',import.meta.url);
await rm(destination,{recursive:true,force:true});
await cp(new URL('./dist/',import.meta.url),destination,{recursive:true});
