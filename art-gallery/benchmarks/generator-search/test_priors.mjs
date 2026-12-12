import assert from 'node:assert/strict';
import {generate,fieldWithPrior,BASE_ABSTRACTIONS} from '../../dist/generator-search/source/library-v6.mjs';
const options=BASE_ABSTRACTIONS.find(a=>a.id==='field').options;
const field=Object.fromEntries(options.map(o=>[o.id,o.prior]));
const shifted={...field,cells:field.cells+.5*field.terrain,terrain:.5*field.terrain};
let count=0;
for(let seed=0;seed<10000;seed++){
 assert.equal(fieldWithPrior(seed,'terrain',field),'terrain');
 assert.equal(fieldWithPrior(seed,'radial',shifted),'radial');
 if(fieldWithPrior(seed,'terrain',shifted)==='cells')count++;
}
assert(Math.abs(count-5000)<200);
const target={appearance:{graphic:1},sourceScale:{native:1}};
for(const key of ['appearance','sourceScale']){
 const ids=key==='appearance'?BASE_ABSTRACTIONS.find(a=>a.id===key).options.map(o=>o.id):['broad','open','native','fine','intricate'];
 for(const id of ids)target[key][id]??=0;
}
for(let seed=1;seed<=40;seed++){
 const g=generate(seed,2,undefined,undefined,{libraryPriors:target,optimizePriors:true});
 assert.equal(g.choices.appearance,'graphic');
 assert.equal(g.edits.sourceScale,'native');
}
