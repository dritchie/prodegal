// Apply only new motif edits to newly sampled controls.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {tune,finalizeGround} from '../../dist/generator-search/source/detail.mjs';
import {assertDistinctBlends} from '../../dist/guided-blends.js';
const [base,out,id]=process.argv.slice(2);
const read=f=>JSON.parse(readFileSync(f));
const recipe=read(`art-gallery/dist/generator-search/iterations/${id}/config.json`);
const original=read(base+'/config.json');
const manifest=read(base+'/manifest.json');
const changes=Object.keys(recipe.tune).filter(key=>!(key in original.tune));
if(!changes.length||changes.some(k=>!k.startsWith('motif-'))||
   Object.keys(original.tune).some(k=>JSON.stringify(original.tune[k])!==JSON.stringify(recipe.tune[k])))throw Error('Expected additive motif changes');
const rows=[];
for(const folder of ['images','programs'])mkdirSync(out+'/'+folder,{recursive:true});
for(const r of manifest.rows){
 const program=read(base+'/'+r.program);
 let sample={...r,genome:program.genome};
 const initial=sample;
 for(const key of changes){
  if(recipe.gates?.[key]&&!recipe.gates[key].includes(r.choices.field))continue;
   const rule=recipe.motifRules?.[key];
  if(rule?.styles&&!rule.styles.includes(r.choices.marks??r.choices.appearance))continue;
  if(rule&&(Math.imul(r.seed,0x27d4eb2d)>>>0)/4294967296>=rule.rate)continue;
  sample=tune(sample,key,recipe.tune[key]);
 }
 sample=finalizeGround(sample,Number(id));
 if(sample===initial)continue;
 const {genome,...row}=sample;
 assertDistinctBlends(genome);
 writeFileSync(out+'/'+r.program,JSON.stringify({...program,genome}));
 rows.push(row);
}
writeFileSync(out+'/manifest.json',JSON.stringify({...manifest,rows,count:rows.length}));
writeFileSync(out+'/config.json',JSON.stringify({...original,tune:recipe.tune,motifRules:recipe.motifRules,gates:recipe.gates,iteration:Number(id)}));
