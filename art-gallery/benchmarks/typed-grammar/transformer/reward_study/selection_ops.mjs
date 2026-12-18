import {readFileSync} from 'node:fs';
import {tokenizer} from '../../data/tokens-v1/tokenizer.mjs';
import {eliminateDeadCode} from '../../src/rloo.rWm79o/eliminate.mjs';
const tok=tokenizer(JSON.parse(readFileSync('data/tokens-v1/vocab.json')));
for(const r of JSON.parse(readFileSync(process.argv[2]))){
 const code=tok.decode(r.ids);
 const live=eliminateDeadCode(code,Array(code.length).fill(0));
 if(live.nodes!==r.n)throw Error('node mismatch');
 console.log([...new Set(Array.from(live.code.matchAll(/^\d+=(\w+)\(/gm),m=>m[1]))].join(' '));
}
