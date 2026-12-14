import test from 'node:test';import assert from 'node:assert/strict';
import {generateVariant} from './dist/title-pipeline.js';
import {sourceTitles,addVariants,pickSourceTitle} from './dist/embedding-names.js';
import {packState,unpackState} from './dist/exploration.js';
import {exportLibrary,importLibrary} from './dist/library.js';
import {readFile} from 'node:fs/promises';import {runInNewContext} from 'node:vm';
test('variant prompt uses text only and all examples, rejects duplicate output, and does not mutate the pool',async()=>{
 const titles=['The Signal Outlasts Its Source','Beyond the Given Shape'],calls=[];
 const result=await generateVariant({image:'source.png',sourceSeed:830001,sourceTitles:titles,currentTitle:titles[0]},async(p,o)=>{calls.push({p,o});return calls.length===1?'The Signal Outlasts Its Source':'An Echo Without Origin';});
 assert.equal(calls.length,2);assert.equal(calls[0].o.image,undefined);assert.equal(calls[0].o.maxTokens,32);for(const t of titles)assert.ok(calls[0].p.includes(t));assert.equal(result.text,'An Echo Without Origin');assert.equal(titles.length,2);
});
test('accepted variants merge, deduplicate, participate in selection, and survive session and library round trips',()=>{
 const additions={};addVariants(additions,830001,['An Echo Without Origin','An echo without origin']);assert.equal(additions[830001].length,1);
 const source={seed:830001,titles:['The Signal Outlasts Its Source']};assert.equal(sourceTitles(source,additions).length,2);assert.equal(pickSourceTitle(source,additions,12,source.titles),'An echo without origin');
 const state={rounds:[],favorites:{},votes:{},generation:1,collections:{},favoriteFolders:{},titles:{},titleAdditions:additions};assert.deepEqual(unpackState(packState(state)).titleAdditions,additions);
 assert.deepEqual(importLibrary({...state,titleAdditions:{}},JSON.stringify(exportLibrary(state))).state.titleAdditions,additions);
 assert.throws(()=>addVariants(additions,12,['Bad source']));
});
test('inline proposals reject without mutation, accept once, and add only the chosen title',async()=>{
 const app=await readFile(new URL('./dist/app.js',import.meta.url),'utf8');
 const start=app.indexOf('async function resolveTitleProposal('),end=app.indexOf('function refreshTitle(',start);
 const state={titles:{x:{text:'Current'}},titleAdditions:{}},titleProposals=new Map();let saves=0;
 const sandbox={state,titleProposals,refreshNamingStatuses(){},addVariants,acceptTitle:(s,k,r)=>{s.titles[k]=r;return true},board:{rename(){}},document:{querySelectorAll:()=>[]},selected:null,briefArtwork:null,save:async()=>{saves++;return true},toast(){},refreshTitle(){}};
 runInNewContext(app.slice(start,end),sandbox);
 const propose=text=>titleProposals.set('x',{record:{text,sourceSeed:830001,variants:[text,'Unselected']},saving:false});
 propose('Suggested');await sandbox.resolveTitleProposal('x',false);assert.equal(state.titles.x.text,'Current');assert.deepEqual(state.titleAdditions,{});assert.equal(saves,0);
 propose('Accepted');await Promise.all([sandbox.resolveTitleProposal('x',true),sandbox.resolveTitleProposal('x',true)]);assert.equal(state.titles.x.text,'Accepted');assert.deepEqual(state.titleAdditions[830001],['Accepted']);assert.equal(saves,1);assert.equal(titleProposals.size,0);
});
test('production variant prompt matches the measured one-title prompt exactly',async()=>{
 const config=JSON.parse(await readFile(new URL('./dist/title-batch-benchmark/inputs.json',import.meta.url))),sources=JSON.parse(await readFile(new URL('./dist/title-text-comparison/inputs.json',import.meta.url)));
 const source=sources.rows.find(s=>s.number===config.rows[0].number);let prompt;
 await generateVariant({sourceSeed:830033,sourceTitles:source.titles},async p=>{prompt=p;return 'A Different Consequence Awaits';});assert.equal(prompt,config.rows[0].prompt);
});
