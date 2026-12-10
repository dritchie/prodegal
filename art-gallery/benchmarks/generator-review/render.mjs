// node benchmarks/generator-review/render.mjs /absolute/output 501 24 420
// Seed ranges are consecutive: no image rejection or hand-picked winners.
import fs from 'node:fs';
import path from 'node:path';
import {deflateSync} from 'node:zlib';
import {makeGenome,rng,programNodes} from '../../dist/genetics.js';
import {renderPixels} from '../../dist/engine.js';
const [out,start='501',count='24',size='420']=process.argv.slice(2);
if(!out)throw new Error('Provide an output directory');
const n=Number(size),total=Number(count),first=Number(start);
if(![n,total,first].every(Number.isInteger)||n<16||n>1024||total<1||total>200)throw new Error('Invalid batch dimensions');
fs.mkdirSync(out,{recursive:true});
function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(type,data){const t=Buffer.from(type),len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([len,t,data,crc]);}
function png(w,h,pixels){const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=6;const rows=Buffer.alloc(h*(w*4+1));for(let y=0;y<h;y++)rows.set(pixels.subarray(y*w*4,(y+1)*w*4),y*(w*4+1)+1);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);}
const cols=Math.min(6,total),rows=Math.ceil(total/cols),sheet=new Uint8Array(cols*n*rows*n*4),results=[];
for(let j=0;j<total;j++){
 const seed=first+j,g=makeGenome(rng(seed)),t=performance.now(),pixels=renderPixels(g,n),ms=performance.now()-t;
 fs.writeFileSync(path.join(out,`${seed}.png`),png(n,n,pixels));
 for(let y=0;y<n;y++)sheet.set(pixels.subarray(y*n*4,(y+1)*n*4),((Math.floor(j/cols)*n+y)*cols*n+j%cols*n)*4);
 results.push({seed,ms:Math.round(ms),nodes:programNodes(g).length,g});console.log(seed,g.lineage.family,Math.round(ms)+'ms');
}
fs.writeFileSync(path.join(out,'contact.png'),png(cols*n,rows*n,sheet));
fs.writeFileSync(path.join(out,'recipes.json'),JSON.stringify(results,null,2));
fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><meta charset="utf-8"><title>Generator review</title><style>body{background:#151719;color:#eee;font:16px system-ui;margin:32px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px}img{width:100%}pre{white-space:pre-wrap;font-size:13px}summary{cursor:pointer}</style><h1>Consecutive seeds ${first}–${first+total-1}</h1><p>CPU rendering at ${n}px. All samples shown, without selection.</p><main>${results.map(({seed,ms,nodes,g})=>`<article><img src="${seed}.png" alt="Artwork seed ${seed}"><p>${seed} · ${g.lineage.family} · ${g.lineage.symmetryPasses} symmetry passes · ${nodes} nodes · ${ms}ms</p><details><summary>Graph recipe</summary><pre>${JSON.stringify(g,null,2)}</pre></details></article>`).join('')}</main>`);
