// Run from art-gallery with node benchmarks/typed-grammar/sample.mjs (ImageMagick 7).
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {rng,palettes,renderPixels} from '../../dist/engine.js';
import {encodePrograms} from '../../dist/program-format.js';
import {validateProgram} from '../../dist/hybrid-genome.js';
import {buildGraph} from '../../../graph-viewer/graph.js';
import assert from 'node:assert/strict';

const root='dist/typed-grammar';
mkdirSync(root,{recursive:true});
const sources=['fbm','ridged','cells','waves','gyroid','julia','shapes','tiles','gabor','flame','physarum'];
// The frontier contains typed holes. Each scalar needs one terminal and each
// vector needs a conversion and a scalar. No aliases or repeated source kinds.
const rules=[
 ...['invert','ridge','threshold','terrace','fold','normalize','distanceTransform'].map(op=>['S',op,{a:'S'}]),
 ...['mix','multiply','add','difference','warp'].map(op=>['S',op,{a:'S',b:'S'}]),
 ['S','advect',{a:'S',flow:'V'}],
 ['V','gradient',{field:'S'}],['V','curl',{field:'S'}],['V','vector',{x:'S',y:'S'}],
 ['V','mix',{a:'V',b:'V'}],['V','add',{a:'V',b:'V'}]
];
function sample(id){
 const seed=16120000+id,r=rng(seed),int=n=>Math.floor(r()*n),pick=a=>a[int(a.length)],unit=()=>int(101)/100;
 const band=(id-1)%3, budget=[3,9,17][band]+int([6,8,12][band]);
 const layers=[],holes=[],available=[...sources];
 const count=1+int(Math.min(3,Math.floor((budget+1)/3)));
 for(let i=0;i<count;i++){
  const layer={treatment:'applyPalette',palette:int(palettes.length),opacity:i?(1+int(100))/100:1,blend:i?pick(['normal','screen','multiply','difference','softlight']):'normal'};
  layers.push(layer);holes.push([layer,'field','S']);
 }
 let extra=budget-(3*count-1);
 while(holes.length){
  const index=int(holes.length),[parent,key,type]=holes[index];
  const valid=rules.filter(([t,op,args])=>t===type&&holes.length-1+Object.keys(args).length<=available.length&&
    1+cost(args)-weight(type)<=extra);
  if(type==='S'&&(!extra||holes.length>1&&r()<.32)){
   const op=available.splice(int(available.length),1)[0];
   parent[key]={op,seed:int(2**30),scale:unit(),detail:unit(),bias:unit()};
   if(op==='shapes')Object.assign(parent[key],{shape:pick(['circle','star']),profile:pick(['fill','outline','bands'])});
   holes.splice(index,1);continue;
  }
  const [,op,args]=pick(valid),node=parent[key]={op};
  if(['threshold','terrace','fold','mix','warp','advect','gradient','curl','vector'].includes(op))node.amount=unit();
  if(op==='distanceTransform')node.threshold=unit();
  extra-=1+cost(args)-weight(type);
  holes.splice(index,1,...Object.entries(args).map(([k,t])=>[node,k,t]));
 }
 assert.equal(extra,0);
 return {id,seed,band,budget,layers:count,program:encodePrograms({version:2,seed,layers,effects:[]})};
}
function weight(t){return t==='S'?1:2}
function cost(args){return Object.values(args).reduce((n,t)=>n+weight(t),0)}
const rows=[];
for(let id=1;id<=300;id++){
 const row=sample(id);
 assert.deepEqual(sample(id),row);
 const {program}=row;
 validateProgram(program);
 row.nodes=buildGraph(program).nodes.length;
 const pixels=renderPixels(program,480);
 execFileSync('magick',['-size','480x480','-depth','8','rgba:-','-quality','92',root+'/'+id+'.webp'],{input:pixels});
 writeFileSync(root+'/'+id+'.json',JSON.stringify(program,null,2));
 delete row.program;rows.push(row);
 if(id%25===0)console.log(id);
}
writeFileSync(root+'/index.json',JSON.stringify(rows));
