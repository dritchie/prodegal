import {convertArchivedBlends} from './single-pass.mjs';
import {compileRun} from '../../dist/generator-search/source/engine/guided-generation.js';
import {sampleDetailed} from '../../dist/generator-search/source/detail.mjs';
import {sampleFinished} from '../../dist/generator-search/source/finish.mjs';
// Replay a representative from every source bank in a mixture and compare final graphs.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {sampleStyle} from '../../dist/generator-search/source/sampler-v9.mjs';
import {buildGraph} from '../../dist/generator-search/source/graph/graph.js';
const read=p=>JSON.parse(readFileSync('art-gallery/dist/generator-search/'+p+'.json'));
const data=read('style-data/study'),norm=read('normalization');
for(const id of process.argv.slice(2).map(Number)){
 const config=read('style-data/'+id),seen=new Set();
 config.replayCompiler=compileRun;
 if(id>=228)config.convertControl=convertArchivedBlends;
 if(id<226)config.singlePass=false;
 for(const row of data.find(d=>d.iteration===id).rows){
  const key=row.run+'-'+row.style;
  if(seen.has(key))continue;
  seen.add(key);
  const archived=config.detail&&config.evaluationStart===4150001?read('style-data/development')[row.seed]:undefined;
  const {genome}=config.detail?sampleDetailed(row.seed,config,norm,archived):(config.finish?sampleFinished:sampleStyle)(row.seed,config,norm);
  if(id>=226)convertArchivedBlends(genome);
  const stored=read('iterations/'+row.run+'/programs/'+row.id).genome;
  for(const g of [stored,genome])delete g.generationTrace.steps;
  assert.equal(JSON.stringify(genome)===JSON.stringify(stored),true,'Replay mismatch '+id+' '+row.id);
  assert.equal(buildGraph(genome).nodes.length,row.nodes);
 }
 console.log('Verified',id,seen.size,'groups');
}
