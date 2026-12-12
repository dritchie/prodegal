// Validate every edit and every cached combination against its sampled parent.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {tune,finalizeGround} from '../../dist/generator-search/source/detail.mjs';
import {assertDistinctBlends} from '../../dist/guided-blends.js';
const root='art-gallery/dist/generator-search/';
const read=p=>JSON.parse(readFileSync(root+p));
const manifests=new Map();
const cache=new Map();
function sample(row){
 const dir='iterations/'+row.run+'/';
 if(!manifests.has(row.run))manifests.set(row.run,new Map(read(dir+'manifest.json').rows.map(x=>[x.id,x])));
 if(!cache.has(row.id)){
  const r=manifests.get(row.run).get(row.id);
  cache.set(row.id,{...r,genome:read(dir+r.program).genome});
 }
 return cache.get(row.id);
}
const reports=read('style-data/study.json');
const byId=new Map(reports.map(r=>[r.iteration,r]));
for(const {iteration,rows,base} of reports){
 if(iteration===536)continue;
 const recipe=read('iterations/'+iteration+'/config.json');
 const parent=read('iterations/'+base+'/config.json');
 const source=byId.get(base)?.rows??read('iterations/'+(base===535?539:iteration)+'/control.json');
 const edits=Object.keys(recipe.tune).filter(k=>!(k in parent.tune));
 assert(edits.length>0);
 for(const [j,row] of rows.entries()){
  const ref=source[j];
  ref.id??=ref.program.split('/').pop().replace('.json','');
  assert.equal(ref.seed,row.seed);
  const r=structuredClone(sample(ref));
  let x=r;
  for(const k of edits){
   if(recipe.gates?.[k]&&!recipe.gates[k].includes(r.choices.field))continue;
   const rule=recipe.motifRules?.[k];
   if(rule?.styles&&!rule.styles.includes(r.choices.marks??r.choices.appearance))continue;
   if(rule&&(Math.imul(row.seed,0x27d4eb2d)>>>0)/4294967296>=rule.rate)continue;
   x=tune(x,k,recipe.tune[k]);
  }
  x=finalizeGround(x,iteration);
  if(x===r){assert.equal(row.id,ref.id);continue;}
  assertDistinctBlends(x.genome);
  assert.equal(JSON.stringify(x.genome)===JSON.stringify(sample(row).genome),true,iteration+' / '+row.id);
  assert.equal(x.nodes,row.nodes);
 }
 console.log('Verified',iteration,rows.length);
}
