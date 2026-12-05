import fs from 'node:fs';
import {makeGenome,rng} from '../../dist/genetics.js';
import {makeHybrid,ingredients} from '../../dist/hybrid-genome.js';
import {renderPixels} from '../../dist/engine.js';
import {renderHybrid} from '../../dist/hybrid-renderer.js';
const {default:sharp}=await import(process.env.SHARP_MODULE||'sharp');
const parents=[32,77,503,509].map(seed=>makeGenome(rng(seed)));
const genomes=[...parents,makeHybrid(parents[0],parents[1],'relief',rng(48)),makeHybrid(parents[2],parents[3],'advect',rng(49))];
const fixtures=[];
for(let i=0;i<genomes.length;i++){const g=genomes[i],size=448,pixels=g.version===3?renderHybrid(g,size):renderPixels(g,size);await sharp(Buffer.from(pixels),{raw:{width:size,height:size,channels:4}}).png().toFile(new URL(`./images/${i+1}.png`,import.meta.url).pathname);fixtures.push({key:String(i+1),image:`./images/${i+1}.png`,recipe:ingredients(g).join('; '),genome:g});console.log('Rendered',i+1);}
fs.writeFileSync(new URL('./fixtures.json',import.meta.url),JSON.stringify(fixtures,null,2));
