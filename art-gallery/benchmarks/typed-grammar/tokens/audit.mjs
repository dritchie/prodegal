// Independently inspect stored lengths and IDs. Fit a frequency baseline
// per operation and port, counting only valid previous lines at prediction.
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tokenizer,SIZE,BOS,EOS} from './tokenizer.mjs';
const [src,out]=process.argv.slice(2);
const sha=data=>createHash('sha256').update(data).digest('hex');
const read=name=>JSON.parse(readFileSync(join(out,name)));
const source=JSON.parse(readFileSync(join(src,'manifest.json')));
assert.equal(sha(readFileSync(join(src,'manifest.json'))),read('config.json').source);
const vocab=read('vocab.json'),hash=sha(readFileSync(join(out,'vocab.json')));
assert(vocab.ops.every(([,ports])=>ports.length<64));
const byPort=new Map(),seen=new Uint8Array(source.rows),counts=Array(SIZE).fill(0);
const sizes={train:[],validation:[],test:[]},matched=[],files=[];
let refs=0,adjacent=0,absTokens=0,bytes=0;
function measure(a){
 a.sort((x,y)=>x-y);
 const at=p=>a[Math.floor(p*(a.length-1))],tokens=a.reduce((s,x)=>s+x,0);
 return {rows:a.length,tokens,mean:tokens/a.length,p50:at(.5),p90:at(.9),p95:at(.95),p99:at(.99),max:at(1),
  fits:Object.fromEntries([128,256,512,1024,2048,4096,8192].map(l=>[l,a.filter(x=>x<=l).length]))};
}
for(const f of source.files){
 const stem=f.file.replace('.jsonl.gz',''),split=stem.split('/')[0],meta=read(stem+'.json');
 assert.equal(meta.vocab,hash);assert.equal(meta.sha256,f.sha256);assert.equal(meta.rows,f.rows);
 const data=readFileSync(join(out,stem+'.bin')),idx=readFileSync(join(out,stem+'.idx'));
 assert.equal(sha(data),meta.bin);assert.equal(sha(idx),meta.idx);assert.equal(idx.length,12*f.rows);
 bytes+=data.length+idx.length;
 let pos=0;
 for(let n=0;n<f.rows;n++){
  const id=idx.readUInt32LE(12*n),offset=idx.readUInt32LE(12*n+4),len=idx.readUInt32LE(12*n+8);
  assert.equal(seen[id],0);seen[id]=1;
  assert.equal(offset,pos);assert.equal(data.readUInt16LE(2*pos),BOS);
  pos+=len;assert.equal(data.readUInt16LE(2*pos-2),EOS);
  sizes[split].push(len);
  if(split==='train'&&n%200===0)matched.push(len);
 }
 assert.equal(2*pos,data.length);
 meta.counts.forEach((x,i)=>counts[i]+=x);
 refs+=meta.totalRefs;adjacent+=meta.adjacent;absTokens+=meta.absolute;
 if(split==='train')for(const [key,pair] of Object.entries(meta.refs)){
  const hist=byPort.get(+key)??[[],[]];
  pair.forEach((values,j)=>{for(const [k,v] of Object.entries(values))hist[j][k]=(hist[j][k]??0)+v});
  byPort.set(+key,hist);
 }
 files.push({stem,split,rows:f.rows,tokens:pos,bin:meta.bin,idx:meta.idx,source:f.sha256});
}
assert(seen.every(v=>v===1));assert.equal(matched.length,5000);
for(const [k,n] of Object.entries(source.counts))assert.equal(sizes[k].length,n);
const results=[{bits:0,hits:0},{bits:0,hits:0}];
let valid=0;
const predictors=new Map();
for(const [key,hist] of byPort){
 predictors.set(key,hist.map(a=>{
  let total=0,best=0;
  const prefix=[],mode=[];
  for(let i=0;i<a.length;i++){
   total+=a[i]??0;
   if((a[i]??0)>(a[best]??0))best=i;
   prefix.push(total);mode.push(best);
  }
  return {a,prefix,mode};
 }));
}
function score(op,port,i,j){
 valid++;
 const models=predictors.get(op*64+port);
 for(let k=0;k<2;k++){
  const m=models?.[k],target=k===0?i-1-j:j;
  const last=m?Math.min(i,m.a.length)-1:0;
  const p=((m?.a[target]??0)+.5)/((m?.prefix[last]??0)+.5*i);
  results[k].bits-=Math.log2(p);
  if((m?.mode[last]??0)===target)results[k].hits++;
 }
}
const {decode}=tokenizer(vocab);
for(const f of files.filter(f=>f.split==='validation')){
 const d=readFileSync(join(out,f.stem+'.bin')),index=readFileSync(join(out,f.stem+'.idx'));
 for(let i=0;i<f.rows;i++){
  const start=index.readUInt32LE(i*12+4),n=index.readUInt32LE(i*12+8);
  decode(new Uint16Array(d.buffer,d.byteOffset+start*2,n),score);
 }
}
const sum=(a,b)=>counts.slice(a,b).reduce((s,x)=>s+x,0);
const all=measure([...sizes.train,...sizes.validation,...sizes.test]);
assert.equal(all.tokens,sum(0,SIZE));assert.equal(sum(0,1),0);
const report={format:vocab.format,source:read('config.json').source,vocabulary:hash,
 bytes,all,matched:measure(matched),splits:Object.fromEntries(Object.entries(sizes).map(([k,a])=>[k,measure(a)])),
 size:SIZE,used:counts.filter(Boolean).length,ops:sum(32,212),activeOps:counts.slice(32,212).filter(Boolean).length,refs,adjacent,absTokens,
 escapes:{floating:counts[3],exact:counts[4],symbols:counts[5],far:counts[6],extendedSeed:counts[7],longList:counts[8]},
 validationRefs:valid,referencePrediction:Object.fromEntries(['relative','absolute'].map((name,i)=>[name,{bits:results[i].bits/valid,accuracy:results[i].hits/valid}]))};
function save(file,data){
 const path=join(out,file);
 writeFileSync(path+'.tmp',JSON.stringify(data,null,2));renameSync(path+'.tmp',path);
}
save('manifest.json',{...report,files});save('audit.json',report);
console.log(JSON.stringify(report));
