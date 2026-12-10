// Creates a frozen, portable review gallery. Browser rendering fills images/.
// node benchmarks/generator-review/prepare.mjs /absolute/output 1001 96
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {makeGenome,rng,leaf} from '../../dist/genetics.js';
import {buildStructure} from '../../dist/composed-generator.js';
import {validateProgram} from '../../dist/hybrid-genome.js';
const [out,start='1001',count='96']=process.argv.slice(2);
if(!path.isAbsolute(out??''))throw Error('Output must be an absolute directory');
const first=Number(start),total=Number(count);if(!Number.isInteger(first)||!Number.isInteger(total)||total<1||total>200)throw Error('Invalid seed range');
fs.mkdirSync(path.join(out,'images'),{recursive:true});fs.mkdirSync(path.join(out,'recipes'),{recursive:true});
const revision=['composed-generator.js','palette-designs.js','color-harmony.js'].reduce((hash,file)=>hash.update(fs.readFileSync(new URL('../../dist/'+file,import.meta.url))),createHash('sha256')).digest('hex').slice(0,12),entries=[];
for(let seed=first;seed<first+total;seed++){
 const g=makeGenome(rng(seed)),s=buildStructure(rng(seed),leaf),skeleton={version:2,fieldFormat:'literal-v1',seed:g.seed,layers:[{field:s.field,treatment:'applyPalette',palette:0,colors:g.layers[0].colors,opacity:1,blend:'normal'}],effects:[]};if(g.lineage.appearance==='preserved')skeleton.layers=structuredClone(g.layers);validateProgram(g);validateProgram(skeleton);
 const entry={seed,g,skeleton,family:g.lineage.family,material:g.lineage.material,symmetryPasses:g.lineage.symmetryPasses,insertions:g.lineage.insertions};entries.push(entry);fs.writeFileSync(path.join(out,'recipes',seed+'.json'),JSON.stringify(g,null,2));
}
const data={id:`composed-${revision}-${first}-${total}`,revision,entries};
fs.writeFileSync(path.join(out,'data.js'),'window.REVIEW_DATA='+JSON.stringify(data).replaceAll('<','\\u003c')+';');
for(const name of ['index.html','review.js','review.css'])fs.copyFileSync(new URL(name,import.meta.url),path.join(out,name));
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({id:data.id,revision,seeds:entries.map(e=>e.seed)},null,2));
console.log(JSON.stringify({out,id:data.id,count:total}));
