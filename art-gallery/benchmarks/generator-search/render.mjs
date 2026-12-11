import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {renderPixels} from '../../dist/generator-search/source/engine/engine.js';
import {renderHybrid} from '../../dist/generator-search/source/engine/hybrid-renderer.js';
import {png} from '../guided-review/png.mjs';
const [out,workerArg='0',workersArg='1']=process.argv.slice(2),worker=+workerArg,workers=+workersArg,m=JSON.parse(await readFile(out+'/manifest.json'));
for(let i=worker;i<m.rows.length;i+=workers){const row=m.rows[i];try{await readFile(out+'/'+row.image);}catch{const {genome:g}=JSON.parse(await readFile(out+'/'+row.program)),start=Date.now(),pixels=g.version===3?renderHybrid(g,m.size):renderPixels(g,m.size);await writeFile(out+'/'+row.image,png(m.size,m.size,pixels));console.log(row.id,Date.now()-start+'ms');}}
