import {readFileSync} from 'node:fs'
import {tokenizer} from '../../../tokens/tokenizer.mjs'
import {eliminateDeadCode} from '../../eliminate.mjs'
const tok=tokenizer(JSON.parse(readFileSync('../../../../dist/graph-tokens/vocab.json')))
const ids=JSON.parse(readFileSync(0,'utf8'))
console.log(JSON.stringify(ids.map(seq=>{
 const code=tok.decode(seq)
 return eliminateDeadCode(code,Array.from({length:seq.length},(_,i)=>i)).code
})))
