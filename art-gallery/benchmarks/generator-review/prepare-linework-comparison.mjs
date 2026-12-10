import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {varyLinework} from './linework-variation.mjs';
import {validateProgram} from '../../dist/hybrid-genome.js';
const [source,out]=process.argv.slice(2);
if(!path.isAbsolute(source??'')||!path.isAbsolute(out??''))throw Error('Provide absolute source and output directories');
// Fixed before rendering: six previously liked and six disliked examples.
const seeds=[8003,8007,8011,8018,8021,8027,8030,8033,8040,8058,8080,8088];
const revision=createHash('sha256').update(fs.readFileSync(new URL('./linework-variation.mjs',import.meta.url))).digest('hex').slice(0,12);
const entries=seeds.map(seed=>{const skeleton=JSON.parse(fs.readFileSync(path.join(source,'recipes',seed+'.json'))),{genome:g,changes}=varyLinework(skeleton);validateProgram(g);return {seed,g,skeleton,changes};});
fs.mkdirSync(path.join(out,'images'),{recursive:true});fs.mkdirSync(path.join(out,'recipes'),{recursive:true});
for(const e of entries)fs.writeFileSync(path.join(out,'recipes',e.seed+'.json'),JSON.stringify({before:e.skeleton,after:e.g,changes:e.changes},null,2));
const id='linework-'+revision+'-paired-12';
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({id,revision,seeds},null,2));
fs.writeFileSync(path.join(out,'data.js'),'window.REVIEW_DATA='+JSON.stringify({id,revision,entries}).replaceAll('<','\\u003c')+';');
for(const [file,target]of [['comparison.html','index.html'],['comparison.js','comparison.js']])fs.copyFileSync(new URL(file,import.meta.url),path.join(out,target));
console.log(JSON.stringify({out,id}));
