// Deterministic execution spot check of the first train record in every fifth shard.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {renderPixels} from '../../dist/engine.js';
import {renderHybrid} from '../../dist/hybrid-renderer.js';
import {setTimeout as wait} from 'node:timers/promises';
import {existsSync} from 'node:fs';
const root=process.argv[2],size=192;
const {parts}=JSON.parse(readFileSync(join(root,'config.json')));
const report={size,ids:[],failures:[]};
for(let i=0;i<parts;i+=5){
 const file=join(root,String(i).padStart(4,'0')+'.json');
 const deadline=Date.now()+900000;
 while(!existsSync(file)){
  if(Date.now()>deadline)throw Error('Missing '+file);
  await wait(3000);
 }
 const {files}=JSON.parse(readFileSync(file));
 const compressed=readFileSync(join(root,files.find(f=>f.file.startsWith('train/')).file));
 const text=gunzipSync(compressed).toString();
 const {id,program}=JSON.parse(text.slice(0,text.indexOf('\n')));
 report.ids.push(id);
 try{
  const pixels=(program.version===3?renderHybrid:renderPixels)(program,size);
  if(pixels.length!==size*size*4)throw Error('Unexpected pixel count');
 }catch(e){report.failures.push({id,error:e.message});}
 if(report.ids.length%10===0)console.log(report.ids.length,'checked',report.failures.length,'failed');
}
writeFileSync(join(root,'render-check.json'),JSON.stringify(report));
