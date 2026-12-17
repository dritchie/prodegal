import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,existsSync,mkdirSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {quantCodec} from './quantized.mjs';
import {buildRules} from './quant.mjs';
import {validateProgram} from '../type-only-v1/dist/hybrid-genome.js';
const [src,out,worker,workers]=process.argv.slice(2);
const sha=data=>createHash('sha256').update(data).digest('hex');
const read=(dir,file)=>JSON.parse(readFileSync(join(dir,file)));
const schema=read(src,'schema.json'),manifest=read(src,'manifest.json');
function save(file,data){
 const path=join(out,file);
 writeFileSync(path+'.tmp',data);
 renameSync(path+'.tmp',path);
}
if(worker==='init'){
 assert.equal(sha(readFileSync(join(src,'schema.json'))),manifest.schema);
 save('schema.json',JSON.stringify(schema,null,1));
 save('rules.json',JSON.stringify(buildRules(schema,'adaptive'),null,1));
 const variants=['64','256','1000','adaptive'].map(mode=>quantCodec(schema,buildRules(schema,mode)));
 for(let i=0;i<500;i++){
  const samples=JSON.parse(gunzipSync(readFileSync('runs/quant-v1/lengths/'+i+'.gz')));
  for(const [code,...targets] of samples){
   for(let k=0;k<4;k++)assert.equal(variants[k].encode(code).code,targets[k]);
  }
 }
 console.log('Verified 20,000 quantized sequences against the experiment.');
}else{
 const q=quantCodec(schema,read(out,'rules.json'));
 for(const [idx,f] of manifest.files.entries()){
  if(idx%workers!==Number(worker))continue;
  const done=f.file+'.verified';
  if(existsSync(join(out,done))){
   const r=read(out,done);
   assert.equal(r.source,f.sha256);assert.equal(r.sha256,sha(readFileSync(join(out,f.file))));
   continue;
  }
  const input=readFileSync(join(src,f.file));
  assert.equal(sha(input),f.sha256);
  const lines=gunzipSync(input).toString().trimEnd().split('\n');
  assert.equal(lines.length,f.rows);
  const output=[],stats={file:f.file,source:f.sha256,rows:f.rows,chars:0,seeds:0};
  for(const text of lines){
   const row=JSON.parse(text);
   const {code,seeds}=q.encode(row.code);
   const record={...row,code,seeds};
   try{
    assert.deepEqual([...row.code.matchAll(/^\d+=(\w+)/gm)].map(m=>m[1]),[...code.matchAll(/^\d+=(\w+)/gm)].map(m=>m[1]));
    const g=q.decode(record);
    validateProgram(g);
   }catch(err){console.error('Invalid record',row.id);throw err}
   stats.chars+=code.length;stats.seeds+=seeds.length;
   output.push(JSON.stringify(record)+'\n');
  }
  const text=output.join('');
  mkdirSync(join(out,f.file.split('/')[0]),{recursive:true});
  save(f.file,gzipSync(text,{level:2}));
  const bytes=readFileSync(join(out,f.file));
  assert.equal(gunzipSync(bytes).toString(),text);
  stats.sha256=sha(bytes);stats.bytes=bytes.length;
  save(done,JSON.stringify(stats));
 }
}
