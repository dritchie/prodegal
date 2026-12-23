// Run from reward_study with the compressed export from dpp_compare_remote.py.
import {createReadStream,readFileSync,writeFileSync} from 'node:fs'
import {createGunzip} from 'node:zlib'
import {createInterface} from 'node:readline'
import {tokenizer} from '../../../tokens/tokenizer.mjs'
import {eliminateDeadCode} from '../../eliminate.mjs'
const tok=tokenizer(JSON.parse(readFileSync('../../../../dist/graph-tokens/vocab.json')))
const path='online/keeper_e10_live/dpp/',rows=[]
const patterns={disk:/=map_hyperbolic\(\d+,disk,/,seven:/=map_hyperbolic\(\d+,disk,7\)/,hyper:/=map_hyperbolic\(/,relief:/=relief\d*\(/,cross:/=cross_relief\(/,wallpaper:/=map_wallpaper\(/,flow:/=advect\d*\(/,bloom:/=bloom\d*\(/}
for await(const line of createInterface({input:createReadStream(path+'floor1750-matched.gz').pipe(createGunzip())})){
 const [run,step,distance,seq]=JSON.parse(line)
 const r={run,step,distance,n:seq.length,isDisk:[],ops:[]}
 for(const key in patterns)r[key]=0
 for(const ids of seq){
  const code=eliminateDeadCode(tok.decode(ids),Array.from({length:ids.length},(_,i)=>i)).code
  r.ops.push([...new Set(code.split("\n").slice(0,-1).map(l=>l.split("=")[1].split("(")[0].replace(/\d+$/,"")))])
  r.isDisk.push(+patterns.disk.test(code))
  for(const key in patterns)if(patterns[key].test(code))r[key]++
 }
 rows.push(r)
 if(rows.length%50===0)console.log(rows.length)
}
if(rows.length!==250)throw Error('Incomplete export')
writeFileSync(path+'floor-patterns.json',JSON.stringify(rows))
