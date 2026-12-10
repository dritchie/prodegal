import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {makeCompositionStudy} from './composition-study.mjs';
import {validateProgram} from '../../dist/hybrid-genome.js';
const [out,start='9001',count='24']=process.argv.slice(2),first=Number(start),total=Number(count);
if(!path.isAbsolute(out??'')||!Number.isInteger(first)||!Number.isInteger(total)||total<1||total>96)throw Error('Invalid output or seed range');
const revision=createHash('sha256').update(fs.readFileSync(new URL('composition-study.mjs',import.meta.url))).digest('hex').slice(0,12);
const entries=Array.from({length:total},(_,i)=>makeCompositionStudy(first+i));
fs.mkdirSync(path.join(out,'images'),{recursive:true});fs.mkdirSync(path.join(out,'recipes'),{recursive:true});
for(const e of entries){validateProgram(e.g);validateProgram(e.skeleton);fs.writeFileSync(path.join(out,'recipes',e.seed+'.json'),JSON.stringify(e.g,null,2));}
const id=`composition-${revision}-${first}-${total}`;
fs.writeFileSync(path.join(out,'data.js'),'window.REVIEW_DATA='+JSON.stringify({id,revision,entries}).replaceAll('<','\\u003c')+';');
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({id,revision,seeds:entries.map(e=>e.seed)},null,2));
for(const name of ['index.html','review.js','review.css'])fs.copyFileSync(new URL(name,import.meta.url),path.join(out,name));
console.log(JSON.stringify({id,out}));
