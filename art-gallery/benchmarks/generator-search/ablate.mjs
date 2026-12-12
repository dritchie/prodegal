// Confirm exact program equality before reusing a render from a historical bank.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {tune} from '../../dist/generator-search/source/detail.mjs';
const root='art-gallery/dist/generator-search/iterations/';
const load=r=>JSON.parse(readFileSync(root+r.run+'/'+r.program)).genome;
for(const {id,changes,rows} of JSON.parse(readFileSync(0,'utf8'))){
 for(const {base,target} of rows){
  const sample={seed:base.seed,choices:base.choices,genome:load(base)};
  for(const [key,op] of Object.entries(changes))tune(sample,key,op);
  assert.ok(JSON.stringify(sample.genome)===JSON.stringify(load(target)),id+' seed '+base.seed);
 }
}
