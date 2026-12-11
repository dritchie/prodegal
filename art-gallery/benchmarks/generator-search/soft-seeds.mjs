import {generate} from '../../dist/generator-search/source/library-v6.mjs';
import {seededRandom} from '../../dist/generator-search/source/engine/guided-generation.js';
import {readFileSync} from 'node:fs';
const c=JSON.parse(readFileSync(process.argv[2]));
const seeds=Array.from({length:Number(process.argv[3])},(_,i)=>i+c.evaluationStart);
console.log(JSON.stringify(seeds.filter(seed=>seededRandom(seed^0x49abc1)()>=c.graphicShare+.48&&['gradient','atmosphere'].includes(generate(seed,c.libraryVersion).choices.appearance))));
