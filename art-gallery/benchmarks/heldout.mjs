import fs from 'node:fs';
import {scoreTitle,MAX_TITLE_NLL} from '../dist/name-review.js';
import {namingCandidates,namingContext} from '../dist/names.js';
import {makeGenome,rng} from '../dist/genetics.js';
const {pipeline,env}=await import(process.env.TRANSFORMERS_MODULE||'@huggingface/transformers');env.cacheDir='/tmp/prodegal-model-cache';
const gen=await pipeline('text-generation',`onnx-community/SmolLM2-${process.env.MODEL_SIZE||'135M'}-Instruct-ONNX`,{dtype:'q8',device:'cpu',session_options:{intraOpNumThreads:2}});
const cases=[
 ['Green fernlike growth and mirrored leaves',['The Mirror Garden','Invoice Form','Between of a'],1],
 ['Black ink filaments moving like flowing water',['Weather Forecast','A River Written in Ink','Stream the of'],2],
 ['Crystalline geometric stars in gold and amber',['The Stars Cast in Amber','Waves Beneath the Sea','Window Installation Guide'],1],
 ['Soft glowing blue waves and ripples',['Copper Quarries','The Sea Borrows the Moon','Holiday Shopping List'],2],
 ['Dark stone with silver etched contours',['Pink Flowers in Spring','The the to','Silver Cartography'],3],
 ['Branching coral cells with glowing edges',['A Reef of Borrowed Light','Train Timetable','Coral and of a'],1],
 ['Indigo shadows and reflected crescents',['The Crescent Remembers','Database Table','A to shadows'],1],
 ['Repeated geometric grids in charcoal',['Medical Billing Form','An Architecture of Ash','Of from Repeat'],2],
 ['Blue fluid streams and soft blur',['Of blue a the','And flow a','The in by'],0],
 ['Luminous green cells',['Purchase Order Number','Monthly Payroll Summary','Expense Reimbursement Form'],0],
 ['Cellular moss and jade',['Crystal Satellites','A Garden of Jade','Government Budget'],2],
 ['Silver mirrored stars',['Moonlight in the Looking Glass','Brown Soil and Roots','Airport Arrivals'],1]
];
const results=[];for(const [description,candidates,expected] of cases){const start=Date.now(),scores=[];for(const t of candidates)scores.push(await scoreTitle(gen,description,t));const best=scores.indexOf(Math.min(...scores)),actual=scores[best]<=MAX_TITLE_NLL?best+1:0;results.push({description,candidates,expected,scores,actual,ms:Date.now()-start});console.log(JSON.stringify(results.at(-1)));}
const generated=[];for(let seed=500;seed<508;seed++){const g=makeGenome(rng(seed)),{description}=namingContext(g),candidates=namingCandidates(g).map(c=>c.text),scores=[];for(const t of candidates)scores.push(await scoreTitle(gen,description,t));generated.push({description,candidates,scores,chosen:candidates[scores.indexOf(Math.min(...scores))]});}
fs.writeFileSync(new URL('./heldout-results.json',import.meta.url),JSON.stringify({model:`SmolLM2-${process.env.MODEL_SIZE||'135M'}-Instruct q8`,threshold:MAX_TITLE_NLL,results,generated},null,2));await gen.dispose();
